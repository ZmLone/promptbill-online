'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '@/lib/toolModelData';
import { calculateModelCost, formatCurrency } from '@/lib/pricingEngine';
import {
  defaultWorkloadMoney, matchesBaseline, workloadCostInputs, workloadCurrencies,
  type SavedWorkload, type WorkloadMoney, type WorkloadUsage,
} from '@/lib/savedWorkloads';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, updateWorkspace, WorkspaceConflict } from '@/lib/workspaceStorage';

const field = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900';
const action = 'min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold';
const usageFields = [
  { key: 'input', label: 'Input tokens per request', max: 1000000000, step: 1 },
  { key: 'output', label: 'Output tokens per request', max: 1000000000, step: 1 },
  { key: 'calls', label: 'Requests per day', max: 1000000000, step: 1 },
  { key: 'cacheHitPercent', label: 'Cache hit (%)', max: 100, step: 'any' },
  { key: 'batchPercent', label: 'Batch requests (%)', max: 100, step: 'any' },
  { key: 'retriesPercent', label: 'Additional requests for retries (%)', max: 100, step: 'any' },
] as const;

function displayAmount(amount: number | null, money: WorkloadMoney) {
  if (amount === null || !Number.isFinite(amount * money.unitsPerUsd)) return 'N/A';
  if (money.currency === 'USD') return formatCurrency(amount);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: money.currency, maximumFractionDigits: 4 })
    .format(amount * money.unitsPerUsd);
}

export function Workloads({ models }: { models: ToolModelData[] }) {
  const [items, setItems] = useState<SavedWorkload[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unreadable'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<SavedWorkload | null>(null);
  const [name, setName] = useState('');
  const [usage, setUsage] = useState<WorkloadUsage>({
    slug: models[0]?.slug ?? '', input: 3500, output: 500, calls: 1000,
    cacheHitPercent: 0, batchPercent: 0, retriesPercent: 0,
  });
  const [currency, setCurrency] = useState<WorkloadMoney['currency']>(defaultWorkloadMoney.currency);
  const [exchangeRate, setExchangeRate] = useState('');
  const [budget, setBudget] = useState('');

  useEffect(() => subscribeToWorkspace(() => {
    try {
      setItems(readWorkspace(localStorage, 'workloads'));
      setStatus('ready');
    } catch {
      setItems([]);
      setStatus('unreadable');
    }
  }), []);

  function estimate(scenario: WorkloadUsage) {
    const model = models.find(item => item.slug === scenario.slug);
    return model ? calculateModelCost(model, workloadCostInputs(scenario)) : null;
  }

  const quote = estimate(usage);
  const currentCost = quote?.monthlyTotalCost ?? null;
  const money = { currency, unitsPerUsd: currency === 'USD' ? 1 : Number(exchangeRate), monthlyBudget: budget === '' ? null : Number(budget) };
  const ready = status === 'ready' && !busy;

  function cancelEdit() {
    setEditing(null);
    setName('');
  }

  function edit(item: SavedWorkload) {
    setEditing(item);
    setName(item.name);
    const { slug, input, output, calls, cacheHitPercent, batchPercent, retriesPercent } = item;
    setUsage({ slug, input, output, calls, cacheHitPercent, batchPercent, retriesPercent });
    setCurrency(item.currency);
    setExchangeRate(item.currency === 'USD' ? '' : String(item.unitsPerUsd));
    setBudget(item.monthlyBudget === null ? '' : String(item.monthlyBudget));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function persist(change: (current: SavedWorkload[]) => SavedWorkload[]) {
    setBusy(true);
    try {
      await saveWorkspace(storage => updateWorkspace(storage, 'workloads', change));
      setMessage('Saved on this browser.');
      return true;
    } catch (error) {
      setMessage(error instanceof WorkspaceConflict
        ? 'This workload changed in another tab. Open the latest saved workload to edit it again.'
        : 'Unable to save to browser storage. Your changes have not been saved.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !ready || money.unitsPerUsd <= 0) return;
    const item: SavedWorkload = {
      id: editing?.id ?? crypto.randomUUID(), name: name.trim(), ...usage, ...money,
      baseline: editing ? editing.baseline : currentCost, baselineUsage: editing?.baselineUsage ?? usage,
      saved: editing?.saved ?? new Date().toISOString(),
    };
    const saved = await persist(current => {
      if (!editing) return [...current, item];
      if (JSON.stringify(current.find(workload => workload.id === editing.id)) !== JSON.stringify(editing)) {
        throw new WorkspaceConflict();
      }
      return current.map(workload => workload.id === editing.id ? item : workload);
    });
    if (saved) cancelEdit();
  }

  return <div className="space-y-8">
    <Link className={action} href="/dashboard">Your dashboard →</Link>
    <p className="max-w-2xl leading-7 text-slate-600">Save a named application and revisit its 30-day estimate at current catalog rates. Workloads stay in this browser. You can download or restore backups from your dashboard.</p>
    <form className="grid gap-4 border-y border-slate-200 py-6 sm:grid-cols-2" onSubmit={submit}>
      <h2 className="text-xl font-semibold sm:col-span-2">{editing ? 'Edit workload' : 'Create a workload'}</h2>
      <label className="grid gap-2">Application name<input className={field} required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Customer support" /></label>
      <label className="grid gap-2">Model<select className={field} value={usage.slug} onChange={event => setUsage({ ...usage, slug: event.target.value })}>
        {usage.slug && !models.some(model => model.slug === usage.slug) && <option value={usage.slug}>{usage.slug} (unavailable)</option>}
        {models.map(model => <option key={model.slug} value={model.slug}>{model.name}</option>)}
      </select></label>
      {usageFields.map(({ key, label, max, step }) => <label key={key} className="grid gap-2">{label}
        <input className={field} required type="number" min={0} max={max} step={step} value={usage[key]} onChange={event => setUsage({ ...usage, [key]: Number(event.target.value) })} />
      </label>)}
      <label className="grid gap-2">Display currency<select className={field} value={currency} onChange={event => {
        setCurrency(event.target.value as WorkloadMoney['currency']);
        setExchangeRate('');
        setBudget('');
      }}>{workloadCurrencies.map(code => <option key={code}>{code}</option>)}</select></label>
      {currency !== 'USD' && <label className="grid gap-2">{currency} per 1 USD (manual rate)
        <input className={field} required type="number" min="0.000001" step="any" value={exchangeRate} onChange={event => setExchangeRate(event.target.value)} />
      </label>}
      <label className="grid gap-2">Monthly budget ({currency}, optional)
        <input className={field} type="number" min={0} step="any" value={budget} onChange={event => setBudget(event.target.value)} />
      </label>
      <div className="flex flex-col justify-center text-emerald-900">
        <span className="text-sm">Estimated monthly cost ({currency})</span>
        <strong className="text-3xl">{displayAmount(money.unitsPerUsd > 0 ? currentCost : null, money)}</strong>
        {quote?.exceedsContextWindow && <span role="alert">This request exceeds the listed context window.</span>}
        {usage.cacheHitPercent > 0 && quote?.cacheReadRatePer1M === null && <span className="text-sm">This model has no listed cache-read rate.</span>}
        {usage.batchPercent > 0 && quote && !quote.batchSupported && <span className="text-sm">This model has no listed batch discount.</span>}
      </div>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button disabled={!ready} className={action + ' bg-emerald-900 text-white'}>{editing ? 'Save changes' : 'Save workload'}</button>
        {editing && <button type="button" disabled={busy} className={action} onClick={cancelEdit}>Cancel</button>}
      </div>
    </form>
    <p role="status" className="text-sm text-slate-600">{message}</p>
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Saved applications</h2>
      {status === 'loading' && <p>Loading saved workloads…</p>}
      {status === 'unreadable' && <p role="alert">Saved data could not be loaded. Existing browser data has been preserved. <Link className="underline" href="/dashboard">Restore from a workspace backup</Link>.</p>}
      {status === 'ready' && !items.length && <p className="text-slate-600">Create your first workload above to keep an estimate for your next visit.</p>}
      {items.map(item => {
        const model = models.find(candidate => candidate.slug === item.slug);
        const current = estimate(item)?.monthlyTotalCost ?? null;
        const sameUsage = matchesBaseline(item);
        const difference = current !== null && item.baseline !== null && sameUsage ? current - item.baseline : null;
        const overBudget = current !== null && item.monthlyBudget !== null && current * item.unitsPerUsd > item.monthlyBudget;
        return <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="min-w-0">
            <h3 className="break-words font-semibold">{item.name}</h3>
            <p className="text-sm text-slate-600">{model?.name ?? 'Model no longer in active catalog'} · {item.calls.toLocaleString('en-US')} requests/day</p>
            <p className="text-sm text-slate-600">{item.input.toLocaleString('en-US')} input / {item.output.toLocaleString('en-US')} output tokens</p>
            <p className="text-xs text-slate-500">Saved baseline {formatCurrency(item.baseline)} USD · {item.saved.slice(0, 10)}</p>
          </div>
          <div>
            <strong className="text-xl">{displayAmount(current, item)}/month</strong>
            <p className="text-xs text-slate-600">{!sameUsage ? 'Workload assumptions changed since the baseline' : difference === null
              ? 'Baseline comparison unavailable' : difference === 0 ? 'Matches saved estimate'
              : (difference > 0 ? 'Increase ' : 'Decrease ') + displayAmount(Math.abs(difference), item) + ' since saved'}</p>
            {item.monthlyBudget !== null && <p className="text-sm">Budget {displayAmount(item.monthlyBudget / item.unitsPerUsd, item)}{overBudget ? ' · Estimated cost exceeds budget' : ''}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {model && <Link className={action} href={'/compare?' + new URLSearchParams({
              models: item.slug, workloadInput: String(item.input * item.calls * 30),
              workloadOutput: String(item.output * item.calls * 30), mode: 'first-party',
            })}>Compare alternatives →</Link>}
            {model && <Link className={action} href={'/models/' + item.slug}>Model details →</Link>}
            <button className={action} disabled={busy} onClick={() => edit(item)}>Edit</button>
            <button className={action} disabled={busy} onClick={async () => {
              const saved = await persist(current => {
                if (JSON.stringify(current.find(workload => workload.id === item.id)) !== JSON.stringify(item)) throw new WorkspaceConflict();
                return current.filter(workload => workload.id !== item.id);
              });
              if (saved && editing?.id === item.id) cancelEdit();
            }}>Delete</button>
          </div>
          {model && (item.cacheHitPercent > 0 || item.batchPercent > 0 || item.retriesPercent > 0) &&
            <p className="w-full text-xs text-slate-500">Compare uses monthly token totals at standard rates before cache, batch and retry adjustments.</p>}
        </article>;
      })}
    </section>
  </div>;
}
