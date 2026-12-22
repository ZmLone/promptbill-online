'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { calculateModelCost, parseContextTokens, formatCurrency } from '../lib/pricingEngine';
import { modelSupportsModality, normalizeModelPricingUnit } from '../lib/modelTypes';
import type { LlmSelectorModel } from '../lib/llmSelectorData';
import CalculatorActionBar from './CalculatorActionBar';
import {
  LLM_SELECTOR_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  buildCrossToolUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
  type LlmSelectorShareInputs,
} from '../lib/calculatorShare';
import {
  Award,
  TrendingUp,
  Zap,
  SlidersHorizontal,
  ArrowRight,
  CheckSquare,
  Square,
  Scale,
  DollarSign,
} from 'lucide-react';

type SelectorModel = LlmSelectorModel;
type TaskGoal = 'all' | 'coding' | 'reasoning' | 'classification' | 'fast';
type SortMode = 'best' | 'value' | 'price' | 'speed';
type BudgetPreset = 0 | 10_000 | 50_000 | 250_000;

interface LlmSelectorClientProps {
  models: readonly SelectorModel[];
}

function fmtNum(val: number | null, digits = 1): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(digits) : 'N/A';
}

function fmtPrice(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

function buildCanonicalCompareSlug(
  slugA: string,
  slugB: string,
  models: readonly SelectorModel[]
): string {
  const rankMap = new Map<string, number>();
  models.forEach((m) => {
    if (typeof m.rank === 'number' && Number.isFinite(m.rank)) {
      rankMap.set(m.slug, m.rank);
    }
  });
  const rankA = rankMap.get(slugA) ?? 999999;
  const rankB = rankMap.get(slugB) ?? 999999;
  if (rankA !== rankB) {
    return rankA < rankB ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
  }
  return [slugA, slugB].sort()[0] === slugA
    ? `${slugA}-vs-${slugB}`
    : `${slugB}-vs-${slugA}`;
}

function compareNullableNum(a: number | null, b: number | null, desc = true): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return desc ? b - a : a - b;
}

const subscribeOnce = () => () => {};

export const LlmSelectorClient: React.FC<LlmSelectorClientProps> = ({ models }) => {
  // Match the static HTML on hydration, then apply a shared URL exactly once.
  const hydrated = React.useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [search] = useState(() => typeof window === 'undefined' ? '' : window.location.search);
  const query = hydrated ? search : '';
  return <SelectorForm key={query} models={models} query={query} />;
};

const SelectorForm: React.FC<LlmSelectorClientProps & { query: string }> = ({ models, query }) => {
  const router = useRouter();
  const hasUserInteracted = useRef<boolean>(false);
  const tokenBilledTextModels = useMemo(
    () =>
      models.filter(
        (model) =>
          modelSupportsModality(model, 'text') &&
          normalizeModelPricingUnit(model.pricingUnit) === 'per_1m_tokens'
      ),
    [models]
  );

  const parsedQuery = useMemo(() => {
    const defaults: LlmSelectorShareInputs = {
      goal: 'all',
      maxOutputPrice: 40,
      minScore: 68,
      openWeightOnly: false,
      sortMode: 'best',
      monthlyCallsPreset: 50_000,
      mix: 'standard',
    };
    return query
      ? parseCalculatorParams<LlmSelectorShareInputs>(query, LLM_SELECTOR_PARAM_SCHEMA, defaults)
      : null;
  }, [query]);

  const urlNotice = useMemo(() => {
    if (!parsedQuery) return null;
    if (parsedQuery.ignoredInvalidParams.includes('__query__')) {
      return 'Shared URL parameters were too long or malformed; using default filters.';
    }
    const invalid = [...parsedQuery.ignoredInvalidParams];
    const parsedBudget = parsedQuery.inputs.monthlyCallsPreset;
    if (![0, 10000, 50000, 250000].includes(parsedBudget)) {
      invalid.push('budget');
    }
    if (invalid.length > 0) {
      return `Ignored invalid or duplicate URL parameter(s): ${invalid.join(', ')}.`;
    }
    return null;
  }, [parsedQuery]);

  const [goal, setGoal] = useState<TaskGoal>(() => parsedQuery?.inputs.goal ?? 'all');
  const [maxOutputPrice, setMaxOutputPrice] = useState<number>(
    () => parsedQuery?.inputs.maxOutputPrice ?? 40
  );
  const [minScore, setMinScore] = useState<number>(() => parsedQuery?.inputs.minScore ?? 68);
  const [openWeightOnly, setOpenWeightOnly] = useState<boolean>(
    () => parsedQuery?.inputs.openWeightOnly ?? false
  );
  const [sortMode, setSortMode] = useState<SortMode>(() => parsedQuery?.inputs.sortMode ?? 'best');
  const [monthlyCallsPreset, setMonthlyCallsPreset] = useState<BudgetPreset>(() => {
    const b = parsedQuery?.inputs.monthlyCallsPreset;
    return b !== undefined && [0, 10000, 50000, 250000].includes(b)
      ? (b as BudgetPreset)
      : 50_000;
  });
  const [mix, setMix] = useState<'standard' | 'short' | 'long' | 'generation'>(
    () => parsedQuery?.inputs.mix ?? 'standard'
  );
  const [input, output] = mix === 'short' ? [500, 100] : mix === 'long' ? [32000, 500]
    : mix === 'generation' ? [500, 3000] : [3500, 500];
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [selectedForCompare, setSelectedForCompare] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!hasUserInteracted.current) return;

    const params = new URLSearchParams();
    if (mix !== 'standard') params.set('mix', mix);
    if (goal !== 'all') params.set('task', goal);
    if (maxOutputPrice !== 40) params.set('maxPrice', String(maxOutputPrice));
    if (minScore !== 68) params.set('minScore', String(minScore));
    if (openWeightOnly) params.set('openWeight', 'true');
    if (sortMode !== 'best') params.set('sort', sortMode);
    if (monthlyCallsPreset !== 50_000) params.set('budget', String(monthlyCallsPreset));

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [goal, maxOutputPrice, minScore, openWeightOnly, sortMode, monthlyCallsPreset, mix]);

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (maxOutputPrice < 40) count += 1;
    if (minScore !== 68) count += 1;
    if (openWeightOnly) count += 1;
    return count;
  }, [maxOutputPrice, minScore, openWeightOnly]);

  const enrichedModels = useMemo(() => {
    const callsPerDay = (monthlyCallsPreset || 1000) / 30;
    return tokenBilledTextModels
      .filter((m) => {
        const context = parseContextTokens(m.contextWindow);
        if (context !== null && context < input + output) return false;
        if (m.inputPer1M == null || m.outputPer1M == null || m.outputPer1M > maxOutputPrice) return false;
        if (minScore > 0 && (m.score == null || m.score < minScore)) return false;
        if (openWeightOnly && m.license !== 'Open') return false;
        if (goal === 'coding') return m.co !== null && m.co >= 76;
        if (goal === 'reasoning') return m.re !== null && m.re >= 78;
        if (goal === 'classification') return /\b(classif\w*|extraction|rag|retrieval)\b/i.test(m.bestFor ?? '');
        if (goal === 'fast') {
          return typeof m.tokPerSec === 'number' && m.tokPerSec >= 150;
        }
        return true;
      })
      .map((m) => {
        const calc = calculateModelCost(m, {
          inputTokensPerCall: input,
          outputTokensPerCall: output,
          reasoningTokensPerCall: 0,
          callsPerDay,
          cacheHitPercent: 0,
          cacheWriteSharePercent: 0,
          batchPercent: 0,
          retriesPercent: 0,
        });
        return {
          model: m,
          scorePerDollar: calc.valueScore,
          estMonthlyCost: calc.hasPricingData ? calc.monthlyTotalCost : null,
        };
      });
  }, [tokenBilledTextModels, goal, maxOutputPrice, minScore, openWeightOnly, monthlyCallsPreset, input, output]);

  const sortedResults = useMemo(() => {
    const arr = [...enrichedModels];
    arr.sort((a, b) => {
      if (sortMode === 'value') return compareNullableNum(a.scorePerDollar, b.scorePerDollar, true);
      if (sortMode === 'price') return compareNullableNum(a.estMonthlyCost, b.estMonthlyCost, false);
      if (sortMode === 'speed') return compareNullableNum(a.model.tokPerSec, b.model.tokPerSec, true);
      if (goal === 'coding') {
        const cmpCo = compareNullableNum(a.model.co, b.model.co, true);
        return cmpCo !== 0 ? cmpCo : compareNullableNum(a.model.score, b.model.score, true);
      }
      if (goal === 'reasoning') {
        const cmpRe = compareNullableNum(a.model.re, b.model.re, true);
        return cmpRe !== 0 ? cmpRe : compareNullableNum(a.model.score, b.model.score, true);
      }
      if (goal === 'classification') return compareNullableNum(a.scorePerDollar, b.scorePerDollar, true);
      if (goal === 'fast') return compareNullableNum(a.model.tokPerSec, b.model.tokPerSec, true);
      return compareNullableNum(a.model.score, b.model.score, true);
    });
    return arr;
  }, [enrichedModels, sortMode, goal]);

  const top3Spotlight = useMemo(() => {
    if (enrichedModels.length === 0) return [];
    const byQuality = [...enrichedModels].sort((a, b) =>
      compareNullableNum(a.model.score, b.model.score, true)
    )[0];
    const byValue = [...enrichedModels].sort((a, b) =>
      compareNullableNum(a.scorePerDollar, b.scorePerDollar, true)
    )[0];
    const bySpeed = [...enrichedModels].sort((a, b) =>
      compareNullableNum(a.model.tokPerSec, b.model.tokPerSec, true)
    )[0];

    return [
      {
        badge: 'Highest Listed Score',
        icon: Award,
        accent: 'border-emerald-300 bg-emerald-50/70 text-emerald-950',
        badgeClass: 'bg-emerald-800 text-white',
        item: byQuality,
        metricNote: `Score ${fmtNum(byQuality.model.score, 1)} (${byQuality.model.benchmarkProvenance.status})`,
      },
      {
        badge: 'Best workload value',
        icon: TrendingUp,
        accent: 'border-slate-300 bg-slate-50/80 text-slate-900',
        badgeClass: 'bg-slate-900 text-white',
        item: byValue,
        metricNote: `${fmtNum(byValue.scorePerDollar, 1)} Score/$ · ${fmtPrice(byValue.model.inputPer1M)}/${fmtPrice(byValue.model.outputPer1M)}`,
      },
      {
        badge: 'Fastest Listed Speed',
        icon: Zap,
        accent: 'border-sky-200 bg-sky-50/60 text-slate-900',
        badgeClass: 'bg-sky-800 text-white',
        item: bySpeed,
        metricNote: `${bySpeed.model.tokPerSec !== null ? `${bySpeed.model.tokPerSec.toLocaleString('en-US')} tok/s` : 'N/A'} (${bySpeed.model.speedProvenance.status})`,
      },
    ].filter(({ item }, index) => [item.model.score, item.scorePerDollar, item.model.tokPerSec][index] != null);
  }, [enrichedModels]);

  const toggleCompareSelection = (slug: string) => {
    setSelectedForCompare((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 2) return [prev[1], slug];
      return [...prev, slug];
    });
  };

  const handleJumpToCompare = () => {
    if (selectedForCompare.length !== 2) return;
    const canonicalSlug = buildCanonicalCompareSlug(
      selectedForCompare[0],
      selectedForCompare[1],
      models
    );
    router.push(`/compare/${canonicalSlug}`);
  };

  const activeModelSlug = selectedForCompare[0] ?? sortedResults[0]?.model.slug ?? null;

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/llm-selector',
      null,
      {
        goal,
        maxOutputPrice,
        minScore,
        openWeightOnly,
        sortMode,
        monthlyCallsPreset,
        mix,
      },
      LLM_SELECTOR_PARAM_SCHEMA
    );
  }, [goal, maxOutputPrice, minScore, openWeightOnly, sortMode, monthlyCallsPreset, mix]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const topModel = sortedResults[0]?.model ?? null;
    return {
      toolId: 'llm-selector',
      toolTitle: 'Interactive LLM Selector',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      sourceNote:
        'Value score divides the published model score by the estimated cost of 1,000 requests at the selected token mix. Estimated monthly spend uses catalog per-1M token rates.',
      model: topModel
        ? {
            name: topModel.name,
            slug: topModel.slug,
            provider: topModel.provider,
            inputPer1M: topModel.inputPer1M,
            outputPer1M: topModel.outputPer1M,
            cachedInputPer1M: null,
            contextWindow: topModel.contextWindow ?? null,
          }
        : null,
      assumptions: [
        { label: 'Task goal', value: goal, unit: 'mode' },
        { label: 'Token mix', value: mix, unit: 'preset' },
        { label: 'Max output price', value: maxOutputPrice, unit: 'USD/1M' },
        { label: 'Min benchmark score', value: minScore, unit: 'score' },
        { label: 'Open-weight only', value: openWeightOnly, unit: 'boolean' },
        { label: 'Sort order', value: sortMode, unit: 'mode' },
        { label: 'Monthly calls preset', value: monthlyCallsPreset, unit: 'calls/mo' },
      ],
      results: sortedResults.slice(0, 12).map(({ model: m, scorePerDollar, estMonthlyCost }) => ({
        label: `${m.name} (${m.provider})`,
        value:
          monthlyCallsPreset > 0 && estMonthlyCost !== null
            ? Number(estMonthlyCost.toFixed(4))
            : scorePerDollar !== null
              ? Number(scorePerDollar.toFixed(2))
              : m.score,
        unit:
          monthlyCallsPreset > 0 && estMonthlyCost !== null
            ? 'USD/mo'
            : scorePerDollar !== null
              ? 'Score/$'
              : 'score',
        note: `In ${fmtPrice(m.inputPer1M)} / Out ${fmtPrice(m.outputPer1M)} per 1M · Score ${fmtNum(m.score, 1)}`,
      })),
    };
  }, [
    sortedResults,
    goal,
    mix,
    maxOutputPrice,
    minScore,
    openWeightOnly,
    sortMode,
    monthlyCallsPreset,
    getShareUrl,
  ]);

  const WORKLOAD_TABS: { id: TaskGoal; label: string }[] = [
    { id: 'all', label: 'All Models' },
    { id: 'coding', label: 'Coding' },
    { id: 'reasoning', label: 'Reasoning & Agents' },
    { id: 'classification', label: 'Classification & RAG' },
    { id: 'fast', label: 'Fast Speed (150+ Tok/s)' },
  ];

  return (
    <div className="space-y-4">
      <CalculatorActionBar
        currentToolId="llm-selector"
        modelSlug={activeModelSlug}
        getShareUrl={getShareUrl}
        getExportPayload={getExportPayload}
        urlNotice={urlNotice}
      />

      <section
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5"
      >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-200 pb-4">
        <label className="grid gap-1 text-xs font-semibold text-slate-800">
          Tokens per request
          <select value={mix} onChange={e => { hasUserInteracted.current = true; setMix(e.target.value as 'standard' | 'short' | 'long' | 'generation'); }}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm">
            <option value="short">Chat · 500 in / 100 out</option>
            <option value="standard">Standard · 3,500 in / 500 out</option>
            <option value="long">Documents · 32k in / 500 out</option>
            <option value="generation">Writing · 500 in / 3k out</option>
          </select>
        </label>
        <p className="max-w-md text-xs leading-5 text-slate-600">
          Value divides the model score by the cost of 1,000 requests at this token mix. Zero-cost options have no ratio.
          {goal === 'classification' && ' Matches use documented use cases, not classification benchmarks.'}
        </p>
      </div>
      <div className="flex items-center gap-2 overflow-x-auto table-scroll-x whitespace-nowrap pb-1 text-xs">
        {WORKLOAD_TABS.map((tab) => {
          const active = goal === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                hasUserInteracted.current = true;
                setGoal(tab.id);
              }}
              className={`shrink-0 min-h-[44px] rounded-lg px-3.5 py-2 font-semibold transition-colors ${
                active
                  ? 'bg-emerald-800 text-white'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="md:hidden inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-semibold text-slate-900"
          >
            <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
            <span>Filters ({activeAdvancedFilterCount})</span>
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
            <span className="hidden sm:inline-flex items-center gap-1 pl-2 pr-1 font-semibold text-slate-700">
              <DollarSign className="w-3.5 h-3.5 text-emerald-800" />
              Est. Monthly:
            </span>
            {(
              [
                { val: 0, label: 'Off' },
                { val: 10_000, label: '10k calls' },
                { val: 50_000, label: '50k calls' },
                { val: 250_000, label: '250k calls' },
              ] as { val: BudgetPreset; label: string }[]
            ).map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => {
                  hasUserInteracted.current = true;
                  setMonthlyCallsPreset(preset.val);
                }}
                className={`min-h-[40px] rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  monthlyCallsPreset === preset.val
                    ? 'bg-emerald-800 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <label
          htmlFor="selector-sort-by"
          className="inline-flex items-center gap-2 font-semibold text-slate-800"
        >
          <span>Sort by:</span>
          <select
            id="selector-sort-by"
            value={sortMode}
            onChange={(e) => {
              hasUserInteracted.current = true;
              setSortMode(e.target.value as SortMode);
            }}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
          >
            <option value="best">Best Match</option>
            <option value="value">Workload value</option>
            <option value="price">Lowest workload cost</option>
            <option value="speed">Fastest Tok/s</option>
          </select>
        </label>
      </div>

      <div
        className={`${
          mobileFiltersOpen ? 'grid' : 'hidden'
        } md:grid grid-cols-1 md:grid-cols-3 gap-4 text-xs`}
      >
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
          <div className="flex justify-between font-medium text-slate-800">
            <span>Max Output Price</span>
            <span className="font-mono font-bold text-slate-900">
              ${maxOutputPrice.toFixed(2)} / 1M
            </span>
          </div>
          <input
            type="range"
            aria-label="Maximum output price per 1M tokens"
            min={1}
            max={40}
            step={0.5}
            value={maxOutputPrice}
            onChange={(e) => {
              hasUserInteracted.current = true;
              setMaxOutputPrice(Number(e.target.value));
            }}
            className="h-6 w-full accent-emerald-800 cursor-pointer"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
          <div className="flex justify-between font-medium text-slate-800">
            <span>Min Benchmark Score</span>
            <span className="font-mono font-bold text-slate-900">{minScore}+</span>
          </div>
          <input
            type="range"
            aria-label="Minimum benchmark score"
            min={0}
            max={100}
            step={1}
            value={minScore}
            onChange={(e) => {
              hasUserInteracted.current = true;
              setMinScore(Number(e.target.value));
            }}
            className="h-6 w-full accent-emerald-800 cursor-pointer"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between">
          <div>
            <div className="font-semibold text-slate-900">Open-Weight Only</div>
            <div className="text-[11px] text-slate-700">Filter to open-weight licenses</div>
          </div>
          <button
            type="button"
            aria-pressed={openWeightOnly}
            onClick={() => {
              hasUserInteracted.current = true;
              setOpenWeightOnly((prev) => !prev);
            }}
            className={`min-h-[44px] min-w-[60px] rounded-lg px-3.5 py-2 font-semibold ${
              openWeightOnly
                ? 'bg-emerald-800 text-white'
                : 'border border-slate-300 bg-white text-slate-800'
            }`}
          >
            {openWeightOnly ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {top3Spotlight.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Top Picks for Current Filters
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {top3Spotlight.map((spot) => {
              const Icon = spot.icon;
              const m = spot.item.model;
              return (
                <div
                  key={spot.badge}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${spot.accent}`}
                >
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${spot.badgeClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{spot.badge}</span>
                    </span>
                    <div className="flex items-baseline justify-between gap-2">
                      <Link
                        href={`/models/${m.slug}`}
                        className="font-bold text-base text-slate-950 hover:underline"
                      >
                        {m.name}
                      </Link>
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {m.provider}
                      </span>
                    </div>
                    <div className="font-mono text-xs font-semibold text-slate-800">
                      {spot.metricNote}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 text-xs">
                    {monthlyCallsPreset > 0 && spot.item.estMonthlyCost !== null ? (
                      <span className="font-mono font-bold text-emerald-900">
                        ~{formatCurrency(spot.item.estMonthlyCost)}/mo (
                        {(monthlyCallsPreset / 1000).toFixed(0)}k calls)
                      </span>
                    ) : (
                      <span className="font-mono text-slate-700">
                        {fmtPrice(m.inputPer1M)}/{fmtPrice(m.outputPer1M)} per 1M
                      </span>
                    )}
                    <Link
                      href={`/models/${m.slug}`}
                      className="font-semibold text-emerald-900 hover:underline"
                    >
                      Details -&gt;
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
        <span className="font-medium text-slate-700">
          Showing <strong>{sortedResults.length}</strong> models · Select any 2 models to compare
        </span>

        <div className="flex items-center gap-2">
          {selectedForCompare.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedForCompare([])}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              Clear ({selectedForCompare.length})
            </button>
          )}
          <button
            type="button"
            disabled={selectedForCompare.length !== 2}
            onClick={handleJumpToCompare}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 font-semibold text-white hover:bg-emerald-900 disabled:opacity-45"
          >
            <Scale className="w-4 h-4" />
            <span>
              {selectedForCompare.length === 2
                ? 'Compare Selected (2/2)'
                : `Select ${2 - selectedForCompare.length} More to Compare`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {sortedResults.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-700 space-y-3">
          <p>No models matched those exact filter thresholds.</p>
          <button
            type="button"
            onClick={() => {
              hasUserInteracted.current = true;
              setMix('standard');
              setSortMode('best');
              setMonthlyCallsPreset(50_000);
              setGoal('all');
              setMaxOutputPrice(40);
              setMinScore(68);
              setOpenWeightOnly(false);
            }}
            className="min-h-[44px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedResults.map(({ model: m, scorePerDollar, estMonthlyCost }) => {
            const isChecked = selectedForCompare.includes(m.slug);
            return (
              <article
                key={m.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isChecked
                    ? 'border-emerald-700 bg-emerald-50/35'
                    : 'border-slate-200 bg-white hover:border-emerald-400'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/models/${m.slug}`}
                        className="font-bold text-base text-slate-900 hover:text-emerald-800 underline-offset-2 hover:underline"
                      >
                        {m.name}
                      </Link>
                      <div className="text-xs text-slate-700 mt-0.5">
                        {m.provider} · {m.license ?? 'N/A'} · {m.contextWindow ?? 'N/A'} ctx ·{' '}
                        {m.tokPerSec !== null ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : 'N/A'}
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-pressed={isChecked}
                      aria-label={`Select ${m.name} for comparison`}
                      onClick={() => toggleCompareSelection(m.slug)}
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 shrink-0"
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-800" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500" />
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                      Score {fmtNum(m.score, 1)}
                    </span>
                    <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-900">
                      {fmtNum(scorePerDollar, 1)} Score/$
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-800">
                      CO {m.co ?? 'N/A'} · RE {m.re ?? 'N/A'}
                    </span>
                  </div>

                  {m.bestFor && <p className="text-xs text-slate-700">{m.bestFor}</p>}
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <div className="font-mono">
                    <div className="font-semibold text-slate-900">
                      {fmtPrice(m.inputPer1M)} / {fmtPrice(m.outputPer1M)} per 1M
                    </div>
                    {monthlyCallsPreset > 0 && estMonthlyCost !== null && (
                      <div className="text-[11px] font-bold text-emerald-800">
                        Est. {formatCurrency(estMonthlyCost)}/mo (
                        {(monthlyCallsPreset / 1000).toFixed(0)}k calls)
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={buildCrossToolUrl('/tools/cache-batch-calculator', m.slug)}
                      className="inline-flex min-h-[38px] items-center font-semibold text-emerald-800 hover:underline"
                    >
                      Calculator -&gt;
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
    </div>
  );
};
