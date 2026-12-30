'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TimelineEvent } from '@/lib/updateTimeline';
import { formatCurrency } from '@/lib/pricingEngine';
import { formatWorkloadAmount, nonnegative, type SavedWorkload } from '@/lib/savedWorkloads';
import { alternativeAlerts, deprecationAlerts, priceAlerts, readAlertSettings, workspaceAlertsKey, type AlertSettings, type ObservedAlternativeChange, type ObservedPriceChange } from '@/lib/workspaceAlerts';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, WorkspaceConflict, type Watch } from '@/lib/workspaceStorage';
import { EmailAlerts } from './EmailAlerts';

const button = 'pb-btn-secondary pb-btn-sm';
const categories = {
  all: 'All alerts',
  deprecation: 'Deprecations',
  successor: 'Successor changes',
  price: 'Price changes',
  budget: 'Budget crossings',
} as const;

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
  const [category, setCategory] = useState<keyof typeof categories>('all');
  const settingsHeading = useRef<HTMLHeadingElement>(null);
  const inboxHeading = useRef<HTMLHeadingElement>(null);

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
    if (!settings || saving) return false;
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
      return true;
    } catch (error) {
      setError(error instanceof WorkspaceConflict
        ? 'Alert settings changed in another tab. Review the current settings and try again.'
        : 'Browser storage could not save that change. Try again.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: AlertSettings['status']) {
    if (await update(current => ({ ...current, status }), 'In-app preferences updated.')) {
      settingsHeading.current?.focus();
    }
  }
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
      ...alert, category: 'deprecation' as const, budget: false, sourceLabel: 'View catalog revision', extra: null,
    })),
    ...alternatives.map(change => ({
      id: change.id,
      category: 'successor' as const,
      budget: false,
      date: change.date,
      dateLabel: 'Catalog revision',
      title: `${change.modelName} · Listed successor changed`,
      modelHref: '/models/' + change.slug,
      detail: `Both models have verified ${change.host} listings. The successor preserves the catalog's listed capabilities and has a context window of ${change.context.toLocaleString('en-US')} tokens.`,
      sourceUrl: change.sourceUrl,
      sourceLabel: 'View catalog revision',
      extra: <p className="text-sm">
        <Link prefetch={false} href={'/models/' + change.successorSlug} className="ws-link">{change.successorName}</Link>
        {change.maxOutput === null
          ? ' · Output limit is unverified. Check the endpoint before switching.'
          : ` · Listed output limit ${change.maxOutput.toLocaleString('en-US')} tokens. Check your request requirements before switching.`}
      </p>,
    })),
    ...prices.map(({ change, impacts }) => ({
      id: change.id,
      category: 'price' as const,
      budget: impacts.some(({ estimate }) => Boolean(estimate?.crossing)),
      date: change.after.date,
      dateLabel: 'Quote observed',
      title: `${change.modelName} · ${change.host} price change`,
      modelHref: '/models/' + change.slug,
      detail: `Input ${formatCurrency(change.before.inputPer1M)} → ${formatCurrency(change.after.inputPer1M)}. Output ${formatCurrency(change.before.outputPer1M)} → ${formatCurrency(change.after.outputPer1M)}. USD per 1M tokens.`,
      sourceUrl: change.after.sourceUrl,
      sourceLabel: 'View later quote source',
      extra: <>
        <p className="text-sm"><a className="ws-link" href={change.before.sourceUrl}>View earlier quote source</a>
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

  const visible = alerts.filter(alert => category === 'all' || category === alert.category || (category === 'budget' && alert.budget));
  const status = settings?.status === 'active' ? 'On' : settings?.status === 'paused' ? 'Paused' : 'Off';

  return <div className="space-y-5">
    <section aria-labelledby="in-app-alerts" className="pb-card ws-panel space-y-4">
      <div className="ws-panel-head">
        <div className="max-w-2xl space-y-1">
          <h2 id="in-app-alerts" ref={settingsHeading} tabIndex={-1} className="pb-h3">In-app alerts</h2>
          <p className="ws-muted">See 30 days of documented changes related to your watchlist or saved workloads. These preferences apply to the inbox on this browser.</p>
        </div>
        <span className={settings?.status === 'active' ? 'pb-badge-verified' : 'pb-badge-neutral'} role="status">
          {!loaded ? 'Loading preferences…' : settings ? `In-app alerts ${status}` : 'Preferences unavailable'}
        </span>
      </div>
      {loaded && !settings && <p role="alert" className="ws-callout text-sm">Unable to read alert settings from browser storage.</p>}
      {error && <p role="alert" className="ws-callout text-sm">{error}</p>}
      {feedback && <p role="status" className="ws-muted">{feedback}</p>}
      {settings && <>
        <div className="flex flex-wrap gap-2">
          {settings.status === 'off' && <button type="button" className="pb-btn-primary pb-btn-sm" disabled={saving} onClick={() => changeStatus('active')}>
            Turn on alerts
          </button>}
          {settings.status === 'active' && <button type="button" className={button} disabled={saving} onClick={() => changeStatus('paused')}>
            Pause alerts
          </button>}
          {settings.status === 'paused' && <button type="button" className="pb-btn-primary pb-btn-sm" disabled={saving} onClick={() => changeStatus('active')}>
            Resume alerts
          </button>}
          {settings.status !== 'off' && <button type="button" className={button} disabled={saving} onClick={() => changeStatus('off')}>
            Unsubscribe
          </button>}
        </div>
        {settings.status !== 'off' && <form onSubmit={saveThreshold} className="ws-estimate space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="ws-control">Minimum price change (%)
              <input key={settings.priceThresholdPercent} className="pb-input w-full sm:w-44"
                name="priceThreshold" type="number" min="0" step="any" required
                aria-describedby="price-threshold-help" defaultValue={settings.priceThresholdPercent} />
            </label>
            <button className={button} disabled={saving}>Save threshold</button>
          </div>
          <p id="price-threshold-help" className="ws-muted">
            Applies to either input or output rates. A free rate becoming paid or a standard-rate estimate crossing a saved budget can also trigger an alert.
          </p>
        </form>}
      </>}
    </section>
    {loaded && <>
      <section aria-labelledby="alert-inbox" className="pb-card ws-panel space-y-4">
        <div className="ws-panel-head">
          <div className="space-y-1">
            <h2 id="alert-inbox" className="pb-h3" ref={inboxHeading} tabIndex={-1}>Alert inbox</h2>
            <p className="ws-muted">Recent changes with a catalog revision or rate source.</p>
          </div>
          {settings?.status === 'active' && alerts.length > 0 && <label className="ws-control"><span id="workspacealerts-alert-type">Alert type</span>
            <select aria-labelledby="workspacealerts-alert-type" className="pb-select" value={category} onChange={event => setCategory(event.target.value as keyof typeof categories)}>
              {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>}
        </div>
        {settings?.status !== 'active' && <p className="ws-empty ws-muted">{settings?.status === 'paused'
          ? 'The inbox is paused. Resume alerts to see recent changes.'
          : settings ? 'Turn on in-app alerts to see recent changes here.' : 'The inbox is unavailable until alert preferences can be read.'}</p>}
        {settings?.status === 'active' && <>
          {!watches && <p role="alert" className="ws-callout text-sm">Unable to read your watchlist.</p>}
          {!workloads && <p role="alert" className="ws-callout text-sm">Unable to read saved workloads.</p>}
          {watches?.length === 0 && workloads?.length === 0 &&
            <p className="ws-empty ws-muted">Follow a model on your <Link prefetch={false} href="/watchlist" className="ws-link">watchlist</Link> or <Link prefetch={false} href="/workloads" className="ws-link">save a workload</Link> to receive alerts here.</p>}
          {Boolean(watches?.length || workloads?.length) && alerts.length === 0 && <p className="ws-empty ws-muted">No recent alerts match your workspace.</p>}
          {alerts.length > 0 && <p className="ws-muted" role="status">{visible.length ? `${visible.length} of ${alerts.length} alerts` : 'No recent alerts match this type.'}</p>}
          {visible.length > 0 && <ul className="ws-divider">
            {visible.map(alert => <li key={alert.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={
                    alert.budget || alert.category === 'deprecation'
                      ? 'pb-badge-danger'
                      : alert.category === 'price'
                        ? 'pb-badge-estimated'
                        : 'pb-badge-accent'
                  }>{alert.budget ? 'Budget crossing' : categories[alert.category]}</span>
                  <p className="ws-muted">{alert.dateLabel} · <time dateTime={alert.date}>{alert.date}</time></p>
                </div>
                <h3 className="break-words font-semibold">{alert.modelHref
                  ? <Link prefetch={false} href={alert.modelHref} className="ws-link">{alert.title}</Link>
                  : alert.title}</h3>
                <p className="text-sm">{alert.detail}</p>
                {alert.sourceUrl && <a href={alert.sourceUrl} aria-label={`${alert.sourceLabel} for ${alert.title}`} className="ws-link text-sm">{alert.sourceLabel}</a>}
                {alert.extra}
              </div>
              <button type="button" className={button} disabled={saving} aria-label={`Dismiss ${alert.title}`} onClick={async () => {
                if (await update(current => ({ ...current, dismissed: [...new Set([...current.dismissed, alert.id])] }), 'Alert dismissed.')) {
                  inboxHeading.current?.focus();
                }
              }}>Dismiss</button>
            </li>)}
          </ul>}
        </>}
      </section>
      <EmailAlerts watches={watches} workloads={workloads} eligibleSlugs={emailSlugs} successorAlertSlugs={successorAlertSlugs} />
    </>}
  </div>;
}
