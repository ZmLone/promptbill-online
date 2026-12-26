'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Scale, Search, X } from 'lucide-react';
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

function fmtUsd(v: number | null | undefined, isFree = false): string {
  if (!isNum(v)) return '—';
  if (v === 0 && isFree) return '$0 (Free)';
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

function evidenceBadgeClass(status?: string): string {
  const s = (status ?? '').toLowerCase();
  if (s === 'verified') return 'pb-badge-verified';
  if (s === 'estimated') return 'pb-badge-estimated';
  return 'pb-badge-neutral';
}

function classifyCategory(m: HubModelItem): Exclude<TierKey, 'all'> {
  const hay = `${m.name} ${m.bestFor ?? ''} ${m.notes ?? ''}`.toLowerCase();
  if (
    /\b(codex|coding|code|embedding|whisper|tts|audio|image|dall|sora|vision|realtime|search|deep research|computer|specialized)\b/.test(
      hay,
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
      const isTokenText =
        (m.modality ?? 'text') === 'text' && (m.pricingUnit ?? 'per_1m_tokens') === 'per_1m_tokens';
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
        const haystack =
          `${m.name} ${m.slug} ${m.bestFor ?? ''} ${m.notes ?? ''} ${m.category} ${m.lifecycleStatus ?? ''} ${badgeLabel}`.toLowerCase();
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

  // Intelligence vs. Cost Scatter Points (log-scaled X axis)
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
        (a.score as number) / ((a.blended3to1 as number) + 0.05),
    )[0];

    const topScore = [...valid].sort((a, b) => (b.score as number) - (a.score as number))[0];
    const lowestCost = [...valid].sort(
      (a, b) => (a.blended3to1 as number) - (b.blended3to1 as number),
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
    if (bestValue)
      quickPicks.push({ slug: bestValue.slug, name: bestValue.name, tag: 'Best Value' });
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
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug].slice(-4),
    );
  }

  const inProgress = `${((monthlyInputM - 1) / (200 - 1)) * 100}%`;
  const outProgress = `${((monthlyOutputM - 1) / (200 - 1)) * 100}%`;

  return (
    <div className="space-y-5">
      {/* Top 3-Card Analytical Workbench Strip */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        {/* Card 1: Monthly Spend Estimator */}
        <section className="pb-card flex flex-col justify-between gap-3 p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="pb-eyebrow">Cost Estimator</p>
                <h2 className="pb-h3 mt-0.5 text-sm">Monthly Spend Calculator</h2>
              </div>
              <span className="pb-mono text-lg font-semibold text-[var(--pb-verified)] sm:text-xl">
                $
                {estimatedMonthlySpend.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                <span className="font-sans text-xs font-normal text-[var(--pb-ink-muted)]">
                  /mo
                </span>
              </span>
            </div>

            <select
              aria-label={`Select ${providerName} model for monthly spend calculation`}
              value={activeCalcModel?.slug ?? ''}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="pb-select text-xs"
            >
              {enrichedModels.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name} ({fmtUsd(m.inputPer1M, m.hasVerifiedFreeOffer)} /{' '}
                  {fmtUsd(m.outputPer1M, m.hasVerifiedFreeOffer)})
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold text-[var(--pb-ink-muted)]">Traffic:</span>
              {[
                { label: 'Light (2M/5M)', inM: 2, outM: 5 },
                { label: 'App (10M/30M)', inM: 10, outM: 30 },
                { label: 'Scale (50M/100M)', inM: 50, outM: 100 },
              ].map((preset) => {
                const active = monthlyInputM === preset.inM && monthlyOutputM === preset.outM;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setMonthlyInputM(preset.inM);
                      setMonthlyOutputM(preset.outM);
                    }}
                    className="pb-chip !min-h-[28px] !px-2.5 !text-[11px]"
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-[var(--pb-border-hairline)] pt-3">
            <div>
              <div className="flex items-center justify-between text-xs text-[var(--pb-ink-secondary)]">
                <label htmlFor="calc-in-slider" className="font-medium">
                  Input
                </label>
                <span className="pb-mono font-semibold text-[var(--pb-ink)]">{monthlyInputM}M</span>
              </div>
              <input
                id="calc-in-slider"
                type="range"
                min={1}
                max={200}
                step={1}
                value={monthlyInputM}
                onChange={(e) => setMonthlyInputM(Number(e.target.value))}
                className="pb-slider"
                style={{ ['--pb-progress' as string]: inProgress }}
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-[var(--pb-ink-secondary)]">
                <label htmlFor="calc-out-slider" className="font-medium">
                  Output
                </label>
                <span className="pb-mono font-semibold text-[var(--pb-ink)]">
                  {monthlyOutputM}M
                </span>
              </div>
              <input
                id="calc-out-slider"
                type="range"
                min={1}
                max={200}
                step={1}
                value={monthlyOutputM}
                onChange={(e) => setMonthlyOutputM(Number(e.target.value))}
                className="pb-slider"
                style={{ ['--pb-progress' as string]: outProgress }}
              />
            </div>
          </div>
        </section>

        {/* Card 2: Intelligence vs. Cost Scatter Plot */}
        <section className="pb-card flex flex-col justify-between gap-2.5 p-4 sm:p-5">
          <div>
            <p className="pb-eyebrow" style={{ color: 'var(--pb-verified)' }}>
              Efficiency Frontier
            </p>
            <h2 className="pb-h3 mt-0.5 text-sm">Intelligence vs. Cost</h2>
            <p className="text-[11px] text-[var(--pb-ink-muted)]">
              Top-left = highest intelligence for lowest cost · Click any dot or pill
            </p>
          </div>

          {chartData.points.length > 0 ? (
            <>
              <svg
                viewBox="0 0 400 154"
                className="h-32 w-full rounded-[var(--pb-radius-sm)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)]"
                role="img"
                aria-label={`${providerName} benchmark score versus blended 3:1 cost per 1M tokens`}
              >
                <rect
                  x="44"
                  y="16"
                  width="145"
                  height="58"
                  rx="6"
                  fill="var(--pb-verified)"
                  fillOpacity="0.12"
                />
                <text x="50" y="27" fontSize="8.5" fontWeight="600" fill="var(--pb-verified)">
                  ★ Sweet Spot (High Score / Low Cost)
                </text>

                <line
                  x1="44"
                  y1="74"
                  x2="378"
                  y2="74"
                  stroke="var(--pb-border-strong)"
                  strokeDasharray="3 3"
                />
                <line
                  x1="189"
                  y1="16"
                  x2="189"
                  y2="136"
                  stroke="var(--pb-border-strong)"
                  strokeDasharray="3 3"
                />
                <line x1="44" y1="136" x2="378" y2="136" stroke="var(--pb-ink-muted)" strokeOpacity="0.5" />
                <line x1="44" y1="16" x2="44" y2="136" stroke="var(--pb-ink-muted)" strokeOpacity="0.5" />

                <text
                  x="12"
                  y="84"
                  transform="rotate(-90 12 84)"
                  fontSize="9"
                  fontWeight="600"
                  fill="var(--pb-ink-muted)"
                >
                  Score ↑
                </text>
                <text x="50" y="148" fontSize="8.5" fontWeight="600" fill="var(--pb-verified)">
                  ← Cheaper
                </text>
                <text x="328" y="148" fontSize="8.5" fontWeight="600" fill="var(--pb-ink-muted)">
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
                        fill={
                          isSelected
                            ? 'var(--pb-accent)'
                            : isBestValue
                              ? 'var(--pb-verified)'
                              : 'var(--pb-dot-default)'
                        }
                        fillOpacity={isSelected || isBestValue ? 1 : 0.8}
                        stroke="var(--pb-surface)"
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
                      width="124"
                      height="16"
                      rx="4"
                      fill="var(--pb-ink)"
                      fillOpacity="0.92"
                    />
                    <text
                      x={Math.min(252, Math.max(48, highlightedPoint.x - 54)) + 62}
                      y={
                        (highlightedPoint.y < 46
                          ? highlightedPoint.y + 9
                          : highlightedPoint.y - 23) + 11
                      }
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="600"
                      fill="var(--pb-bg)"
                    >
                      {shortModelName(highlightedPoint.name)} ({highlightedPoint.score.toFixed(1)})
                    </text>
                  </g>
                ) : null}
              </svg>

              <div className="space-y-1.5">
                {highlightedPoint ? (
                  <div className="pb-panel flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs">
                    <span className="truncate font-semibold text-[var(--pb-ink)]">
                      {highlightedPoint.name}
                    </span>
                    <span className="pb-mono shrink-0 text-[11px] font-medium text-[var(--pb-ink-secondary)]">
                      Score {highlightedPoint.score.toFixed(1)} ·{' '}
                      {fmtUsd(highlightedPoint.blendedCost)}/1M
                    </span>
                  </div>
                ) : null}

                {chartData.quickPicks.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {chartData.quickPicks.map((pick) => (
                      <button
                        key={pick.slug}
                        type="button"
                        aria-pressed={selectedSlug === pick.slug}
                        onClick={() => setSelectedSlug(pick.slug)}
                        className="pb-chip !min-h-[26px] !px-2.5 !text-[11px]"
                      >
                        {pick.tag}: {shortModelName(pick.name)}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="pb-panel p-6 text-center text-xs text-[var(--pb-ink-muted)]">
              Benchmark and pricing pairs plot automatically when available.
            </div>
          )}
        </section>

        {/* Card 3: Portfolio Takeaways & Discovery Links */}
        <section className="pb-card flex flex-col justify-between gap-3 p-4 sm:p-5">
          <div className="space-y-2.5">
            <div>
              <p className="pb-eyebrow">Snapshot · {snapshotLabel}</p>
              <h2 className="pb-h3 mt-0.5 text-sm">Portfolio Takeaways</h2>
            </div>
            <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed text-[var(--pb-ink-secondary)]">
              <li>
                <strong className="text-[var(--pb-ink)]">Pricing Range:</strong> {priceRangeText}
              </li>
              {topValueModelName ? (
                <li>
                  <strong className="text-[var(--pb-ink)]">Efficiency &amp; Speed:</strong>{' '}
                  {topValueModelName} leads value efficiency; {fastestModelName ?? 'nano/mini tiers'}{' '}
                  lead throughput.
                </li>
              ) : null}
              <li>
                <strong className="text-[var(--pb-ink)]">Interactive Selection:</strong> Click any
                model row below to load its monthly spend and chart position, or select up to 4
                models to compare.
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--pb-border-hairline)] pt-3 text-xs">
            <Link prefetch={false}
              href={`/models?lab=${encodeURIComponent(providerSlug)}`}
              className="pb-link"
            >
              Open in full catalog →
            </Link>
            <Link prefetch={false} href="/compare" className="pb-link">
              Compare side-by-side →
            </Link>
          </div>
        </section>
      </div>

      {/* Search, Sort & Status Filter Bar */}
      <div className="pb-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">Search {providerName} models</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--pb-ink-muted)]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${providerName} models or intent ("cheapest coding", "fastest")...`}
              aria-label={`Search ${providerName} models`}
              className="pb-input pb-input-search"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-hover)] hover:text-[var(--pb-ink)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </label>

          <div className="pb-scroll-x flex shrink-0 items-center gap-1.5 pb-0.5 lg:pb-0">
            <button
              type="button"
              aria-pressed={
                effectiveTier === 'all' && effectiveSort === 'score_desc' && !searchQuery
              }
              onClick={() => {
                setTierFilter('all');
                setSortBy('score_desc');
                setSearchQuery('');
              }}
              className="pb-chip"
            >
              All ({models.length})
            </button>
            <button
              type="button"
              aria-pressed={effectiveSort === 'price_asc'}
              onClick={() => {
                setSortBy('price_asc');
                setSearchQuery('');
              }}
              className="pb-chip"
            >
              Lowest Cost
            </button>
            <button
              type="button"
              aria-pressed={effectiveSort === 'speed_desc'}
              onClick={() => {
                setSortBy('speed_desc');
                setSearchQuery('');
              }}
              className="pb-chip"
            >
              Fastest (t/s)
            </button>
            <button
              type="button"
              aria-pressed={effectiveTier === 'flagship'}
              onClick={() => setTierFilter(tierFilter === 'flagship' ? 'all' : 'flagship')}
              className="pb-chip"
            >
              Flagship
            </button>
          </div>
        </div>

        {/* Status Filter Pills + Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pb-border-hairline)] pt-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by model status"
          >
            {STATUS_PILLS.map((pill) => (
              <button
                key={pill.value}
                type="button"
                aria-pressed={statusFilter === pill.value}
                onClick={() => setStatusFilter(pill.value)}
                className="pb-chip !min-h-[30px]"
              >
                {pill.label === 'All statuses' ? 'All' : pill.label}
              </button>
            ))}
          </div>
          <p aria-live="polite" className="pb-mono text-xs text-[var(--pb-ink-muted)]">
            {filteredModels.length} of {models.length} models
          </p>
        </div>
      </div>

      {/* Floating Comparison Bar */}
      {compareSlugs.length > 0 ? (
        <aside
          aria-label="Selected models for comparison"
          className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-[var(--pb-radius-md)] border border-[var(--pb-accent-border)] bg-[var(--pb-surface-elevated)] px-4 py-2.5 text-xs shadow-[var(--pb-shadow-md)] md:bottom-4"
        >
          <span className="font-semibold text-[var(--pb-ink)]">
            {compareSlugs.length} model{compareSlugs.length > 1 ? 's' : ''} selected (max 4)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareSlugs([])}
              className="pb-btn-ghost pb-btn-sm text-xs"
            >
              Clear
            </button>
            <Link prefetch={false}
              href={`/compare?models=${encodeURIComponent(compareSlugs.join(','))}`}
              className="pb-btn-primary pb-btn-sm"
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              Compare Selected →
            </Link>
          </div>
        </aside>
      ) : null}

      {/* Collapsible Category Sections */}
      {categorySections.length === 0 ? (
        <div className="pb-card p-8 text-center space-y-2.5">
          <p className="text-sm font-semibold text-[var(--pb-ink)]">
            No {providerName} models matched your active filters
            {searchQuery ? ` (“${searchQuery}”)` : ''}.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTierFilter('all');
              setStatusFilter('all');
            }}
            className="pb-btn-primary pb-btn-sm"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {categorySections.map((sec) => {
            const isClosed = Boolean(collapsed[sec.key]);
            return (
              <section key={sec.key} className="pb-card overflow-hidden">
                <button
                  type="button"
                  aria-expanded={!isClosed}
                  onClick={() =>
                    setCollapsed((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                  }
                  className="flex w-full items-center justify-between gap-3 border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-4 py-3 text-left transition-colors hover:bg-[var(--pb-surface-hover)]"
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-[var(--pb-ink)]">
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--pb-ink-muted)] transition-transform ${
                        isClosed ? '-rotate-90' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>{sec.title}</span>
                    <span className="pb-badge-neutral pb-mono">{sec.items.length}</span>
                  </span>
                  <span className="hidden text-xs text-[var(--pb-ink-muted)] md:inline">
                    Context · Input · Output · Blended (3:1) · Score · Speed
                  </span>
                </button>

                {!isClosed ? (
                  <>
                    {/* Mobile Card Stack */}
                    <div className="divide-y divide-[var(--pb-border-hairline)] md:hidden">
                      {sec.items.map((m) => {
                        const isCalcActive = m.slug === activeCalcModel?.slug;
                        const isChecked = compareSlugs.includes(m.slug);
                        return (
                          <div
                            key={m.slug}
                            onClick={() => setSelectedSlug(m.slug)}
                            className={`space-y-3 p-4 transition-colors ${
                              isCalcActive ? 'bg-[var(--pb-accent-soft)]' : 'bg-[var(--pb-surface)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Link prefetch={false}
                                    href={`/models/${m.slug}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-sm font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)]"
                                  >
                                    {m.name}
                                  </Link>
                                  <ModelStatusBadge record={m} />
                                </div>
                                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--pb-ink-muted)]">
                                  {m.bestFor || m.notes || `${providerName} model`}
                                </p>
                                {modelSuccessorName(m, models) ? (
                                  <p className="text-[11px] text-[var(--pb-ink-muted)]">
                                    Replaced by{' '}
                                    <Link prefetch={false}
                                      href={`/models/${m.successorSlug}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="pb-link"
                                    >
                                      {modelSuccessorName(m, models)} →
                                    </Link>
                                  </p>
                                ) : null}
                              </div>
                              <span className="pb-badge-neutral pb-mono shrink-0">
                                {fmtContext(m.contextWindow)}
                              </span>
                            </div>

                            <div className="pb-panel grid grid-cols-4 gap-2 p-2.5 text-xs">
                              <div>
                                <div className="text-[10px] font-semibold uppercase text-[var(--pb-ink-muted)]">
                                  Input
                                </div>
                                <div className="pb-mono font-semibold text-[var(--pb-ink)]">
                                  {fmtUsd(m.inputPer1M, m.hasVerifiedFreeOffer)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold uppercase text-[var(--pb-ink-muted)]">
                                  Output
                                </div>
                                <div className="pb-mono font-semibold text-[var(--pb-ink)]">
                                  {fmtUsd(m.outputPer1M, m.hasVerifiedFreeOffer)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold uppercase text-[var(--pb-ink-muted)]">
                                  Score
                                </div>
                                <div className="pb-mono font-semibold text-[var(--pb-ink)]">
                                  {isNum(m.score) ? m.score.toFixed(1) : '—'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] font-semibold uppercase text-[var(--pb-ink-muted)]">
                                  Speed
                                </div>
                                <div className="pb-mono font-semibold text-[var(--pb-ink)]">
                                  {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                                </div>
                              </div>
                            </div>

                            <div
                              className="flex items-center justify-between pt-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-2.5">
                                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--pb-ink-secondary)]">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleCompare(m.slug)}
                                    className="pb-checkbox"
                                  />
                                  <span>Compare</span>
                                </label>
                                {m.evidenceStatus ? (
                                  <span
                                    className={`${evidenceBadgeClass(m.evidenceStatus)} capitalize`}
                                  >
                                    {m.evidenceStatus}
                                  </span>
                                ) : null}
                              </div>
                              <Link prefetch={false}
                                href={`/models/${m.slug}`}
                                className="pb-btn-secondary pb-btn-sm"
                              >
                                View Specs →
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Analytical Table */}
                    <div className="pb-scroll-x hidden md:block">
                      <table className="pb-table min-w-[860px]">
                        <thead className="bg-[var(--pb-surface)]">
                          <tr>
                            <th scope="col">Model</th>
                            <th scope="col">Best For</th>
                            <th scope="col">Context</th>
                            <th scope="col" className="!text-right">
                              Input / 1M
                            </th>
                            <th scope="col" className="!text-right">
                              Output / 1M
                            </th>
                            <th scope="col" className="!text-right">
                              Blended (3:1)
                            </th>
                            <th scope="col" className="!text-right">
                              Score
                            </th>
                            <th scope="col" className="!text-right">
                              Speed
                            </th>
                            <th scope="col" className="!text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sec.items.map((m) => {
                            const isCalcActive = m.slug === activeCalcModel?.slug;
                            const isChecked = compareSlugs.includes(m.slug);
                            return (
                              <tr
                                key={m.slug}
                                onClick={() => setSelectedSlug(m.slug)}
                                className={`cursor-pointer ${
                                  isCalcActive ? 'bg-[var(--pb-accent-soft)]' : ''
                                }`}
                              >
                                <td className="whitespace-nowrap">
                                  <div className="flex items-center gap-1.5">
                                    <Link prefetch={false}
                                      href={`/models/${m.slug}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline"
                                    >
                                      {m.name}
                                    </Link>
                                    <ModelStatusBadge record={m} />
                                  </div>
                                  {modelSuccessorName(m, models) ? (
                                    <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                                      Replaced by{' '}
                                      <Link prefetch={false}
                                        href={`/models/${m.successorSlug}`}
                                        onClick={(e) => e.stopPropagation()}
                                        className="pb-link"
                                      >
                                        {modelSuccessorName(m, models)} →
                                      </Link>
                                    </div>
                                  ) : null}
                                </td>

                                <td className="max-w-xs text-xs leading-relaxed text-[var(--pb-ink-secondary)]">
                                  <span className="line-clamp-2">
                                    {m.bestFor || m.notes || `${providerName} model`}
                                  </span>
                                </td>

                                <td className="whitespace-nowrap">
                                  <span className="pb-badge-neutral pb-mono">
                                    {fmtContext(m.contextWindow)}
                                  </span>
                                </td>

                                <td className="pb-mono text-right text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                                  {fmtUsd(m.inputPer1M, m.hasVerifiedFreeOffer)}
                                </td>

                                <td className="pb-mono text-right text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                                  {fmtUsd(m.outputPer1M, m.hasVerifiedFreeOffer)}
                                </td>

                                <td className="pb-mono text-right text-xs text-[var(--pb-ink-secondary)] whitespace-nowrap">
                                  {isNum(m.blended3to1)
                                    ? `${fmtUsd(m.blended3to1, m.hasVerifiedFreeOffer)}/1M`
                                    : '—'}
                                </td>

                                <td className="pb-mono text-right text-xs font-semibold text-[var(--pb-ink)] whitespace-nowrap">
                                  {isNum(m.score) ? m.score.toFixed(1) : '—'}
                                </td>

                                <td className="pb-mono text-right text-xs text-[var(--pb-ink-secondary)] whitespace-nowrap">
                                  {isNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                                </td>

                                <td
                                  className="text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-2.5">
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--pb-ink-secondary)]">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleCompare(m.slug)}
                                        className="pb-checkbox"
                                      />
                                      <span>Compare</span>
                                    </label>
                                    <Link prefetch={false}
                                      href={`/models/${m.slug}`}
                                      className="pb-btn-secondary pb-btn-sm !min-h-[30px]"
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
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
