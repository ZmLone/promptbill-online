'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '@/lib/toolModelData';
import { calculateModelCost, formatCurrency } from '@/lib/pricingEngine';
import {
  defaultWorkloadMoney, formatWorkloadAmount as displayAmount, matchesBaseline, workloadCostInputs, workloadCurrencies,
  type SavedWorkload, type WorkloadMoney, type WorkloadUsage,
} from '@/lib/savedWorkloads';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, updateWorkspace, WorkspaceConflict } from '@/lib/workspaceStorage';

const field = 'pb-input w-full';
const select = 'pb-select w-full';
const action = 'pb-btn-secondary pb-btn-sm';

function initialUsage(slug: string): WorkloadUsage {
  return { slug, input: 3500, output: 500, calls: 1000, cacheHitPercent: 0, batchPercent: 0, retriesPercent: 0 };
}
const usageFields = [
  { key: 'input', label: 'Input tokens per request', max: 1000000000, step: 1 },
  { key: 'output', label: 'Output tokens per request', max: 1000000000, step: 1 },
  { key: 'calls', label: 'Requests per day', max: 1000000000, step: 1 },
  { key: 'cacheHitPercent', label: 'Cache hit (%)', max: 100, step: 'any' },
  { key: 'batchPercent', label: 'Batch requests (%)', max: 100, step: 'any' },
  { key: 'retriesPercent', label: 'Additional requests for retries (%)', max: 100, step: 'any' },
] as const;

export function Workloads({ models }: { models: ToolModelData[] }) {
  const [items, setItems] = useState<SavedWorkload[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unreadable'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<SavedWorkload | null>(null);
  const [name, setName] = useState('');
  const [usage, setUsage] = useState(() => initialUsage(models[0]?.slug ?? ''));
  const [query, setQuery] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const [sort, setSort] = useState('saved');
  const formName = useRef<HTMLInputElement>(null);
  const savedHeading = useRef<HTMLHeadingElement>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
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

  function closeEditor() {
    setEditing(null);
    setName('');
    const trigger = editorTrigger.current;
    requestAnimationFrame(() => (trigger?.isConnected ? trigger : savedHeading.current)?.focus());
  }

  function openEditor(item?: SavedWorkload, duplicate = false) {
    editorTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditing(item && !duplicate ? item : null);
    setName(item ? (duplicate ? `${item.name.slice(0, 75)} copy` : item.name) : '');
    setUsage(item ? {
      slug: item.slug, input: item.input, output: item.output, calls: item.calls,
      cacheHitPercent: item.cacheHitPercent, batchPercent: item.batchPercent, retriesPercent: item.retriesPercent,
    } : initialUsage(models[0]?.slug ?? ''));
    setCurrency(item?.currency ?? defaultWorkloadMoney.currency);
    setExchangeRate(item && item.currency !== 'USD' ? String(item.unitsPerUsd) : '');
    setBudget(item?.monthlyBudget != null ? String(item.monthlyBudget) : '');
    formName.current?.focus();
  }

  async function persist(change: (current: SavedWorkload[]) => SavedWorkload[], success = 'Saved on this browser.') {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await saveWorkspace(storage => updateWorkspace(storage, 'workloads', change));
      setMessage(success);
      return true;
    } catch (error) {
      setError(error instanceof WorkspaceConflict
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
    if (saved) {
      setQuery('');
      setModelFilter('');
      closeEditor();
    }
  }

  const modelNames = new Map(models.map(model => [model.slug, model.name]));
  const savedModels = [...new Set(items.map(item => item.slug))];
  const search = query.trim().toLowerCase();
  const rows = items
    .filter(item => (!savedModels.includes(modelFilter) || item.slug === modelFilter) &&
      `${item.name} ${modelNames.get(item.slug) ?? ''} ${item.slug}`.toLowerCase().includes(search))
    .map(item => ({ item, current: estimate(item)?.monthlyTotalCost ?? null }));
  if (sort === 'newest') rows.sort((a, b) => Date.parse(b.item.saved) - Date.parse(a.item.saved));
  if (sort === 'name') rows.sort((a, b) => a.item.name.localeCompare(b.item.name));
  if (sort === 'cost') rows.sort((a, b) => (b.current ?? -1) - (a.current ?? -1));

  return <div className="space-y-5">
    <section className="pb-card ws-panel space-y-4" aria-labelledby="saved-workloads">
      <div className="ws-panel-head">
        <div className="space-y-1">
          <h2 id="saved-workloads" ref={savedHeading} tabIndex={-1} className="pb-h3">Saved applications</h2>
          <p className="ws-muted">Estimates use the current catalog. Workloads stay in this browser.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link className={action} prefetch={false} href="/dashboard#workspace-backup">Workspace backup</Link>
          <button type="button" className="pb-btn-primary pb-btn-sm" onClick={() => openEditor()} disabled={!ready}>New workload</button>
        </div>
      </div>
      {status === 'loading' && <p className="ws-empty ws-muted" role="status">Loading saved workloads…</p>}
      {status === 'unreadable' && <p className="ws-callout text-sm" role="alert">Saved data could not be loaded. Existing browser data has been preserved. <Link className="ws-link" prefetch={false} href="/dashboard#workspace-backup">Restore from a workspace backup</Link>.</p>}
      {status === 'ready' && !items.length && <div className="ws-empty">
        <h3 className="font-semibold">No saved workloads</h3>
        <p className="ws-muted mt-1">Save an application below to revisit its 30-day estimate and budget.</p>
      </div>}
      {items.length > 0 && <>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <label className="ws-control">Search saved workloads
            <input className={field} type="search" placeholder="Application or model" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <label className="ws-control"><span id="workloads-filter-by-model">Filter by model</span>
            <select aria-labelledby="workloads-filter-by-model" className={select} value={savedModels.includes(modelFilter) ? modelFilter : ''} onChange={event => setModelFilter(event.target.value)}>
              <option value="">All models</option>
              {savedModels.map(slug => <option key={slug} value={slug}>{modelNames.get(slug) ?? slug}</option>)}
            </select>
          </label>
          <label className="ws-control"><span id="workloads-sort-workloads">Sort workloads</span>
            <select aria-labelledby="workloads-sort-workloads" className={select} value={sort} onChange={event => setSort(event.target.value)}>
              <option value="saved">Saved order</option>
              <option value="newest">Newest first</option>
              <option value="name">Application name</option>
              <option value="cost">Highest monthly cost (USD)</option>
            </select>
          </label>
        </div>
        <p className="ws-muted" role="status">{rows.length ? `Showing ${rows.length} of ${items.length} workloads` : 'No workloads match these filters.'}</p>
        <ul className="ws-divider">
          {rows.map(({ item, current }) => {
            const model = modelNames.get(item.slug);
            const sameUsage = matchesBaseline(item);
            const difference = current !== null && item.baseline !== null && sameUsage ? current - item.baseline : null;
            const overBudget = current !== null && item.monthlyBudget !== null && current * item.unitsPerUsd > item.monthlyBudget;
            return <li key={item.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
              <div className="min-w-0 space-y-1">
                <h3 className="break-words font-semibold">{item.name}</h3>
                <p className="ws-muted break-words">{model ?? `${item.slug} · Unavailable model`} · {item.calls.toLocaleString('en-US')} requests/day</p>
                <p className="ws-muted">{item.input.toLocaleString('en-US')} input / {item.output.toLocaleString('en-US')} output tokens per request</p>
                <p className="ws-muted">Baseline {item.baseline === null ? 'unavailable' : `${formatCurrency(item.baseline)} USD`} · <time dateTime={item.saved}>{item.saved.slice(0, 10)}</time></p>
              </div>
              <div className="min-w-0 space-y-1 sm:text-right">
                <p className="pb-mono break-words font-semibold">{current === null ? 'Estimate unavailable' : `${displayAmount(current, item)} ${item.currency} / month`}</p>
                <p className="ws-muted">{!sameUsage ? 'Assumptions changed since saved' : difference === null
                  ? 'Baseline comparison unavailable' : difference === 0 ? 'Matches saved estimate'
                  : (difference > 0 ? 'Increase ' : 'Decrease ') + displayAmount(Math.abs(difference), item) + ' since saved'}</p>
                {item.monthlyBudget !== null && <p className="ws-muted">Budget {displayAmount(item.monthlyBudget / item.unitsPerUsd, item)}{overBudget ? ' · Estimate exceeds budget' : ''}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button type="button" className={action} disabled={busy} aria-label={`Edit ${item.name}`} onClick={() => openEditor(item)}>Edit</button>
                <button type="button" className={action} disabled={busy} aria-label={`Duplicate ${item.name}`} onClick={() => openEditor(item, true)}>Duplicate</button>
                <button type="button" className="pb-btn-danger pb-btn-sm" disabled={busy} aria-label={`Delete ${item.name}`} onClick={async () => {
                  const saved = await persist(currentItems => {
                    if (JSON.stringify(currentItems.find(workload => workload.id === item.id)) !== JSON.stringify(item)) throw new WorkspaceConflict();
                    return currentItems.filter(workload => workload.id !== item.id);
                  }, 'Workload deleted.');
                  if (!saved) return;
                  if (editing?.id === item.id) {
                    setEditing(null);
                    setName('');
                  }
                  savedHeading.current?.focus();
                }}>Delete</button>
                {model && <Link className="pb-btn-ghost pb-btn-sm ws-link" prefetch={false} href={'/compare?' + new URLSearchParams({
                  models: item.slug, workloadInput: String(item.input * item.calls * 30),
                  workloadOutput: String(item.output * item.calls * 30), mode: 'first-party',
                })}>Compare alternatives</Link>}
                {model && <Link className="pb-btn-ghost pb-btn-sm ws-link" prefetch={false} href={'/models/' + item.slug}>Model details</Link>}
              </div>
              {model && (item.cacheHitPercent > 0 || item.batchPercent > 0 || item.retriesPercent > 0) &&
                <p className="ws-muted sm:col-span-2">Compare uses monthly token totals at standard rates before cache, batch and retry adjustments.</p>}
            </li>;
          })}
        </ul>
      </>}
      <p role="status" className="ws-muted">{message}</p>
      {error && <p role="alert" className="ws-callout text-sm">{error}</p>}
    </section>
    {status !== 'loading' && <form className="pb-card ws-panel space-y-4" onSubmit={submit} aria-labelledby="workload-editor">
      <h2 id="workload-editor" className="pb-h3">{editing ? 'Edit workload' : 'Create a workload'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="ws-control">Application name
          <input ref={formName} className={field} required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Customer support" />
        </label>
        <label className="ws-control"><span id="workloads-model">Model</span>
          <select aria-labelledby="workloads-model" className={select} value={usage.slug} onChange={event => setUsage({ ...usage, slug: event.target.value })}>
            {usage.slug && !modelNames.has(usage.slug) && <option value={usage.slug}>{usage.slug} (unavailable)</option>}
            {models.map(model => <option key={model.slug} value={model.slug}>{model.name}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="min-w-0">
        <legend className="pb-h3 mb-2">Traffic and billing assumptions</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {usageFields.map(({ key, label, max, step }) => <label key={key} className="ws-control">{label}
            <input className={field} required type="number" min={0} max={max} step={step} value={usage[key]} onChange={event => setUsage({ ...usage, [key]: Number(event.target.value) })} />
          </label>)}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="pb-h3 mb-2">Budget and currency</legend>
        <div className={`grid gap-3 sm:grid-cols-2 ${currency !== 'USD' ? 'lg:grid-cols-3' : ''}`}>
          <label className="ws-control"><span id="workloads-display-currency">Display currency</span>
            <select aria-labelledby="workloads-display-currency" className={select} value={currency} onChange={event => {
              setCurrency(event.target.value as WorkloadMoney['currency']);
              setExchangeRate('');
              setBudget('');
            }}>{workloadCurrencies.map(code => <option key={code}>{code}</option>)}</select>
          </label>
          {currency !== 'USD' && <label className="ws-control">{currency} per 1 USD (manual rate)
            <input className={field} required type="number" min="0.000001" step="any" value={exchangeRate} onChange={event => setExchangeRate(event.target.value)} />
          </label>}
          <label className="ws-control">Monthly budget ({currency}, optional)
            <input className={field} type="number" min={0} step="any" value={budget} onChange={event => setBudget(event.target.value)} />
          </label>
        </div>
      </fieldset>
      <div className="ws-estimate space-y-1">
        <p className="ws-muted">Estimated cost for 30 days · {currency}</p>
        <p className="pb-mono break-words text-2xl font-semibold">{currentCost !== null && money.unitsPerUsd > 0 ? displayAmount(currentCost, money) : 'Unavailable'}</p>
        {quote?.exceedsContextWindow && <p role="alert" className="text-sm">This request exceeds the listed context window.</p>}
        {usage.cacheHitPercent > 0 && quote?.cacheReadRatePer1M === null && <p className="ws-muted">This model has no listed cache-read rate.</p>}
        {usage.batchPercent > 0 && quote && !quote.batchSupported && <p className="ws-muted">This model has no listed batch discount.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={!ready} className="pb-btn-primary">{editing ? 'Save changes' : 'Save workload'}</button>
        {editing && <button type="button" disabled={busy} className="pb-btn-secondary" onClick={closeEditor}>Cancel</button>}
      </div>
    </form>}
  </div>;
}
