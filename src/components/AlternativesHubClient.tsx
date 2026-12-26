'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { ModelStatusBadge } from './ModelStatusBadge';

export interface AlternativesHubItem {
  slug: string;
  name: string;
  provider: string;
  modality: string;
  lifecycleStatus: string | null;
  successorSlug: string | null;
  score: number | null;
  hostingCount: number;
}

export function AlternativesHubClient({ items }: { items: AlternativesHubItem[] }) {
  const [query, setQuery] = useState('');
  const [modality, setModality] = useState('');
  const [limit, setLimit] = useState(60);
  const modalities = useMemo(() => [...new Set(items.map((item) => item.modality))].sort(), [items]);
  const [onlyInactive, setOnlyInactive] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (modality && modality !== item.modality) return false;
      if (onlyInactive && !item.successorSlug && !item.lifecycleStatus) return false;
      if (
        onlyInactive &&
        item.lifecycleStatus &&
        ['active', 'preview'].includes(item.lifecycleStatus.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q)
      );
    });
  }, [items, query, onlyInactive, modality]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 pb-panel p-4">
        <label className="relative flex-1 min-w-[min(100%,220px)]">
          <span className="sr-only">Search model to find alternatives</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--pb-ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(60); }}
            placeholder="Search by model or developer"
            className="h-11 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] pl-9 pr-3 text-sm text-[var(--pb-ink)]"
          />
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold">
          Modality
          <select
            aria-label="Modality"
            value={modality}
            onChange={(event) => { setModality(event.target.value); setLimit(60); }}
            className="pb-input capitalize"
          >
            <option value="">All modalities</option>
            {modalities.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-[var(--pb-ink-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={onlyInactive}
            onChange={(e) => { setOnlyInactive(e.target.checked); setLimit(60); }}
            className="h-4 w-4 accent-[var(--pb-accent)]"
          />
          Deprecated / Legacy / Superseded only
        </label>
      </div>

      <p className="text-xs text-[var(--pb-ink-muted)]" aria-live="polite">
        Showing <strong>{Math.min(filtered.length, limit)}</strong> of{' '}
        <strong>{filtered.length}</strong> models
      </p>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, limit).map((item) => (
          <li
            key={item.slug}
            className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-4 flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/alternatives/${item.slug}`}
                  className="font-bold text-[var(--pb-ink)] hover:underline"
                >
                  {item.name}
                </Link>
                <ModelStatusBadge status={item.lifecycleStatus} />
              </div>
              <p className="text-xs text-[var(--pb-ink-muted)]">
                {item.provider} · {item.modality}
                {item.score !== null ? ` · Score ${item.score.toFixed(1)}` : ''}
                {item.hostingCount > 0 ? ` · ${item.hostingCount} hosts` : ''}
              </p>
              {item.successorSlug ? (
                <p className="text-[11px] font-medium text-[var(--pb-accent-text)]">
                  Direct successor: {item.successorSlug}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-between text-xs font-semibold pt-2 border-t border-[var(--pb-border)]">
              <Link
                href={`/models/${item.slug}`}
                prefetch={false}
                className="text-[var(--pb-ink-muted)] hover:underline"
              >
                Specs
              </Link>
              <Link
                href={`/alternatives/${item.slug}`}
                prefetch={false}
                className="inline-flex items-center gap-1 text-[var(--pb-accent-text)] hover:underline"
              >
                View alternatives <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {filtered.length === 0 && (
        <p className="pb-panel p-5 text-sm text-[var(--pb-ink-muted)]">No models match these filters.</p>
      )}
      {filtered.length > limit && (
        <button type="button" className="pb-btn-secondary" onClick={() => setLimit(limit + 60)}>Show more models</button>
      )}
    </div>
  );
}
