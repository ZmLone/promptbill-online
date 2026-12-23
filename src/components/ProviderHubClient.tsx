'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { computeBlendedPrice } from '../lib/pricingEngine';
import { workloadValue } from '../lib/ranking';
import {
  getModelLifecycleKey,
  getModelStatusBadge,
  type ModelLifecycleKey,
} from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';

export interface HubModelItem {
  slug: string;
  name: string;
  provider?: string;
  modality?: string;
  modalities?: string[];
  pricingUnit?: string;
  bestFor?: string;
  notes?: string;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  tokPerSec?: number | null;
  contextWindow?: string | number | null;
  lifecycleStatus?: string | null;
  successorSlug?: string | null;
  licenseCategoryLabel?: string;
  evidenceStatus?: string;
  hasVerifiedFreeOffer?: boolean;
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
type StatusKey = 'all' | ModelLifecycleKey;

const STATUS_PILLS: { value: StatusKey; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'preview', label: 'Preview' },
  { value: 'deprecated', label: 'Deprecated' },
  { value: 'retired', label: 'Retired' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'legacy', label: 'Legacy' },
];

function statusKeyOf(m: HubModelItem): ModelLifecycleKey | null {
  return getModelLifecycleKey({
    lifecycleStatus: m.lifecycleStatus ?? null,
    successorSlug: m.successorSlug ?? null,
  });
}

function modelSuccessorName(m: HubModelItem, all: HubModelItem[]): string | null {
  const slug = m.successorSlug?.trim();
  if (!slug) return null;
  return all.find((x) => x.slug === slug)?.name ?? null;
}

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
  return 'Unknown';
}

function shortModelName(name: string): string {
  return name.length > 18 ? `${name.slice(0, 16)}…` : name;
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
  void providerSlug;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusKey>('all');
  const [tierFilter, setTierFilter] = useState<TierKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('score_desc');
  const [selectedSlug, setSelectedSlug] = useState<string>(models[0]?.slug ?? '');
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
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
      const isTokenText = (m.modality ?? 'text') === 'text' && (m.pricingUnit ?? 'per_1m_tokens') === 'per_1m_tokens';
      const derived = {
        blendedPricePer1M: isTokenText ? computeBlendedPrice(inp, out, 3, 1) : null,
        valueRatio: isTokenText ? workloadValue(sc, inp, out) : null,
      };
      return {
        ...m,
        category: classifyCategory(m),
        blended3to1: derived.blendedPricePer1M,
        valueRatio: derived.valueRatio,
      };
    });
  }, [models]);

  const filteredModels = useMemo(() => {
    const tokens = intent.cleanedText.split(' ').filter(Boolean);

    const list = enrichedModels.filter((m) => {
      if (statusFilter !== 'all') {
        const key = statusKeyOf(m);
        if (statusFilter === 'active') {
          if (key && key !== 'active') return false;
        } else if (key !== statusFilter) {
          return false;
        }
      }
      if (effectiveTier !== 'all' && m.category !== effectiveTier) return false;
      if (tokens.length > 0) {
        const badgeLabel = getModelStatusBadge(m)?.label ?? '';
        const haystack = `${m.name} ${m.slug} ${m.bestFor ?? ''} ${m.notes ?? ''} ${m.category} ${m.lifecycleStatus ?? ''} ${badgeLabel}`.toLowerCase();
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
  }, [enrichedModels, effectiveTier, effectiveSort, intent.cleanedText, statusFilter]);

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

  // Intelligence vs. Cost Scatter Points (log-scaled X axis so cheap & expensive models stay readable)
  const chartData = useMemo(() => {
    const valid = enrichedModels
      .filter((m) => isNum(m.score) && isNum(m.blended3to1) && (m.blended3to1 as number) >= 0)
      .slice(0, 32);

    if (valid.length === 0) {
      return {
        points: [],
        bestValueSlug: null as string | null,
        topScoreSlug: null as string | null,
        quickPicks: [] as { slug: string; name: string; tag: string }[],
      };
    }

    const logVals = valid.map((p) => Math.log10((p.blended3to1 as number) + 0.05));
    const minLog = Math.min(...logVals);
    const maxLog = Math.max(...logVals);
    const logSpan = Math.max(0.25, maxLog - minLog);

    const minScore = Math.max(0, Math.min(...valid.map((p) => p.score as number)) - 5);
    const maxScore = Math.min(100, Math.max(...valid.map((p) => p.score as number)) + 4);
    const scoreSpan = Math.max(5, maxScore - minScore);

    const bestValue = [...valid].sort(
      (a, b) =>
        (b.score as number) / ((b.blended3to1 as number) + 0.05) -
        (a.score as number) / ((a.blended3to1 as number) + 0.05)
    )[0];

    const topScore = [...valid].sort((a, b) => (b.score as number) - (a.score as number))[0];
    const lowestCost = [...valid].sort(
      (a, b) => (a.blended3to1 as number) - (b.blended3to1 as number)
    )[0];

    const points = valid.map((m) => {
      const costVal = m.blended3to1 as number;
      const scoreVal = m.score as number;
      const xRatio = Math.min(1, Math.max(0, (Math.log10(costVal + 0.05) - minLog) / logSpan));
      const yRatio = Math.min(1, Math.max(0, (scoreVal - minScore) / scoreSpan));
      const x = 44 + xRatio * 332;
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

    const quickPicks: { slug: string; name: string; tag: string }[] = [];
    if (bestValue) quickPicks.push({ slug: bestValue.slug, name: bestValue.name, tag: 'Best Value' });
    if (topScore && topScore.slug !== bestValue?.slug) {
      quickPicks.push({ slug: topScore.slug, name: topScore.name, tag: 'Top Score' });
    }
    if (lowestCost && lowestCost.slug !== bestValue?.slug && lowestCost.slug !== topScore?.slug) {
      quickPicks.push({ slug: lowestCost.slug, name: lowestCost.name, tag: 'Lowest Cost' });
    }

    return {
      points,
      bestValueSlug: bestValue?.slug ?? null,
      topScoreSlug: topScore?.slug ?? null,
      quickPicks,
    };
  }, [enrichedModels]);

  const highlightedPoint = useMemo(() => {
    const targetSlug = hoveredSlug ?? selectedSlug;
    return chartData.points.find((pt) => pt.slug === targetSlug) ?? chartData.points[0] ?? null;
  }, [chartData.points, hoveredSlug, selectedSlug]);

  function toggleCompare(slug: string) {
    setCompareSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug].slice(-4)
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Top 3-Card Utility Strip (Calculator + Chart + Key Takeaways) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-stretch">
        {/* Card 1: Monthly Token Spend Calculator */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                Monthly Spend Calculator
              </h2>
              <span className="font-mono text-base sm:text-lg font-extrabold text-emerald-800">
                ${estimatedMonthlySpend.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                <span className="text-xs font-semibold text-slate-600">/mo</span>
              </span>
            </div>

            <select
              aria-label={`Select ${providerName} model for monthly spend calculation`}
              value={activeCalcModel?.slug ?? ''}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {enrichedModels.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name} ({fmtUsd(m.inputPer1M)} / {fmtUsd(m.outputPer1M)})
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-slate-600">Traffic:</span>
              <button
                type="button"
                onClick={() => {
                  setMonthlyInputM(2);
                  setMonthlyOutputM(5);
                }}
                className={`rounded-md px-2.5 py-1 font-bold transition-colors ${
                  monthlyInputM === 2 && monthlyOutputM === 5
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                Light (2M/5M)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthlyInputM(10);
                  setMonthlyOutputM(30);
                }}
                className={`rounded-md px-2.5 py-1 font-bold transition-colors ${
                  monthlyInputM === 10 && monthlyOutputM === 30
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                App (10M/30M)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthlyInputM(50);
                  setMonthlyOutputM(100);
                }}
                className={`rounded-md px-2.5 py-1 font-bold transition-colors ${
                  monthlyInputM === 50 && monthlyOutputM === 100
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                Scale (50M/100M)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-800">
                <label htmlFor="calc-in-slider" className="font-medium">
                  Input:
                </label>
                <span className="font-mono font-bold text-slate-950">{monthlyInputM}M</span>
              </div>
              <input
                id="calc-in-slider"
                type="range"
                min={1}
                max={200}
                step={1}
                value={monthlyInputM}
                onChange={(e) => setMonthlyInputM(Number(e.target.value))}
                className="w-full h-2 accent-slate-900 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-800">
                <label htmlFor="calc-out-slider" className="font-medium">
                  Output:
                </label>
                <span className="font-mono font-bold text-slate-950">{monthlyOutputM}M</span>
              </div>
              <input
                id="calc-out-slider"
                type="range"
                min={1}
                max={200}
                step={1}
                value={monthlyOutputM}
                onChange={(e) => setMonthlyOutputM(Number(e.target.value))}
                className="w-full h-2 accent-slate-900 cursor-pointer"
              />
            </div>
          </div>
        </section>

        {/* Card 2: User-Friendly Intelligence vs. Cost Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Intelligence vs. Cost
            </h2>
            <p className="text-[11px] text-slate-600">
              Top-left = highest intelligence for lowest cost · Tap any dot or pill
            </p>
          </div>

          {chartData.points.length > 0 ? (
            <>
              <svg
                viewBox="0 0 400 154"
                className="w-full h-28 rounded-lg border border-slate-200 bg-slate-50/70"
                role="img"
                aria-label={`${providerName} benchmark score versus blended 3:1 cost per 1M tokens`}
              >
                <rect
                  x="44"
                  y="16"
                  width="145"
                  height="58"
                  rx="6"
                  fill="#10b981"
                  fillOpacity="0.11"
                />
                <text x="50" y="27" fontSize="8.5" fontWeight="700" fill="#065f46">
                  ★ Sweet Spot (High Score / Low Cost)
                </text>

                <line x1="44" y1="74" x2="378" y2="74" stroke="#cbd5e1" strokeDasharray="3 3" />
                <line x1="189" y1="16" x2="189" y2="136" stroke="#cbd5e1" strokeDasharray="3 3" />
                <line x1="44" y1="136" x2="378" y2="136" stroke="#94a3b8" />
                <line x1="44" y1="16" x2="44" y2="136" stroke="#94a3b8" />

                <text x="12" y="84" transform="rotate(-90 12 84)" fontSize="9" fontWeight="600" fill="#475569">
                  Score ↑
                </text>
                <text x="50" y="148" fontSize="8.5" fontWeight="600" fill="#065f46">
                  ← Cheaper
                </text>
                <text x="328" y="148" fontSize="8.5" fontWeight="600" fill="#64748b">
                  Costlier →
                </text>

                {chartData.points.map((pt) => {
                  const isSelected = pt.slug === highlightedPoint?.slug;
                  const isBestValue = pt.slug === chartData.bestValueSlug;
                  return (
                    <g
                      key={pt.slug}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredSlug(pt.slug)}
                      onMouseLeave={() => setHoveredSlug(null)}
                      onClick={() => setSelectedSlug(pt.slug)}
                    >
                      <circle cx={pt.x} cy={pt.y} r={12} fill="transparent" />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected ? 6.5 : isBestValue ? 5.5 : 4.2}
                        fill={isSelected ? '#0f172a' : isBestValue ? '#047857' : '#0284c7'}
                        fillOpacity={isSelected || isBestValue ? 1 : 0.75}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </g>
                  );
                })}

                {highlightedPoint ? (
                  <g pointerEvents="none">
                    <rect
                      x={Math.min(252, Math.max(48, highlightedPoint.x - 54))}
                      y={
                        highlightedPoint.y < 46
                          ? highlightedPoint.y + 9
                          : highlightedPoint.y - 23
                      }
                      width="122"
                      height="16"
                      rx="4"
                      fill="#0f172a"
                      fillOpacity="0.92"
                    />
                    <text
                      x={Math.min(252, Math.max(48, highlightedPoint.x - 54)) + 61}
                      y={
                        (highlightedPoint.y < 46
                          ? highlightedPoint.y + 9
                          : highlightedPoint.y - 23) + 11
                      }
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      {shortModelName(highlightedPoint.name)} ({highlightedPoint.score.toFixed(1)})
                    </text>
                  </g>
                ) : null}
              </svg>

              <div className="space-y-1.5">
                {highlightedPoint ? (
                  <div className="flex items-center justify-between gap-2 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-900">
                    <span className="font-bold truncate">{highlightedPoint.name}</span>
                    <span className="font-mono font-semibold text-slate-800 shrink-0">
                      Score {highlightedPoint.score.toFixed(1)} · {fmtUsd(highlightedPoint.blendedCost)}/1M
                    </span>
                  </div>
                ) : null}

                {chartData.quickPicks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {chartData.quickPicks.map((pick) => (
                      <button
                        key={pick.slug}
                        type="button"
                        onClick={() => setSelectedSlug(pick.slug)}
                        className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                          selectedSlug === pick.slug
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        {pick.tag}: {shortModelName(pick.name)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-700">
              Benchmark and pricing pairs plot automatically when available.
            </p>
          )}
        </section>

        {/* Card 3: Key Takeaways */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
            Key Takeaways ({snapshotLabel})
          </h2>
          <ul className="space-y-2 text-xs text-slate-800 leading-relaxed list-disc pl-4">
            <li>
              <strong className="text-slate-950">Pricing Range:</strong> {priceRangeText}
            </li>
            {topValueModelName ? (
              <li>
                <strong className="text-slate-950">Efficiency &amp; Speed:</strong>{' '}
                {topValueModelName} leads value efficiency; {fastestModelName ?? 'nano/mini tiers'} lead throughput.
              </li>
            ) : null}
            <li>
              <strong className="text-slate-950">Interactive Selection:</strong> Tap any model row below to load its monthly spend and chart position or{' '}
              <Link href="/compare" className="font-bold text-emerald-800 underline">
                compare side-by-side
              </Link>
              .
            </li>
          </ul>
        </section>
      </div>

      {/* Full-Width Search & Touch-Friendly Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${providerName} models or intent ("cheapest coding", "fastest")...`}
            aria-label={`Search ${providerName} models`}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-950 placeholder:text-slate-500 focus:border-slate-900 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-600 hover:text-slate-950"
            >
              Clear
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto table-scroll-x pb-0.5 sm:pb-0 text-xs shrink-0">
          <button
            type="button"
            onClick={() => {
              setTierFilter('all');
              setSortBy('score_desc');
              setSearchQuery('');
            }}
            className={`shrink-0 rounded-md px-3 py-2 sm:py-1.5 font-bold transition-colors ${
              effectiveTier === 'all' && effectiveSort === 'score_desc' && !searchQuery
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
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
            className={`shrink-0 rounded-md px-3 py-2 sm:py-1.5 font-bold transition-colors ${
              effectiveSort === 'price_asc'
                ? 'bg-emerald-800 text-white'
                : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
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
            className={`shrink-0 rounded-md px-3 py-2 sm:py-1.5 font-bold transition-colors ${
              effectiveSort === 'speed_desc'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
            }`}
          >
            Fastest (t/s)
          </button>
          <button
            type="button"
            onClick={() => setTierFilter(tierFilter === 'flagship' ? 'all' : 'flagship')}
            className={`shrink-0 rounded-md px-3 py-2 sm:py-1.5 font-bold transition-colors ${
              effectiveTier === 'flagship'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
            }`}
          >
            Flagship &rsaquo;
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Filter by model status">
        {STATUS_PILLS.map((pill) => (
          <button
            key={pill.value}
            type="button"
            aria-pressed={statusFilter === pill.value}
            onClick={() => setStatusFilter(pill.value)}
            className={`shrink-0 rounded-full px-3 py-1.5 font-bold transition-colors ${
              statusFilter === pill.value
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
            }`}
          >
            {pill.label === 'All statuses' ? 'All' : pill.label}
          </button>
        ))}
      </div>

      {/* Selected Compare Action Bar — fixed overlay at the same spot every
          time, so selecting models never pushes page content around. */}
      {compareSlugs.length > 0 && (
        <div className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white/95 px-4 py-2.5 text-xs shadow-md backdrop-blur-xs md:bottom-2">
          <span className="font-bold text-slate-950">
            {compareSlugs.length} model{compareSlugs.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCompareSlugs([])}
              className="text-xs font-bold text-slate-600 hover:text-slate-950"
            >
              Clear
            </button>
            <Link
              href={`/compare?models=${encodeURIComponent(compareSlugs.join(','))}`}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Compare Selected &rarr;
            </Link>
          </div>
        </div>
      )}

      {/* Full-Width Collapsible Category Sections with Taller, Easier-to-Read Rows */}
      {categorySections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">
            No {providerName} models matched &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTierFilter('all');
              setStatusFilter('all');
            }}
            className="rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {categorySections.map((sec) => {
            const isClosed = Boolean(collapsed[sec.key]);
            return (
              <section
                key={sec.key}
                className="w-full rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                  }
                  className="w-full flex items-center justify-between px-4 py-3 text-left bg-slate-50 hover:bg-slate-100/80 transition-colors border-b border-slate-200/80"
                >
                  <span className="flex items-center gap-2 text-[13px] font-extrabold text-slate-950">
                    <span className="text-[11px] text-slate-700">{isClosed ? '▶' : '▼'}</span>
                    <span>
                      {sec.title} ({sec.items.length})
                    </span>
                  </span>
                  <span className="hidden md:inline text-xs font-medium text-slate-600">
                    Context · Input · Output · Blended (3:1) · Score · Speed
                  </span>
                </button>

                {!isClosed && (
                  <>
                    {/* Mobile Optimized Card Stack with Generous Spacing */}
                    <div className="divide-y divide-slate-200/70 md:hidden">
                      {sec.items.map((m) => {
                        const isCalcActive = m.slug === activeCalcModel?.slug;
                        const isChecked = compareSlugs.includes(m.slug);
                        return (
                          <div
                            key={m.slug}
                            onClick={() => setSelectedSlug(m.slug)}
                            className={`p-4 space-y-3 transition-colors ${
                              isCalcActive ? 'bg-slate-100/80' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Link
                                    href={`/models/${m.slug}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-sm font-extrabold text-slate-950 hover:text-emerald-800"
                                  >
                                    {m.name}
                                  </Link>
                                  <ModelStatusBadge record={m} />
                                </div>
                                <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                                  {m.bestFor || m.notes || `${providerName} model`}
                                </p>
                                {modelSuccessorName(m, models) ? (
                                  <p className="text-[11px] text-slate-600">
                                    Replaced by{' '}
                                    <Link
                                      href={`/models/${m.successorSlug}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="font-bold text-slate-900 underline underline-offset-2 hover:text-emerald-800"
                                    >
                                      {modelSuccessorName(m, models)} →
                                    </Link>
                                  </p>
                                ) : null}
                              </div>
                              <span className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                                {fmtContext(m.contextWindow)}
                              </span>
                            </div>

                            <div className="grid grid-cols-4 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                              <div>
                                <div className="text-[11px] text-slate-600">Input</div>
                                <div className="font-mono font-bold text-slate-950">
                                  {fmtUsd(m.inputPer1M)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-600">Output</div>
                                <div className="font-mono font-bold text-slate-950">
                                  {fmtUsd(m.outputPer1M)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-600">Score</div>
                                <div className="font-mono font-bold text-slate-950">
                                  {isNum(m.score) ? m.score.toFixed(1) : '—'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] text-slate-600">Speed</div>
                                <div className="font-mono font-bold text-slate-950">
                                  {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                                </div>
                              </div>
                            </div>

                            <div
                              className="flex items-center justify-between pt-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <label className="inline-flex items-center gap-2 py-1 text-xs font-semibold text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleCompare(m.slug)}
                                  className="h-4 w-4 rounded border-slate-400 accent-slate-900"
                                />
                                <span>Compare</span>
                              </label>
                              <Link
                                href={`/models/${m.slug}`}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
                              >
                                View Specs &rarr;
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Full-Width Desktop Table with Taller Rows & Clearer Typography */}
                    <div className="hidden md:block overflow-x-auto table-scroll-x">
                      <table className="w-full text-left border-collapse text-[13px]">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-xs font-bold text-slate-600">
                            <th className="py-3 pl-4 pr-3">Model</th>
                            <th className="py-3 px-3">Best For</th>
                            <th className="py-3 px-3">Context</th>
                            <th className="py-3 px-3">Input / 1M</th>
                            <th className="py-3 px-3">Output / 1M</th>
                            <th className="py-3 px-3">Blended (3:1)</th>
                            <th className="py-3 px-3">Score</th>
                            <th className="py-3 px-3">Speed</th>
                            <th className="py-3 pl-3 pr-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {sec.items.map((m) => {
                            const isCalcActive = m.slug === activeCalcModel?.slug;
                            const isChecked = compareSlugs.includes(m.slug);
                            return (
                              <tr
                                key={m.slug}
                                onClick={() => setSelectedSlug(m.slug)}
                                className={`cursor-pointer transition-colors ${
                                  isCalcActive
                                    ? 'bg-slate-100/85'
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-3.5 pl-4 pr-3 font-extrabold text-slate-950 whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <Link
                                      href={`/models/${m.slug}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="hover:text-emerald-800 hover:underline underline-offset-2"
                                    >
                                      {m.name}
                                    </Link>
                                    <ModelStatusBadge record={m} />
                                  </div>
                                  {modelSuccessorName(m, models) ? (
                                    <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                                      Replaced by{' '}
                                      <Link
                                        href={`/models/${m.successorSlug}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="font-bold text-slate-900 underline underline-offset-2 hover:text-emerald-800"
                                      >
                                        {modelSuccessorName(m, models)} →
                                      </Link>
                                    </div>
                                  ) : null}
                                </td>

                                <td className="py-3.5 px-3 text-xs text-slate-700 max-w-md line-clamp-2 leading-relaxed">
                                  {m.bestFor || m.notes || `${providerName} model`}
                                </td>

                                <td className="py-3.5 px-3 whitespace-nowrap">
                                  <span className="inline-block rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                                    {fmtContext(m.contextWindow)}
                                  </span>
                                </td>

                                <td className="py-3.5 px-3 font-mono font-bold text-slate-950 whitespace-nowrap">
                                  {fmtUsd(m.inputPer1M)}
                                </td>

                                <td className="py-3.5 px-3 font-mono font-bold text-slate-950 whitespace-nowrap">
                                  {fmtUsd(m.outputPer1M)}
                                </td>

                                <td className="py-3.5 px-3 font-mono text-slate-900 whitespace-nowrap">
                                  <span className="font-bold">{fmtUsd(m.blended3to1)}/1M</span>
                                </td>

                                <td className="py-3.5 px-3 whitespace-nowrap">
                                  {isNum(m.score) ? (
                                    <span className="inline-flex items-center gap-1">
                                      <strong className="font-mono text-slate-950">
                                        {m.score.toFixed(1)}
                                      </strong>
                                      <span className="text-xs text-slate-600">Benchmark</span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-600">—</span>
                                  )}
                                </td>

                                <td className="py-3.5 px-3 font-mono font-bold text-slate-950 whitespace-nowrap">
                                  {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                                </td>

                                <td
                                  className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-3">
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-800">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleCompare(m.slug)}
                                        className="h-3.5 w-3.5 rounded border-slate-400 accent-slate-900"
                                      />
                                      <span>Compare</span>
                                    </label>
                                    <Link
                                      href={`/models/${m.slug}`}
                                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 hover:bg-slate-100"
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
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
