"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { recordRecentComparison } from '@/lib/workspaceActivity';
import { formatTokenPrice as fmtPrice } from '@/lib/formatPrice';
import { reportLink } from '@/lib/comparisonLinks';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Plus,
  Award,
  ArrowDownToLine,
  ArrowUpFromLine,
  Timer,
  Zap,
  Maximize2,
  Building2,
  Search,
  ChevronDown,
  ArrowRight,
  Check,
  X,
} from 'lucide-react';
import { isActivelyTrackedModel } from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';
import type { EndpointSelectionMode } from '../lib/endpointPricing';
import { normalizeProvider } from '../lib/taxonomy';
import { normalizeModelModality, pricingUnitLabel } from '../lib/modelTypes';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import { buildComparisonExportCsv } from '@/lib/comparisonExport';
import { triggerBrowserDownload } from '@/lib/browserDownload';

function fmtScore(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : 'N/A';
}

function fmtLatency(ms: unknown): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return 'N/A';
  return `${ms.toFixed(1)} ms`;
}

function fmtThroughput(tps: unknown, isNonGen?: boolean): string {
  if (isNonGen) return 'N/A';
  if (typeof tps !== 'number' || !Number.isFinite(tps) || tps <= 0) return 'N/A';
  return `${tps.toFixed(1)}`;
}

function fmtContext(ctx: unknown): string {
  if (typeof ctx === 'number' && Number.isFinite(ctx)) return String(ctx);
  if (typeof ctx === 'string' && ctx.trim()) {
    const numMatch = ctx.trim().match(/^([\d.]+)\s*[kK]/);
    if (numMatch) return String(Number(numMatch[1]));
    return ctx.trim();
  }
  return 'N/A';
}

function computeBlended3to1(input: unknown, output: unknown): number | null {
  if (
    typeof input === 'number' &&
    Number.isFinite(input) &&
    typeof output === 'number' &&
    Number.isFinite(output)
  ) {
    return (3 * input + output) / 4;
  }
  return null;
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

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++;
  }
  return i === needle.length;
}

function editDistanceWithin(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  const dp = Array.from({ length: b.length + 1 }, (_, idx) => idx);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    let rowMin = dp[0];
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > maxDist) return false;
  }
  return dp[b.length] <= maxDist;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scoreModelMatch(model: any, rawQuery: string): number {
  const normQuery = normalizeSearchText(rawQuery);
  const compactQuery = compactSearchText(rawQuery);
  if (!normQuery && !compactQuery) return 1;

  const name = String(model.name || '');
  const provider = normalizeProvider(model.provider).name;
  const family = String(model.family || '');
  const slug = String(model.slug || '');

  const normName = normalizeSearchText(name);
  const compactName = compactSearchText(name);
  const normFull = normalizeSearchText(`${name} ${provider} ${family} ${slug}`);
  const compactFull = compactSearchText(`${name}${provider}${family}${slug}`);
  const words = normFull.split(' ').filter(Boolean);

  if (compactName === compactQuery || normName === normQuery) return 1000;
  if (compactName.startsWith(compactQuery) || normName.startsWith(normQuery)) return 850;
  if (compactQuery.length >= 2 && compactName.includes(compactQuery)) return 720;
  if (normFull.includes(normQuery)) return 650;
  if (compactQuery.length >= 2 && compactFull.includes(compactQuery)) return 600;

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length > 0) {
    let matchedTokens = 0;
    let tokenBonus = 0;

    for (const tok of tokens) {
      const tokCompact = compactSearchText(tok);
      if (words.some((w) => w.startsWith(tok))) {
        matchedTokens++;
        tokenBonus += 45;
      } else if (normFull.includes(tok) || (tokCompact && compactFull.includes(tokCompact))) {
        matchedTokens++;
        tokenBonus += 30;
      } else if (
        tok.length >= 4 &&
        words.some((w) => editDistanceWithin(tok, w, tok.length >= 6 ? 2 : 1))
      ) {
        matchedTokens++;
        tokenBonus += 15;
      }
    }

    if (matchedTokens === tokens.length) {
      return 420 + tokenBonus;
    }
  }

  if (compactQuery.length >= 3 && isSubsequence(compactQuery, compactName)) {
    return 250 - Math.max(0, compactName.length - compactQuery.length);
  }

  if (
    compactQuery.length >= 4 &&
    words.some((w) => editDistanceWithin(compactQuery, w, compactQuery.length >= 6 ? 2 : 1))
  ) {
    return 180;
  }

  return 0;
}

interface SearchableModelSelectProps {
  id: string;
  label?: string;
  value: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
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
  placeholder = 'Search any model (e.g. gpt 6.2, fable, deepseek)...',
  compact = false,
}: SearchableModelSelectProps) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(24);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedModel = useMemo(
    () => models.find((m) => String(m.slug) === value),
    [models, value]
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

  // Clear the filter whenever the dropdown opens (render-phase adjustment
  // per React docs), and focus via effect (DOM side effect).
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
    ? `${selectedModel.name} (${normalizeProvider(selectedModel.provider).name} · Score ${fmtScore(
        selectedModel.score
      )})`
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
            if (!prev) { setQuery(''); setLimit(24); }
            return !prev;
          });
        }}
        className={`${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[44px] px-3 text-xs'
        } w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900 hover:border-slate-300 focus:border-slate-400 focus:outline-none cursor-pointer text-left`}
      >
        <span className="min-w-0 [overflow-wrap:anywhere] py-2 sm:hidden">{selectedModel?.name ?? 'Select a model'}</span>
        <span className="hidden truncate sm:block" title={displayLabel}>{selectedModel?.name ?? displayLabel}</span>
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
                  onChange(String(filtered[0].slug));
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
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <ul
            onScroll={({ currentTarget: list }) => {
              if (limit < filtered.length && list.scrollTop + list.clientHeight >= list.scrollHeight - 120) {
                setLimit(n => n + 24);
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
                const slug = String(m.slug);
                const isSelected = slug === value;
                const provName = normalizeProvider(m.provider).name;
                return (
                  <li key={slug} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(slug);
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
                          {provName} · Score {fmtScore(m.score)} · {fmtPrice(m.inputPer1M)}/
                          {fmtPrice(m.outputPer1M)}
                        </div>
                      </div>
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : null}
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

export function DynamicCompareClient({
  models,
  reportSlugs,
  initialSlugs,
  initialMode,
  initialVolume,
  workload,
  initialA,
  initialB,
  catalogVerifiedDate,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  reportSlugs: string[];
  initialSlugs: string[];
  initialVolume?: number;
  workload?: { input: number; output: number };
  initialMode?: EndpointSelectionMode;
  initialA?: string;
  initialB?: string;
  catalogVerifiedDate?: string;
}) {


  // Every lifecycle status is comparable, active models first.
  const trackedModels = useMemo(
    () =>
      [...models].sort(
        (a, b) =>
          Number(isActivelyTrackedModel(b)) -
          Number(isActivelyTrackedModel(a)),
      ),
    [models],
  );

  const sortedCatalog = useMemo(() => {
    return [...trackedModels].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [trackedModels]);

  const [modelASlug, setModelASlug] = useState<string>(() => {
    if (initialA && trackedModels.some((m) => String(m.slug) === initialA)) return initialA;
    if (initialSlugs[0] && trackedModels.some((m) => String(m.slug) === initialSlugs[0])) return initialSlugs[0];
    return String(sortedCatalog[0]?.slug || trackedModels[0]?.slug || '');
  });

  const [modelBSlug, setModelBSlug] = useState<string>(() => {
    if (initialB && initialB !== modelASlug && trackedModels.some((m) => String(m.slug) === initialB)) return initialB;
    if (initialSlugs[1] && initialSlugs[1] !== modelASlug && trackedModels.some((m) => String(m.slug) === initialSlugs[1])) return initialSlugs[1];
    const first = sortedCatalog.find(m => m.slug === modelASlug);
    const second = sortedCatalog.find(m =>
      m.provider !== first?.provider && m.modality === first?.modality &&
      m.inputPer1M != null && m.inputPer1M !== first?.inputPer1M &&
      m.outputPer1M != null && isActivelyTrackedModel(m)
    ) ?? sortedCatalog.find(m => m.slug !== modelASlug);
    return String(second?.slug || sortedCatalog[1]?.slug || trackedModels[1]?.slug || trackedModels[0]?.slug || '');
  });

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => initialSlugs.slice(2, 6));
  const [showAddRow, setShowAddRow] = useState<boolean>(initialSlugs.length > 2);

  useEffect(() => {
    const slugs = Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
    if (slugs.length < 2) return;
    const labels = slugs.map(slug => {
      const match = trackedModels.find(m => String(m.slug) === slug);
      return match?.name ? String(match.name) : slug;
    });
    const params = new URLSearchParams({ models: slugs.join(',') });
    recordRecentComparison(window.localStorage, {
      slugs,
      labels,
      href: `/compare?${params.toString()}`,
    });
  }, [modelASlug, modelBSlug, extraSlugs, trackedModels]);
  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => String(m.slug) !== modelASlug && String(m.slug) !== modelBSlug && !extraSlugs.includes(m.slug)
    );
    return String(unused?.slug || sortedCatalog[0]?.slug || '');
  });

  const [volume, setVolume] = useState(initialVolume ?? 1);
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>(initialMode ?? 'cheapest');
  const [exportError, setExportError] = useState<string | null>(null);

  // Prop-driven selection is already applied by the useState initializers
  // above (first paint is correct); no post-mount effect needed. (Removed:
  // the previous sync effect re-set identical values after mount.)

  const activeSlugs = useMemo(() => {
    return Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
  }, [modelASlug, modelBSlug, extraSlugs]);

  const comparedModels = useMemo(() => {
    return activeSlugs
      .map((slug) => trackedModels.find((m) => String(m.slug) === slug))
      .filter(Boolean)
      .map((m) => {
        const eff = endpointMode === 'cheapest' ? m.cheapest : m.official;
        const isNonGen = Boolean(m.isNonGenerative || eff.isNonGenerative);
        const rawSpeed = eff.tokPerSec ?? m.tokPerSec;
        const cleanSpeed =
          !isNonGen && typeof rawSpeed === 'number' && rawSpeed > 0 ? rawSpeed : null;
        const providerInfo = normalizeProvider(m.provider);
        const inputRate = eff.inputPer1M ?? m.inputPer1M;
        const outputRate = eff.outputPer1M ?? m.outputPer1M;
        const pricingUnit = m.pricingUnit ?? 'per_1m_tokens';
        return {
          ...m,
          modality: normalizeModelModality(m.modality),
          pricingUnit,
          providerName: providerInfo.name,
          providerSlug: providerInfo.slug,
          inputPer1M: inputRate,
          cachedInputPer1M: eff.cachedInputPer1M ?? m.cachedInputPer1M ?? null,
          batchDiscount: eff.batchDiscount ?? m.batchDiscount ?? null,
          outputPer1M: outputRate,
          blendedPer1M:
            pricingUnit === 'per_1m_tokens' ? computeBlended3to1(inputRate, outputRate) : null,
          tokPerSec: cleanSpeed,
          isNonGenerative: isNonGen,
          _activeLatencyMs: eff.latencyMs ?? m.latencyMs ?? null,
          _activeHost: eff.host || `${providerInfo.name} API Pricing`,
        };
      });
  }, [activeSlugs, trackedModels, endpointMode]);

  const modelA = useMemo(
    () => comparedModels[0] || trackedModels.find((m) => String(m.slug) === modelASlug),
    [trackedModels, modelASlug, comparedModels]
  );

  const modelB = useMemo(
    () => comparedModels[1] || trackedModels.find((m) => String(m.slug) === modelBSlug),
    [trackedModels, modelBSlug, comparedModels]
  );

  const comparedModalities = useMemo(
    () => new Set(comparedModels.map((m) => normalizeModelModality(m.modality))),
    [comparedModels]
  );
  const benchmarkComparisonAvailable = comparedModalities.size <= 1;

  const topScoreVal = useMemo(() => {
    if (!benchmarkComparisonAvailable || comparedModels.length < 2) return null;
    const scores = comparedModels
      .map((m) => (typeof m.score === 'number' && Number.isFinite(m.score) ? m.score : null))
      .filter((n): n is number => n !== null);
    return scores.length === comparedModels.length ? Math.max(...scores) : null;
  }, [comparedModels, benchmarkComparisonAvailable]);

  function handleCompareUrlSync(nextA: string, nextB: string, nextExtra: string[], mode = endpointMode, millions = volume) {
    const list = Array.from(new Set([nextA, nextB, ...nextExtra].filter(Boolean)));
    const params = new URLSearchParams();
    if (list.length > 0) params.set('models', list.join(','));
    params.set('mode', mode);
    params.set('volume', String(millions));
    if (workload) { params.set('workloadInput', String(workload.input)); params.set('workloadOutput', String(workload.output)); }
    if (nextA) params.set('a', nextA);
    if (nextB) params.set('b', nextB);
    window.history.replaceState(null, "", `/compare?${params.toString()}`);
  }

  function handleSwapModels() {
    setModelASlug(modelBSlug);
    setModelBSlug(modelASlug);
    handleCompareUrlSync(modelBSlug, modelASlug, extraSlugs);
  }

  function handleAddExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    if (extraSlugs.includes(slug) || extraSlugs.length >= 4) return;
    const updated = [...extraSlugs, slug];
    setExtraSlugs(updated);
    handleCompareUrlSync(modelASlug, modelBSlug, updated);
  }

  function handleRemoveExtraModel(slug: string) {
    const updated = extraSlugs.filter(s => s !== slug);
    setExtraSlugs(updated);
    handleCompareUrlSync(modelASlug, modelBSlug, updated);
  }

  const reports = useMemo(() => new Set(reportSlugs), [reportSlugs]);
  const dedicatedCanonicalHref = modelA && modelB
    ? reportLink(reports, modelA.slug, modelB.slug)
    : null;

  const mobileRows: [string, (m: (typeof comparedModels)[number]) => string][] = [
    ['Score', m => fmtScore(m.score)],
    ['Rate unit', m => pricingUnitLabel(m.pricingUnit)],
    ['Input', m => fmtPrice(m.inputPer1M)],
    ['Output', m => fmtPrice(m.outputPer1M)],
    ['Cached', m => fmtPrice(m.cachedInputPer1M)],
    ['3:1 blend', m => fmtPrice(m.blendedPer1M)],
    ['Tokens/s', m => fmtThroughput(m.tokPerSec, m.isNonGenerative)],
    ['Latency', m => fmtLatency(m._activeLatencyMs)],
    ['Context', m => fmtContext(m.contextWindow)],
    ['Batch', m => m.batchDiscount > 0 ? `−${Math.round(m.batchDiscount * 100)}%` : 'Standard'],
    ['Endpoint', m => m._activeHost || 'N/A'],
  ];
  function estimatedCost(m: typeof comparedModels[number]) {
    if (!workload) return m.blendedPer1M == null ? null : m.blendedPer1M * volume;
    if (m.pricingUnit !== 'per_1m_tokens' || m.inputPer1M == null || m.outputPer1M == null) return null;
    return (m.inputPer1M * workload.input + m.outputPer1M * workload.output) / 1e6;
  }
  const maxCost = Math.max(0, ...comparedModels.map(m => estimatedCost(m) ?? 0));

  function handleExportCsv() {
    setExportError(null);
    const csv = buildComparisonExportCsv({
      exportedAt: new Date().toISOString(),
      catalogVerifiedDate,
      endpointMode,
      workloadKind: workload ? 'saved-monthly' : 'token-volume',
      inputTokens: workload?.input ?? volume * 750_000,
      outputTokens: workload?.output ?? volume * 250_000,
      models: comparedModels.map(m => ({
        slug: m.slug, name: m.name, provider: m.providerName, modality: m.modality,
        endpoint: m._activeHost, rateUnit: pricingUnitLabel(m.pricingUnit).replace(/^\$\//, ''),
        inputRate: m.inputPer1M, outputRate: m.outputPer1M,
        cachedRate: m.cachedInputPer1M, blendedRate: m.blendedPer1M,
        estimatedCost: estimatedCost(m), score: m.score,
        tokensPerSecond: m.tokPerSec,
        latencyMs: typeof m._activeLatencyMs === 'number' && m._activeLatencyMs > 0 ? m._activeLatencyMs : null,
        context: m.contextWindow ?? null, batchDiscount: m.batchDiscount,
      })),
    });
    if (!triggerBrowserDownload(csv, 'promptbill-comparison.csv', 'text/csv;charset=utf-8')) {
      setExportError('Unable to download CSV in this browser. Please try again.');
    }
  }

  return (
    <section
      className="comparison bench"
    >
      {/* Selector & Mode Toolbar with Smart Searchable Dropdowns */}
      <div className="compare-controls space-y-3">
        <div className="bench-tools">
          <div className="model-pickers min-w-0 flex-1">
            <SearchableModelSelect
              id="pb-select-model-a"
              label="Model A"
              value={modelASlug}
              models={sortedCatalog.filter(m => m.slug !== modelBSlug && !extraSlugs.includes(m.slug))}
              placeholder="Type any model or provider (e.g. gpt 6.2, claude, gemini)..."
              onChange={(next) => {
                setModelASlug(next);
                handleCompareUrlSync(next, modelBSlug, extraSlugs);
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
              models={sortedCatalog.filter(m => m.slug !== modelASlug && !extraSlugs.includes(m.slug))}
              placeholder="Type any model or provider (e.g. fable, deepseek, qwen)..."
              onChange={(next) => {
                setModelBSlug(next);
                handleCompareUrlSync(modelASlug, next, extraSlugs);
              }}
            />
          </div>

          <div className="compare-options flex flex-wrap items-center gap-2 shrink-0">
            <EndpointModeSwitcher mode={endpointMode} onChange={mode => {
              setEndpointMode(mode);
              handleCompareUrlSync(modelASlug, modelBSlug, extraSlugs, mode);
            }} />

            <button
              type="button"
              aria-expanded={showAddRow}
              onClick={() => setShowAddRow((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddRow ? 'Hide extras' : 'Add model'}</span>
            </button>
          </div>
        </div>

        {showAddRow ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {extraSlugs.map((slug) => {
                const found = models.find((m) => String(m.slug) === slug);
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
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center text-slate-500 hover:text-slate-950 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {extraSlugs.length === 0 ? (
                <span className="text-slate-500">Search and add up to 4 extra models:</span>
              ) : null}
            </div>
            <div className="flex w-full max-w-sm items-center gap-2">
              <div className="flex-1">
                <SearchableModelSelect
                  id="pb-select-extra-model"
                  value={pickerSlug}
                  models={sortedCatalog.filter(m => !activeSlugs.includes(m.slug))}
                  placeholder="Type any model..."
                  compact
                  onChange={(next) => setPickerSlug(next)}
                />
              </div>
              <button
                type="button"
                disabled={extraSlugs.length >= 4} onClick={() => handleAddExtraModel(pickerSlug)}
                className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                {extraSlugs.length >= 4 ? "Limit reached" : "Add"}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {!benchmarkComparisonAvailable ? (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-950"
        >
          <strong>Different modalities:</strong> The selected models span{' '}
          {Array.from(comparedModalities).join(', ')} modalities. Their benchmark scores are shown
          individually, but score rankings and benchmark-based winner claims are disabled because
          these benchmarks are not directly comparable.
        </div>
      ) : null}

      <section className="cost-chart" aria-label="Token cost estimates">
        <div className="chart-top">
          <div>
            <h2>Estimated API cost</h2>
            <p>{workload ? 'Saved monthly workload' : 'USD'} for {workload ? (workload.input / 1e6).toLocaleString('en-US') : volume * 0.75}M input and {workload ? (workload.output / 1e6).toLocaleString('en-US') : volume * 0.25}M output tokens</p>
          </div>
          {!workload && <div role="group" aria-label="Total tokens">
            {[1, 10, 100].map(n => (
              <button type="button" key={n} aria-pressed={volume === n} onClick={() => {
                setVolume(n);
                handleCompareUrlSync(modelASlug, modelBSlug, extraSlugs, endpointMode, n);
              }}>{n}M</button>
            ))}
          </div>}
        </div>
        <div aria-live="polite">
          {comparedModels.map(m => (
            <div key={m.slug} className="cost-line">
              <Link prefetch={false} href={`/models/${m.slug}`}>{m.name} <ModelStatusBadge record={m} /></Link>
              <div aria-hidden="true"><i style={{width: maxCost ? `${100 * (estimatedCost(m) ?? 0) / maxCost}%` : '0%'}} /></div>
              <strong>{estimatedCost(m) == null ? 'N/A' : fmtPrice(estimatedCost(m))}</strong>
            </div>
          ))}
        </div>
        <p>Standard rates without caching or batch discounts. N/A indicates missing rates or other billing units. <Link prefetch={false} href="/calculator">Customize usage →</Link></p>
      </section>
      <div className="bench-title">
        <h2>Model specifications</h2>
        <button type="button" onClick={handleExportCsv} disabled={comparedModels.length === 0}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
          <ArrowDownToLine size={16} aria-hidden="true" /> Export CSV
        </button>
        {dedicatedCanonicalHref && <Link prefetch={false} className="report-link" href={dedicatedCanonicalHref}>View A vs B report <ArrowRight size={16}/></Link>}
      </div>
      <p className="mb-3 text-xs text-slate-600">CSV includes the selected models, endpoint policy, token totals and catalog estimates. Endpoint choices use a reference workload; cache, batch and tiered pricing are excluded from estimates.</p>
      {exportError && <p role="alert" className="mb-3 text-sm text-rose-700">{exportError}</p>}
      <div className="mobile-matrix sm:hidden">
        {comparedModels.length > 2 && <p className="mb-2 text-xs text-slate-600">Swipe across to see all {comparedModels.length} models.</p>}
        <div className="table-scroll-x rounded-2xl border border-slate-200 bg-white">
          <table className="pair-table" style={{ minWidth: 88 + comparedModels.length * 92 }}>
            <caption className="sr-only">Compare model metrics and endpoint prices</caption>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                {comparedModels.map(m => (
                  <th key={m.slug} scope="col">
                    <Link prefetch={false} href={`/models/${m.slug}`}>{m.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mobileRows.map(([label, format]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {comparedModels.map(m => <td key={m.slug}>{format(m)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="matrix hidden overflow-x-auto table-scroll-x sm:block">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70">
              <th className="py-3.5 px-4 sm:px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 w-44 sm:w-52">
                METRIC
              </th>
              {comparedModels.map((m) => (
                <th key={m.slug} className="py-3.5 px-4 sm:px-5 min-w-[180px]">
                  <div className="flex items-center gap-2">
                    <ProviderLogo
                      provider={m.providerName}
                      providerSlug={m.providerSlug}
                      modelId={m.id}
                      modelName={m.name}
                      modelSlug={m.slug}
                      size="xs"
                    />
                    <Link prefetch={false}
                      href={`/models/${m.slug}`}
                      className="text-xs sm:text-sm font-bold text-slate-950 hover:text-emerald-800"
                    >
                      {m.name}
                    </Link>
                    <ModelStatusBadge record={m} />
                  </div>
                  <div className="mt-0.5 pl-6 text-[11px] font-normal text-slate-500">
                    <Link prefetch={false}
                      href={`/providers/${m.providerSlug}`}
                      className="hover:text-emerald-800 hover:underline"
                    >
                      {m.providerName} API Pricing
                    </Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Award className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Benchmark Score</span>
                </span>
              </td>
              {comparedModels.map((m) => {
                const isTop =
                  topScoreVal !== null &&
                  typeof m.score === 'number' &&
                  m.score === topScoreVal;
                return (
                  <td
                    key={m.slug}
                    className={`py-3.5 px-4 sm:px-5 font-mono ${
                      isTop ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <span
                      className={`font-bold ${
                        isTop ? 'text-emerald-800' : 'text-slate-900'
                      }`}
                    >
                      {fmtScore(m.score)}
                    </span>
                    {isTop ? (
                      <span className="ml-2 inline-flex items-center rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-semibold text-white">
                        Top Score
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowDownToLine className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Input Cost</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtPrice(m.inputPer1M)} {pricingUnitLabel(m.pricingUnit).slice(1)}
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowUpFromLine className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Output Cost</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtPrice(m.outputPer1M)} {pricingUnitLabel(m.pricingUnit).slice(1)}
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowDownToLine className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Cached Input</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td key={m.slug} className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900">
                  {fmtPrice(m.cachedInputPer1M)} {pricingUnitLabel(m.pricingUnit).slice(1)}
                  <span className="block font-sans text-[11px] font-normal text-slate-600">
                    {typeof m.batchDiscount === 'number' && m.batchDiscount > 0
                      ? `Batch −${Math.round(m.batchDiscount * 100)}% when batch applies`
                      : 'Standard rate — no batch discount listed'}
                    {' · '}via {m._activeHost}
                  </span>
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Timer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Latency (avg)</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtLatency(m._activeLatencyMs)}
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Throughput (t/s)</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtThroughput(m.tokPerSec, m.isNonGenerative)}
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Maximize2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Context Window</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtContext(m.contextWindow)}
                </td>
              ))}
            </tr>

            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>Provider</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-medium text-slate-900"
                >
                  {m.providerName}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

    </section>
  );
}
