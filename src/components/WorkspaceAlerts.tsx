'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { TimelineEvent } from '@/lib/updateTimeline';
import { deprecationAlerts, readAlertSettings, workspaceAlertsKey, type AlertSettings } from '@/lib/workspaceAlerts';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, WorkspaceConflict, type Watch } from '@/lib/workspaceStorage';
import { WorkspaceNav } from './WorkspaceNav';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60';

export function WorkspaceAlerts({ events, deprecatedSlugs }: {
  events: TimelineEvent[];
  deprecatedSlugs: string[];
}) {
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
    setLoaded(true);
  }, [workspaceAlertsKey]), []);

  async function update(change: (current: AlertSettings) => AlertSettings) {
    if (!settings || saving) return;
    setSaving(true);
    setError('');
    try {
      await saveWorkspace(storage => {
        const current = readAlertSettings(storage);
        if (current.status !== settings.status) throw new WorkspaceConflict();
        storage.setItem(workspaceAlertsKey, JSON.stringify(change(current)));
      });
    } catch (error) {
      setError(error instanceof WorkspaceConflict
        ? 'Alert settings changed in another tab. Review the current settings and try again.'
        : 'Browser storage could not save that change. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const changeStatus = (status: AlertSettings['status']) => update(current => ({ ...current, status }));
  const alerts = settings && watches ? deprecationAlerts(
    events, new Set(watches.map(watch => watch.slug)), new Set(deprecatedSlugs), settings, new Date(),
  ) : [];

  return <div className="space-y-7">
    <WorkspaceNav current="alerts" />
    <section aria-labelledby="in-app-alerts" className="space-y-3">
      <h2 id="in-app-alerts" className="text-xl font-semibold">In-app alerts</h2>
      <p className="max-w-2xl text-slate-600">Get alerts here for documented catalog deprecations affecting your watched models in the last 30 days. Your preferences stay in this browser.</p>
      {!loaded && <p role="status">Loading alert settings…</p>}
      {loaded && !settings && <p role="alert" className="text-rose-700">Unable to read alert settings from browser storage.</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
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
      </>}
    </section>
    {settings?.status === 'active' && <section aria-labelledby="alert-inbox" className="space-y-3">
      <h2 id="alert-inbox" className="text-xl font-semibold">Alert inbox</h2>
      {!watches && <p role="alert" className="text-rose-700">Unable to read your watchlist.</p>}
      {watches?.length === 0 && <p>Follow a model on your <Link href="/watchlist" className="underline">watchlist</Link> to receive alerts here.</p>}
      {Boolean(watches?.length) && alerts.length === 0 && <p>No recent deprecation alerts for your watched models.</p>}
      {alerts.length > 0 && <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {alerts.map(alert => <li key={alert.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm text-slate-600">Catalog revision · <time dateTime={alert.date}>{alert.date}</time></p>
            <h3 className="break-words font-semibold">{alert.modelHref
              ? <Link href={alert.modelHref} className="underline">{alert.title}</Link>
              : alert.title}</h3>
            <p className="text-sm">{alert.detail}</p>
            <a href={alert.sourceUrl} aria-label={`Source for ${alert.title}`} className="text-sm underline">View catalog revision</a>
          </div>
          <button className={button} disabled={saving} aria-label={`Dismiss ${alert.title}`}
            onClick={() => update(current => ({ ...current, dismissed: [...new Set([...current.dismissed, alert.id])] }))}>
            Dismiss
          </button>
        </li>)}
      </ul>}
    </section>}
  </div>;
}
