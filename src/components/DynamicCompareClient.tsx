'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Download,
  EyeOff,
  Plus,
  Search,
  Server,
  Share2,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { recordRecentComparison } from '@/lib/workspaceActivity';
import { formatTokenPrice as fmtPrice } from '@/lib/formatPrice';
import { reportLink } from '@/lib/comparisonLinks';
import { isActivelyTrackedModel } from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';
import type { EndpointSelectionMode } from '../lib/endpointPricing';
import { normalizeProvider } from '../lib/taxonomy';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { CostPerformance } from './compare/CostPerformance';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import {
  buildComparisonCsv,
  buildComparisonMatrix,
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
  type ComparisonPriority,
} from '../lib/compareEngine';
import {
  deleteSavedComparisonRecord,
  readSavedComparisons,
  SAVED_COMPARISONS_EVENT,
  saveComparisonRecord,
  type SavedComparisonRecord,
} from '../lib/savedComparisons';
import { getCompatibleCalculatorLinksForDiscovery } from '../lib/discoveryFoundation';

function fmtScore(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : 'N/A';
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactSearchText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function scoreModelMatch(model: CompareModelProjection, rawQuery: string): number {
  const normQuery = normalizeSearchText(rawQuery);
  const compactQuery = compactSearchText(rawQuery);
  if (!normQuery && !compactQuery) return 1;

  const name = model.name;
  const provider = normalizeProvider(model.provider).name;
  const family = model.family ?? '';
  const slug = model.slug;

  const normName = normalizeSearchText(name);
  const compactName = compactSearchText(name);
  const normFull = normalizeSearchText(`${name} ${provider} ${family} ${slug}`);
  const compactFull = compactSearchText(`${name}${provider}${family}${slug}`);

  if (compactName === compactQuery || normName === normQuery) return 1000;
  if (compactName.startsWith(compactQuery) || normName.startsWith(normQuery)) return 850;
  if (compactQuery.length >= 2 && compactName.includes(compactQuery)) return 720;
  if (normFull.includes(normQuery)) return 650;
  if (compactQuery.length >= 2 && compactFull.includes(compactQuery)) return 600;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length > 0 && tokens.every((tok) => normFull.includes(tok))) {
    return 450;
  }

  return 0;
}

interface SearchableModelSelectProps {
  id: string;
  label?: string;
  value: string;
  models: CompareModelProjection[];
  onChange: (slug: string) => void;
  placeholder?: string;
  compact?: boolean;
}

function SearchableModelSelect({
  id,
  label,
  value,
  models,
  onChange,
  placeholder = 'Search any model or lab...',
  compact = false,
}: SearchableModelSelectProps) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(24);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function closePicker() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === value),
    [models, value],
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return models;
    return models
      .map((m) => ({ model: m, matchScore: scoreModelMatch(m, trimmed) }))
      .filter((entry) => entry.matchScore > 0)
      .sort((a, b) => {
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        return (b.model.score ?? -1) - (a.model.score ?? -1);
      })
      .map((entry) => entry.model);
  }, [models, query]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const displayLabel = selectedModel
    ? `${selectedModel.name} (${selectedModel.provider} · Score ${fmtScore(selectedModel.score)})`
    : 'Select a model...';

  return (
    <div
      ref={containerRef}
      className="relative min-w-0 space-y-1"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          closePicker();
        }
      }}
    >
      {label ? (
        <label htmlFor={id} className="block text-[11px] font-semibold text-[var(--pb-ink-muted)]">
          {label}
        </label>
      ) : null}

      <button
        id={id}
        type="button"
        ref={triggerRef}
        aria-controls={open ? `${id}-options` : undefined}
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setQuery('');
            setLimit(24);
          }
          setOpen(!open);
        }}
        className={`${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[44px] px-3 text-xs'
        } w-full inline-flex items-center justify-between gap-2 rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface)] font-medium text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] focus:border-[var(--pb-border-strong)] focus:outline-none cursor-pointer text-left`}
      >
        <span className="min-w-0 [overflow-wrap:anywhere] py-2 sm:hidden">
          {selectedModel?.name ?? 'Select a model'}
        </span>
        <span className="hidden truncate sm:block" title={displayLabel}>
          {selectedModel?.name ?? displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[var(--pb-ink-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open ? (
        <div id={`${id}-options`} className="absolute left-0 right-0 z-50 mt-1 rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] shadow-xl overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--pb-border)] px-3 py-2 bg-[var(--pb-surface-subtle)]">
            <Search className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0].slug);
                  closePicker();
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              className="w-full bg-transparent text-xs text-[var(--pb-ink)] placeholder:text-[var(--pb-ink-muted)] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <ul
            onScroll={({ currentTarget: list }) => {
              if (
                limit < filtered.length &&
                list.scrollTop + list.clientHeight >= list.scrollHeight - 120
              ) {
                setLimit((n) => n + 24);
              }
            }}
            className="max-h-64 overflow-y-auto divide-y divide-[var(--pb-border)] py-1 text-xs"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-[var(--pb-ink-muted)]">
                No models matching &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.slice(0, limit).map((m) => {
                const isSelected = m.slug === value;
                return (
                  <li key={m.slug}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(m.slug);
                        closePicker();
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--pb-accent-soft)] font-semibold text-[var(--pb-accent-text)]'
                          : 'text-[var(--pb-ink)] hover:bg-[var(--pb-surface-subtle)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--pb-ink)]">{m.name}</div>
                        <div className="text-[11px] text-[var(--pb-ink-muted)]">
                          {m.provider} · {m.modality} · Score {fmtScore(m.score)} ·{' '}
                          {m.pricingUnit === 'per_1m_tokens'
                            ? `${fmtPrice(m.inputPer1M)}/${fmtPrice(m.outputPer1M)}`
                            : m.pricingUnit.replace(/_/g, ' ')}
                        </div>
                      </div>
                      {isSelected ? <Check className="w-3.5 h-3.5 text-[var(--pb-accent-text)] shrink-0" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const PRIORITY_OPTIONS: { id: ComparisonPriority; label: string }[] = [
  { id: 'all', label: 'All metrics' },
  { id: 'cost', label: 'Cost first' },
  { id: 'benchmarks', label: 'Benchmarks & Speed' },
  { id: 'capabilities', label: 'Capabilities & Limits' },
  { id: 'hosting', label: 'Hosting & Rate Limits' },
  { id: 'governance', label: 'License & Evidence' },
];

export function DynamicCompareClient({
  models,
  reportSlugs,
  initialSlugs,
  initialMode,
  initialVolume,
  workload,
  initialCachePercent = 0,
  initialBatchPercent = 0,
  initialDiffOnly = false,
  initialPriority = 'all',
  initialA,
  initialB,
}: {
  models: CompareModelProjection[];
  reportSlugs: string[];
  initialSlugs: string[];
  initialVolume?: number;
  workload?: { input: number; output: number };
  initialMode?: EndpointSelectionMode;
  initialCachePercent?: number;
  initialBatchPercent?: number;
  initialDiffOnly?: boolean;
  initialPriority?: ComparisonPriority;
  initialA?: string;
  initialB?: string;
}) {
  const trackedModels = useMemo(
    () =>
      [...models].sort(
        (a, b) => Number(isActivelyTrackedModel(b)) - Number(isActivelyTrackedModel(a)),
      ),
    [models],
  );

  const sortedCatalog = useMemo(
    () => [...trackedModels].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
    [trackedModels],
  );

  const [modelASlug, setModelASlug] = useState<string>(() => {
    if (initialA && trackedModels.some((m) => m.slug === initialA)) return initialA;
    if (initialSlugs[0] && trackedModels.some((m) => m.slug === initialSlugs[0])) {
      return initialSlugs[0];
    }
    return sortedCatalog[0]?.slug || trackedModels[0]?.slug || '';
  });

  const [modelBSlug, setModelBSlug] = useState<string>(() => {
    if (initialB && initialB !== modelASlug && trackedModels.some((m) => m.slug === initialB)) {
      return initialB;
    }
    if (
      initialSlugs[1] &&
      initialSlugs[1] !== modelASlug &&
      trackedModels.some((m) => m.slug === initialSlugs[1])
    ) {
      return initialSlugs[1];
    }
    const first = sortedCatalog.find((m) => m.slug === modelASlug);
    const second =
      sortedCatalog.find(
        (m) =>
          m.provider !== first?.provider &&
          m.modality === first?.modality &&
          m.inputPer1M != null &&
          m.inputPer1M !== first?.inputPer1M &&
          m.outputPer1M != null &&
          isActivelyTrackedModel(m),
      ) ?? sortedCatalog.find((m) => m.slug !== modelASlug);
    return second?.slug || sortedCatalog[1]?.slug || trackedModels[1]?.slug || '';
  });

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => initialSlugs.slice(2, 6));
  const [showAddRow, setShowAddRow] = useState<boolean>(initialSlugs.length > 2);
  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => m.slug !== modelASlug && m.slug !== modelBSlug && !extraSlugs.includes(m.slug),
    );
    return unused?.slug || sortedCatalog[0]?.slug || '';
  });

  const [volume, setVolume] = useState<number>(initialVolume ?? 1);
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>(
    initialMode ?? 'cheapest',
  );
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(initialCachePercent);
  const [batchPercent, setBatchPercent] = useState<number>(initialBatchPercent);
  const [diffOnly, setDiffOnly] = useState<boolean>(initialDiffOnly);
  const [priority, setPriority] = useState<ComparisonPriority>(initialPriority);
  const [showDeployments, setShowDeployments] = useState<boolean>(false);
  const [savedList, setSavedList] = useState<SavedComparisonRecord[]>([]);
  const [showSavedPanel, setShowSavedPanel] = useState<boolean>(false);
  const [saveLabel, setSaveLabel] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const load = () => setSavedList(readSavedComparisons(window.localStorage));
    load();
    window.addEventListener(SAVED_COMPARISONS_EVENT, load);
    window.addEventListener('storage', load);
    return () => {
      window.removeEventListener(SAVED_COMPARISONS_EVENT, load);
      window.removeEventListener('storage', load);
    };
  }, []);

  const activeSlugs = useMemo(
    () => Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean))),
    [modelASlug, modelBSlug, extraSlugs],
  );

  const buildCurrentCompareHref = useCallback(
    (overrides?: {
      a?: string;
      b?: string;
      extras?: string[];
      mode?: EndpointSelectionMode;
      vol?: number;
      cache?: number;
      batch?: number;
      diff?: boolean;
      prio?: ComparisonPriority;
    }) => {
      const nextA = overrides?.a ?? modelASlug;
      const nextB = overrides?.b ?? modelBSlug;
      const nextExtras = overrides?.extras ?? extraSlugs;
      const nextMode = overrides?.mode ?? endpointMode;
      const nextVol = overrides?.vol ?? volume;
      const nextCache = overrides?.cache ?? cacheHitPercent;
      const nextBatch = overrides?.batch ?? batchPercent;
      const nextDiff = overrides?.diff ?? diffOnly;
      const nextPrio = overrides?.prio ?? priority;

      const list = Array.from(new Set([nextA, nextB, ...nextExtras].filter(Boolean)));
      const params = new URLSearchParams();
      if (list.length > 0) params.set('models', list.join(','));
      params.set('mode', nextMode);
      params.set('volume', String(nextVol));
      if (workload) {
        params.set('workloadInput', String(workload.input));
        params.set('workloadOutput', String(workload.output));
      }
      if (nextCache > 0) params.set('cache', String(nextCache));
      if (nextBatch > 0) params.set('batch', String(nextBatch));
      if (nextDiff) params.set('diffOnly', '1');
      if (nextPrio !== 'all') params.set('priority', nextPrio);
      if (nextA) params.set('a', nextA);
      if (nextB) params.set('b', nextB);
      return `/compare?${params.toString()}`;
    },
    [
      modelASlug,
      modelBSlug,
      extraSlugs,
      endpointMode,
      volume,
      workload,
      cacheHitPercent,
      batchPercent,
      diffOnly,
      priority,
    ],
  );

  const syncUrl = useCallback(
    (overrides?: Parameters<typeof buildCurrentCompareHref>[0]) => {
      if (typeof window === 'undefined') return;
      window.history.replaceState(window.history.state, '', buildCurrentCompareHref(overrides));
    },
    [buildCurrentCompareHref],
  );

  useEffect(() => {
    if (activeSlugs.length < 2 || typeof window === 'undefined') return;
    const labels = activeSlugs.map(
      (slug) => trackedModels.find((m) => m.slug === slug)?.name ?? slug,
    );
    const params = new URLSearchParams({ models: activeSlugs.join(',') });
    recordRecentComparison(window.localStorage, {
      slugs: activeSlugs,
      labels,
      href: `/compare?${params.toString()}`,
    });
  }, [activeSlugs, trackedModels]);

  const compareWorkload = useMemo(() => {
    const monthlyInputTokens = workload ? workload.input : volume * 750_000;
    const monthlyOutputTokens = workload ? workload.output : volume * 250_000;
    return {
      monthlyInputTokens,
      monthlyOutputTokens,
      cacheHitPercent,
      batchPercent,
    };
  }, [workload, volume, cacheHitPercent, batchPercent]);

  // P03-04: Re-evaluate every selected model's endpoints for the ACTUAL workload
  const evaluatedModels = useMemo(() => {
    return activeSlugs
      .map((slug) => trackedModels.find((m) => m.slug === slug))
      .filter((m): m is CompareModelProjection => Boolean(m))
      .map((m) => evaluateModelForCompareWorkload(m, compareWorkload, endpointMode));
  }, [activeSlugs, trackedModels, compareWorkload, endpointMode]);

  const matrix = useMemo(
    () => buildComparisonMatrix(evaluatedModels, { priority, diffOnly }),
    [evaluatedModels, priority, diffOnly],
  );

  const modelA = evaluatedModels[0]?.model;
  const modelB = evaluatedModels[1]?.model;
  const reports = useMemo(() => new Set(reportSlugs), [reportSlugs]);
  const dedicatedCanonicalHref =
    modelA && modelB ? reportLink(reports, modelA.slug, modelB.slug) : null;

  function handleSwapModels() {
    setModelASlug(modelBSlug);
    setModelBSlug(modelASlug);
    syncUrl({ a: modelBSlug, b: modelASlug });
  }

  function handleAddExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    if (extraSlugs.includes(slug) || extraSlugs.length >= 4) return;
    const updated = [...extraSlugs, slug];
    setExtraSlugs(updated);
    syncUrl({ extras: updated });
  }

  function handleRemoveExtraModel(slug: string) {
    const updated = extraSlugs.filter((s) => s !== slug);
    setExtraSlugs(updated);
    syncUrl({ extras: updated });
  }

  function handleSaveComparison() {
    if (evaluatedModels.length < 2 || typeof window === 'undefined') return;
    const labels = evaluatedModels.map((e) => e.model.name);
    const next = saveComparisonRecord(window.localStorage, {
      name: saveLabel.trim() || labels.slice(0, 3).join(' vs '),
      slugs: activeSlugs,
      labels,
      endpointMode,
      volumeM: volume,
      workloadInput: workload?.input ?? null,
      workloadOutput: workload?.output ?? null,
      cacheHitPercent,
      batchPercent,
      priority,
      diffOnly,
      href: buildCurrentCompareHref(),
    });
    setSavedList(next);
    setSaveLabel('');
    setStatusMessage('Comparison saved to this browser.');
    window.setTimeout(() => setStatusMessage(null), 2200);
  }

  function handleLoadSaved(item: SavedComparisonRecord) {
    const valid = item.slugs.filter((s) => trackedModels.some((m) => m.slug === s));
    if (valid.length < 2) return;
    window.location.assign(item.href);
  }

  function handleExportCsv() {
    const workloadDesc = `${(compareWorkload.monthlyInputTokens / 1e6).toLocaleString('en-US')}M input / ${(compareWorkload.monthlyOutputTokens / 1e6).toLocaleString('en-US')}M output · cache ${cacheHitPercent}% · batch ${batchPercent}%`;
    const csv = buildComparisonCsv(matrix.rows, evaluatedModels, {
      endpointMode,
      workloadDescription: workloadDesc,
      diffOnly,
      priority,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `promptbill-compare-${activeSlugs.slice(0, 3).join('-vs-')}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported displayed comparison as CSV.');
    window.setTimeout(() => setStatusMessage(null), 2200);
  }

  async function handleCopyShareLink() {
    try {
      const fullUrl = `${window.location.origin}${buildCurrentCompareHref()}`;
      await navigator.clipboard.writeText(fullUrl);
      setStatusMessage('Comparison share URL copied.');
      window.setTimeout(() => setStatusMessage(null), 2200);
    } catch {
      setStatusMessage('Unable to copy link — check clipboard permissions.');
    }
  }

  const leaderLookup = (slug: string | null) =>
    slug ? evaluatedModels.find((e) => e.model.slug === slug)?.model.name ?? null : null;

  return (
    <section className="comparison bench space-y-5">
      {/* Selector & Mode Toolbar */}
      <div className="compare-controls pb-panel space-y-4 p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Model selection</h2>
          <span className="pb-badge-neutral">{activeSlugs.length} of 6 selected</span>
        </div>
        <div className="bench-tools">
          <div className="model-pickers min-w-0 flex-1">
            <SearchableModelSelect
              id="pb-select-model-a"
              label="Model A"
              value={modelASlug}
              models={sortedCatalog.filter(
                (m) => m.slug !== modelBSlug && !extraSlugs.includes(m.slug),
              )}
              placeholder="Search model or developer..."
              onChange={(next) => {
                setModelASlug(next);
                syncUrl({ a: next });
              }}
            />

            <button
              type="button"
              onClick={handleSwapModels}
              aria-label="Swap Model A and Model B"
              title="Swap Model A and Model B"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)] hover:text-[var(--pb-ink)] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <SearchableModelSelect
              id="pb-select-model-b"
              label="Model B"
              value={modelBSlug}
              models={sortedCatalog.filter(
                (m) => m.slug !== modelASlug && !extraSlugs.includes(m.slug),
              )}
              placeholder="Search model or developer..."
              onChange={(next) => {
                setModelBSlug(next);
                syncUrl({ b: next });
              }}
            />
          </div>

          <div className="compare-options flex flex-wrap items-center gap-2 shrink-0">
            <EndpointModeSwitcher
              mode={endpointMode}
              onChange={(mode) => {
                setEndpointMode(mode);
                syncUrl({ mode });
              }}
            />

            <button
              type="button"
              aria-expanded={showAddRow}
              onClick={() => setShowAddRow((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--pb-accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--pb-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddRow ? 'Hide extras' : `Add model (${activeSlugs.length}/6)`}</span>
            </button>
          </div>
        </div>

        {/* Add up to 4 extra models (6 total) */}
        {showAddRow ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--pb-border)] text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {extraSlugs.map((slug) => {
                const found = models.find((m) => m.slug === slug);
                return (
                  <span
                    key={slug}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pb-surface-subtle)] px-2.5 py-1 font-medium text-[var(--pb-ink)]"
                  >
                    <span>{found?.name || slug}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraModel(slug)}
                      aria-label={`Remove ${found?.name || slug}`}
                      className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {extraSlugs.length === 0 ? (
                <span className="text-[var(--pb-ink-muted)]">Add up to 4 extra models (6 total):</span>
              ) : null}
            </div>
            <div className="flex w-full max-w-sm items-center gap-2">
              <div className="flex-1">
                <SearchableModelSelect
                  id="pb-select-extra-model"
                  value={pickerSlug}
                  models={sortedCatalog.filter((m) => !activeSlugs.includes(m.slug))}
                  placeholder="Search model to add..."
                  compact
                  onChange={(next) => setPickerSlug(next)}
                />
              </div>
              <button
                type="button"
                disabled={extraSlugs.length >= 4}
                onClick={() => handleAddExtraModel(pickerSlug)}
                className="min-h-[40px] rounded-lg bg-[var(--pb-accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--pb-accent-hover)] cursor-pointer shrink-0 disabled:opacity-50"
              >
                {extraSlugs.length >= 4 ? 'Limit reached' : 'Add'}
              </button>
            </div>
          </div>
        ) : null}

        {/* P03-02 / P03-04 Action Bar: Cache/Batch assumptions, Saved Comparisons, Share, CSV */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--pb-border)] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-medium text-[var(--pb-ink-muted)]">
              <span>Cache hit:</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                aria-label="Prompt cache hit percentage"
                value={cacheHitPercent}
                onChange={(e) => {
                  const next = Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0)));
                  setCacheHitPercent(next);
                  syncUrl({ cache: next });
                }}
                className="min-h-9 w-[4.5rem] rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2 text-xs font-mono"
              />
              <span aria-hidden="true">%</span>
            </label>

            <label className="inline-flex items-center gap-1.5 font-medium text-[var(--pb-ink-muted)]">
              <span>Batch share:</span>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                aria-label="Batch API share percentage"
                value={batchPercent}
                onChange={(e) => {
                  const next = Math.min(100, Math.max(0, Math.round(Number(e.target.value) || 0)));
                  setBatchPercent(next);
                  syncUrl({ batch: next });
                }}
                className="min-h-9 w-[4.5rem] rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2 text-xs font-mono"
              />
              <span aria-hidden="true">%</span>
            </label>

            <button
              type="button"
              aria-pressed={diffOnly}
              onClick={() => {
                const next = !diffOnly;
                setDiffOnly(next);
                syncUrl({ diff: next });
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 font-semibold transition-colors ${
                diffOnly
                  ? 'border-[var(--pb-accent)] bg-[var(--pb-accent-soft)] text-[var(--pb-accent-text)]'
                  : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)]'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              {diffOnly
                ? `Differences only (${matrix.hiddenIdenticalCount} identical hidden)`
                : 'Hide identical'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSavedPanel((v) => !v)}
              aria-expanded={showSavedPanel}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-semibold text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)]"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              Saved ({savedList.length})
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-semibold text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Share link
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--pb-accent)] px-3 font-semibold text-white hover:bg-[var(--pb-accent-hover)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {statusMessage ? (
          <p role="status" className="text-xs font-medium text-[var(--pb-accent-text)]">
            {statusMessage}
          </p>
        ) : null}

        {/* Saved Comparisons Drawer */}
        {showSavedPanel ? (
          <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                placeholder="Name this comparison (optional)"
                aria-label="Name for saved comparison"
                className="min-h-9 flex-1 min-w-[200px] rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-xs text-[var(--pb-ink)]"
              />
              <button
                type="button"
                onClick={handleSaveComparison}
                className="min-h-9 rounded-lg bg-[var(--pb-accent)] px-3 font-semibold text-white hover:bg-[var(--pb-accent-hover)]"
              >
                Save current comparison
              </button>
            </div>
            {savedList.length === 0 ? (
              <p className="text-[var(--pb-ink-muted)]">
                No saved comparisons yet. Saved comparisons stay locally in your browser.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--pb-border)]">
                {savedList.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => handleLoadSaved(item)}
                        className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline text-left"
                      >
                        {item.name}
                      </button>
                      <p className="text-[11px] text-[var(--pb-ink-muted)]">
                        {item.labels.join(' vs ')} · {item.endpointMode} · cache {item.cacheHitPercent}% · batch {item.batchPercent}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== 'undefined') {
                          setSavedList(deleteSavedComparisonRecord(window.localStorage, item.id));
                        }
                      }}
                      aria-label={`Delete saved comparison ${item.name}`}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center rounded text-[var(--pb-ink-muted)] hover:bg-[var(--pb-danger-soft)] hover:text-[var(--pb-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {/* Compatibility warnings (never invent cross-unit or cross-modality winners) */}
      {matrix.leaders.incompatibilityNotes.length > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--pb-estimated)] space-y-1"
        >
          {matrix.leaders.incompatibilityNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}

      <section className="cost-chart pb-panel space-y-4 p-3 sm:p-5" aria-labelledby="cost-performance-heading">
        <div className="chart-top">
          <div>
            <h2 id="cost-performance-heading">Workload cost &amp; benchmark evidence</h2>
            <p>
              {workload ? 'Saved monthly workload' : 'Reference workload'} ·{' '}
              {(compareWorkload.monthlyInputTokens / 1e6).toLocaleString('en-US')}M input /{' '}
              {(compareWorkload.monthlyOutputTokens / 1e6).toLocaleString('en-US')}M output tokens
              {' · '}{endpointMode === 'first-party' ? 'First-party API' : 'Cheapest endpoint'}
              {cacheHitPercent > 0 ? ` · ${cacheHitPercent}% cache hit` : ''}
              {batchPercent > 0 ? ` · ${batchPercent}% batch` : ''}
            </p>
          </div>
          {!workload && (
            <div className="flex gap-1" role="group" aria-label="Total tokens">
              {[1, 10, 100].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={volume === n}
                  className={volume === n ? 'pb-btn-primary pb-btn-sm' : 'pb-btn-secondary pb-btn-sm'}
                  onClick={() => {
                    setVolume(n);
                    syncUrl({ vol: n });
                  }}
                >
                  {n}M
                </button>
              ))}
            </div>
          )}
        </div>
        <CostPerformance
          models={evaluatedModels}
          costComparable={matrix.leaders.costComparable}
          benchmarkComparable={matrix.leaders.benchmarkComparable}
        />
        <p>
          Cost estimates use the selected workload and each endpoint’s supported cache and batch terms.{' '}
          <Link prefetch={false} className="text-[var(--pb-accent-text)]" href="/tools/cache-batch-calculator">
            Open Cache &amp; Batch calculator →
          </Link>
        </p>
      </section>

      {/* Qualifying Leaders Strip (suppressed on ties, missing data, or incompatible units) */}
      {(matrix.leaders.costLeaderSlug ||
        matrix.leaders.benchmarkLeaderSlug ||
        matrix.leaders.speedLeaderSlug ||
        matrix.leaders.valueLeaderSlug) && (
        <section
          aria-label="Qualifying comparison leaders"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs"
        >
          {matrix.leaders.costLeaderSlug ? (
            <div className="rounded-xl border border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[var(--pb-accent-text)]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Lowest Workload Cost
              </div>
              <p className="mt-1 font-semibold text-[var(--pb-ink)]">
                {leaderLookup(matrix.leaders.costLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.valueLeaderSlug ? (
            <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[var(--pb-ink)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--pb-accent-text)]" aria-hidden="true" /> Highest Score/$ Value
              </div>
              <p className="mt-1 font-semibold text-[var(--pb-ink)]">
                {leaderLookup(matrix.leaders.valueLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.benchmarkLeaderSlug ? (
            <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[var(--pb-ink)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--pb-accent-text)]" aria-hidden="true" /> Highest Recorded Composite Score
              </div>
              <p className="mt-1 font-semibold text-[var(--pb-ink)]">
                {leaderLookup(matrix.leaders.benchmarkLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.speedLeaderSlug ? (
            <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-3">
              <div className="flex items-center gap-1.5 font-bold text-[var(--pb-ink)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--pb-accent-text)]" aria-hidden="true" /> Highest Listed Throughput
              </div>
              <p className="mt-1 font-semibold text-[var(--pb-ink)]">
                {leaderLookup(matrix.leaders.speedLeaderSlug)}
              </p>
            </div>
          ) : null}
        </section>
      )}

      {/* Priority Tabs & Matrix Heading */}
      <div className="bench-title">
        <div>
          <h2>Model specifications &amp; evidence</h2>
          <p className="text-xs text-[var(--pb-ink-muted)] mt-1">
            Showing {matrix.rows.length} metrics
            {matrix.hiddenIdenticalCount > 0
              ? ` (${matrix.hiddenIdenticalCount} identical rows hidden)`
              : ''}
            . Unknown capabilities and missing metrics are preserved explicitly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDeployments((v) => !v)}
            aria-expanded={showDeployments}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-xs font-semibold text-[var(--pb-ink)] hover:bg-[var(--pb-surface-subtle)]"
          >
            <Server className="h-3.5 w-3.5" aria-hidden="true" />
            {showDeployments ? 'Hide all deployments' : 'Compare deployments / hosts'}
          </button>
          {dedicatedCanonicalHref ? (
            <Link prefetch={false} className="pb-btn-secondary pb-btn-sm" href={dedicatedCanonicalHref}>
              View A vs B report <ArrowRight size={15} />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Metric Priority Pills */}
      <div
        role="group"
        aria-label="Metric priority order"
        className="flex flex-wrap items-center gap-1.5 text-xs"
      >
        {PRIORITY_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={priority === opt.id}
            onClick={() => {
              setPriority(opt.id);
              syncUrl({ prio: opt.id });
            }}
            className={`min-h-9 rounded-full px-3 py-1 font-semibold transition-colors ${
              priority === opt.id
                ? 'bg-[var(--pb-accent)] text-white'
                : 'border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* P03-04 Same-model Deployment Comparison Panel */}
      {showDeployments ? (
        <section
          aria-label="Deployment comparison by hosting provider"
          className="pb-panel p-4 sm:p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-[var(--pb-ink)]">
              Same-Model Deployment Comparison (Re-evaluated for This Workload)
            </h3>
            <p className="text-xs text-[var(--pb-ink-muted)] mt-0.5">
              Compare official APIs, inference clouds, and routers hosting each compared model by
              sourced price, throughput, latency, evidence status, and workload total.
            </p>
          </div>
          <div className="space-y-4">
            {evaluatedModels.map((ev) => (
              <div key={ev.model.slug} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[var(--pb-ink)]">
                    {ev.model.name} ({ev.deployments.length} deployment
                    {ev.deployments.length === 1 ? '' : 's'})
                  </h4>
                  <Link
                    prefetch={false}
                    href={`/models/${ev.model.slug}#hosting-endpoints`}
                    className="text-xs font-semibold text-[var(--pb-accent-text)] hover:underline"
                  >
                    Full endpoint details →
                  </Link>
                </div>
                <div className="overflow-x-auto table-scroll-x rounded-xl border border-[var(--pb-border)]">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead className="bg-[var(--pb-surface-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--pb-ink-muted)]">
                      <tr>
                        <th scope="col" className="px-3 py-2">Serving Host</th>
                        <th scope="col" className="px-3 py-2">Type</th>
                        <th scope="col" className="px-3 py-2 text-right">In / Out ($/1M)</th>
                        <th scope="col" className="px-3 py-2 text-right">Speed / Latency</th>
                        <th scope="col" className="px-3 py-2">Evidence</th>
                        <th scope="col" className="px-3 py-2 text-right">Workload Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--pb-border)]">
                      {ev.deployments.map((dep, idx) => {
                        const isActive =
                          dep.host === ev.activeEndpoint.host &&
                          dep.providerType === ev.activeEndpoint.providerType;
                        return (
                          <tr
                            key={`${dep.host}-${idx}`}
                            className={isActive ? 'bg-[var(--pb-accent-soft)]' : 'bg-[var(--pb-surface)]'}
                          >
                            <th scope="row" className="px-3 py-2 font-semibold text-[var(--pb-ink)]">
                              {dep.host}
                              {isActive ? (
                                <span className="ml-1.5 rounded bg-[var(--pb-accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  Active
                                </span>
                              ) : null}
                            </th>
                            <td className="px-3 py-2 text-[var(--pb-ink-muted)]">{dep.providerType}</td>
                            <td className="px-3 py-2 text-right font-mono">
                              {dep.inputPer1M !== null && dep.outputPer1M !== null
                                ? `${fmtPrice(dep.inputPer1M)} / ${fmtPrice(dep.outputPer1M)}`
                                : 'Unknown'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[var(--pb-ink-muted)]">
                              {dep.tokPerSec !== null ? `${dep.tokPerSec} tok/s` : '—'} ·{' '}
                              {dep.latencyMs !== null ? `${dep.latencyMs} ms` : '—'}
                            </td>
                            <td className="px-3 py-2 text-[var(--pb-ink-muted)]">
                              {dep.evidenceStatus}
                              {dep.lastVerified ? ` · ${dep.lastVerified.slice(0, 10)}` : ''}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-[var(--pb-ink)]">
                              {dep.monthlyCost === null
                                ? 'Unavailable'
                                : dep.monthlyCost === 0 && dep.isFreeOffer
                                  ? '$0 (Free)'
                                  : fmtPrice(dep.monthlyCost)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Responsive Comparison Matrix Table */}
      <div className="matrix pb-scroll-x pb-panel" tabIndex={0} role="region" aria-label="Model specifications comparison">
        <table
          className="w-full text-left border-collapse text-xs sm:text-sm"
          style={{ minWidth: 220 + evaluatedModels.length * 165 }}
        >
          <caption className="sr-only">Side-by-side canonical model comparison matrix</caption>
          <thead>
            <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)]">
              <th scope="col" className="p-3 sm:p-4 font-bold text-[var(--pb-ink-muted)] w-52">
                Metric
              </th>
              {evaluatedModels.map((ev) => (
                <th key={ev.model.slug} scope="col" className="p-3 sm:p-4 align-top">
                  <div className="flex items-center gap-2">
                    <ProviderLogo
                      provider={ev.model.provider}
                      providerSlug={ev.model.providerSlug}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <Link
                        prefetch={false}
                        href={`/models/${ev.model.slug}`}
                        className="block font-bold text-[var(--pb-ink)] hover:underline truncate"
                      >
                        {ev.model.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-normal text-[var(--pb-ink-muted)]">
                        <Link
                          prefetch={false}
                          href={`/providers/${ev.model.providerSlug}`}
                          className="hover:underline"
                        >
                          {ev.model.provider}
                        </Link>
                        <ModelStatusBadge record={ev.model} />
                      </div>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pb-border)]">
            {matrix.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="p-3 sm:p-4 font-semibold text-[var(--pb-ink)] align-top">
                  <span>{row.label}</span>
                  {row.note ? (
                    <span className="block text-[11px] font-normal text-[var(--pb-ink-muted)] mt-0.5">
                      {row.note}
                    </span>
                  ) : null}
                </th>
                {row.cells.map((cell) => (
                  <td
                    key={cell.slug}
                    className={`p-3 sm:p-4 align-top font-mono text-xs ${
                      cell.isWinner
                        ? 'bg-[var(--pb-accent-soft)] font-bold text-[var(--pb-accent-text)]'
                        : cell.isWarning
                          ? 'bg-[var(--pb-estimated-soft)] text-[var(--pb-estimated)]'
                          : 'text-[var(--pb-ink)]'
                    }`}
                  >
                    {cell.display}
                  </td>
                ))}
              </tr>
            ))}

            {/* Navigation & Compatible P05 Calculator Links Row */}
            <tr className="bg-[var(--pb-surface-subtle)]">
              <th scope="row" className="p-3 sm:p-4 font-semibold text-[var(--pb-ink)] align-top">
                Model Links &amp; Calculators
              </th>
              {evaluatedModels.map((ev) => {
                const calcs = getCompatibleCalculatorLinksForDiscovery({
                  slug: ev.model.slug,
                  modality: ev.model.modality,
                  pricingUnit: ev.model.pricingUnit,
                  hasTokenRates: ev.activeEndpoint.hasPricingData,
                  readyCategories: ev.model.readyCategories,
                  isSelfHostable:
                    ev.model.selfHostable === 'yes_permissive' ||
                    ev.model.selfHostable === 'yes_restricted',
                }).slice(0, 3);
                return (
                  <td key={ev.model.slug} className="p-3 sm:p-4 align-top text-xs space-y-1.5">
                    <div className="flex flex-wrap gap-2 font-semibold">
                      <Link
                        prefetch={false}
                        href={`/models/${ev.model.slug}`}
                        className="text-[var(--pb-ink)] hover:underline"
                      >
                        Specs
                      </Link>
                      <Link
                        prefetch={false}
                        href={`/alternatives/${ev.model.slug}`}
                        className="text-[var(--pb-accent-text)] hover:underline"
                      >
                        Alternatives
                      </Link>
                      <Link
                        prefetch={false}
                        href={`/providers/${ev.model.providerSlug}`}
                        className="text-[var(--pb-ink-muted)] hover:underline"
                      >
                        Provider
                      </Link>
                    </div>
                    {calcs.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {calcs.map((c) => (
                          <Link
                            key={c.id}
                            prefetch={false}
                            href={c.href}
                            className="rounded border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--pb-ink-muted)] hover:border-[var(--pb-accent)] hover:text-[var(--pb-accent-text)]"
                          >
                            {c.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
