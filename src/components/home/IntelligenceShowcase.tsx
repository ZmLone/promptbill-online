'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BarChart3, CheckCircle2, Info, Scale, Sparkles, Zap } from 'lucide-react';
import { formatCurrency } from '@/lib/pricingEngine';
import { LazyProviderLogo } from '@/components/LazyProviderLogo';

export interface HomeModelPoint {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  score: number | null;
  co: number | null;
  re: number | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  blended3to1: number | null;
  valueScore: number | null;
  tokPerSec: number | null;
  latencyMs: number | null;
  cheapestHost: string | null;
  contextWindow: string | null;
  isOpenWeight: boolean;
  evidenceStatus: string;
}

type ViewMode = 'frontier' | 'quality' | 'value' | 'speed';
type FilterMode = 'all' | 'open' | 'budget' | 'frontier';

interface IntelligenceShowcaseProps {
  models: HomeModelPoint[];
}

const CHART_W = 680;
const CHART_H = 340;
const PAD = { top: 24, right: 26, bottom: 44, left: 48 };
const INNER_W = CHART_W - PAD.left - PAD.right;
const INNER_H = CHART_H - PAD.top - PAD.bottom;

function fmtRate(v: number | null): string {
  return typeof v === 'number' && Number.isFinite(v) ? formatCurrency(v) : 'N/A';
}

function logCost(cost: number): number {
  return Math.log10(Math.max(cost, 0.04));
}

/** True lower-right-to-upper-left Pareto frontier (higher score, lower cost). */
function computeParetoSlugs(points: HomeModelPoint[]): Set<string> {
  const valid = points
    .filter(
      (p): p is HomeModelPoint & { score: number; blended3to1: number } =>
        typeof p.score === 'number' &&
        Number.isFinite(p.score) &&
        typeof p.blended3to1 === 'number' &&
        Number.isFinite(p.blended3to1) &&
        p.blended3to1 > 0,
    )
    .sort((a, b) => a.blended3to1 - b.blended3to1 || b.score - a.score);

  const frontier = new Set<string>();
  let bestScore = -Infinity;
  for (const p of valid) {
    if (p.score > bestScore) {
      bestScore = p.score;
      frontier.add(p.slug);
    }
  }
  return frontier;
}

export function IntelligenceShowcase({ models }: IntelligenceShowcaseProps) {
  const [view, setView] = useState<ViewMode>('frontier');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return models.filter((m) => {
      if (filter === 'open') return m.isOpenWeight;
      if (filter === 'budget') return m.inputPer1M !== null && m.inputPer1M <= 1.0;
      if (filter === 'frontier') return m.score !== null && m.score >= 75;
      return true;
    });
  }, [models, filter]);

  const scatterData = useMemo(() => {
    const pts = filtered.filter(
      (m): m is HomeModelPoint & { score: number; blended3to1: number } =>
        typeof m.score === 'number' &&
        Number.isFinite(m.score) &&
        typeof m.blended3to1 === 'number' &&
        Number.isFinite(m.blended3to1) &&
        m.blended3to1 > 0,
    );
    const frontierSet = computeParetoSlugs(pts);
    const minScore = pts.length ? Math.floor((Math.min(...pts.map((p) => p.score)) - 2) / 5) * 5 : 40;
    const maxScore = pts.length ? Math.ceil((Math.max(...pts.map((p) => p.score)) + 2) / 5) * 5 : 100;
    const minLog = pts.length ? Math.min(...pts.map((p) => logCost(p.blended3to1))) - 0.12 : -1.3;
    const maxLog = pts.length ? Math.max(...pts.map((p) => logCost(p.blended3to1))) + 0.12 : 1.5;

    const toX = (cost: number) => PAD.left + ((logCost(cost) - minLog) / Math.max(0.1, maxLog - minLog)) * INNER_W;
    const toY = (score: number) => PAD.top + INNER_H - ((score - minScore) / Math.max(5, maxScore - minScore)) * INNER_H;

    const frontierPoints = pts
      .filter((p) => frontierSet.has(p.slug))
      .sort((a, b) => a.blended3to1 - b.blended3to1);

    const frontierPath = frontierPoints
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.blended3to1).toFixed(1)} ${toY(p.score).toFixed(1)}`)
      .join(' ');

    const costTicks = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25, 50].filter(
      (t) => logCost(t) >= minLog && logCost(t) <= maxLog,
    );
    const scoreTicks: number[] = [];
    const step = maxScore - minScore > 35 ? 10 : 5;
    for (let s = minScore; s <= maxScore; s += step) scoreTicks.push(s);

    return { pts, frontierSet, frontierPoints, frontierPath, costTicks, scoreTicks, toX, toY };
  }, [filtered]);

  const rankedRows = useMemo(() => {
    const base = [...filtered];
    if (view === 'value') {
      return base
        .filter((m) => typeof m.valueScore === 'number')
        .sort((a, b) => (b.valueScore ?? 0) - (a.valueScore ?? 0))
        .slice(0, 10);
    }
    if (view === 'speed') {
      return base
        .filter((m) => typeof m.tokPerSec === 'number')
        .sort((a, b) => (b.tokPerSec ?? 0) - (a.tokPerSec ?? 0))
        .slice(0, 10);
    }
    return base
      .filter((m) => typeof m.score === 'number')
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, 10);
  }, [filtered, view]);

  const inspectedModel = useMemo(() => {
    if (selectedSlug) {
      const found = filtered.find((m) => m.slug === selectedSlug);
      if (found) return found;
    }
    return scatterData.frontierPoints[Math.max(0, scatterData.frontierPoints.length - 2)] ?? rankedRows[0] ?? null;
  }, [selectedSlug, filtered, scatterData.frontierPoints, rankedRows]);

  return (
    <section
      id="intelligence"
      aria-labelledby="intelligence-heading"
      className="py-16 sm:py-20"
      style={{ borderTop: '1px solid var(--pb-border)' }}
    >
      <div className="pb-container space-y-8">
        {/* Heading + View Controls */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="pb-eyebrow">Verified Intelligence</p>
            <h2 id="intelligence-heading" className="pb-h2">
              Quality, Cost &amp; Speed Frontier
            </h2>
            <p className="text-[15px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
              Explore active text models plotted by benchmark score against blended 3:1 input/output
              cost per million tokens. No invented composite rankings.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div role="tablist" aria-label="Intelligence view" className="pb-tablist">
              {[
                { id: 'frontier' as const, label: 'Cost Frontier', Icon: BarChart3 },
                { id: 'quality' as const, label: 'Quality', Icon: Sparkles },
                { id: 'value' as const, label: 'Value/$', Icon: Scale },
                { id: 'speed' as const, label: 'Speed', Icon: Zap },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={view === id}
                  onClick={() => setView(id)}
                  className="pb-tab"
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter models">
            {[
              { id: 'all' as const, label: `All active (${models.length})` },
              { id: 'open' as const, label: 'Open weights' },
              { id: 'budget' as const, label: 'Budget (≤ $1/M in)' },
              { id: 'frontier' as const, label: 'Score ≥ 75' },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                aria-pressed={filter === chip.id}
                onClick={() => {
                  setFilter(chip.id);
                  setSelectedSlug(null);
                }}
                className="pb-chip"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <Link
            prefetch={false}
            href="/leaderboard"
            className="pb-link inline-flex items-center gap-1 text-[13px]"
          >
            Full leaderboard <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {/* Frontier Scatter Plot + Inspector Panel */}
        {view === 'frontier' ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="pb-card p-4 sm:p-5 lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                  Benchmark Score vs. Blended 3:1 Cost (log scale, USD / 1M tokens)
                </span>
                <span className="inline-flex items-center gap-3" style={{ color: 'var(--pb-ink-muted)' }}>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: 'var(--pb-dot-frontier)' }}
                    />
                    Pareto frontier
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: 'var(--pb-dot-default)' }}
                    />
                    Other models
                  </span>
                </span>
              </div>

              {scatterData.pts.length > 0 ? (
                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                    className="h-auto w-full min-w-[320px]"
                    role="img"
                    aria-label={`Scatter plot comparing benchmark score versus blended cost for ${scatterData.pts.length} active language models. Tabular equivalent follows below.`}
                  >
                    {/* Horizontal grid lines */}
                    {scatterData.scoreTicks.map((tick) => {
                      const y = scatterData.toY(tick);
                      return (
                        <g key={`y-${tick}`}>
                          <line
                            x1={PAD.left}
                            x2={CHART_W - PAD.right}
                            y1={y}
                            y2={y}
                            stroke="var(--pb-grid-line)"
                            strokeWidth="1"
                          />
                          <text
                            x={PAD.left - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="11"
                            fill="var(--pb-ink-muted)"
                            style={{ fontFamily: 'var(--pb-font-mono)' }}
                          >
                            {tick}
                          </text>
                        </g>
                      );
                    })}

                    {/* Vertical cost ticks */}
                    {scatterData.costTicks.map((tick) => {
                      const x = scatterData.toX(tick);
                      return (
                        <g key={`x-${tick}`}>
                          <line
                            x1={x}
                            x2={x}
                            y1={PAD.top}
                            y2={PAD.top + INNER_H}
                            stroke="var(--pb-grid-line)"
                            strokeWidth="1"
                            strokeDasharray="2 3"
                          />
                          <text
                            x={x}
                            y={CHART_H - 18}
                            textAnchor="middle"
                            fontSize="11"
                            fill="var(--pb-ink-muted)"
                            style={{ fontFamily: 'var(--pb-font-mono)' }}
                          >
                            ${tick < 1 ? tick : tick}
                          </text>
                        </g>
                      );
                    })}

                    {/* Axis titles */}
                    <text
                      x={PAD.left + INNER_W / 2}
                      y={CHART_H - 3}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--pb-ink-muted)"
                    >
                      Blended 3:1 API cost (USD / 1M tokens, lower is cheaper)
                    </text>

                    {/* Pareto frontier line */}
                    {scatterData.frontierPath && (
                      <path
                        d={scatterData.frontierPath}
                        fill="none"
                        stroke="var(--pb-frontier-stroke)"
                        strokeWidth="1.75"
                        strokeDasharray="4 3"
                        opacity="0.72"
                      />
                    )}

                    {/* Non-frontier dots first */}
                    {scatterData.pts
                      .filter((p) => !scatterData.frontierSet.has(p.slug))
                      .map((p) => {
                        const cx = scatterData.toX(p.blended3to1);
                        const cy = scatterData.toY(p.score);
                        const active = inspectedModel?.slug === p.slug;
                        return (
                          <circle
                            key={p.slug}
                            cx={cx}
                            cy={cy}
                            r={active ? 6.5 : 4.5}
                            fill={active ? 'var(--pb-accent)' : 'var(--pb-dot-default)'}
                            fillOpacity={active ? 1 : 0.65}
                            stroke={active ? 'var(--pb-surface)' : 'none'}
                            strokeWidth={active ? 2 : 0}
                            tabIndex={0}
                            role="button"
                            aria-label={`${p.name}: score ${p.score.toFixed(1)}, blended ${formatCurrency(p.blended3to1)} per 1M tokens`}
                            style={{ cursor: 'pointer', outline: 'none' }}
                            onClick={() => setSelectedSlug(p.slug)}
                            onMouseEnter={() => setSelectedSlug(p.slug)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedSlug(p.slug);
                              }
                            }}
                          />
                        );
                      })}

                    {/* Frontier dots on top */}
                    {scatterData.frontierPoints.map((p) => {
                      const cx = scatterData.toX(p.blended3to1);
                      const cy = scatterData.toY(p.score);
                      const active = inspectedModel?.slug === p.slug;
                      return (
                        <g
                          key={p.slug}
                          tabIndex={0}
                          role="button"
                          aria-label={`Pareto frontier model ${p.name}: score ${p.score.toFixed(1)}, blended ${formatCurrency(p.blended3to1)} per 1M tokens`}
                          style={{ cursor: 'pointer', outline: 'none' }}
                          onClick={() => setSelectedSlug(p.slug)}
                          onMouseEnter={() => setSelectedSlug(p.slug)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedSlug(p.slug);
                            }
                          }}
                        >
                          <circle
                            cx={cx}
                            cy={cy}
                            r={active ? 7.5 : 5.5}
                            fill="var(--pb-dot-frontier)"
                            stroke="var(--pb-surface)"
                            strokeWidth="2"
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <p className="py-12 text-center text-[14px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  No models match this filter with both benchmark score and token pricing.
                </p>
              )}
            </div>

            {/* Pinned Model Telemetry Inspector */}
            <aside className="pb-card flex flex-col justify-between p-5 lg:col-span-4" aria-label="Selected model details">
              {inspectedModel ? (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <LazyProviderLogo
                        provider={inspectedModel.provider}
                        providerSlug={inspectedModel.providerSlug}
                        modelId={inspectedModel.id}
                        modelName={inspectedModel.name}
                        modelSlug={inspectedModel.slug}
                        size="md"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-[16px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                          {inspectedModel.name}
                        </h3>
                        <p className="truncate text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                          {inspectedModel.provider}
                          {inspectedModel.isOpenWeight ? ' · Open Weights' : ''}
                        </p>
                      </div>
                    </div>
                    {scatterData.frontierSet.has(inspectedModel.slug) && (
                      <span className="pb-badge-accent shrink-0">Frontier</span>
                    )}
                  </div>

                  <dl
                    className="grid grid-cols-2 gap-3 pt-4 text-[13px]"
                    style={{ borderTop: '1px solid var(--pb-border-hairline)' }}
                  >
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Overall score</dt>
                      <dd className="pb-mono mt-0.5 text-[20px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {inspectedModel.score !== null ? inspectedModel.score.toFixed(1) : 'N/A'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Blended 3:1 / 1M</dt>
                      <dd className="pb-mono mt-0.5 text-[20px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {fmtRate(inspectedModel.blended3to1)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Input / Output</dt>
                      <dd className="pb-mono mt-0.5 font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                        {fmtRate(inspectedModel.inputPer1M)} / {fmtRate(inspectedModel.outputPer1M)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Throughput</dt>
                      <dd className="pb-mono mt-0.5 font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                        {inspectedModel.tokPerSec ? `~${Math.round(inspectedModel.tokPerSec)} tok/s` : 'N/A'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Coding / Reasoning</dt>
                      <dd className="pb-mono mt-0.5 font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                        {inspectedModel.co !== null ? inspectedModel.co.toFixed(1) : '—'} /{' '}
                        {inspectedModel.re !== null ? inspectedModel.re.toFixed(1) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>Context window</dt>
                      <dd className="pb-mono mt-0.5 font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                        {inspectedModel.contextWindow ?? 'N/A'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={
                        inspectedModel.evidenceStatus === 'Verified'
                          ? 'pb-badge-verified'
                          : 'pb-badge-estimated'
                      }
                    >
                      {inspectedModel.evidenceStatus === 'Verified' ? (
                        <CheckCircle2 size={12} aria-hidden="true" />
                      ) : (
                        <Info size={12} aria-hidden="true" />
                      )}
                      {inspectedModel.evidenceStatus}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      Click any plot point to inspect
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Select a model to inspect its verified pricing and benchmarks.
                </p>
              )}

              {inspectedModel && (
                <div className="mt-6 flex flex-wrap gap-2">
                  <Link
                    prefetch={false}
                    href={`/models/${inspectedModel.slug}`}
                    className="pb-btn-primary flex-1"
                  >
                    Open model <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <Link
                    prefetch={false}
                    href={`/compare?models=${encodeURIComponent(inspectedModel.slug)}`}
                    className="pb-btn-secondary"
                  >
                    <Scale size={14} aria-hidden="true" />
                    Compare
                  </Link>
                </div>
              )}
            </aside>
          </div>
        ) : null}

        {/* Synchronized Ranked Intelligence Data Table (Always accessible alternative to SVG) */}
        <div className="pb-card overflow-hidden">
          <div className="pb-scroll-x">
            <table className="pb-table">
              <thead>
                <tr>
                  <th scope="col" className="hidden w-12 sm:table-cell">#</th>
                  <th scope="col">Model</th>
                  <th scope="col" className="text-right">Score</th>
                  <th scope="col" className="hidden text-right sm:table-cell">Input / 1M</th>
                  <th scope="col" className="hidden text-right sm:table-cell">Output / 1M</th>
                  <th scope="col" className="text-right">
                    {view === 'value' ? 'Value' : view === 'speed' ? 'Speed' : 'Blended'}
                  </th>
                  <th scope="col" className="hidden text-right md:table-cell">Status</th>
                </tr>
              </thead>
              <tbody>
                {rankedRows.map((m, idx) => {
                  const isFrontier = scatterData.frontierSet.has(m.slug);
                  return (
                    <tr
                      key={m.slug}
                      onMouseEnter={() => setSelectedSlug(m.slug)}
                      style={
                        selectedSlug === m.slug && view === 'frontier'
                          ? { backgroundColor: 'var(--pb-accent-soft)' }
                          : undefined
                      }
                    >
                      <td className="pb-mono hidden text-[12px] sm:table-cell" style={{ color: 'var(--pb-ink-muted)' }}>
                        {idx + 1}
                      </td>
                      <td className="max-w-[170px] sm:max-w-none">
                        <div className="flex items-center gap-2 sm:gap-2.5">
                          <LazyProviderLogo
                            provider={m.provider}
                            providerSlug={m.providerSlug}
                            modelId={m.id}
                            modelName={m.name}
                            modelSlug={m.slug}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <Link
                              prefetch={false}
                              href={`/models/${m.slug}`}
                              className="block truncate font-semibold hover:underline"
                              style={{ color: 'var(--pb-ink)' }}
                            >
                              {m.name}
                            </Link>
                            <span className="flex items-center gap-1.5 truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                              {m.provider}
                              {isFrontier && view === 'frontier' && (
                                <span style={{ color: 'var(--pb-accent-text)' }}>· Frontier</span>
                              )}
                              {m.isOpenWeight && <span>· Open</span>}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="pb-mono whitespace-nowrap text-right font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {m.score !== null ? m.score.toFixed(1) : '—'}
                      </td>
                      <td className="pb-mono hidden whitespace-nowrap text-right sm:table-cell">{fmtRate(m.inputPer1M)}</td>
                      <td className="pb-mono hidden whitespace-nowrap text-right sm:table-cell">{fmtRate(m.outputPer1M)}</td>
                      <td className="pb-mono whitespace-nowrap text-right font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {view === 'value'
                          ? m.valueScore !== null
                            ? `${m.valueScore.toFixed(1)}`
                            : 'N/A'
                          : view === 'speed'
                            ? m.tokPerSec !== null
                              ? `~${Math.round(m.tokPerSec).toLocaleString('en-US')}`
                              : 'N/A'
                            : fmtRate(m.blended3to1)}
                      </td>
                      <td className="hidden text-right md:table-cell">
                        <span
                          className={
                            m.evidenceStatus === 'Verified'
                              ? 'pb-badge-verified'
                              : m.evidenceStatus === 'Estimated'
                                ? 'pb-badge-estimated'
                                : 'pb-badge-neutral'
                          }
                        >
                          {m.evidenceStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
