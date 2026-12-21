'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import type { TimelineEvent } from '@/lib/updateTimeline';
import { formatCurrency } from '@/lib/pricingEngine';
import { formatWorkloadAmount, nonnegative, type SavedWorkload } from '@/lib/savedWorkloads';
import { alternativeAlerts, deprecationAlerts, priceAlerts, readAlertSettings, workspaceAlertsKey, type AlertSettings, type ObservedAlternativeChange, type ObservedPriceChange } from '@/lib/workspaceAlerts';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, WorkspaceConflict, type Watch } from '@/lib/workspaceStorage';
import { WorkspaceNav } from './WorkspaceNav';
import { EmailAlerts } from './EmailAlerts';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60';

export function WorkspaceAlerts({ events, deprecatedSlugs, priceChanges, alternativeChanges, emailSlugs, successorAlertSlugs }: {
  events: TimelineEvent[];
  deprecatedSlugs: string[];
  emailSlugs: string[];
  successorAlertSlugs: string[];
  priceChanges: ObservedPriceChange[];
  alternativeChanges: ObservedAlternativeChange[];
}) {
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [workloads, setWorkloads] = useState<SavedWorkload[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => subscribeToWorkspace(() => {
    try {
      setSettings(readAlertSettings(window.localStorage));
    } catch {
      setSettings(null);
    }
    try {
      setWatches(readWorkspace(window.localStorage, 'watches'));
    } catch {
      setWatches(null);
    }
    try {
      setWorkloads(readWorkspace(window.localStorage, 'workloads'));
    } catch {
      setWorkloads(null);
    }
    setLoaded(true);
  }, [workspaceAlertsKey]), []);

  async function update(change: (current: AlertSettings) => AlertSettings, success = '') {
    if (!settings || saving) return;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      await saveWorkspace(storage => {
        const current = readAlertSettings(storage);
        if (current.status !== settings.status) throw new WorkspaceConflict();
        storage.setItem(workspaceAlertsKey, JSON.stringify(change(current)));
      });
      setFeedback(success);
    } catch (error) {
      setError(error instanceof WorkspaceConflict
        ? 'Alert settings changed in another tab. Review the current settings and try again.'
        : 'Browser storage could not save that change. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const changeStatus = (status: AlertSettings['status']) => update(current => ({ ...current, status }));
  function saveThreshold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get('priceThreshold');
    const value = typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
    if (!nonnegative(value)) return;
    void update(current => {
      if (current.priceThresholdPercent !== settings?.priceThresholdPercent) throw new WorkspaceConflict();
      return { ...current, priceThresholdPercent: value };
    }, 'Price threshold saved.');
  }

  const now = new Date();
  const watchedSlugs = new Set(watches?.map(watch => watch.slug));
  const deprecations = settings ? deprecationAlerts(
    events, watchedSlugs, new Set(deprecatedSlugs), settings, now,
  ) : [];
  const prices = settings ? priceAlerts(priceChanges, watchedSlugs, workloads ?? [], settings, now) : [];
  const alternatives = settings ? alternativeAlerts(alternativeChanges, watchedSlugs, workloads ?? [], settings, now) : [];
  const alerts = [
    ...deprecations.map(alert => ({
      ...alert, sourceLabel: 'View catalog revision', extra: null,
    })),
    ...alternatives.map(change => ({
      id: change.id,
      date: change.date,
      dateLabel: 'Catalog revision',
      title: `${change.modelName} · Listed successor changed`,
      modelHref: '/models/' + change.slug,
      detail: `Both models have verified ${change.host} listings. The successor preserves the catalog's listed capabilities and has a context window of ${change.context.toLocaleString('en-US')} tokens.`,
      sourceUrl: change.sourceUrl,
      sourceLabel: 'View catalog revision',
      extra: <p className="text-sm">
        <Link href={'/models/' + change.successorSlug} className="underline">{change.successorName}</Link>
        {change.maxOutput === null
          ? ' · Output limit is unverified. Check the endpoint before switching.'
          : ` · Listed output limit ${change.maxOutput.toLocaleString('en-US')} tokens. Check your request requirements before switching.`}
      </p>,
    })),
    ...prices.map(({ change, impacts }) => ({
      id: change.id,
      date: change.after.date,
      dateLabel: 'Quote observed',
      title: `${change.modelName} · ${change.host} price change`,
      modelHref: '/models/' + change.slug,
      detail: `Input ${formatCurrency(change.before.inputPer1M)} → ${formatCurrency(change.after.inputPer1M)}. Output ${formatCurrency(change.before.outputPer1M)} → ${formatCurrency(change.after.outputPer1M)}. USD per 1M tokens.`,
      sourceUrl: change.after.sourceUrl,
      sourceLabel: 'View later quote source',
      extra: <>
        <p className="text-sm"><a className="underline" href={change.before.sourceUrl}>View earlier quote source</a>
          {' · '}<time dateTime={change.before.date}>{change.before.date}</time></p>
        {impacts.length > 0 && <ul className="space-y-2 pt-2 text-sm">
          {impacts.map(({ workload, estimate }) => <li key={workload.id} className="break-words">
            <strong>{workload.name}</strong>
            {estimate ? <>
              {' · 30-day estimate '}
              {formatWorkloadAmount(estimate.before, workload)} → {formatWorkloadAmount(estimate.after, workload)} {workload.currency}
              {estimate.before !== estimate.after && <>
                {' · '}{formatWorkloadAmount(Math.abs(estimate.after - estimate.before), workload)}
                {estimate.after > estimate.before ? ' more' : ' less'} per month
              </>}
              {estimate.crossing && workload.monthlyBudget !== null && <p className="font-semibold">
                {estimate.crossing === 'above' ? 'Estimate crosses above' : 'Estimate returns within'} the monthly budget of{' '}
                {formatWorkloadAmount(workload.monthlyBudget / workload.unitsPerUsd, workload)} {workload.currency}.
              </p>}
            </> : ' · Estimate unavailable for this workload at the documented standard rates.'}
          </li>)}
        </ul>}
      </>,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  return <div className="space-y-7">
    <WorkspaceNav current="alerts" />
    <section aria-labelledby="in-app-alerts" className="space-y-3">
      <h2 id="in-app-alerts" className="text-xl font-semibold">In-app alerts</h2>
      <p className="max-w-2xl text-slate-600">See 30 days of documented deprecations, successor changes, price changes and budget crossings relevant to your watchlist or saved workloads. Preferences stay in this browser.</p>
      {!loaded && <p role="status">Loading alert settings…</p>}
      {loaded && !settings && <p role="alert" className="text-rose-700">Unable to read alert settings from browser storage.</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
      {settings && <>
        <p role="status" className="text-sm">Status {settings.status === 'off' ? 'Off' : settings.status === 'active' ? 'On' : 'Paused'}</p>
        <div className="flex flex-wrap gap-3">
          {settings.status === 'off' && <button className={button} disabled={saving} onClick={() => changeStatus('active')}>
            Turn on alerts
          </button>}
          {settings.status === 'active' && <button className={button} disabled={saving} onClick={() => changeStatus('paused')}>
            Pause alerts
          </button>}
          {settings.status === 'paused' && <button className={button} disabled={saving} onClick={() => changeStatus('active')}>
            Resume alerts
          </button>}
          {settings.status !== 'off' && <button className={button} disabled={saving} onClick={() => changeStatus('off')}>
            Unsubscribe
          </button>}
        </div>
        {settings.status !== 'off' && <form onSubmit={saveThreshold} className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold">Minimum price change (%)
              <input key={settings.priceThresholdPercent} className="min-h-11 w-40 rounded-lg border border-slate-300 px-3 font-normal"
                name="priceThreshold" type="number" min="0" step="any" required
                aria-describedby="price-threshold-help" defaultValue={settings.priceThresholdPercent} />
            </label>
            <button className={button} disabled={saving}>Save threshold</button>
          </div>
          <p id="price-threshold-help" className="max-w-2xl text-sm text-slate-600">
            Applies to either input or output rates. A free rate becoming paid or a standard-rate estimate crossing a saved budget can also trigger an alert.
          </p>
        </form>}
      </>}
    </section>
    {settings?.status === 'active' && <section aria-labelledby="alert-inbox" className="space-y-3">
      <h2 id="alert-inbox" className="text-xl font-semibold">Alert inbox</h2>
      {!watches && <p role="alert" className="text-rose-700">Unable to read your watchlist.</p>}
      {!workloads && <p role="alert" className="text-rose-700">Unable to read saved workloads.</p>}
      {watches?.length === 0 && workloads?.length === 0 &&
        <p>Follow a model on your <Link href="/watchlist" className="underline">watchlist</Link> or <Link href="/workloads" className="underline">save a workload</Link> to receive alerts here.</p>}
      {Boolean(watches?.length || workloads?.length) && alerts.length === 0 && <p>No recent alerts match your workspace.</p>}
      {alerts.length > 0 && <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {alerts.map(alert => <li key={alert.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm text-slate-600">{alert.dateLabel} · <time dateTime={alert.date}>{alert.date}</time></p>
            <h3 className="break-words font-semibold">{alert.modelHref
              ? <Link href={alert.modelHref} className="underline">{alert.title}</Link>
              : alert.title}</h3>
            <p className="text-sm">{alert.detail}</p>
            <a href={alert.sourceUrl} aria-label={`${alert.sourceLabel} for ${alert.title}`} className="text-sm underline">{alert.sourceLabel}</a>
            {alert.extra}
          </div>
          <button className={button} disabled={saving} aria-label={`Dismiss ${alert.title}`}
            onClick={() => update(current => ({ ...current, dismissed: [...new Set([...current.dismissed, alert.id])] }))}>
            Dismiss
          </button>
        </li>)}
      </ul>}
    </section>}
    <EmailAlerts watches={watches} workloads={workloads} eligibleSlugs={emailSlugs} successorAlertSlugs={successorAlertSlugs} />
  </div>;
}
