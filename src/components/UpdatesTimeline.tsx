'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  beginUpdatesVisit, filterTimeline, updateCategories, updatePeriods,
  type TimelineEvent, type UpdateCategory, type UpdatePeriod,
} from '@/lib/updateTimeline';

const pageSize = 20;
const control = 'pb-select w-full';
const displayDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const categoryBadgeClass: Record<UpdateCategory, string> = {
  launch: 'pb-badge-accent',
  price: 'pb-badge-estimated',
  benchmark: 'pb-badge-info',
  specification: 'pb-badge-neutral',
  endpoint: 'pb-badge-verified',
  deprecation: 'pb-badge-danger',
};

export function UpdatesTimeline({ events, watchedSlugs }: {
  events: TimelineEvent[];
  watchedSlugs: ReadonlySet<string> | null;
}) {
  const [period, setPeriod] = useState<UpdatePeriod>('all');
  const [category, setCategory] = useState<UpdateCategory | 'all'>('all');
  const [watchedOnly, setWatchedOnly] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState('newest');
  const list = useRef<HTMLOListElement>(null);
  const [visit, setVisit] = useState<{
    now: Date;
    previousDate: string | null;
    saved: boolean;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = new Date();
      try {
        setVisit({ now, ...beginUpdatesVisit(window.localStorage, now) });
      } catch {
        setVisit({ now, previousDate: null, saved: false });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const needsVisit = period !== 'all' || watchedOnly;
  const datedEvents = visit
    ? filterTimeline(events, {
        now: visit.now,
        previousDate: visit.previousDate,
        period,
        category,
        watchedSlugs: watchedOnly ? watchedSlugs ?? new Set<string>() : null,
      })
    : !needsVisit
      ? events.filter(event => category === 'all' || event.category === category)
      : [];

  const search = query.trim().toLowerCase();
  const visible = search ? datedEvents.filter(event =>
    `${event.title} ${event.detail} ${event.modelSlug ?? ''}`.toLowerCase().includes(search),
  ) : datedEvents;
  const ordered = order === 'oldest'
    ? [...visible].sort((a, b) => a.date.localeCompare(b.date))
    : visible;

  return <section aria-labelledby="catalog-timeline" className="pb-card ws-panel space-y-4">
    <div>
      <h2 id="catalog-timeline" className="pb-h3">Catalog timeline</h2>
      <p className="ws-muted mt-1">Filter updates by date, change type or models you follow.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <label className="ws-control sm:col-span-2 xl:col-span-4">Search catalog updates
        <input type="search" className="pb-input max-w-xl" value={query} placeholder="Update title or model" onChange={event => {
          setQuery(event.target.value);
          setLimit(pageSize);
        }} />
      </label>
      <label className="ws-control"><span id="updatestimeline-date-range">Date range</span>
        <select aria-labelledby="updatestimeline-date-range" className={control} value={period} onChange={event => {
          setPeriod(event.target.value as UpdatePeriod);
          setLimit(pageSize);
        }}>
          {Object.entries(updatePeriods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="ws-control"><span id="updatestimeline-change-type">Change type</span>
        <select aria-labelledby="updatestimeline-change-type" className={control} value={category} onChange={event => {
          setCategory(event.target.value as UpdateCategory | 'all');
          setLimit(pageSize);
        }}>
          <option value="all">All changes</option>
          {Object.entries(updateCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="ws-control"><span id="updatestimeline-models">Models</span>
        <select aria-labelledby="updatestimeline-models" className={control} value={watchedOnly ? 'watched' : 'all'} onChange={event => {
          setWatchedOnly(event.target.value === 'watched');
          setLimit(pageSize);
        }}>
          <option value="all">All models</option>
          <option value="watched">Watched models</option>
        </select>
      </label>
      <label className="ws-control"><span id="updatestimeline-sort-updates">Sort updates</span>
        <select aria-labelledby="updatestimeline-sort-updates" className={control} value={order} onChange={event => {
          setOrder(event.target.value);
          setLimit(pageSize);
        }}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>
    </div>
    <div role="status" className={`ws-muted space-y-1 ${ordered.length ? '' : 'ws-empty'}`}>
      {needsVisit && !visit && <p>Loading catalog updates…</p>}
      {visit && period === 'since' && visit.previousDate && <p>
        Including changes dated {displayDate.format(new Date(visit.previousDate))} and later.
      </p>}
      {visit && period === 'since' && !visit.saved && <p>The visit date could not be saved in this browser.</p>}
      {visit && period === 'since' && !visit.previousDate && <p>No previous visit date is available.</p>}
      {watchedOnly && watchedSlugs === null && <p>Your watchlist is unavailable.</p>}
      {watchedOnly && watchedSlugs?.size === 0 && <p>Follow a model on the <Link prefetch={false} href="/watchlist" className="ws-link">watchlist</Link> to filter updates.</p>}
      {(!needsVisit || visit) && !(period === 'since' && !visit?.previousDate) && !(watchedOnly && !watchedSlugs?.size) &&
        <p>{ordered.length === 0 ? 'No catalog updates match these filters.' : `Showing ${Math.min(limit, ordered.length)} of ${ordered.length} updates`}</p>}
    </div>
    {ordered.length > 0 && <ol ref={list} className="ws-timeline">
      {ordered.slice(0, limit).map(event => <li key={event.id} tabIndex={-1} className="space-y-2 pb-4 pt-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={categoryBadgeClass[event.category]}>{updateCategories[event.category]}</span>
          <span className="ws-muted">{event.dateLabel} <time dateTime={event.date}>{displayDate.format(new Date(event.date))}</time></span>
        </div>
        <h3 className="break-words font-semibold">{event.title}</h3>
        <p className="break-words text-sm leading-6">{event.detail}</p>
        {(event.modelHref || event.sourceUrl) && <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {event.modelHref && <Link prefetch={false} href={event.modelHref} aria-label={`Model details for ${event.title}`} className="ws-link inline-flex min-h-11 items-center">Model details</Link>}
          {event.sourceUrl && <a href={event.sourceUrl} aria-label={`Source for ${event.title}`} className="ws-link inline-flex min-h-11 items-center">Source</a>}
        </div>}
      </li>)}
    </ol>}
    {ordered.length > limit && <button type="button" className="pb-btn-secondary" onClick={() => {
      setLimit(limit + pageSize);
      requestAnimationFrame(() => (list.current?.children[limit] as HTMLElement | undefined)?.focus());
    }}>Show more updates</button>}
  </section>;
}
