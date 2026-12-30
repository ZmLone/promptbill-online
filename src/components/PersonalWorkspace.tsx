'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '@/lib/toolModelData';
import { formatCurrency } from '@/lib/pricingEngine';
import type { SavedWorkload } from '@/lib/savedWorkloads';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, updateWorkspace, WorkspaceConflict, type Watch } from '@/lib/workspaceStorage';
import { DashboardSummary } from './DashboardSummary';
import { WorkspaceBackup } from './WorkspaceBackup';
import { WorkspaceNav } from './WorkspaceNav';
import type { TimelineEvent } from '@/lib/updateTimeline';
import type { ObservedAlternativeChange } from '@/lib/workspaceAlerts';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold';

export function PersonalWorkspace({ models, releases, alternativeChanges }: {
  models: ToolModelData[];
  releases?: TimelineEvent[];
  alternativeChanges?: ObservedAlternativeChange[];
}) {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [workloads, setWorkloads] = useState<SavedWorkload[] | null>(null);

  useEffect(() => subscribeToWorkspace(() => {
    try {
      setWatches(readWorkspace(localStorage, 'watches'));
      setReady(true);
      setError('');
    } catch {
      setWatches([]);
      setReady(false);
      setError('Unable to read the watchlist. Saved data has been preserved.');
    }

    try {
      setWorkloads(readWorkspace(localStorage, 'workloads'));
    } catch {
      setWorkloads(null);
    }
  }), []);

  async function save(change: (current: Watch[]) => Watch[]) {
    try {
      await saveWorkspace(storage => updateWorkspace(storage, 'watches', change));
      return true;
    } catch (error) {
      setError(error instanceof WorkspaceConflict
        ? 'This model changed in another tab. Review the latest snapshot and try again.'
        : 'Browser storage is unavailable or full. Changes have not been saved.');
      return false;
    }
  }

  function changeWatch(saved: Watch, replacement?: Watch) {
    return save(current => {
      const latest = current.find(watch => watch.slug === saved.slug);
      if (JSON.stringify(latest) !== JSON.stringify(saved)) throw new WorkspaceConflict();
      return replacement
        ? current.map(watch => watch.slug === saved.slug ? replacement : watch)
        : current.filter(watch => watch.slug !== saved.slug);
    });
  }

  const watched = watches.map(saved => {
    const current = models.find(model => model.slug === saved.slug);
    const changed = !current || current.inputPer1M !== saved.input || current.outputPer1M !== saved.output;
    return { saved, current, changed };
  });
  const changes = watched.filter(item => item.changed);
  const search = query.trim().toLowerCase();
  const matches = search ? models.filter(model =>
    model.slug && (model.name + ' ' + model.provider).toLowerCase().includes(search)
    && !watches.some(watch => watch.slug === model.slug)
  ).slice(0, 8) : [];

  return <div className="space-y-7">
    <WorkspaceNav current="dashboard" />
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {!ready && !error && <p>Loading your workspace…</p>}
    {ready && <>
      {workloads === null && <p role="alert" className="text-rose-700">Unable to count saved workloads. Saved data has been preserved.</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Link className="pb-panel p-3 hover:underline sm:p-4" href="/workloads"><strong className="pb-mono block text-2xl">{workloads === null ? 'N/A' : workloads.length}</strong><span className="text-sm">Saved workloads</span></Link>
        <Link className="pb-panel p-3 hover:underline sm:p-4" href="/watchlist"><strong className="pb-mono block text-2xl">{watches.length}</strong><span className="text-sm">Watched models</span></Link>
        <Link className="pb-panel p-3 hover:underline sm:p-4" href="/updates#saved-snapshot"><strong className="pb-mono block text-2xl">{changes.length}</strong><span className="text-sm">Watchlist changes</span></Link>
      </div>
      <DashboardSummary
        models={models}
        watches={watches}
        workloads={workloads}
        releases={releases ?? []}
        alternativeChanges={alternativeChanges ?? []}
      />
    </>}
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Follow a model</h2>
      <label className="block">
        <span className="sr-only">Search models to follow</span>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search a model or provider"
          className="min-h-11 w-full rounded-lg border border-slate-300 px-3"/>
      </label>
      {search && <ul className="divide-y divide-slate-200">
        {matches.map(model => <li key={model.slug} className="flex items-center justify-between gap-3 py-3">
          <span className="min-w-0 break-words">{model.name}</span>
          <button type="button" disabled={!ready} aria-label={`Follow ${model.name}`} className={`${button} min-w-[5.5rem] shrink-0 justify-center whitespace-nowrap`} onClick={async () => {
            if (!model.slug) return;
            const watch = { slug: model.slug, input: model.inputPer1M, output: model.outputPer1M, seen: new Date().toISOString() };
            if (await save(current => current.some(item => item.slug === watch.slug) ? current : [...current, watch])) setQuery('');
          }}>Follow</button>
        </li>)}
      </ul>}
    </section>
    <section className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold">Watched models</h2>
      {ready && watched.length === 0 && <p className="text-slate-600">Follow your first model using search above.</p>}
      {watched.map(({ saved, current, changed }) => <article key={saved.slug} className="flex flex-wrap justify-between gap-4 border-b border-slate-200 py-4">
        <div className="min-w-0">
          <h3 className="break-words font-semibold">{current ? <Link href={'/models/' + saved.slug}>{current.name}</Link> : saved.slug}</h3>
          <p className="text-sm text-slate-600">Snapshot saved {saved.seen.slice(0, 10)} · USD per 1M tokens</p>
          <p className="text-sm">Input {formatCurrency(saved.input)} → {formatCurrency(current?.inputPer1M)} · Output {formatCurrency(saved.output)} → {formatCurrency(current?.outputPer1M)}</p>
          {!current && <p className="text-sm text-amber-800">This model is unavailable for tracking in the catalog.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {current && changed && <button className={button} onClick={() => changeWatch(saved, {
            ...saved, input: current.inputPer1M, output: current.outputPer1M, seen: new Date().toISOString(),
          })}>Mark reviewed</button>}
          <button className={button} onClick={() => changeWatch(saved)}>Unfollow {current?.name ?? saved.slug}</button>
        </div>
      </article>)}
    </section>
    <WorkspaceBackup />
    <p className="text-xs text-slate-500">Model-level catalog rates are estimates. Confirm serving provider, eligibility and effective price dates before switching.</p>
  </div>;
}
