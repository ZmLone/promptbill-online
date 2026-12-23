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

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setQuery('');
  }

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const displayLabel = selectedModel
    ? `${selectedModel.name} (${selectedModel.provider} · Score ${fmtScore(selectedModel.score)})`
    : 'Select a model...';

  return (
    <div ref={containerRef} className="relative min-w-0 space-y-1">
      {label ? (
        <label htmlFor={id} className="block text-[11px] font-semibold text-slate-600">
          {label}
        </label>
      ) : null}

      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => {
            if (!prev) {
              setQuery('');
              setLimit(24);
            }
            return !prev;
          });
        }}
        className={`${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[44px] px-3 text-xs'
        } w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900 hover:border-slate-300 focus:border-slate-400 focus:outline-none cursor-pointer text-left`}
      >
        <span className="min-w-0 [overflow-wrap:anywhere] py-2 sm:hidden">
          {selectedModel?.name ?? 'Select a model'}
        </span>
        <span className="hidden truncate sm:block" title={displayLabel}>
          {selectedModel?.name ?? displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 bg-slate-50/70">
            <Search className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false);
                if (e.key === 'Enter' && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0].slug);
                  setOpen(false);
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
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
            role="listbox"
            className="max-h-64 overflow-y-auto divide-y divide-slate-50 py-1 text-xs"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-slate-500">
                No models matching &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.slice(0, limit).map((m) => {
                const isSelected = m.slug === value;
                return (
                  <li key={m.slug} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(m.slug);
                        setOpen(false);
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50/80 font-semibold text-emerald-950'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-600">
                          {m.provider} · {m.modality} · Score {fmtScore(m.score)} ·{' '}
                          {m.pricingUnit === 'per_1m_tokens'
                            ? `${fmtPrice(m.inputPer1M)}/${fmtPrice(m.outputPer1M)}`
                            : m.pricingUnit.replace(/_/g, ' ')}
                        </div>
                      </div>
                      {isSelected ? <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> : null}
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
      window.history.replaceState(null, '', buildCurrentCompareHref(overrides));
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

  const maxCost = useMemo(
    () =>
      Math.max(
        0,
        ...evaluatedModels.map((e) =>
          e.activeEndpoint.monthlyCost !== null ? e.activeEndpoint.monthlyCost : 0,
        ),
      ),
    [evaluatedModels],
  );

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
    setModelASlug(valid[0]);
    setModelBSlug(valid[1]);
    setExtraSlugs(valid.slice(2, 6));
    setShowAddRow(valid.length > 2);
    setEndpointMode(item.endpointMode);
    setVolume(item.volumeM);
    setCacheHitPercent(item.cacheHitPercent);
    setBatchPercent(item.batchPercent);
    setDiffOnly(item.diffOnly);
    setPriority((item.priority as ComparisonPriority) || 'all');
    syncUrl({
      a: valid[0],
      b: valid[1],
      extras: valid.slice(2, 6),
      mode: item.endpointMode,
      vol: item.volumeM,
      cache: item.cacheHitPercent,
      batch: item.batchPercent,
      diff: item.diffOnly,
      prio: (item.priority as ComparisonPriority) || 'all',
    });
    setShowSavedPanel(false);
    setStatusMessage(`Loaded saved comparison: ${item.name}`);
    window.setTimeout(() => setStatusMessage(null), 2200);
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
      <div className="compare-controls space-y-3 border border-slate-200 bg-white">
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
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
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
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddRow ? 'Hide extras' : `Add model (${activeSlugs.length}/6)`}</span>
            </button>
          </div>
        </div>

        {/* Add up to 4 extra models (6 total) */}
        {showAddRow ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {extraSlugs.map((slug) => {
                const found = models.find((m) => m.slug === slug);
                return (
                  <span
                    key={slug}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-800"
                  >
                    <span>{found?.name || slug}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraModel(slug)}
                      aria-label={`Remove ${found?.name || slug}`}
                      className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center text-slate-500 hover:text-slate-950 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {extraSlugs.length === 0 ? (
                <span className="text-slate-500">Add up to 4 extra models (6 total):</span>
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
                className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {extraSlugs.length >= 4 ? 'Limit reached' : 'Add'}
              </button>
            </div>
          </div>
        ) : null}

        {/* P03-02 / P03-04 Action Bar: Cache/Batch assumptions, Saved Comparisons, Share, CSV */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span>Cache hit:</span>
              <select
                aria-label="Prompt cache hit percentage"
                value={cacheHitPercent}
                onChange={(e) => {
                  const next = Number(e.target.value) || 0;
                  setCacheHitPercent(next);
                  syncUrl({ cache: next });
                }}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono"
              >
                {[0, 25, 50, 75, 90].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <span>Batch share:</span>
              <select
                aria-label="Batch API share percentage"
                value={batchPercent}
                onChange={(e) => {
                  const next = Number(e.target.value) || 0;
                  setBatchPercent(next);
                  syncUrl({ batch: next });
                }}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono"
              >
                {[0, 25, 50, 75, 100].map((v) => (
                  <option key={v} value={v}>
                    {v}%
                  </option>
                ))}
              </select>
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
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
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
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              Saved ({savedList.length})
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Share link
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-800 px-3 font-semibold text-white hover:bg-emerald-900"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {statusMessage ? (
          <p role="status" className="text-xs font-medium text-emerald-800">
            {statusMessage}
          </p>
        ) : null}

        {/* Saved Comparisons Drawer */}
        {showSavedPanel ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                placeholder="Name this comparison (optional)"
                aria-label="Name for saved comparison"
                className="min-h-9 flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleSaveComparison}
                className="min-h-9 rounded-lg bg-slate-900 px-3 font-semibold text-white hover:bg-slate-800"
              >
                Save current comparison
              </button>
            </div>
            {savedList.length === 0 ? (
              <p className="text-slate-600">
                No saved comparisons yet. Saved comparisons stay locally in your browser.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {savedList.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => handleLoadSaved(item)}
                        className="font-semibold text-slate-900 hover:text-emerald-800 hover:underline text-left"
                      >
                        {item.name}
                      </button>
                      <p className="text-[11px] text-slate-500">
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
                      className="inline-flex min-h-8 min-w-8 items-center justify-center rounded text-slate-500 hover:bg-rose-50 hover:text-rose-700"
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
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950 space-y-1"
        >
          {matrix.leaders.incompatibilityNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}

      {/* Workload Cost Bar Chart (re-evaluated per endpoint for THIS workload) */}
      <section className="cost-chart" aria-label="Workload-evaluated API cost estimates">
        <div className="chart-top">
          <div>
            <h2>Estimated API cost ({endpointMode === 'first-party' ? 'Official API' : 'Cheapest endpoint for this workload'})</h2>
            <p>
              {workload ? 'Saved monthly workload' : 'USD'} for{' '}
              {(compareWorkload.monthlyInputTokens / 1e6).toLocaleString('en-US')}M input and{' '}
              {(compareWorkload.monthlyOutputTokens / 1e6).toLocaleString('en-US')}M output tokens
              {cacheHitPercent > 0 ? ` · ${cacheHitPercent}% cache hit` : ''}
              {batchPercent > 0 ? ` · ${batchPercent}% batch` : ''}
            </p>
          </div>
          {!workload ? (
            <div role="group" aria-label="Total tokens">
              {[1, 10, 100].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={volume === n}
                  onClick={() => {
                    setVolume(n);
                    syncUrl({ vol: n });
                  }}
                >
                  {n}M
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div aria-live="polite">
          {evaluatedModels.map((ev) => {
            const cost = ev.activeEndpoint.monthlyCost;
            return (
              <div key={ev.model.slug} className="cost-line">
                <div className="min-w-0">
                  <Link prefetch={false} href={`/models/${ev.model.slug}`}>
                    {ev.model.name} <ModelStatusBadge record={ev.model} />
                  </Link>
                  <span className="block text-[11px] font-normal text-teal-100/80">
                    via {ev.activeEndpoint.host} ({ev.activeEndpoint.providerType})
                  </span>
                </div>
                <div aria-hidden="true">
                  <i style={{ width: maxCost && cost !== null ? `${(100 * cost) / maxCost}%` : '0%' }} />
                </div>
                <strong>
                  {cost === null
                    ? 'Unavailable'
                    : cost === 0 && ev.activeEndpoint.isFreeOffer
                      ? '$0 (Free)'
                      : fmtPrice(cost)}
                </strong>
              </div>
            );
          })}
        </div>
        <p>
          Deployments are re-evaluated for the selected workload and cache/batch percentages.
          Unavailable indicates missing rates or non-token billing units (never treated as $0).{' '}
          <Link prefetch={false} href="/tools/cache-batch-calculator">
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
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Lowest Workload Cost
              </div>
              <p className="mt-1 font-semibold text-slate-900">
                {leaderLookup(matrix.leaders.costLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.valueLeaderSlug ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Trophy className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> Highest Score/$ Value
              </div>
              <p className="mt-1 font-semibold text-slate-900">
                {leaderLookup(matrix.leaders.valueLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.benchmarkLeaderSlug ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Trophy className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> Highest Composite Score
              </div>
              <p className="mt-1 font-semibold text-slate-900">
                {leaderLookup(matrix.leaders.benchmarkLeaderSlug)}
              </p>
            </div>
          ) : null}
          {matrix.leaders.speedLeaderSlug ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Trophy className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> Fastest Measured Speed
              </div>
              <p className="mt-1 font-semibold text-slate-900">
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
          <p className="text-xs text-slate-600 mt-1">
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
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Server className="h-3.5 w-3.5" aria-hidden="true" />
            {showDeployments ? 'Hide all deployments' : 'Compare deployments / hosts'}
          </button>
          {dedicatedCanonicalHref ? (
            <Link prefetch={false} className="report-link text-xs font-semibold text-emerald-800 inline-flex items-center gap-1 hover:underline" href={dedicatedCanonicalHref}>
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
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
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
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-950">
              Same-Model Deployment Comparison (Re-evaluated for This Workload)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Compare official APIs, inference clouds, and routers hosting each compared model by
              sourced price, throughput, latency, evidence status, and workload total.
            </p>
          </div>
          <div className="space-y-4">
            {evaluatedModels.map((ev) => (
              <div key={ev.model.slug} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    {ev.model.name} ({ev.deployments.length} deployment
                    {ev.deployments.length === 1 ? '' : 's'})
                  </h4>
                  <Link
                    prefetch={false}
                    href={`/models/${ev.model.slug}#hosting-endpoints`}
                    className="text-xs font-semibold text-emerald-800 hover:underline"
                  >
                    Full endpoint details →
                  </Link>
                </div>
                <div className="overflow-x-auto table-scroll-x rounded-xl border border-slate-200">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th scope="col" className="px-3 py-2">Serving Host</th>
                        <th scope="col" className="px-3 py-2">Type</th>
                        <th scope="col" className="px-3 py-2 text-right">In / Out ($/1M)</th>
                        <th scope="col" className="px-3 py-2 text-right">Speed / Latency</th>
                        <th scope="col" className="px-3 py-2">Evidence</th>
                        <th scope="col" className="px-3 py-2 text-right">Workload Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ev.deployments.map((dep, idx) => {
                        const isActive =
                          dep.host === ev.activeEndpoint.host &&
                          dep.providerType === ev.activeEndpoint.providerType;
                        return (
                          <tr
                            key={`${dep.host}-${idx}`}
                            className={isActive ? 'bg-emerald-50/50' : 'bg-white'}
                          >
                            <th scope="row" className="px-3 py-2 font-semibold text-slate-900">
                              {dep.host}
                              {isActive ? (
                                <span className="ml-1.5 rounded bg-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  Active
                                </span>
                              ) : null}
                            </th>
                            <td className="px-3 py-2 text-slate-700">{dep.providerType}</td>
                            <td className="px-3 py-2 text-right font-mono">
                              {dep.inputPer1M !== null && dep.outputPer1M !== null
                                ? `${fmtPrice(dep.inputPer1M)} / ${fmtPrice(dep.outputPer1M)}`
                                : 'Unknown'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-700">
                              {dep.tokPerSec !== null ? `${dep.tokPerSec} tok/s` : '—'} ·{' '}
                              {dep.latencyMs !== null ? `${dep.latencyMs} ms` : '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-600">
                              {dep.evidenceStatus}
                              {dep.lastVerified ? ` · ${dep.lastVerified.slice(0, 10)}` : ''}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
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
      <div className="matrix overflow-x-auto table-scroll-x rounded-2xl border border-slate-200 bg-white">
        <table
          className="w-full text-left border-collapse text-xs sm:text-sm"
          style={{ minWidth: 220 + evaluatedModels.length * 165 }}
        >
          <caption className="sr-only">Side-by-side canonical model comparison matrix</caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80">
              <th scope="col" className="p-3 sm:p-4 font-bold text-slate-700 w-52">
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
                        className="block font-bold text-slate-950 hover:underline truncate"
                      >
                        {ev.model.name}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-normal text-slate-600">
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
          <tbody className="divide-y divide-slate-100">
            {matrix.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="p-3 sm:p-4 font-semibold text-slate-800 align-top">
                  <span>{row.label}</span>
                  {row.note ? (
                    <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                      {row.note}
                    </span>
                  ) : null}
                </th>
                {row.cells.map((cell) => (
                  <td
                    key={cell.slug}
                    className={`p-3 sm:p-4 align-top font-mono text-xs ${
                      cell.isWinner
                        ? 'bg-emerald-50/70 font-bold text-emerald-950'
                        : cell.isWarning
                          ? 'bg-amber-50/60 text-amber-950'
                          : 'text-slate-800'
                    }`}
                  >
                    {cell.display}
                  </td>
                ))}
              </tr>
            ))}

            {/* Navigation & Compatible P05 Calculator Links Row */}
            <tr className="bg-slate-50/50">
              <th scope="row" className="p-3 sm:p-4 font-semibold text-slate-800 align-top">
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
                        className="text-slate-900 hover:underline"
                      >
                        Specs
                      </Link>
                      <Link
                        prefetch={false}
                        href={`/alternatives/${ev.model.slug}`}
                        className="text-emerald-800 hover:underline"
                      >
                        Alternatives
                      </Link>
                      <Link
                        prefetch={false}
                        href={`/providers/${ev.model.providerSlug}`}
                        className="text-slate-700 hover:underline"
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
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-emerald-700 hover:text-emerald-900"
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
