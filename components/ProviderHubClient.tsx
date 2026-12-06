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

type TierKey = 'all' | 'flagship' | 'throughput' | 'open_general';
type SortKey = 'score_desc' | 'price_asc' | 'speed_desc';

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function fmtUsd(v: number | null | undefined, digits = 2): string {
  if (!isNum(v)) return 'N/A';
  if (v > 0 && v < 0.01 && digits === 2) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(digits)}`;
}

function fmtContext(ctx: unknown): string {
  if (typeof ctx === 'number' && Number.isFinite(ctx)) {
    return ctx >= 1_000_000 ? `${(ctx / 1_000_000).toFixed(1)}M` : `${Math.round(ctx / 1000)}k`;
  }
  if (typeof ctx === 'string' && ctx.trim()) return ctx.trim();
  return '128k';
}

function classifyTier(m: HubModelItem): Exclude<TierKey, 'all'> {
  const hay = `${m.name} ${m.bestFor ?? ''} ${m.notes ?? ''}`.toLowerCase();
  if (
    hay.includes('open') ||
    hay.includes('oss') ||
    hay.includes('weight') ||
    hay.includes('llama') ||
    hay.includes('qwen') ||
    hay.includes('deepseek')
  ) {
    return 'open_general';
  }
  if (
    hay.includes('mini') ||
    hay.includes('nano') ||
    hay.includes('flash') ||
    hay.includes('haiku') ||
    hay.includes('fast') ||
    hay.includes('throughput') ||
    (isNum(m.tokPerSec) && m.tokPerSec >= 110 && (!isNum(m.score) || m.score < 88))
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
  } else if (/\b(smart|smartest|best|top|reasoning|benchmark|flagship|coding)\b/.test(q)) {
    autoSort = 'score_desc';
  }

  if (/\b(reasoning|flagship|pro|max|opus|astra)\b/.test(q)) {
    autoTier = 'flagship';
  } else if (/\b(mini|nano|flash|haiku|throughput|fast)\b/.test(q)) {
    autoTier = 'throughput';
  } else if (/\b(open|oss|weights)\b/.test(q)) {
    autoTier = 'open_general';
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

  // Monthly calculator state (default 10M input, 30M output like reference card)
  const [monthlyInputM, setMonthlyInputM] = useState<number>(10);
  const [monthlyOutputM, setMonthlyOutputM] = useState<number>(30);
  const [billingTier, setBillingTier] = useState<'standard' | 'batch_50' | 'cached_50'>('standard');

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
        tier: classifyTier(m),
        blended3to1: derived.blendedPricePer1M,
        valueRatio: derived.valueRatio,
      };
    });
  }, [models]);

  const filteredModels = useMemo(() => {
    const tokens = intent.cleanedText.split(' ').filter(Boolean);

    const list = enrichedModels.filter((m) => {
      if (effectiveTier !== 'all' && m.tier !== effectiveTier) return false;
      if (tokens.length > 0) {
        const haystack = `${m.name} ${m.slug} ${m.bestFor ?? ''} ${m.notes ?? ''} ${m.tier}`.toLowerCase();
        const matchesAll = tokens.every((tk) => haystack.includes(tk));
        if (!matchesAll) return false;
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

    let multIn = 1;
    let multOut = 1;
    if (billingTier === 'batch_50') {
      multIn = 0.5;
      multOut = 0.5;
    } else if (billingTier === 'cached_50') {
      multIn = 0.5;
      multOut = 1;
    }

    return monthlyInputM * baseIn * multIn + monthlyOutputM * baseOut * multOut;
  }, [activeCalcModel, monthlyInputM, monthlyOutputM, billingTier]);

  // Group into the 3 visual bands from the target layout
  const groupedBands = useMemo(() => {
    const flagship = filteredModels.filter((m) => m.tier === 'flagship');
    const throughput = filteredModels.filter((m) => m.tier === 'throughput');
    const openGeneral = filteredModels.filter((m) => m.tier === 'open_general');

    return [
      {
        key: 'flagship',
        title: 'Flagship & Reasoning',
        items: flagship,
      },
      {
        key: 'throughput',
        title: 'High-Throughput & Nano',
        items: throughput,
      },
      {
        key: 'open_general',
        title: 'Open Weights & General',
        items: openGeneral,
      },
    ].filter((group) => group.items.length > 0);
  }, [filteredModels]);

  // Intelligence vs. Cost chart points (capped to top 28 models for visual clarity)
  const chartPoints = useMemo(() => {
    const valid = enrichedModels
      .filter((m) => isNum(m.score) && isNum(m.blended3to1) && (m.blended3to1 as number) >= 0)
      .slice(0, 28);

    if (valid.length === 0) return [];

    const maxCost = Math.max(...valid.map((p) => p.blended3to1 as number), 0.1);
    const minScore = Math.max(0, Math.min(...valid.map((p) => p.score as number)) - 5);
    const maxScore = Math.min(100, Math.max(...valid.map((p) => p.score as number)) + 2);
    const scoreSpan = Math.max(5, maxScore - minScore);

    return valid.map((m) => {
      const costVal = m.blended3to1 as number;
      const scoreVal = m.score as number;
      // Map cost to X (left = cheaper, right = costlier)
      const xRatio = Math.min(1, Math.max(0, costVal / maxCost));
      // Map score to Y (higher score = higher on chart)
      const yRatio = Math.min(1, Math.max(0, (scoreVal - minScore) / scoreSpan));
      const x = 44 + xRatio * 340;
      const y = 148 - yRatio * 120;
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

  return (
    <div className="space-y-4 pb-12">
      {/* Compact Search & Quick Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${providerName} models or intent (e.g., "cheapest coding", "fastest nano", "high reasoning")...`}
              aria-label={`Search ${providerName} models`}
              className="w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setTierFilter('all');
                setSortBy('score_desc');
                setSearchQuery('');
              }}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                effectiveTier === 'all' && effectiveSort === 'score_desc' && !searchQuery
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                effectiveSort === 'price_asc'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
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
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                effectiveSort === 'speed_desc'
                  ? 'bg-sky-700 text-white'
                  : 'bg-sky-50 text-sky-900 hover:bg-sky-100'
              }`}
            >
              Fastest (t/s)
            </button>
            <button
              type="button"
              onClick={() => setTierFilter(tierFilter === 'flagship' ? 'all' : 'flagship')}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                effectiveTier === 'flagship'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Flagship
            </button>
            <button
              type="button"
              onClick={() => setTierFilter(tierFilter === 'throughput' ? 'all' : 'throughput')}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                effectiveTier === 'throughput'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Nano / Fast
            </button>
          </div>
        </div>

        {(intent.autoSort || intent.autoTier || searchQuery) && (
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span>
              Showing <strong>{filteredModels.length}</strong> of {models.length} {providerName} models
              {intent.autoSort === 'price_asc' ? ' · Sorted by lowest cost' : ''}
              {intent.autoSort === 'speed_desc' ? ' · Sorted by fastest throughput' : ''}
              {intent.autoSort === 'score_desc' ? ' · Sorted by benchmark score' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace: Left Tier Groups, Right Calculator + Chart + Takeaways */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column (8 cols): Tier Rows + Model Cards */}
        <div className="lg:col-span-8 space-y-4">
          {groupedBands.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-2">
              <p className="text-sm font-bold text-slate-900">
                No {providerName} models matched &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-xs text-slate-600">
                Try searching for a model family, &ldquo;cheapest&rdquo;, &ldquo;fastest&rdquo;, or reset filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTierFilter('all');
                }}
                className="mt-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Reset Search
              </button>
            </div>
          ) : (
            groupedBands.map((band) => (
              <section
                key={band.key}
                aria-label={band.title}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
                  {/* Left Tier Summary Column (4 cols) */}
                  <div className="md:col-span-4 space-y-1 pr-1">
                    <h2 className="text-sm font-bold text-slate-900">{band.title}</h2>
                    {band.items[0] ? (
                      <dl className="text-[11px] text-slate-600 space-y-0.5 leading-snug">
                        <div>
                          <dt className="inline font-medium text-slate-500">Input: </dt>
                          <dd className="inline font-mono font-semibold text-slate-800">
                            {fmtUsd(band.items[0].inputPer1M)}/1M
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-medium text-slate-500">Output: </dt>
                          <dd className="inline font-mono font-semibold text-slate-800">
                            {fmtUsd(band.items[0].outputPer1M)}/1M
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-medium text-slate-500">Context: </dt>
                          <dd className="inline font-mono text-slate-800">
                            {fmtContext(band.items[0].contextWindow)}
                          </dd>
                        </div>
                        <div>
                          <dt className="inline font-medium text-slate-500">Benchmark: </dt>
                          <dd className="inline font-mono font-semibold text-slate-800">
                            {isNum(band.items[0].score) ? band.items[0].score.toFixed(1) : 'N/A'}
                          </dd>
                        </div>
                      </dl>
                    ) : null}
                  </div>

                  {/* Right Model Cards Grid (8 cols) */}
                  <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {band.items.map((m) => {
                      const isSelected = m.slug === activeCalcModel?.slug;
                      return (
                        <div
                          key={m.slug}
                          onClick={() => setSelectedSlug(m.slug)}
                          className={`cursor-pointer rounded-lg border p-2.5 transition-all flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'border-emerald-700 bg-emerald-50/25 ring-1 ring-emerald-700/30'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-bold text-slate-900">
                                {m.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
                                {fmtUsd(m.inputPer1M)}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
                                {fmtUsd(m.outputPer1M)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-1 pt-0.5 text-[10px] leading-tight">
                              <div>
                                <div className="text-slate-400">Benchmark</div>
                                <div className="font-mono font-bold text-slate-800">
                                  {isNum(m.score) ? m.score.toFixed(1) : '—'}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-400">Throughput</div>
                                <div className="font-mono font-bold text-slate-800">
                                  {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] font-medium">
                            <Link
                              href={`/compare?models=${encodeURIComponent(m.slug)}`}
                              onClick={(e) => e.stopPropagation()}
                              className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              Compare
                            </Link>
                            <Link
                              href={`/models/${m.slug}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-[11px] font-semibold text-emerald-800 hover:underline"
                            >
                              View
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            ))
          )}
        </div>

        {/* Right Column (4 cols): Monthly Calculator + Intelligence vs Cost Chart + Key Takeaways */}
        <aside className="lg:col-span-4 space-y-3.5 lg:sticky lg:top-4">
          {/* Monthly Token Spend Calculator */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Monthly Token Spend Calculator</h2>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="prov-in-tokens" className="text-slate-600">
                  Monthly Input Tokens:
                </label>
                <span className="font-mono font-bold text-slate-900">{monthlyInputM}M</span>
              </div>
              <input
                id="prov-in-tokens"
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
                <label htmlFor="prov-out-tokens" className="text-slate-600">
                  Monthly Output Tokens:
                </label>
                <span className="font-mono font-bold text-slate-900">{monthlyOutputM}M</span>
              </div>
              <input
                id="prov-out-tokens"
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

            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
              <div className="text-[11px] text-slate-500">
                Clear live estimated monthly cost ({activeCalcModel?.name ?? providerName})
              </div>
              <div className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">
                ${estimatedMonthlySpend.toFixed(2)}{' '}
                <span className="text-xs font-semibold text-slate-500">/ mo</span>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="prov-billing-tier" className="block text-[11px] font-semibold text-slate-600">
                Pricing Model/Tier
              </label>
              <select
                id="prov-billing-tier"
                value={billingTier}
                onChange={(e) =>
                  setBillingTier(e.target.value as 'standard' | 'batch_50' | 'cached_50')
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="standard">Standard Pay-As-You-Go (1.0x)</option>
                <option value="batch_50">Batch Queue Discount (50% off)</option>
                <option value="cached_50">Prompt Caching (50% input discount)</option>
              </select>
            </div>
          </div>

          {/* Intelligence vs. Cost Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Intelligence vs. Cost</h2>
              <span className="text-[10px] font-semibold text-slate-500">
                Score vs. 3:1 Blended $/1M
              </span>
            </div>

            {chartPoints.length > 0 ? (
              <>
                <svg
                  viewBox="0 0 400 172"
                  className="w-full h-36 rounded-lg bg-slate-50/80 border border-slate-100"
                  role="img"
                  aria-label={`${providerName} benchmark score versus blended cost per 1M tokens`}
                >
                  {/* Grid lines */}
                  <line x1="44" y1="28" x2="384" y2="28" stroke="#e2e8f0" strokeDasharray="3 3" />
                  <line x1="44" y1="88" x2="384" y2="88" stroke="#e2e8f0" strokeDasharray="3 3" />
                  <line x1="44" y1="148" x2="384" y2="148" stroke="#cbd5e1" />
                  <line x1="44" y1="20" x2="44" y2="148" stroke="#cbd5e1" />

                  {/* Axis labels */}
                  <text x="10" y="92" transform="rotate(-90 10 92)" fontSize="9" fill="#64748b">
                    Score
                  </text>
                  <text x="175" y="164" fontSize="9" fill="#64748b">
                    Blended $/1M (Left = Cheaper)
                  </text>

                  {chartPoints.map((pt) => {
                    const active = pt.slug === highlightedPoint?.slug;
                    return (
                      <g
                        key={pt.slug}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredSlug(pt.slug)}
                        onMouseLeave={() => setHoveredSlug(null)}
                        onClick={() => setSelectedSlug(pt.slug)}
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={active ? 6.5 : 4.5}
                          fill={active ? '#047857' : '#0284c7'}
                          fillOpacity={active ? 0.95 : 0.72}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                      </g>
                    );
                  })}
                </svg>

                {highlightedPoint ? (
                  <div className="flex items-center justify-between text-[11px] text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5">
                    <span className="truncate font-semibold text-slate-900">
                      {highlightedPoint.name}
                    </span>
                    <span className="font-mono shrink-0 ml-2 text-slate-700">
                      Score {highlightedPoint.score.toFixed(1)} · {fmtUsd(highlightedPoint.blendedCost)}/1M
                    </span>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Add benchmark scores and blended rates to plot {providerName} trade-offs.
              </p>
            )}
          </div>

          {/* Key Takeaways (GEO / User Decision Summary) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Key Takeaways</h2>
            <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
              <li>
                <strong>Pricing Range ({snapshotLabel}):</strong> {priceRangeText}
              </li>
              {topValueModelName ? (
                <li>
                  <strong>Top Value &amp; Tier Fit:</strong> {topValueModelName} leads cost-to-benchmark efficiency on PromptBill, while {fastestModelName ?? 'high-throughput tiers'} suits low-latency workloads.
                </li>
              ) : null}
              <li>
                <strong>Multi-Region &amp; GEO Readiness:</strong> Compare direct `/providers/{providerSlug}` rates against side-by-side{' '}
                <Link href="/compare" className="font-semibold text-emerald-800 underline">
                  model comparisons
                </Link>{' '}
                before locking production endpoints.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
