'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  beginUpdatesVisit, filterTimeline, updateCategories, updatePeriods,
  type TimelineEvent, type UpdateCategory, type UpdatePeriod,
} from '@/lib/updateTimeline';

const pageSize = 20;
const control = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900';
const displayDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export function UpdatesTimeline({ events, watchedSlugs }: {
  events: TimelineEvent[];
  watchedSlugs: ReadonlySet<string> | null;
}) {
  const [period, setPeriod] = useState<UpdatePeriod>('all');
  const [category, setCategory] = useState<UpdateCategory | 'all'>('all');
  const [watchedOnly, setWatchedOnly] = useState(false);
  const [limit, setLimit] = useState(pageSize);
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
  const visible = !needsVisit
    ? events.filter(event => category === 'all' || event.category === category)
    : visit
      ? filterTimeline(events, {
          now: visit.now,
          previousDate: visit.previousDate,
          period,
          category,
          watchedSlugs: watchedOnly ? watchedSlugs ?? new Set<string>() : null,
        })
      : [];

  return <section aria-labelledby="catalog-timeline" className="space-y-4">
    <h2 id="catalog-timeline" className="text-xl font-semibold">Catalog timeline</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-1 text-sm font-medium">
        <label htmlFor="updates-period">Date range</label>
        <select id="updates-period" className={control} value={period} onChange={event => {
          setPeriod(event.target.value as UpdatePeriod);
          setLimit(pageSize);
        }}>
          {Object.entries(updatePeriods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="space-y-1 text-sm font-medium">
        <label htmlFor="updates-category">Change type</label>
        <select id="updates-category" className={control} value={category} onChange={event => {
          setCategory(event.target.value as UpdateCategory | 'all');
          setLimit(pageSize);
        }}>
          <option value="all">All changes</option>
          {Object.entries(updateCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="space-y-1 text-sm font-medium">
        <label htmlFor="updates-models">Models</label>
        <select id="updates-models" className={control} value={watchedOnly ? 'watched' : 'all'} onChange={event => {
          setWatchedOnly(event.target.value === 'watched');
          setLimit(pageSize);
        }}>
          <option value="all">All models</option>
          <option value="watched">Watched models</option>
        </select>
      </div>
    </div>
    <div role="status" className="space-y-1 text-sm text-slate-600">
      {needsVisit && !visit && <p>Loading catalog updates…</p>}
      {visit && period === 'since' && visit.previousDate && <p>
        Including changes dated {displayDate.format(new Date(visit.previousDate))} and later.
      </p>}
      {visit && period === 'since' && !visit.saved && <p>The visit date could not be saved in this browser.</p>}
      {visit && period === 'since' && !visit.previousDate && <p>No previous visit date is available.</p>}
      {watchedOnly && watchedSlugs === null && <p>Your watchlist is unavailable.</p>}
      {watchedOnly && watchedSlugs?.size === 0 && <p>Follow a model on the <Link href="/watchlist" className="underline">watchlist</Link> to filter updates.</p>}
      {(!needsVisit || visit) && !(period === 'since' && !visit?.previousDate) && !(watchedOnly && !watchedSlugs?.size) &&
        <p>{visible.length === 0 ? 'No catalog updates match these filters.' : `Showing ${Math.min(limit, visible.length)} of ${visible.length} updates`}</p>}
    </div>
    {visible.length > 0 && <ol className="divide-y divide-slate-200 border-y border-slate-200">
      {visible.slice(0, limit).map(event => <li key={event.id} className="space-y-2 py-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-slate-600">
          <span className="font-medium text-emerald-800">{updateCategories[event.category]}</span>
          <span>{event.dateLabel} <time dateTime={event.date}>{displayDate.format(new Date(event.date))}</time></span>
        </div>
        <h3 className="break-words font-semibold">{event.title}</h3>
        <p className="text-sm leading-6 text-slate-700">{event.detail}</p>
        {(event.modelHref || event.sourceUrl) && <div className="flex flex-wrap gap-x-4 text-sm">
          {event.modelHref && <Link className="inline-flex min-h-11 items-center text-emerald-800 underline" href={event.modelHref}>Model details</Link>}
          {event.sourceUrl && <a className="inline-flex min-h-11 items-center text-emerald-800 underline" href={event.sourceUrl}>Source</a>}
        </div>}
      </li>)}
    </ol>}
    {visible.length > limit && <button className={control + ' sm:w-auto'} onClick={() => setLimit(limit + pageSize)}>Show more updates</button>}
  </section>;
}
