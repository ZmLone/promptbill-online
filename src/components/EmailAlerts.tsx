'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { budgetAlertInputs, type SavedWorkload } from '@/lib/savedWorkloads';
import type { Watch } from '@/lib/workspaceStorage';

const field = 'min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal';

type AlertCategory = 'deprecation' | 'price' | 'budget' | 'successor';
const consents: Record<AlertCategory, string> = {
  deprecation: 'I agree to receive deprecation alerts for this model on the schedule I selected.',
  price: 'I agree to receive reviewed price-change alerts for this model at the threshold I entered.',
  budget: 'I agree to share these figures and get an email when reviewed rates move the estimated cost above or back within the budget.',
  successor: 'I agree to receive email when a reviewed catalog update changes the qualifying successor for this model.',
};

export function EmailAlerts({ watches, workloads, eligibleSlugs, successorAlertSlugs }: {
  watches: Watch[] | null;
  workloads: SavedWorkload[] | null;
  eligibleSlugs: string[];
  successorAlertSlugs: string[];
}) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [category, setCategory] = useState<AlertCategory>('deprecation');
  const [workloadId, setWorkloadId] = useState('');
  const [consent, setConsent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const modelSlugs = category === 'successor' ? successorAlertSlugs : eligibleSlugs;
  const options = watches?.filter(watch => modelSlugs.includes(watch.slug)) ?? [];
  const budgets = (workloads ?? []).flatMap(workload => {
    const inputs = budgetAlertInputs(workload);
    return inputs && eligibleSlugs.includes(workload.slug) ? [{ workload, inputs }] : [];
  });
  const budget = budgets.find(({ workload }) => workload.id === workloadId);
  const consentKey = category === 'budget' ? JSON.stringify([workloadId, budget?.workload.slug, budget?.inputs]) : category;
  const canEnroll = category === 'budget' ? Boolean(budget) : options.length > 0;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/alert-email', { signal: controller.signal, cache: 'no-store' })
      .then(async response => setAvailable(response.ok && (await response.json()).available === true))
      .catch(() => { if (!controller.signal.aborted) setAvailable(false); });
    return () => controller.abort();
  }, []);

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canEnroll || consent !== consentKey) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/alert-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.get('email'), slug: category === 'budget' ? budget?.workload.slug : data.get('slug'),
          category, consent: true,
          ...(category === 'price' ? { priceThresholdPercent: Number(data.get('priceThresholdPercent')) } : {}),
          ...(category === 'budget' ? { budgetInputs: budget?.inputs } : {}),
          ...(category === 'deprecation' ? { frequency: data.get('frequency') } : {}),
        }),
      });
      if (!response.ok) {
        setMessage('Could not submit your request. Check the details and try again.');
        return;
      }
      form.reset();
      setCategory('deprecation');
      setWorkloadId('');
      setConsent(null);
      setMessage('If the address is eligible, we will send a confirmation link. Check your inbox to finish subscribing.');
    } catch {
      setMessage('Could not submit your request. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="email-alerts" className="space-y-3">
    <h2 id="email-alerts" className="text-xl font-semibold">Email alerts</h2>
    {available === null && <p role="status">Checking email alert availability…</p>}
    {available === false && <p>Email alerts are currently unavailable.</p>}
    {available && <>
      <p className="max-w-2xl text-slate-600">
        Choose one alert type per email address. Use the link in any alert or confirmation email to manage it.
      </p>
      <form onSubmit={enroll} className="max-w-md space-y-3">
        <label className="grid gap-1 text-sm font-semibold">Alert type
          <select className={field} name="category" value={category}
            onChange={event => {
              setCategory(event.target.value as AlertCategory);
              setWorkloadId('');
              setConsent(null);
            }}>
            <option value="deprecation">Documented deprecations</option>
            <option value="price">Reviewed price changes</option>
            <option value="budget">Workload budget crossings</option>
            <option value="successor">Reviewed successor changes</option>
          </select>
        </label>
        {category === 'budget' ? (
          budgets.length > 0 ? <>
            <label className="grid gap-1 text-sm font-semibold">Saved workload
              <select className={field} value={workloadId} required
                onChange={event => { setWorkloadId(event.target.value); setConsent(null); }}>
                <option value="" disabled>Choose a workload</option>
                {budgets.map(({ workload }) => <option key={workload.id} value={workload.id}>
                  {workload.name} ({workload.slug})
                </option>)}
              </select>
            </label>
            <p className="text-sm text-slate-600">
              We store a snapshot of the selected model, per-request token counts, daily requests, retry rate, monthly
              budget and currency conversion. Your workload name stays in this browser. To update the snapshot,
              unsubscribe and sign up again.
            </p>
          </> : <p className="text-sm text-slate-600">
            Save a <Link href="/workloads" className="underline">workload</Link> with a monthly budget, a tracked model
            and standard rates. Workloads using cached input or batch pricing are ineligible.
          </p>
        ) : (
          options.length > 0 ? <label className="grid gap-1 text-sm font-semibold">Model
            <select className={field} name="slug" key={category === 'successor' ? 'successor' : 'active'} defaultValue="" onChange={() => setConsent(null)} required>
              <option value="" disabled>Choose a model</option>
              {options.map(({ slug }) => <option key={slug} value={slug}>{slug}</option>)}
            </select>
          </label> : <p className="text-sm text-slate-600">
            {category === 'successor' ? 'Follow a text model eligible for successor alerts on your ' : 'Follow a currently tracked model on your '}
            <Link href="/watchlist" className="underline">watchlist</Link> to subscribe.
          </p>
        )}
        <label className="grid gap-1 text-sm font-semibold">Email address
          <input className={field} name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        {category === 'price' ? <>
          <label className="grid gap-1 text-sm font-semibold">Minimum rate change (%)
            <input className={field} name="priceThresholdPercent" type="number" min="0" step="any"
              aria-describedby="price-email-threshold" onChange={() => setConsent(null)} required />
          </label>
          <p id="price-email-threshold" className="text-sm text-slate-600">
            Get an email when either the standard input or output rate rises or falls by at least this percentage.
            Enter 0 to include any reviewed change.
          </p>
        </> : category === 'deprecation' && <>
          <label className="grid gap-1 text-sm font-semibold">Email delivery
            <select className={field} name="frequency" defaultValue="as-published" onChange={() => setConsent(null)}>
              <option value="as-published">As published in the catalog</option>
              <option value="weekly">Weekly digest</option>
            </select>
          </label>
          <p className="text-sm text-slate-600">We send a weekly digest only if the previous week had a documented deprecation for your model.</p>
        </>}
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" name="consent" type="checkbox" checked={consent === consentKey} disabled={!canEnroll}
            onChange={event => setConsent(event.target.checked ? consentKey : null)} required />
          <span>{consents[category]} I can unsubscribe at any time.</span>
        </label>
        <p className="text-sm"><Link className="underline" href="/privacy-policy#email-alert-privacy">Email alert privacy</Link></p>
        <button disabled={busy || !canEnroll} className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60">
          Send confirmation email
        </button>
      </form>
      {message && <p role="status" className="text-sm">{message}</p>}
    </>}
  </section>;
}
