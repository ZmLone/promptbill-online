'use client';

import React, { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Search } from 'lucide-react';
import {
  formatStructuredRatePrice,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';

interface MultimodalModelSelectorProps {
  models: readonly MultimodalToolModelData[];
  selectedSlug: string;
  onSelect: (slug: string) => void;
  label?: string;
  helperText?: string;
  emptyMessage?: string;
  /** Optional secondary badge per model (e.g. "Batch 50% off", "Per-MP", "2s min"). */
  getModelBadge?: (model: MultimodalToolModelData) => string | null;
}

export default function MultimodalModelSelector({
  models,
  selectedSlug,
  onSelect,
  label = 'Select verified model',
  helperText,
  emptyMessage = 'No models match your current filter.',
  getModelBadge,
}: MultimodalModelSelectorProps) {
  const searchId = useId();
  const providerId = useId();
  const selectId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState<string>('all');

  const providers = useMemo(() => {
    const unique = Array.from(new Set(models.map((m) => m.provider))).sort((a, b) =>
      a.localeCompare(b)
    );
    return unique;
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q) ||
        (m.bestFor ?? '').toLowerCase().includes(q)
      );
    });
  }, [models, providerFilter, searchQuery]);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? filteredModels[0] ?? models[0] ?? null,
    [models, filteredModels, selectedSlug]
  );

  const isDeprecated =
    selectedModel &&
    ['deprecated', 'retired', 'superseded', 'legacy', 'archived'].includes(
      (selectedModel.lifecycleStatus ?? selectedModel.status ?? '').toLowerCase()
    );

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-sm font-bold text-slate-900">
          {label}
        </label>
        <span className="text-xs font-medium text-slate-500">
          {filteredModels.length} of {models.length} verified{' '}
          {models.length === 1 ? 'model' : 'models'}
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={searchId}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search model or provider…"
            aria-label="Search verified models"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div>
          <label htmlFor={providerId} className="sr-only">
            Filter by provider
          </label>
          <select
            id={providerId}
            value={providerFilter}
            onChange={(e) => {
              const nextProvider = e.target.value;
              setProviderFilter(nextProvider);
              if (
                nextProvider !== 'all' &&
                selectedModel &&
                selectedModel.provider !== nextProvider
              ) {
                const firstInProvider = models.find((m) => m.provider === nextProvider);
                if (firstInProvider) onSelect(firstInProvider.slug);
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            <option value="all">All providers ({providers.length})</option>
            {providers.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredModels.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {emptyMessage}
        </p>
      ) : (
        <select
          id={selectId}
          value={selectedModel?.slug ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
        >
          {filteredModels.map((m) => {
            const firstRate = m.rates.find((r) => r.amountUsd !== null && r.status !== 'unavailable');
            const badge = getModelBadge?.(m);
            const statusSuffix =
              m.status && m.status.toLowerCase() !== 'active' ? ` [${m.status}]` : '';
            const priceLabel = firstRate ? ` — ${formatStructuredRatePrice(firstRate)}` : '';
            const badgeLabel = badge ? ` · ${badge}` : '';
            return (
              <option key={m.slug} value={m.slug}>
                {m.name} ({m.provider}){statusSuffix}
                {priceLabel}
                {badgeLabel}
              </option>
            );
          })}
        </select>
      )}

      {selectedModel && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-900">{selectedModel.provider}</span>
            {selectedModel.contextWindow && (
              <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200">
                Max {selectedModel.contextWindow} tokens
              </span>
            )}
            {isDeprecated && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                {selectedModel.status ?? selectedModel.lifecycleStatus}
              </span>
            )}
            {getModelBadge?.(selectedModel) && (
              <span className="rounded-md bg-teal-50 px-2 py-0.5 font-semibold text-teal-800 ring-1 ring-teal-200">
                {getModelBadge(selectedModel)}
              </span>
            )}
          </div>
          <Link
            href={`/models/${selectedModel.slug}`}
            prefetch={false}
            className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
          >
            <span>Model details</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      )}

      {helperText && <p className="text-xs leading-relaxed text-slate-500">{helperText}</p>}
    </div>
  );
}
