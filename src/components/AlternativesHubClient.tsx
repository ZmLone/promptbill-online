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
  const [onlyInactive, setOnlyInactive] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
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
  }, [items, query, onlyInactive]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Search model to find alternatives</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any model (e.g. GPT, Claude, Gemini, DeepSeek, Qwen)..."
            className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900"
          />
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyInactive}
            onChange={(e) => setOnlyInactive(e.target.checked)}
            className="h-4 w-4 accent-emerald-800"
          />
          Deprecated / Legacy / Superseded only
        </label>
      </div>

      <p className="text-xs text-slate-600" aria-live="polite">
        Showing <strong>{Math.min(filtered.length, 60)}</strong> of{' '}
        <strong>{filtered.length}</strong> models
      </p>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.slice(0, 60).map((item) => (
          <li
            key={item.slug}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/alternatives/${item.slug}`}
                  className="font-bold text-slate-950 hover:underline"
                >
                  {item.name}
                </Link>
                <ModelStatusBadge status={item.lifecycleStatus} />
              </div>
              <p className="text-xs text-slate-600">
                {item.provider} · {item.modality}
                {item.score !== null ? ` · Score ${item.score.toFixed(1)}` : ''}
                {item.hostingCount > 0 ? ` · ${item.hostingCount} hosts` : ''}
              </p>
              {item.successorSlug ? (
                <p className="text-[11px] font-medium text-emerald-800">
                  Direct successor: {item.successorSlug}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-between text-xs font-semibold pt-2 border-t border-slate-100">
              <Link
                href={`/models/${item.slug}`}
                prefetch={false}
                className="text-slate-600 hover:underline"
              >
                Specs
              </Link>
              <Link
                href={`/alternatives/${item.slug}`}
                prefetch={false}
                className="inline-flex items-center gap-1 text-emerald-800 hover:underline"
              >
                View alternatives <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
