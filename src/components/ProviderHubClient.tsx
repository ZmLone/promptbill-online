'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { computeDerivedMetrics } from '../lib/modelRegistry';

export interface HubModelItem {
  slug: string;
  name: string;
  provider?: string;
  modality?: string;
  modalities?: string[];
  bestFor?: string;
  notes?: string;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  tokPerSec?: number | null;
  contextWindow?: string | number | null;
}

interface ProviderHubClientProps {
  providerName: string;
  providerSlug: string;
  models: HubModelItem[];
  snapshotLabel: string;
  priceRangeText: string;
  topValueModelName: string | null;
  fastestModelName: string | null;
}

type TierKey = 'all' | 'flagship' | 'throughput' | 'coding_specialized';
type SortKey = 'score_desc' | 'price_asc' | 'speed_desc';

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function fmtUsd(v: number | null | undefined): string {
  if (!isNum(v)) return '—';
  if (v > 0 && v < 0.01) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(2)}`;
}

function fmtContext(ctx: unknown): string {
  if (typeof ctx === 'number' && Number.isFinite(ctx)) {
    if (ctx === 1_000_000) return '1M';
    return ctx >= 1_000_000
      ? `${Number((ctx / 1_000_000).toFixed(2))}M`
      : `${Math.round(ctx / 1000)}K`;
  }
  if (typeof ctx === 'string' && ctx.trim()) {
    return ctx.trim().toUpperCase();
  }
  return '128K';
}

function classifyCategory(m: HubModelItem): Exclude<TierKey, 'all'> {
  const hay = `${m.name} ${m.bestFor ?? ''} ${m.notes ?? ''}`.toLowerCase();
  if (
    /\b(codex|coding|code|embedding|whisper|tts|audio|image|dall|sora|vision|realtime|search|deep research|computer|specialized)\b/.test(
      hay
    )
  ) {
    return 'coding_specialized';
  }
  if (
    /\b(mini|nano|flash|haiku|lite|fast|throughput|turbo|small|8b|7b|3b)\b/.test(hay) ||
    (isNum(m.tokPerSec) && m.tokPerSec >= 115 && (!isNum(m.score) || m.score < 88))
  ) {
    return 'throughput';
  }
  return 'flagship';
}

function parseQueryIntent(rawQuery: string): {
  cleanedText: string;
  autoSort: SortKey | null;
  autoTier: TierKey | null;
} {
  const q = rawQuery.toLowerCase().trim();
  if (!q) return { cleanedText: '', autoSort: null, autoTier: null };

  let autoSort: SortKey | null = null;
  let autoTier: TierKey | null = null;

  if (/\b(cheap|cheapest|budget|low cost|lowest price|inexpensive)\b/.test(q)) {
    autoSort = 'price_asc';
  } else if (/\b(fast|fastest|speed|throughput|latency|tok\/s|t\/s)\b/.test(q)) {
    autoSort = 'speed_desc';
  } else if (/\b(smart|smartest|best|top|reasoning|benchmark|flagship)\b/.test(q)) {
    autoSort = 'score_desc';
  }

  if (/\b(reasoning|flagship|pro|max|opus|astra|sol)\b/.test(q)) {
    autoTier = 'flagship';
  } else if (/\b(mini|nano|flash|haiku|throughput|fast)\b/.test(q)) {
    autoTier = 'throughput';
  } else if (/\b(coding|code|specialized|embedding|audio|image)\b/.test(q)) {
    autoTier = 'coding_specialized';
  }

  const cleanedText = q
    .replace(/\b(cheapest|cheap|budget|fastest|fast|smartest|best|top|for|with|under|model|models)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { cleanedText, autoSort, autoTier };
}

export function ProviderHubClient({
  providerName,
  providerSlug,
  models,
  snapshotLabel,
  priceRangeText,
  topValueModelName,
  fastestModelName,
}: ProviderHubClientProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('score_desc');
  const [selectedSlug, setSelectedSlug] = useState<string>(models[0]?.slug ?? '');
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);

  // Collapsible sections (all open by default so full data is visible & crawlable)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Calculator state
  const [monthlyInputM, setMonthlyInputM] = useState<number>(10);
  const [monthlyOutputM, setMonthlyOutputM] = useState<number>(30);

  const intent = useMemo(() => parseQueryIntent(searchQuery), [searchQuery]);
  const effectiveSort = intent.autoSort ?? sortBy;
  const effectiveTier = tierFilter !== 'all' ? tierFilter : intent.autoTier ?? 'all';

  const enrichedModels = useMemo(() => {
    return models.map((m) => {
      const inp = isNum(m.inputPer1M) ? m.inputPer1M : null;
      const out = isNum(m.outputPer1M) ? m.outputPer1M : null;
      const sc = isNum(m.score) ? m.score : null;
      const spd = isNum(m.tokPerSec) ? m.tokPerSec : null;
      const derived = computeDerivedMetrics(sc, inp, out, spd);
      return {
        ...m,
        category: classifyCategory(m),
        blended3to1: derived.blendedPricePer1M,
      };
    });
  }, [models]);

  const filteredModels = useMemo(() => {
    const tokens = intent.cleanedText.split(' ').filter(Boolean);

    const list = enrichedModels.filter((m) => {
      if (effectiveTier !== 'all' && m.category !== effectiveTier) return false;
      if (tokens.length > 0) {
        const haystack = `${m.name} ${m.slug} ${m.bestFor ?? ''} ${m.notes ?? ''} ${m.category}`.toLowerCase();
        if (!tokens.every((tk) => haystack.includes(tk))) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (effectiveSort === 'price_asc') {
        const pa = isNum(a.blended3to1)
          ? a.blended3to1
          : isNum(a.inputPer1M)
          ? a.inputPer1M
          : Number.POSITIVE_INFINITY;
        const pb = isNum(b.blended3to1)
          ? b.blended3to1
          : isNum(b.inputPer1M)
          ? b.inputPer1M
          : Number.POSITIVE_INFINITY;
        return pa - pb;
      }
      if (effectiveSort === 'speed_desc') {
        const sa = isNum(a.tokPerSec) ? a.tokPerSec : -1;
        const sb = isNum(b.tokPerSec) ? b.tokPerSec : -1;
        return sb - sa;
      }
      const qa = isNum(a.score) ? a.score : -1;
      const qb = isNum(b.score) ? b.score : -1;
      return qb - qa;
    });
  }, [enrichedModels, effectiveTier, effectiveSort, intent.cleanedText]);

  const activeCalcModel = useMemo(() => {
    return (
      enrichedModels.find((m) => m.slug === selectedSlug) ??
      filteredModels[0] ??
      enrichedModels[0] ??
      null
    );
  }, [enrichedModels, filteredModels, selectedSlug]);

  const estimatedMonthlySpend = useMemo(() => {
    if (!activeCalcModel) return 0;
    const baseIn = isNum(activeCalcModel.inputPer1M) ? activeCalcModel.inputPer1M : 0;
    const baseOut = isNum(activeCalcModel.outputPer1M) ? activeCalcModel.outputPer1M : 0;
    return monthlyInputM * baseIn + monthlyOutputM * baseOut;
  }, [activeCalcModel, monthlyInputM, monthlyOutputM]);

  const categorySections = useMemo(() => {
    const flagship = filteredModels.filter((m) => m.category === 'flagship');
    const throughput = filteredModels.filter((m) => m.category === 'throughput');
    const codingSpecialized = filteredModels.filter((m) => m.category === 'coding_specialized');

    return [
      { key: 'flagship', title: 'Flagship & Reasoning', items: flagship },
      { key: 'throughput', title: 'High-Throughput & Nano', items: throughput },
      { key: 'coding_specialized', title: 'Coding & Specialized', items: codingSpecialized },
    ].filter((sec) => sec.items.length > 0);
  }, [filteredModels]);

  // Intelligence vs. Cost Scatter Points
  const chartPoints = useMemo(() => {
    const valid = enrichedModels
      .filter((m) => isNum(m.score) && isNum(m.blended3to1) && (m.blended3to1 as number) >= 0)
      .slice(0, 32);

    if (valid.length === 0) return [];

    const maxCost = Math.max(...valid.map((p) => p.blended3to1 as number), 0.1);
    const minScore = Math.max(0, Math.min(...valid.map((p) => p.score as number)) - 5);
    const maxScore = Math.min(100, Math.max(...valid.map((p) => p.score as number)) + 3);
    const scoreSpan = Math.max(5, maxScore - minScore);

    return valid.map((m) => {
      const costVal = m.blended3to1 as number;
      const scoreVal = m.score as number;
      const xRatio = Math.min(1, Math.max(0, costVal / maxCost));
      const yRatio = Math.min(1, Math.max(0, (scoreVal - minScore) / scoreSpan));
      const x = 40 + xRatio * 336;
      const y = 136 - yRatio * 108;
      return {
        slug: m.slug,
        name: m.name,
        score: scoreVal,
        blendedCost: costVal,
        x,
        y,
      };
    });
  }, [enrichedModels]);

  const highlightedPoint = useMemo(() => {
    const targetSlug = hoveredSlug ?? selectedSlug;
    return chartPoints.find((pt) => pt.slug === targetSlug) ?? chartPoints[0] ?? null;
  }, [chartPoints, hoveredSlug, selectedSlug]);

  function toggleCompare(slug: string) {
    setCompareSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug].slice(-4)
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${providerName} models or intent (e.g., "cheapest coding", "fastest nano", "high reasoning")...`}
            aria-label={`Search ${providerName} models`}
            className="w-full rounded-lg border border-slate-300/90 bg-white/95 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
            >
              Clear
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <button
            type="button"
            onClick={() => {
              setTierFilter('all');
              setSortBy('score_desc');
              setSearchQuery('');
            }}
            className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              effectiveTier === 'all' && effectiveSort === 'score_desc' && !searchQuery
                ? 'bg-slate-900 text-white'
                : 'bg-white/90 text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            All ({models.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSortBy('price_asc');
              setSearchQuery('');
            }}
            className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              effectiveSort === 'price_asc'
                ? 'bg-emerald-800 text-white'
                : 'bg-white/90 text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Lowest Cost
          </button>
          <button
            type="button"
            onClick={() => {
              setSortBy('speed_desc');
              setSearchQuery('');
            }}
            className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              effectiveSort === 'speed_desc'
                ? 'bg-sky-700 text-white'
                : 'bg-white/90 text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Fastest (t/s)
          </button>
          <button
            type="button"
            onClick={() => setTierFilter(tierFilter === 'flagship' ? 'all' : 'flagship')}
            className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
              effectiveTier === 'flagship'
                ? 'bg-slate-900 text-white'
                : 'bg-white/90 text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            Flagship &rsaquo;
          </button>
        </div>
      </div>

      {/* Selected Compare Bar */}
      {compareSlugs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/90 px-3 py-1.5 text-xs">
          <span className="font-semibold text-emerald-950">
            {compareSlugs.length} model{compareSlugs.length > 1 ? 's' : ''} selected for comparison
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareSlugs([])}
              className="text-[11px] font-semibold text-slate-600 hover:text-slate-900"
            >
              Clear
            </button>
            <Link
              href={`/compare?models=${encodeURIComponent(compareSlugs.join(','))}`}
              className="rounded-md bg-emerald-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-900"
            >
              Compare Selected &rarr;
            </Link>
          </div>
        </div>
      )}

      {/* Collapsible Category Rows */}
      {categorySections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white/95 p-5 text-center space-y-1.5">
          <p className="text-xs font-bold text-slate-900">
            No {providerName} models matched &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTierFilter('all');
            }}
            className="rounded-md bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {categorySections.map((sec) => {
            const isClosed = Boolean(collapsed[sec.key]);
            return (
              <section
                key={sec.key}
                className="rounded-xl border border-slate-200/95 bg-white/95 shadow-2xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                  }
                  className="w-full flex items-center justify-between px-3.5 py-2 text-left bg-slate-50/70 hover:bg-slate-100/70 transition-colors"
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <span className="text-[10px] text-slate-600">{isClosed ? '▶' : '▼'}</span>
                    <span>
                      {sec.title} ({sec.items.length})
                    </span>
                  </span>
                  <span className="hidden sm:inline text-[10px] font-medium text-slate-500">
                    Context · Input · Output · Blended (3:1) · Score · Speed
                  </span>
                </button>

                {!isClosed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody className="divide-y divide-slate-100">
                        {sec.items.map((m) => {
                          const isCalcActive = m.slug === activeCalcModel?.slug;
                          const isChecked = compareSlugs.includes(m.slug);
                          return (
                            <tr
                              key={m.slug}
                              onClick={() => setSelectedSlug(m.slug)}
                              className={`cursor-pointer transition-colors ${
                                isCalcActive
                                  ? 'bg-emerald-50/45'
                                  : 'hover:bg-slate-50/90'
                              }`}
                            >
                              <td className="py-2 pl-3.5 pr-2 font-bold text-slate-900 whitespace-nowrap">
                                <Link
                                  href={`/models/${m.slug}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:text-emerald-800 hover:underline underline-offset-2"
                                >
                                  {m.name}
                                </Link>
                              </td>

                              <td className="py-2 px-2 whitespace-nowrap">
                                <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                  {fmtContext(m.contextWindow)}
                                </span>
                              </td>

                              <td className="py-2 px-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                                {fmtUsd(m.inputPer1M)}
                              </td>

                              <td className="py-2 px-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                                {fmtUsd(m.outputPer1M)}
                              </td>

                              <td className="py-2 px-2 font-mono text-slate-800 whitespace-nowrap">
                                <span className="font-bold">{fmtUsd(m.blended3to1)}/1M</span>{' '}
                                <span className="text-[10px] text-slate-500">(3:1)</span>
                              </td>

                              <td className="py-2 px-2 whitespace-nowrap">
                                {isNum(m.score) ? (
                                  <span>
                                    <strong className="font-mono text-slate-900">
                                      {m.score.toFixed(1)}
                                    </strong>{' '}
                                    <span className="text-[11px] text-slate-600">Benchmark</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>

                              <td className="py-2 px-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                                {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                              </td>

                              <td
                                className="py-2 pl-2 pr-3.5 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-2.5">
                                  <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] font-medium text-slate-700">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleCompare(m.slug)}
                                      className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-800"
                                    />
                                    <span>Compare</span>
                                  </label>
                                  <Link
                                    href={`/models/${m.slug}`}
                                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                                  >
                                    View
                                  </Link>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProviderRightRail({
  providerName,
  providerSlug,
  models,
  snapshotLabel,
  priceRangeText,
  topValueModelName,
  fastestModelName,
}: ProviderHubClientProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(models[0]?.slug ?? '');
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [monthlyInputM, setMonthlyInputM] = useState<number>(10);
  const [monthlyOutputM, setMonthlyOutputM] = useState<number>(30);

  const enrichedModels = useMemo(() => {
    return models.map((m) => {
      const inp = isNum(m.inputPer1M) ? m.inputPer1M : null;
      const out = isNum(m.outputPer1M) ? m.outputPer1M : null;
      const sc = isNum(m.score) ? m.score : null;
      const spd = isNum(m.tokPerSec) ? m.tokPerSec : null;
      const derived = computeDerivedMetrics(sc, inp, out, spd);
      return {
        ...m,
        blended3to1: derived.blendedPricePer1M,
      };
    });
  }, [models]);

  const activeModel = useMemo(() => {
    return enrichedModels.find((m) => m.slug === selectedSlug) ?? enrichedModels[0] ?? null;
  }, [enrichedModels, selectedSlug]);

  const monthlyCost = useMemo(() => {
    if (!activeModel) return 0;
    const inRate = isNum(activeModel.inputPer1M) ? activeModel.inputPer1M : 0;
    const outRate = isNum(activeModel.outputPer1M) ? activeModel.outputPer1M : 0;
    return monthlyInputM * inRate + monthlyOutputM * outRate;
  }, [activeModel, monthlyInputM, monthlyOutputM]);

  const chartPoints = useMemo(() => {
    const valid = enrichedModels
      .filter((m) => isNum(m.score) && isNum(m.blended3to1) && (m.blended3to1 as number) >= 0)
      .slice(0, 32);

    if (valid.length === 0) return [];

    const maxCost = Math.max(...valid.map((p) => p.blended3to1 as number), 0.1);
    const minScore = Math.max(0, Math.min(...valid.map((p) => p.score as number)) - 5);
    const maxScore = Math.min(100, Math.max(...valid.map((p) => p.score as number)) + 3);
    const scoreSpan = Math.max(5, maxScore - minScore);

    return valid.map((m) => {
      const costVal = m.blended3to1 as number;
      const scoreVal = m.score as number;
      const xRatio = Math.min(1, Math.max(0, costVal / maxCost));
      const yRatio = Math.min(1, Math.max(0, (scoreVal - minScore) / scoreSpan));
      const x = 40 + xRatio * 336;
      const y = 136 - yRatio * 108;
      return {
        slug: m.slug,
        name: m.name,
        score: scoreVal,
        blendedCost: costVal,
        x,
        y,
      };
    });
  }, [enrichedModels]);

  const highlightedPoint = useMemo(() => {
    const target = hoveredSlug ?? selectedSlug;
    return chartPoints.find((pt) => pt.slug === target) ?? chartPoints[0] ?? null;
  }, [chartPoints, hoveredSlug, selectedSlug]);

  return (
    <aside className="space-y-3 lg:sticky lg:top-3">
      {/* Monthly Token Spend Calculator */}
      <div className="rounded-xl border border-slate-200/95 bg-white/95 p-3.5 shadow-2xs space-y-2.5">
        <h2 className="text-sm font-bold text-slate-900">Monthly Token Spend Calculator</h2>

        <select
          aria-label={`Select ${providerName} model for monthly spend calculation`}
          value={activeModel?.slug ?? ''}
          onChange={(e) => setSelectedSlug(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
        >
          {enrichedModels.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name} ({fmtUsd(m.inputPer1M)} / {fmtUsd(m.outputPer1M)})
            </option>
          ))}
        </select>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="calc-in-slider" className="text-slate-700">
              Monthly Input Tokens:
            </label>
            <span className="font-mono font-bold text-slate-900">{monthlyInputM}M</span>
          </div>
          <input
            id="calc-in-slider"
            type="range"
            min={1}
            max={200}
            step={1}
            value={monthlyInputM}
            onChange={(e) => setMonthlyInputM(Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400">
            <span>0</span>
            <span>{monthlyInputM}M</span>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="calc-out-slider" className="text-slate-700">
              Monthly Output Tokens:
            </label>
            <span className="font-mono font-bold text-slate-900">{monthlyOutputM}M</span>
          </div>
          <input
            id="calc-out-slider"
            type="range"
            min={1}
            max={200}
            step={1}
            value={monthlyOutputM}
            onChange={(e) => setMonthlyOutputM(Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-slate-400">
            <span>0</span>
            <span>{monthlyOutputM}M</span>
          </div>
        </div>

        <div className="pt-0.5 text-center font-mono text-2xl font-extrabold text-slate-900">
          ${monthlyCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
          <span className="text-sm font-semibold text-slate-600">/ mo</span>
        </div>
      </div>

      {/* Intelligence vs. Cost Chart */}
      <div className="rounded-xl border border-slate-200/95 bg-white/95 p-3.5 shadow-2xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Intelligence vs. Cost</h2>
          <span className="text-[10px] font-medium text-slate-500">Score vs. 3:1 Blended $/1M</span>
        </div>

        {chartPoints.length > 0 ? (
          <div className="relative">
            <svg
              viewBox="0 0 400 162"
              className="w-full h-36 rounded-lg border border-slate-100 bg-emerald-50/35"
              role="img"
              aria-label={`${providerName} benchmark score versus blended 3:1 cost per 1M tokens`}
            >
              <line x1="40" y1="26" x2="378" y2="26" stroke="#e2e8f0" strokeDasharray="3 3" />
              <line x1="40" y1="81" x2="378" y2="81" stroke="#e2e8f0" strokeDasharray="3 3" />
              <line x1="40" y1="136" x2="378" y2="136" stroke="#cbd5e1" />
              <line x1="40" y1="18" x2="40" y2="136" stroke="#cbd5e1" />

              <text x="12" y="88" transform="rotate(-90 12 88)" fontSize="9" fill="#64748b">
                Score
              </text>
              <text x="165" y="153" fontSize="9" fill="#64748b">
                Score vs. 3:1 Blended $/1M
              </text>

              {chartPoints.map((pt) => {
                const isActive = pt.slug === highlightedPoint?.slug;
                return (
                  <circle
                    key={pt.slug}
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 6 : 4.2}
                    fill={isActive ? '#065f46' : '#0f766e'}
                    fillOpacity={isActive ? 0.95 : 0.72}
                    stroke="#ffffff"
                    strokeWidth="1.4"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredSlug(pt.slug)}
                    onMouseLeave={() => setHoveredSlug(null)}
                    onClick={() => setSelectedSlug(pt.slug)}
                  />
                );
              })}
            </svg>

            {highlightedPoint ? (
              <div className="mt-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 truncate">{highlightedPoint.name}</span>
                <span className="font-mono text-slate-700 shrink-0">
                  Score: {highlightedPoint.score.toFixed(1)} · {fmtUsd(highlightedPoint.blendedCost)}/1M
                </span>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Benchmark and pricing pairs will plot automatically when available.
          </p>
        )}
      </div>

      {/* Key Takeaways */}
      <div className="rounded-xl border border-slate-200/95 bg-white/95 p-3.5 shadow-2xs space-y-1.5">
        <h2 className="text-sm font-bold text-slate-900">Key Takeaways</h2>
        <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
          <li>
            <strong>Pricing Range ({snapshotLabel}):</strong> {priceRangeText}
          </li>
          {topValueModelName ? (
            <li>
              <strong>Top Value &amp; Tier Fit:</strong> {topValueModelName} leads cost-to-benchmark efficiency on PromptBill, while {fastestModelName ?? 'high-throughput tiers'} suits low-latency workloads.
            </li>
          ) : null}
          <li>
            <strong>Multi-Region &amp; GEO Readiness:</strong> Compare direct{' '}
            <code className="font-mono text-[11px]">/providers/{providerSlug}</code> rates against side-by-side{' '}
            <Link href="/compare" className="font-semibold text-emerald-800 underline">
              model comparisons
            </Link>{' '}
            before locking production endpoints.
          </li>
        </ul>
      </div>
    </aside>
  );
}
