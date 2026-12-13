"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  ArrowUpRight,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import type { ModelEntry } from '../lib/catalog';
import { getActivelyTrackedModels, getModelStatusBadge } from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { normalizeProvider } from '../lib/taxonomy';
import { normalizeModelModality, pricingUnitLabel } from '../lib/modelTypes';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';

function fmtPrice(v: unknown): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'N/A';
  if (v === 0) return '$0.00';
  if (v < 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(2)}`;
}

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

function toCanonicalPairSlug(
  slugA: string,
  slugB: string,
  models: Array<{ slug?: unknown; rank?: unknown }>
): string {
  const rankMap = new Map<string, number>();
  for (const m of models) {
    if (m.slug && typeof m.rank === 'number' && Number.isFinite(m.rank)) {
      rankMap.set(String(m.slug), m.rank);
    }
  }
  const rA = rankMap.get(slugA) ?? 999999;
  const rB = rankMap.get(slugB) ?? 999999;
  if (rA !== rB) {
    return rA < rB ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
  }
  return [slugA, slugB].sort()[0] === slugA ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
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

  useEffect(() => {
    if (open) {
      setQuery('');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const displayLabel = selectedModel
    ? `${selectedModel.name} (${normalizeProvider(selectedModel.provider).name} · Score ${fmtScore(
        selectedModel.score
      )})`
    : 'Select a model...';

  return (
    <div ref={containerRef} className="relative space-y-1">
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
        onClick={() => setOpen((prev) => !prev)}
        className={`${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[44px] px-3 text-xs'
        } w-full inline-flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900 hover:border-slate-300 focus:border-slate-400 focus:outline-none cursor-pointer text-left`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-500 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden min-w-[260px]">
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
            role="listbox"
            className="max-h-64 overflow-y-auto divide-y divide-slate-50 py-1 text-xs"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-slate-500">
                No models matching &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((m) => {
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

function ScoreRing({
  score,
  isTopScore,
}: {
  score: number | null;
  isTopScore: boolean;
}) {
  const clamped =
    typeof score === 'number' && Number.isFinite(score)
      ? Math.max(0, Math.min(100, score))
      : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="6.5"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={isTopScore ? '#0d7a4a' : '#94a3b8'}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`text-base font-extrabold tracking-tight leading-none ${
            isTopScore ? 'text-emerald-800' : 'text-slate-900'
          }`}
        >
          {typeof score === 'number' && Number.isFinite(score) ? score.toFixed(1) : '—'}
        </span>
        {isTopScore ? (
          <span className="mt-1 rounded-full bg-emerald-800 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
            Top Score
          </span>
        ) : null}
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function DynamicCompareClient({
  models,
  initialSlugs,
  initialA,
  initialB,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  initialSlugs: string[];
  initialA?: string;
  initialB?: string;
}) {
  const router = useRouter();

  // Every lifecycle status is comparable, active models first.
  const trackedModels = useMemo(
    () =>
      [...models].sort(
        (a, b) =>
          Number(getActivelyTrackedModels([b]).length > 0) -
          Number(getActivelyTrackedModels([a]).length > 0),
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
    if (initialB && trackedModels.some((m) => String(m.slug) === initialB)) return initialB;
    if (initialSlugs[1] && trackedModels.some((m) => String(m.slug) === initialSlugs[1])) return initialSlugs[1];
    const second = sortedCatalog.find(
      (m) => String(m.slug) !== (initialA || initialSlugs[0] || sortedCatalog[0]?.slug)
    );
    return String(second?.slug || sortedCatalog[1]?.slug || trackedModels[1]?.slug || trackedModels[0]?.slug || '');
  });

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => initialSlugs.slice(2, 6));
  const [showAddRow, setShowAddRow] = useState<boolean>(initialSlugs.length > 2);
  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => String(m.slug) !== modelASlug && String(m.slug) !== modelBSlug
    );
    return String(unused?.slug || sortedCatalog[0]?.slug || '');
  });

  const [providerTab, setProviderTab] = useState<string>('ALL');
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');

  useEffect(() => {
    if (initialA && trackedModels.some((m) => String(m.slug) === initialA)) {
      setModelASlug(initialA);
    } else if (initialSlugs[0] && trackedModels.some((m) => String(m.slug) === initialSlugs[0])) {
      setModelASlug(initialSlugs[0]);
    }

    if (initialB && trackedModels.some((m) => String(m.slug) === initialB)) {
      setModelBSlug(initialB);
    } else if (initialSlugs[1] && trackedModels.some((m) => String(m.slug) === initialSlugs[1])) {
      setModelBSlug(initialSlugs[1]);
    }

    if (initialSlugs.length > 2) {
      setExtraSlugs(initialSlugs.slice(2, 6));
      setShowAddRow(true);
    }
  }, [initialA, initialB, initialSlugs, trackedModels]);

  const activeSlugs = useMemo(() => {
    return Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
  }, [modelASlug, modelBSlug, extraSlugs]);

  const comparedModels = useMemo(() => {
    return activeSlugs
      .map((slug) => trackedModels.find((m) => String(m.slug) === slug))
      .filter(Boolean)
      .map((m) => {
        const eff = getEffectiveModelRates(m as ModelEntry, endpointMode);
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
    return scores.length > 0 ? Math.max(...scores) : null;
  }, [comparedModels, benchmarkComparisonAvailable]);

  function handleCompareUrlSync(nextA: string, nextB: string, nextExtra: string[]) {
    const list = Array.from(new Set([nextA, nextB, ...nextExtra].filter(Boolean)));
    const params = new URLSearchParams();
    if (list.length > 0) params.set('models', list.join(','));
    if (nextA) params.set('a', nextA);
    if (nextB) params.set('b', nextB);
    router.replace(`/compare?${params.toString()}`, { scroll: false });
  }

  function handleSwapModels() {
    setModelASlug(modelBSlug);
    setModelBSlug(modelASlug);
    handleCompareUrlSync(modelBSlug, modelASlug, extraSlugs);
  }

  function handleAddExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    setExtraSlugs((prev) => {
      const updated = prev.includes(slug) ? prev : [...prev.slice(-3), slug];
      handleCompareUrlSync(modelASlug, modelBSlug, updated);
      return updated;
    });
  }

  function handleRemoveExtraModel(slug: string) {
    setExtraSlugs((prev) => {
      const updated = prev.filter((s) => s !== slug);
      handleCompareUrlSync(modelASlug, modelBSlug, updated);
      return updated;
    });
  }

  const popularMatchups = useMemo(() => {
    const top = sortedCatalog.slice(0, 8);
    const pairs: Array<{ a: (typeof top)[number]; b: (typeof top)[number] }> = [];
    for (let i = 0; i < top.length && pairs.length < 6; i++) {
      for (let j = i + 1; j < top.length && pairs.length < 6; j++) {
        if (normalizeModelModality(top[i].modality) !== normalizeModelModality(top[j].modality)) {
          continue;
        }
        pairs.push({ a: top[i], b: top[j] });
      }
    }
    return pairs;
  }, [sortedCatalog]);

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of sortedCatalog) {
      if (m.provider) set.add(normalizeProvider(m.provider).name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sortedCatalog]);

  const groupedMatchups = useMemo(() => {
    const filteredModels =
      providerTab === 'ALL'
        ? sortedCatalog
        : sortedCatalog.filter((m) => normalizeProvider(m.provider).name === providerTab);

    return filteredModels.slice(0, 12).map((primary) => {
      const opponents = sortedCatalog
          .filter(
            (other) =>
              String(other.slug) !== String(primary.slug) &&
              normalizeModelModality(other.modality) === normalizeModelModality(primary.modality)
          )
        .slice(0, 4);
      return {
        primary,
        opponents,
      };
    });
  }, [sortedCatalog, providerTab]);

  const dedicatedCanonicalHref =
    modelA && modelB && String(modelA.slug) !== String(modelB.slug)
      ? `/compare/${toCanonicalPairSlug(String(modelA.slug), String(modelB.slug), trackedModels)}`
      : null;

  const geoVerdict = useMemo(() => {
    if (!modelA || !modelB || String(modelA.slug) === String(modelB.slug)) return null;
    const pairHasSameModality =
      normalizeModelModality(modelA.modality) === normalizeModelModality(modelB.modality);
    const scoreA =
      pairHasSameModality && typeof modelA.score === 'number' ? modelA.score : null;
    const scoreB =
      pairHasSameModality && typeof modelB.score === 'number' ? modelB.score : null;
    const scoreLeader =
      scoreA !== null && scoreB !== null
        ? scoreA >= scoreB
          ? modelA
          : modelB
        : null;
    const scoreRunnerUp = scoreLeader
      ? scoreLeader.slug === modelA.slug
        ? modelB
        : modelA
      : null;

    const blendA = modelA.blendedPer1M;
    const blendB = modelB.blendedPer1M;
    const blendedTie =
      modelA.pricingUnit === 'per_1m_tokens' &&
      modelB.pricingUnit === 'per_1m_tokens' &&
      blendA !== null &&
      blendB !== null &&
      Math.abs(blendA - blendB) < 1e-6;
    const cheaperModel =
      blendedTie ||
      modelA.pricingUnit !== 'per_1m_tokens' ||
      modelB.pricingUnit !== 'per_1m_tokens' ||
      blendA === null ||
      blendB === null
        ? null
        : blendA < blendB
        ? modelA
        : modelB;

    return {
      scoreLeader,
      scoreRunnerUp,
      cheaperModel,
      blendedTie,
      pairHasSameModality,
      modeLabel: endpointMode === 'official' ? 'First-Party Official API' : 'Cheapest Endpoint',
    };
  }, [modelA, modelB, endpointMode]);

  const cardModels = comparedModels.slice(0, 2);

  return (
    <section
      className="space-y-6 pb-14"
    >
      {/* Toolbar only: the single page heading and summary live in compare/page.tsx. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-700 sm:text-sm">
          Evaluating <strong className="text-slate-950">{trackedModels.length} models</strong> across every lifecycle status — pick any two, then open the full head-to-head report below.
        </p>
        <Link
          href="/leaderboard"
          className="inline-flex min-h-[44px] items-center rounded-full px-2 text-xs font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
        >
          ← Back to Leaderboard
        </Link>
      </div>

      {/* Selector & Mode Toolbar with Smart Searchable Dropdowns */}
      <div className="space-y-3 border-b border-slate-200 pb-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2.5 flex-1">
            <SearchableModelSelect
              id="pb-select-model-a"
              label="Select Model A"
              value={modelASlug}
              models={sortedCatalog}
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
              label="Select Model B"
              value={modelBSlug}
              models={sortedCatalog}
              placeholder="Type any model or provider (e.g. fable, deepseek, qwen)..."
              onChange={(next) => {
                setModelBSlug(next);
                handleCompareUrlSync(modelASlug, next, extraSlugs);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />

            <button
              type="button"
              onClick={() => setShowAddRow((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Model</span>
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
            <div className="flex items-center gap-2 min-w-[260px]">
              <div className="flex-1">
                <SearchableModelSelect
                  id="pb-select-extra-model"
                  value={pickerSlug}
                  models={sortedCatalog}
                  placeholder="Type any model..."
                  compact
                  onChange={(next) => setPickerSlug(next)}
                />
              </div>
              <button
                type="button"
                onClick={() => handleAddExtraModel(pickerSlug)}
                className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Add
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

      {/* Two Summary Cards with Circular Score Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cardModels.map((m) => {
          const isTop =
            topScoreVal !== null &&
            typeof m.score === 'number' &&
            m.score === topScoreVal;
          return (
            <div
              key={m.slug}
              className="flex items-center gap-4 border-t border-slate-200 px-1 py-4 sm:gap-5"
            >
              <ProviderLogo
                provider={m.providerName}
                providerSlug={m.providerSlug}
                modelId={m.id}
                modelName={m.name}
                modelSlug={m.slug}
                size="md"
              />
              <ScoreRing score={m.score} isTopScore={isTop} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/models/${m.slug}`}
                    className="truncate text-base sm:text-lg font-bold text-slate-950 hover:text-emerald-800"
                  >
                    {m.name} • {m.providerName}
                  </Link>
                  <ModelStatusBadge record={m} />
                </div>
                <div className="text-[11px] font-medium text-slate-500">
                  API Cost Summary
                </div>
                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-0.5 font-mono text-sm sm:text-[15px] font-bold text-slate-950">
                  <span>
                    {fmtPrice(m.inputPer1M)} input · {pricingUnitLabel(m.pricingUnit)}
                  </span>
                  <span>
                    {fmtPrice(m.outputPer1M)} output · {pricingUnitLabel(m.pricingUnit)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison matrix: stacked per-metric rows on mobile (no horizontal
          scrollbar), full table from sm up. */}
      <div className="border-y border-slate-200 sm:hidden">
        <div className="space-y-3 p-3">
          {comparedModels.map((m) => (
            <article key={m.slug} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex items-center gap-2">
                <ProviderLogo provider={m.providerName} providerSlug={m.providerSlug} modelId={m.id} modelName={m.name} modelSlug={m.slug} size="sm" />
                <Link href={`/models/${m.slug}`} className="min-h-[40px] min-w-0 flex-1 truncate text-sm font-bold text-slate-950 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
                  {m.name}
                </Link>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <div><dt className="font-bold text-slate-700">Score</dt><dd className="font-mono font-bold text-slate-950">{fmtScore(m.score)}</dd></div>
                <div><dt className="font-bold text-slate-700">Blended</dt><dd className="font-mono font-bold text-slate-950">{fmtPrice(m.blendedPer1M)}</dd></div>
                <div><dt className="font-bold text-slate-700">Input</dt><dd className="font-mono text-slate-900">{fmtPrice(m.inputPer1M)}</dd></div>
                <div><dt className="font-bold text-slate-700">Cached</dt><dd className="font-mono text-slate-900">{fmtPrice(m.cachedInputPer1M)}</dd></div>
                <div><dt className="font-bold text-slate-700">Output</dt><dd className="font-mono text-slate-900">{fmtPrice(m.outputPer1M)}</dd></div>
                <div><dt className="font-bold text-slate-700">Speed</dt><dd className="font-mono text-slate-900">{fmtThroughput(m.tokPerSec, m.isNonGenerative)} tok/s · {fmtLatency(m._activeLatencyMs)}</dd></div>
                <div><dt className="font-bold text-slate-700">Context</dt><dd className="font-mono text-slate-900">{fmtContext(m.contextWindow)}</dd></div>
                <div><dt className="font-bold text-slate-700">Batch</dt><dd className="text-slate-900">{typeof m.batchDiscount === 'number' && m.batchDiscount > 0 ? `−${Math.round(m.batchDiscount * 100)}%` : 'Standard rate'}</dd></div>
              </dl>
              <p className="mt-1.5 text-[11px] text-slate-600">via {m._activeHost}</p>
            </article>
          ))}
        </div>
      </div>
      <div className="hidden overflow-x-auto table-scroll-x border-y border-slate-200 sm:block">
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
                    <Link
                      href={`/models/${m.slug}`}
                      className="text-xs sm:text-sm font-bold text-slate-950 hover:text-emerald-800"
                    >
                      {m.name}
                    </Link>
                    <ModelStatusBadge record={m} />
                  </div>
                  <div className="mt-0.5 pl-6 text-[11px] font-normal text-slate-500">
                    <Link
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
                  {fmtPrice(m.inputPer1M)} / {pricingUnitLabel(m.pricingUnit)}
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
                  {fmtPrice(m.outputPer1M)} / {pricingUnitLabel(m.pricingUnit)}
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
                  {fmtPrice(m.cachedInputPer1M)} / {pricingUnitLabel(m.pricingUnit)}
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

      {/* Summary verdict & detailed comparison CTA banner */}
      {dedicatedCanonicalHref && modelA && modelB && geoVerdict ? (
        <article
          className="rounded-xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/70 via-white to-slate-50 p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {modelA.name} vs {modelB.name} · {geoVerdict.modeLabel} Verdict
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed">
              {!geoVerdict.pairHasSameModality ? (
                <>Benchmark results are not directly comparable across {modelA.modality} and {modelB.modality} modalities.</>
              ) : geoVerdict.scoreLeader && geoVerdict.scoreRunnerUp ? (
                <>
                  <strong>{geoVerdict.scoreLeader.name}</strong> leads on benchmark accuracy (
                  {fmtScore(geoVerdict.scoreLeader.score)} vs {fmtScore(geoVerdict.scoreRunnerUp.score)})
                </>
              ) : (
                <>Benchmark comparison pending because scores are not available for both models.</>
              )}
              {geoVerdict.blendedTie
                ? ` ${modelA.name} and ${modelB.name} tie on 3:1 blended token pricing (${fmtPrice(modelA.blendedPer1M)}/1M vs ${fmtPrice(modelB.blendedPer1M)}/1M). Neither model is cheaper on this basis.`
                : geoVerdict.cheaperModel
                ? ` ${geoVerdict.cheaperModel.name} offers lower 3:1 blended token pricing (${fmtPrice(modelA.blendedPer1M)}/1M vs ${fmtPrice(modelB.blendedPer1M)}/1M).`
                : ''}
            </p>
            <p className="text-xs text-slate-600">
              Open the full head-to-head report for category winners, workload spend simulators,
              latency race benchmarks, and specification tables.
            </p>
          </div>

          <Link
            href={dedicatedCanonicalHref}
            aria-label={`Open Full Head-to-Head Report: ${modelA.name} vs ${modelB.name}`}
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-emerald-950 bg-emerald-900 px-6 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-950 sm:text-base"
          >
            <span>Open Full Head-to-Head Report</span>
            <span className="hidden font-semibold text-emerald-100 sm:inline">{modelA.name} vs {modelB.name}</span>
            <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        </article>
      ) : null}

      {/* Popular & Trending Matchups */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-950">Popular &amp; Trending Matchups</h2>
          {dedicatedCanonicalHref && modelA && modelB ? (
            <Link
              href={dedicatedCanonicalHref}
              className="inline-flex min-h-[44px] items-center rounded-full border-2 border-emerald-900 bg-emerald-900 px-4 text-xs font-extrabold text-white hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
            >
              Open Full Head-to-Head Report: {modelA.name} vs {modelB.name} →
            </Link>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {popularMatchups.map(({ a, b }) => {
            const pairHref = `/compare/${toCanonicalPairSlug(
              String(a.slug),
              String(b.slug),
              trackedModels
            )}`;
            return (
              <div
                key={`${a.slug}-${b.slug}`}
                className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <Link
                    href={pairHref}
                    className="text-xs sm:text-sm font-bold text-slate-950 hover:text-emerald-800"
                  >
                    {a.name} vs. {b.name}
                  </Link>
                  <div className="text-[11px] font-mono text-slate-600">
                    Score {a.score === null ? 'Unbenchmarked' : fmtScore(a.score)} vs{' '}
                    {b.score === null ? 'Unbenchmarked' : fmtScore(b.score)} ·{' '}
                    {fmtPrice(a.inputPer1M)}/{fmtPrice(a.outputPer1M)} vs {fmtPrice(b.inputPer1M)}/
                    {fmtPrice(b.outputPer1M)} {pricingUnitLabel(a.pricingUnit)}
                  </div>
                  {(getModelStatusBadge(a) || getModelStatusBadge(b)) && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <ModelStatusBadge record={a} />
                      <ModelStatusBadge record={b} />
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setModelASlug(String(a.slug));
                      setModelBSlug(String(b.slug));
                      handleCompareUrlSync(String(a.slug), String(b.slug), extraSlugs);
                    }}
                    className="text-left text-xs font-semibold text-slate-700 hover:text-slate-950 hover:underline cursor-pointer"
                  >
                    Load above ↑
                  </button>
                  <Link
                    href={pairHref}
                    aria-label={`Open Full Head-to-Head Report: ${a.name} vs ${b.name}`}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-emerald-900 bg-emerald-900 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
                  >
                    Open Full Head-to-Head Report →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* All Head-to-Head Model Matchups */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              All Head-to-Head Model Matchups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grouped by primary model with scores, official API pricing, and throughput.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Filter matchups by provider">
            <button
              type="button"
              aria-pressed={providerTab === 'ALL'}
              onClick={() => setProviderTab('ALL')}
              className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                providerTab === 'ALL'
                  ? 'bg-slate-950 text-white'
                  : 'border border-slate-300 bg-white text-slate-800 hover:border-slate-950 hover:text-slate-950'
              }`}
            >
              All
            </button>
            {providers.map((prov) => (
              <button
                key={prov}
                type="button"
                aria-pressed={providerTab === prov}
                onClick={() => setProviderTab(prov)}
                className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  providerTab === prov
                    ? 'bg-emerald-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-800 hover:border-emerald-800 hover:text-emerald-950'
                }`}
              >
                {prov}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedMatchups.map(({ primary, opponents }) => (
            <div
              key={primary.slug}
              className="rounded-xl border border-slate-200/80 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-950">
                  {primary.name} Comparisons
                  <ModelStatusBadge record={primary} />
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  Score {primary.score === null ? 'Unbenchmarked' : fmtScore(primary.score)} ·{' '}
                  {fmtPrice(primary.inputPer1M)}/{fmtPrice(primary.outputPer1M)}{' '}
                  {pricingUnitLabel(primary.pricingUnit)}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {opponents.map((opp) => {
                  const pairHref = `/compare/${toCanonicalPairSlug(
                    String(primary.slug),
                    String(opp.slug),
                    trackedModels
                  )}`;
                  return (
                    <li key={opp.slug} className="flex items-center justify-between gap-2">
                      <Link
                        href={pairHref}
                        className="font-semibold text-slate-700 hover:text-emerald-800"
                      >
                        {primary.name} vs. {opp.name}
                      </Link>
                      <span className="font-mono text-[11px] text-slate-600 shrink-0">
                        {fmtScore(primary.score)} vs {fmtScore(opp.score)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
