'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatCurrency } from '@/lib/pricingEngine';
import { formatWorkloadAmount, type SavedWorkload } from '@/lib/savedWorkloads';
import type { ToolModelData } from '@/lib/toolModelData';
import type { TimelineEvent } from '@/lib/updateTimeline';
import type { ObservedAlternativeChange } from '@/lib/workspaceAlerts';
import type { Watch } from '@/lib/workspaceStorage';
import {
  activityChangeEvent,
  clearPlaygroundSessions,
  clearRecentComparisons,
  playgroundSessionsKey,
  readPlaygroundSessions,
  readRecentComparisons,
  recentComparisonsKey,
  type PlaygroundSession,
  type RecentComparison,
} from '@/lib/workspaceActivity';
import {
  selectRelevantAlternatives,
  selectRelevantReleases,
  summarizeDashboardWorkloads,
} from '@/lib/dashboardSummary';

const subtleButton = 'inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50';

export function DashboardSummary({
  models,
  watches,
  workloads,
  releases,
  alternativeChanges,
}: {
  models: ToolModelData[];
  watches: Watch[];
  workloads: SavedWorkload[] | null;
  releases: TimelineEvent[];
  alternativeChanges: ObservedAlternativeChange[];
}) {
  const [comparisons, setComparisons] = useState<RecentComparison[]>([]);
  const [sessions, setSessions] = useState<PlaygroundSession[]>([]);

  useEffect(() => {
    function refresh() {
      setComparisons(readRecentComparisons(window.localStorage));
      setSessions(readPlaygroundSessions(window.localStorage));
    }
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === recentComparisonsKey || event.key === playgroundSessionsKey) {
        refresh();
      }
    }
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener(activityChangeEvent, refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(activityChangeEvent, refresh);
    };
  }, []);

  const safeWorkloads = workloads ?? [];
  const spend = workloads === null ? null : summarizeDashboardWorkloads(safeWorkloads, models);
  const relevantReleases = selectRelevantReleases(releases, watches, safeWorkloads, models, 4);
  const relevantAlternatives = selectRelevantAlternatives(alternativeChanges, watches, safeWorkloads);

  return (
    <div className="space-y-7">
      {/* Spend distinction & budget warnings */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">Spend &amp; budget overview</h2>
          <Link href="/workloads" className="text-sm font-semibold text-emerald-800 underline">
            Manage workloads
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estimated monthly spend</p>
            <strong className="mt-1 block text-2xl font-bold text-slate-900">
              {spend === null ? 'Unavailable' : spend.pricedCount > 0 ? `${formatCurrency(spend.estimatedMonthlyUsd)}/mo` : '$0.00/mo'}
            </strong>
            <p className="mt-1 text-xs text-slate-600">
              {spend === null
                ? 'Saved workloads could not be read.'
                : spend.pricedCount > 0
                  ? `Estimated from ${spend.pricedCount} saved workload${spend.pricedCount === 1 ? '' : 's'} at current catalog rates${spend.unpricedCount > 0 ? ` (${spend.unpricedCount} unpriced)` : ''}.`
                  : 'Save a workload to estimate 30-day API spend.'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actual billed spend</p>
            <strong className="mt-1 block text-2xl font-bold text-slate-500">Not imported</strong>
            <p className="mt-1 text-xs text-slate-600">
              Estimated workload totals are catalog projections, not provider invoices. Usage CSV/billing imports are planned separately.
            </p>
          </div>
        </div>

        {spend && spend.budgetWarnings.length > 0 && (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-amber-950">Budget warnings ({spend.budgetWarnings.length})</h3>
              <Link href="/alerts" className="text-xs font-semibold text-amber-900 underline">
                Review alert settings
              </Link>
            </div>
            <ul className="divide-y divide-amber-200/80 text-sm">
              {spend.budgetWarnings.map(warning => (
                <li key={warning.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">{warning.name}</span>
                    <span className="text-slate-600"> · {warning.modelName}</span>
                  </div>
                  <div className="text-right">
                    <span className={warning.status === 'over' ? 'font-semibold text-rose-700' : 'font-semibold text-amber-900'}>
                      {warning.status === 'over' ? 'Over budget' : `${Math.round(warning.ratio * 100)}% of budget`}
                    </span>
                    <span className="ml-2 text-xs text-slate-700">
                      Est. {formatWorkloadAmount(warning.estimatedUsd, warning.money)} / {formatWorkloadAmount(warning.budgetUsd, warning.money)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Recent comparisons & Playground sessions */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Recent comparisons</h2>
            {comparisons.length > 0 && (
              <button type="button" className={subtleButton} onClick={() => clearRecentComparisons(window.localStorage)}>
                Clear
              </button>
            )}
          </div>
          {comparisons.length === 0 ? (
            <p className="text-sm text-slate-600">
              No recent comparisons saved in this browser.{' '}
              <Link href="/compare" className="font-semibold text-emerald-800 underline">Compare models</Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {comparisons.map(item => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <Link href={item.href} className="min-w-0 font-semibold text-emerald-800 underline break-words">
                    {item.labels.join(' vs ')}
                  </Link>
                  <span className="text-xs text-slate-500">{item.visited.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Playground sessions</h2>
            {sessions.length > 0 && (
              <button type="button" className={subtleButton} onClick={() => clearPlaygroundSessions(window.localStorage)}>
                Clear
              </button>
            )}
          </div>
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-600">
              No recent Playground runs recorded in this browser. Prompts are never stored.{' '}
              <Link href="/playground" className="font-semibold text-emerald-800 underline">Open Playground</Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {sessions.map(session => (
                <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href="/playground" className="font-semibold text-slate-900 underline break-words">
                      {session.models.join(', ')}
                    </Link>
                    <p className="text-xs text-slate-600">
                      {session.totalTokens.toLocaleString('en-US')} tokens
                      {session.estimatedUsd !== null ? ` · Est. ${formatCurrency(session.estimatedUsd)}` : ''}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">{session.ranAt.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Relevant releases & reviewed alternatives */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {relevantReleases.personalized ? 'Relevant releases' : 'Recent catalog releases'}
            </h2>
            <Link href="/updates" className="text-xs font-semibold text-emerald-800 underline">
              All updates
            </Link>
          </div>
          {relevantReleases.items.length === 0 ? (
            <p className="text-sm text-slate-600">No recent releases found in the catalog timeline.</p>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {relevantReleases.items.map(event => (
                <li key={event.id} className="py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    {event.modelHref ? (
                      <Link href={event.modelHref} className="font-semibold text-slate-900 underline">
                        {event.title}
                      </Link>
                    ) : (
                      <span className="font-semibold text-slate-900">{event.title}</span>
                    )}
                    <span className="text-xs text-slate-500">{event.date}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{event.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Relevant alternatives</h2>
            <Link href="/alerts" className="text-xs font-semibold text-emerald-800 underline">
              Model alerts
            </Link>
          </div>
          {relevantAlternatives.length === 0 ? (
            <p className="text-sm text-slate-600">
              No reviewed successor changes affect your watched models or saved workloads right now.{' '}
              <Link href="/alternatives" className="font-semibold text-emerald-800 underline">Browse alternatives</Link>
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 text-sm">
              {relevantAlternatives.map(change => (
                <li key={change.id} className="py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {change.modelName} →{' '}
                      <Link href={`/models/${change.successorSlug}`} className="text-emerald-800 underline">
                        {change.successorName}
                      </Link>
                    </span>
                    <span className="text-xs text-slate-500">{change.date}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Reviewed direct successor · Verified on {change.host}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
