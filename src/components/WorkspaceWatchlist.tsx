'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { WorkspaceWatchModel } from '@/lib/toolModelData';
import { formatTokenPrice } from '@/lib/formatPrice';
import { readWorkspace, saveWorkspace, subscribeToWorkspace, updateWorkspace, WorkspaceConflict, type Watch } from '@/lib/workspaceStorage';
import { UpdatesTimeline } from './UpdatesTimeline';
import type { TimelineEvent } from '@/lib/updateTimeline';

const button = 'pb-btn-secondary pb-btn-sm';

function watchRate(value: number | null | undefined) {
  if (value == null) return 'Unavailable';
  return value > 0 && value < 0.00005 ? 'Less than $0.0001' : formatTokenPrice(value);
}

export function WorkspaceWatchlist(props:
  | { view: 'watchlist'; models: WorkspaceWatchModel[] }
  | { view: 'updates'; models: WorkspaceWatchModel[]; events: TimelineEvent[] }
) {
  const { models, view } = props;
  const [watches, setWatches] = useState<Watch[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [savedQuery, setSavedQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('saved');
  const [message, setMessage] = useState('');
  const finder = useRef<HTMLInputElement>(null);
  const savedHeading = useRef<HTMLHeadingElement>(null);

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

  }), []);

  async function save(change: (current: Watch[]) => Watch[], success: string) {
    setMessage('');
    try {
      await saveWorkspace(storage => updateWorkspace(storage, 'watches', change));
      setMessage(success);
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
    }, replacement ? 'Snapshot updated.' : 'Model removed from your watchlist.');
  }

  const modelsBySlug = new Map<string, WorkspaceWatchModel>(models.map(model => [model.slug, model]));
  const watched = watches.map(saved => {
    const current = modelsBySlug.get(saved.slug);
    const changed = !current || current.inputPer1M !== saved.input || current.outputPer1M !== saved.output;
    return { saved, current, changed };
  });
  const changes = watched.filter(item => item.changed);
  const savedSearch = savedQuery.trim().toLowerCase();
  const visible = view === 'updates' ? changes : watched.filter(({ saved, current, changed }) => {
    const matchesText = `${current?.name ?? ''} ${current?.provider ?? ''} ${saved.slug}`.toLowerCase().includes(savedSearch);
    const lifecycle = current?.lifecycle;
    return matchesText && (
      filter === 'all' || (filter === 'changed' && changed) ||
      (filter === 'unavailable' && !current) || (filter === 'inactive' && Boolean(lifecycle && lifecycle !== 'active' && lifecycle !== 'preview'))
    );
  });
  if (sort === 'name') visible.sort((a, b) => (a.current?.name ?? a.saved.slug).localeCompare(b.current?.name ?? b.saved.slug));
  if (sort === 'reviewed') visible.sort((a, b) => Date.parse(b.saved.seen) - Date.parse(a.saved.seen));
  const search = query.trim().toLowerCase();
  const matches = search ? models.filter(model =>
    model.slug && (model.name + ' ' + model.provider).toLowerCase().includes(search)
    && !watches.some(watch => watch.slug === model.slug)
  ).slice(0, 8) : [];

  return <div className="space-y-5">
    {props.view === 'updates' && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="ws-muted">Catalog events include publication and observation dates where recorded.</p>
        <Link href="#saved-snapshot" prefetch={false} className="pb-btn-secondary pb-btn-sm">Review saved snapshots</Link>
      </div>
      <UpdatesTimeline events={props.events} watchedSlugs={ready ? new Set(watches.map(watch => watch.slug)) : null} />
    </>}
    {view !== 'updates' && error && <p role="alert" className="ws-callout text-sm">{error}</p>}
    {view !== 'updates' && <p role="status" className="sr-only">{message}</p>}
    {view !== 'updates' && <section aria-labelledby="follow-model" className="pb-card ws-panel space-y-3">
      <div>
        <h2 id="follow-model" className="pb-h3">Follow a model</h2>
        <p className="ws-muted mt-1">Search by model or provider to save its current catalog rates on this browser.</p>
      </div>
      <label className="ws-control max-w-xl">Search models to follow
        <input ref={finder} className="pb-input w-full" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search a model or provider" />
      </label>
      {search && <p className="ws-muted" role="status">{matches.length ? `Showing ${matches.length} available to follow` : 'No models available to follow match this search.'}</p>}
      {search && matches.length > 0 && <ul className="ws-divider max-w-2xl">
        {matches.map(model => <li key={model.slug} className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="break-words font-medium">{model.name}</p>
            <p className="ws-muted">{model.provider}</p>
          </div>
          <button type="button" disabled={!ready} aria-label={`Follow ${model.name}`} className={`${button} min-w-[5.5rem] shrink-0 justify-center whitespace-nowrap`} onClick={async () => {
            if (!model.slug) return;
            const watch = { slug: model.slug, input: model.inputPer1M, output: model.outputPer1M, seen: new Date().toISOString() };
            if (await save(current => current.some(item => item.slug === watch.slug) ? current : [...current, watch], `Following ${model.name}.`)) {
              setQuery('');
              finder.current?.focus();
            }
          }}>Follow</button>
        </li>)}
      </ul>}
    </section>}
    <section id={view === 'updates' ? 'saved-snapshot' : undefined} aria-labelledby="watched-models" className="pb-card ws-panel scroll-mt-24 space-y-4">
      <div>
        <h2 id="watched-models" ref={savedHeading} tabIndex={-1} className="pb-h3">{view === 'updates' ? 'Changes since your saved snapshot' : 'Watched models'}</h2>
        <p className="ws-muted mt-1">{view === 'updates'
          ? 'Review changes against snapshots saved in this browser.'
          : 'Compare saved and current catalog rates in USD per 1M tokens. Catalog corrections can also change a listed rate.'}</p>
      </div>
      {!ready && !error && <p role="status" className="ws-empty ws-muted">Loading your workspace…</p>}
      {view === 'updates' && <>
        {error && <p role="alert" className="ws-callout text-sm">{error}</p>}
        <p role="status" className="sr-only">{message}</p>
      </>}
      {view === 'watchlist' && watched.length > 0 && <div className="grid gap-3 sm:grid-cols-3">
        <label className="ws-control">Search watched models
          <input type="search" className="pb-input w-full" value={savedQuery} onChange={event => setSavedQuery(event.target.value)} placeholder="Model or provider" />
        </label>
        <label className="ws-control"><span id="workspacewatchlist-filter-watchlist">Filter watchlist</span>
          <select aria-labelledby="workspacewatchlist-filter-watchlist" className="pb-select w-full" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All watched models</option>
            <option value="changed">Changed rates or availability</option>
            <option value="inactive">Inactive catalog models</option>
            <option value="unavailable">Unavailable for tracking</option>
          </select>
        </label>
        <label className="ws-control"><span id="workspacewatchlist-sort-watchlist">Sort watchlist</span>
          <select aria-labelledby="workspacewatchlist-sort-watchlist" className="pb-select w-full" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="saved">Saved order</option>
            <option value="name">Model name</option>
            <option value="reviewed">Latest snapshot</option>
          </select>
        </label>
      </div>}
      {ready && visible.length === 0 && <div className="ws-empty" role="status">
        <p className="font-semibold">{view === 'updates'
          ? (watches.length ? 'No changes detected' : 'No snapshots to review')
          : (watches.length ? 'No watched models match these filters' : 'Your watchlist is empty')}</p>
        <p className="ws-muted mt-1">{view === 'updates'
          ? (watches.length ? 'The current catalog matches your saved snapshots.' : <>Follow models on your <Link className="ws-link" href="/watchlist" prefetch={false}>watchlist</Link> to start tracking.</>)
          : (watches.length ? 'Change your search or filter to see more models.' : 'Follow your first model using the search above.')}</p>
      </div>}
      {view === 'watchlist' && visible.length > 0 && <p className="ws-muted" role="status">Showing {visible.length} of {watches.length} watched models</p>}
      {visible.length > 0 && <ul className="ws-divider">
        {visible.map(({ saved, current, changed }) => {
          const lifecycle = current?.lifecycle;
          const label = current?.name ?? saved.slug;
          return <li key={saved.slug} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] xl:items-center">
            <div className="min-w-0 space-y-2 lg:col-start-1 lg:row-start-1">
              <h3 className="break-words font-semibold">{current ? <Link className="ws-link" prefetch={false} href={'/models/' + saved.slug}>{label}</Link> : label}</h3>
              <p className="ws-muted">{current?.provider && `${current.provider} · `}Snapshot saved <time dateTime={saved.seen}>{saved.seen.slice(0, 10)}</time></p>
              <div className="flex flex-wrap gap-2">
                <span className={changed ? 'pb-badge-estimated' : 'pb-badge-neutral'}>{!current ? 'Unavailable for tracking' : changed ? 'Rates changed' : 'Rates unchanged'}</span>
                {lifecycle && lifecycle !== 'active' && <span className="pb-badge-neutral capitalize">{lifecycle}</span>}
              </div>
            </div>
            <div className="ws-scroll lg:col-start-2 lg:row-start-1 lg:row-span-2 xl:row-span-1" role="region" aria-label={`Rate comparison for ${label}`} tabIndex={0}>
              <table className="pb-table">
                <caption className="sr-only">USD per million tokens</caption>
                <thead><tr><th scope="col">Rate</th><th scope="col">Saved</th><th scope="col">Current</th></tr></thead>
                <tbody>
                  <tr><th scope="row">Input</th><td className="pb-mono">{watchRate(saved.input)}</td><td className="pb-mono">{watchRate(current?.inputPer1M)}</td></tr>
                  <tr><th scope="row">Output</th><td className="pb-mono">{watchRate(saved.output)}</td><td className="pb-mono">{watchRate(current?.outputPer1M)}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:col-start-1 lg:row-start-2 lg:self-end xl:col-start-3 xl:row-start-1 xl:self-center xl:flex-nowrap xl:justify-end">
              {current && changed && <button type="button" className={`${button} whitespace-nowrap`} onClick={async () => {
                const savedSnapshot = await changeWatch(saved, {
                  ...saved, input: current.inputPer1M, output: current.outputPer1M, seen: new Date().toISOString(),
                });
                if (savedSnapshot) savedHeading.current?.focus();
              }}>Mark reviewed</button>}
              <button type="button" className={`${button} whitespace-nowrap`} aria-label={`Unfollow ${label}`} onClick={async () => {
                if (await changeWatch(saved)) savedHeading.current?.focus();
              }}>Remove</button>
            </div>
          </li>;
        })}
      </ul>}
    </section>
    {(ready || error) && <p className="ws-muted">Model-level catalog rates are estimates. Confirm serving provider, eligibility and effective price dates before switching.</p>}
  </div>;
}
