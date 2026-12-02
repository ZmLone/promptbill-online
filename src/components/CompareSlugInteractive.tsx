"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { CatalogModel } from '../lib/catalog';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { formatCurrency } from '../lib/pricingEngine';
import { normalizeProvider } from '../lib/taxonomy';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';

interface CompareSlugInteractiveProps {
  modelA: CatalogModel;
  modelB: CatalogModel;
  allModels: CatalogModel[];
}

function fmtScore(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(1) : 'N/A';
}

function fmtSpeed(val: number | null | undefined, isNonGen?: boolean): string {
  if (isNonGen) return 'Single-pass';
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? `${val} tok/s` : 'N/A';
}

function fmtMetric(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? String(val) : 'N/A';
}

function parseContextNum(ctx: string | null | undefined): number | null {
  if (!ctx) return null;
  const m = ctx.match(/([\d.]+)\s*([kKmM])?/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'm') return num * 1_000_000;
  if (unit === 'k') return num * 1_000;
  return num;
}

function buildCanonicalSlug(aSlug: string, bSlug: string, models: CatalogModel[]): string {
  const rankMap = new Map<string, number>();
  for (const m of models) {
    if (typeof m.rank === 'number' && Number.isFinite(m.rank)) {
      rankMap.set(m.slug, m.rank);
    }
  }
  const rA = rankMap.get(aSlug) ?? 999999;
  const rB = rankMap.get(bSlug) ?? 999999;
  if (rA !== rB) {
    return rA < rB ? `${aSlug}-vs-${bSlug}` : `${bSlug}-vs-${aSlug}`;
  }
  return [aSlug, bSlug].sort()[0] === aSlug ? `${aSlug}-vs-${bSlug}` : `${bSlug}-vs-${aSlug}`;
}

export const CompareSlugInteractive: React.FC<CompareSlugInteractiveProps> = ({
  modelA,
  modelB,
  allModels,
}) => {
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');
  const [callsPerDay, setCallsPerDay] = useState<number>(2500);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(6000);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(1200);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(25);

  const effA = useMemo(
    () =>
      getEffectiveModelRates(modelA, endpointMode, {
        callsPerDay,
        inputTokensPerCall,
        outputTokensPerCall: modelA.isNonGenerative ? 0 : outputTokensPerCall,
        cacheHitPercent,
      }),
    [modelA, endpointMode, callsPerDay, inputTokensPerCall, outputTokensPerCall, cacheHitPercent]
  );

  const effB = useMemo(
    () =>
      getEffectiveModelRates(modelB, endpointMode, {
        callsPerDay,
        inputTokensPerCall,
        outputTokensPerCall: modelB.isNonGenerative ? 0 : outputTokensPerCall,
        cacheHitPercent,
      }),
    [modelB, endpointMode, callsPerDay, inputTokensPerCall, outputTokensPerCall, cacheHitPercent]
  );

  const inA = effA.inputPer1M ?? modelA.inputPer1M;
  const outA = effA.outputPer1M ?? modelA.outputPer1M;
  const inB = effB.inputPer1M ?? modelB.inputPer1M;
  const outB = effB.outputPer1M ?? modelB.outputPer1M;

  const blendA =
    typeof inA === 'number' && typeof outA === 'number' ? (3 * inA + outA) / 4 : null;
  const blendB =
    typeof inB === 'number' && typeof outB === 'number' ? (3 * inB + outB) / 4 : null;

  const valA =
    typeof modelA.score === 'number' && typeof outA === 'number' && outA > 0
      ? Number((modelA.score / outA).toFixed(1))
      : null;
  const valB =
    typeof modelB.score === 'number' && typeof outB === 'number' && outB > 0
      ? Number((modelB.score / outB).toFixed(1))
      : null;

  const speedA = !modelA.isNonGenerative ? (effA.tokPerSec ?? modelA.tokPerSec) : null;
  const speedB = !modelB.isNonGenerative ? (effB.tokPerSec ?? modelB.tokPerSec) : null;

  const ctxNumA = parseContextNum(modelA.contextWindow);
  const ctxNumB = parseContextNum(modelB.contextWindow);

  const monthlyCostA = effA.monthlyTotalCost;
  const monthlyCostB = effB.monthlyTotalCost;

  const costDiffSummary = useMemo(() => {
    if (monthlyCostA === null || monthlyCostB === null) return null;
    const diff = Math.abs(monthlyCostA - monthlyCostB);
    const higher = Math.max(monthlyCostA, monthlyCostB);
    const pct = higher > 0 ? Math.round((diff / higher) * 100) : 0;
    if (Math.abs(monthlyCostA - monthlyCostB) < 0.01) {
      return { text: 'Nearly identical 30-day cost', winner: 'tie' as const };
    }
    if (monthlyCostA < monthlyCostB) {
      return {
        text: `${modelA.name} saves ${formatCurrency(diff)}/mo (${pct}% cheaper)`,
        winner: 'A' as const,
      };
    }
    return {
      text: `${modelB.name} saves ${formatCurrency(diff)}/mo (${pct}% cheaper)`,
      winner: 'B' as const,
    };
  }, [monthlyCostA, monthlyCostB, modelA.name, modelB.name]);

  const domainMetrics = useMemo(
    () => [
      { key: 'co', label: 'Coding (CO)', a: modelA.co, b: modelB.co },
      { key: 're', label: 'Reasoning (RE)', a: modelA.re, b: modelB.re },
      { key: 'ag', label: 'Agentic (AG)', a: modelA.ag, b: modelB.ag },
      { key: 'ma', label: 'Math (MA)', a: modelA.ma, b: modelB.ma },
      { key: 'mm', label: 'Multimodal (MM)', a: modelA.mm, b: modelB.mm },
      { key: 'kn', label: 'Knowledge (KN)', a: modelA.kn, b: modelB.kn },
    ],
    [modelA, modelB]
  );

  const relatedMatchups = useMemo(() => {
    const candidates = allModels
      .filter((m) => !m.archived && m.slug !== modelA.slug && m.slug !== modelB.slug)
      .slice(0, 6);

    const list: Array<{ slug: string; label: string; scoreA: string; scoreB: string }> = [];
    for (let i = 0; i < candidates.length; i++) {
      const opp = candidates[i];
      const anchorModel = i % 2 === 0 ? modelA : modelB;
      const canon = buildCanonicalSlug(anchorModel.slug, opp.slug, allModels);
      if (canon === `${modelA.slug}-vs-${modelB.slug}` || canon === `${modelB.slug}-vs-${modelA.slug}`) {
        continue;
      }
      if (list.some((item) => item.slug === canon)) continue;
      list.push({
        slug: canon,
        label: `${anchorModel.name} vs ${opp.name}`,
        scoreA: fmtScore(anchorModel.score),
        scoreB: fmtScore(opp.score),
      });
      if (list.length >= 4) break;
    }
    return list;
  }, [allModels, modelA, modelB]);

  const provA = normalizeProvider(modelA.provider);
  const provB = normalizeProvider(modelB.provider);

  const scoreDelta =
    typeof modelA.score === 'number' && typeof modelB.score === 'number'
      ? Math.abs(modelA.score - modelB.score).toFixed(1)
      : null;

  const speedDeltaPct =
    typeof speedA === 'number' &&
    typeof speedB === 'number' &&
    speedA > 0 &&
    speedB > 0 &&
    speedA !== speedB
      ? Math.round(
          (Math.abs(speedA - speedB) / Math.min(speedA, speedB)) * 100
        )
      : null;

  const priceDeltaPct =
    typeof blendA === 'number' &&
    typeof blendB === 'number' &&
    blendA > 0 &&
    blendB > 0 &&
    blendA !== blendB
      ? Math.round(
          (Math.abs(blendA - blendB) / Math.max(blendA, blendB)) * 100
        )
      : null;

  const rows: {
    label: string;
    aVal: string;
    bVal: string;
    winner: 'A' | 'B' | 'none';
    badge?: string;
  }[] = [
    {
      label: 'Composite Score',
      aVal: fmtScore(modelA.score),
      bVal: fmtScore(modelB.score),
      winner:
        typeof modelA.score === 'number' && typeof modelB.score === 'number' && modelA.score !== modelB.score
          ? modelA.score > modelB.score
            ? 'A'
            : 'B'
          : 'none',
      badge: scoreDelta ? `+${scoreDelta} pts` : undefined,
    },
    {
      label: 'Value (Score / $ Output)',
      aVal: valA !== null ? `${valA.toFixed(1)} pts/$` : 'N/A',
      bVal: valB !== null ? `${valB.toFixed(1)} pts/$` : 'N/A',
      winner:
        valA !== null && valB !== null && valA !== valB
          ? valA > valB
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Best Value',
    },
    {
      label: '3:1 Blended / 1M Tokens',
      aVal: blendA !== null ? formatCurrency(blendA) : 'N/A',
      bVal: blendB !== null ? formatCurrency(blendB) : 'N/A',
      winner:
        blendA !== null && blendB !== null && blendA !== blendB
          ? blendA < blendB
            ? 'A'
            : 'B'
          : 'none',
      badge: priceDeltaPct ? `${priceDeltaPct}% cheaper` : 'Cheaper',
    },
    {
      label: 'Input / 1M Tokens',
      aVal: typeof inA === 'number' ? formatCurrency(inA) : 'N/A',
      bVal: typeof inB === 'number' ? formatCurrency(inB) : 'N/A',
      winner:
        typeof inA === 'number' && typeof inB === 'number' && inA !== inB
          ? inA < inB
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Lower Input',
    },
    {
      label: 'Output / 1M Tokens',
      aVal: typeof outA === 'number' ? formatCurrency(outA) : 'N/A',
      bVal: typeof outB === 'number' ? formatCurrency(outB) : 'N/A',
      winner:
        typeof outA === 'number' && typeof outB === 'number' && outA !== outB
          ? outA < outB
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Lower Output',
    },
    {
      label: 'Cached Input / 1M Tokens',
      aVal: typeof modelA.cachedInputPer1M === 'number' ? formatCurrency(modelA.cachedInputPer1M) : 'N/A',
      bVal: typeof modelB.cachedInputPer1M === 'number' ? formatCurrency(modelB.cachedInputPer1M) : 'N/A',
      winner:
        typeof modelA.cachedInputPer1M === 'number' &&
        typeof modelB.cachedInputPer1M === 'number' &&
        modelA.cachedInputPer1M !== modelB.cachedInputPer1M
          ? modelA.cachedInputPer1M < modelB.cachedInputPer1M
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Cheaper Cache',
    },
    {
      label: 'Throughput (Tokens / Sec)',
      aVal: fmtSpeed(speedA, modelA.isNonGenerative),
      bVal: fmtSpeed(speedB, modelB.isNonGenerative),
      winner:
        typeof speedA === 'number' && typeof speedB === 'number' && speedA !== speedB
          ? speedA > speedB
            ? 'A'
            : 'B'
          : 'none',
      badge: speedDeltaPct ? `${speedDeltaPct}% faster` : 'Faster',
    },
    {
      label: 'Context Window',
      aVal: modelA.contextWindow ?? 'N/A',
      bVal: modelB.contextWindow ?? 'N/A',
      winner:
        ctxNumA !== null && ctxNumB !== null && ctxNumA !== ctxNumB
          ? ctxNumA > ctxNumB
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Larger Context',
    },
    {
      label: 'Elo Rating',
      aVal: fmtScore(modelA.elo),
      bVal: fmtScore(modelB.elo),
      winner:
        typeof modelA.elo === 'number' && typeof modelB.elo === 'number' && modelA.elo !== modelB.elo
          ? modelA.elo > modelB.elo
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher Elo',
    },
    {
      label: 'Coding (CO)',
      aVal: fmtMetric(modelA.co),
      bVal: fmtMetric(modelB.co),
      winner:
        typeof modelA.co === 'number' && typeof modelB.co === 'number' && modelA.co !== modelB.co
          ? modelA.co > modelB.co
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher CO',
    },
    {
      label: 'Reasoning (RE)',
      aVal: fmtMetric(modelA.re),
      bVal: fmtMetric(modelB.re),
      winner:
        typeof modelA.re === 'number' && typeof modelB.re === 'number' && modelA.re !== modelB.re
          ? modelA.re > modelB.re
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher RE',
    },
    {
      label: 'Agentic (AG)',
      aVal: fmtMetric(modelA.ag),
      bVal: fmtMetric(modelB.ag),
      winner:
        typeof modelA.ag === 'number' && typeof modelB.ag === 'number' && modelA.ag !== modelB.ag
          ? modelA.ag > modelB.ag
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher AG',
    },
    {
      label: 'Math (MA)',
      aVal: fmtMetric(modelA.ma),
      bVal: fmtMetric(modelB.ma),
      winner:
        typeof modelA.ma === 'number' && typeof modelB.ma === 'number' && modelA.ma !== modelB.ma
          ? modelA.ma > modelB.ma
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher MA',
    },
    {
      label: 'Multimodal (MM)',
      aVal: fmtMetric(modelA.mm),
      bVal: fmtMetric(modelB.mm),
      winner:
        typeof modelA.mm === 'number' && typeof modelB.mm === 'number' && modelA.mm !== modelB.mm
          ? modelA.mm > modelB.mm
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher MM',
    },
    {
      label: 'Knowledge (KN)',
      aVal: fmtMetric(modelA.kn),
      bVal: fmtMetric(modelB.kn),
      winner:
        typeof modelA.kn === 'number' && typeof modelB.kn === 'number' && modelA.kn !== modelB.kn
          ? modelA.kn > modelB.kn
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher KN',
    },
    {
      label: 'Multilingual (ML)',
      aVal: fmtMetric(modelA.ml),
      bVal: fmtMetric(modelB.ml),
      winner:
        typeof modelA.ml === 'number' && typeof modelB.ml === 'number' && modelA.ml !== modelB.ml
          ? modelA.ml > modelB.ml
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher ML',
    },
    {
      label: 'Instruction Following (IF)',
      aVal: fmtMetric(modelA.if),
      bVal: fmtMetric(modelB.if),
      winner:
        typeof modelA.if === 'number' && typeof modelB.if === 'number' && modelA.if !== modelB.if
          ? modelA.if > modelB.if
            ? 'A'
            : 'B'
          : 'none',
      badge: 'Higher IF',
    },
  ];

  return (
    <div className="space-y-6">
      <div
        data-geo-facts="true"
        className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 sm:p-5 text-xs sm:text-sm text-slate-900 leading-relaxed space-y-3"
      >
        <p>
          <strong>{modelA.name}</strong> ({provA.name}) posts a composite score of{' '}
          <strong>{fmtScore(modelA.score)}</strong> at{' '}
          <strong>
            {typeof inA === 'number' ? formatCurrency(inA) : 'N/A'}/
            {typeof outA === 'number' ? formatCurrency(outA) : 'N/A'}
          </strong>{' '}
          per 1M tokens ({blendA !== null ? formatCurrency(blendA) : 'N/A'} 3:1 blended) and{' '}
          <strong>{fmtSpeed(speedA, modelA.isNonGenerative)}</strong>, compared to{' '}
          <strong>{modelB.name}</strong> ({provB.name}) at score{' '}
          <strong>{fmtScore(modelB.score)}</strong>,{' '}
          <strong>
            {typeof inB === 'number' ? formatCurrency(inB) : 'N/A'}/
            {typeof outB === 'number' ? formatCurrency(outB) : 'N/A'}
          </strong>{' '}
          per 1M tokens ({blendB !== null ? formatCurrency(blendB) : 'N/A'} 3:1 blended) and{' '}
          <strong>{fmtSpeed(speedB, modelB.isNonGenerative)}</strong>.
        </p>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/models/${modelA.slug}`}
            className="rounded-lg border border-emerald-300 bg-white px-3 py-1 font-semibold text-emerald-900 hover:bg-emerald-100/70"
          >
            {modelA.name} Calculator →
          </Link>
          <Link
            href={`/models/${modelB.slug}`}
            className="rounded-lg border border-emerald-300 bg-white px-3 py-1 font-semibold text-emerald-900 hover:bg-emerald-100/70"
          >
            {modelB.name} Calculator →
          </Link>
          <Link
            href={`/providers/${provA.slug}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-800 hover:border-slate-300"
          >
            {provA.name} API Pricing
          </Link>
          <Link
            href={`/providers/${provB.slug}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-800 hover:border-slate-300"
          >
            {provB.name} API Pricing
          </Link>
          <Link
            href="/pricing"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-800 hover:border-slate-300"
          >
            All API Pricing
          </Link>
        </div>
      </div>

      {/* Interactive 30-Day Workload Cost Simulator */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              30-Day Workload Cost Simulator
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Adjust daily traffic and token volume to compare real monthly spend.
            </p>
          </div>
          <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Requests / Day</span>
              <span className="font-mono">{callsPerDay.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={100}
              max={50000}
              step={100}
              value={callsPerDay}
              onChange={(e) => setCallsPerDay(Number(e.target.value))}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </label>

          <label className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Input Tokens / Req</span>
              <span className="font-mono">{inputTokensPerCall.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={500}
              max={64000}
              step={500}
              value={inputTokensPerCall}
              onChange={(e) => setInputTokensPerCall(Number(e.target.value))}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </label>

          <label className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Output Tokens / Req</span>
              <span className="font-mono">{outputTokensPerCall.toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={100}
              max={16000}
              step={100}
              value={outputTokensPerCall}
              onChange={(e) => setOutputTokensPerCall(Number(e.target.value))}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </label>

          <label className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Cache Hit Rate</span>
              <span className="font-mono">{cacheHitPercent}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={cacheHitPercent}
              onChange={(e) => setCacheHitPercent(Number(e.target.value))}
              className="w-full accent-emerald-800 cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div
            className={`rounded-xl border p-4 ${
              costDiffSummary?.winner === 'A'
                ? 'border-emerald-400 bg-emerald-50/60'
                : 'border-slate-200 bg-slate-50/40'
            }`}
          >
            <div className="text-xs font-semibold text-slate-600">{modelA.name} (30-Day Est.)</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
              {monthlyCostA !== null ? formatCurrency(monthlyCostA) : 'N/A'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">via {effA.host}</div>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              costDiffSummary?.winner === 'B'
                ? 'border-emerald-400 bg-emerald-50/60'
                : 'border-slate-200 bg-slate-50/40'
            }`}
          >
            <div className="text-xs font-semibold text-slate-600">{modelB.name} (30-Day Est.)</div>
            <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
              {monthlyCostB !== null ? formatCurrency(monthlyCostB) : 'N/A'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">via {effB.host}</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Workload Delta
            </div>
            <div className="mt-1 text-sm font-bold">
              {costDiffSummary ? costDiffSummary.text : 'Pricing data unavailable'}
            </div>
            <div className="mt-1 text-[11px] text-slate-300 font-mono">
              {(callsPerDay * 30).toLocaleString()} monthly calls
            </div>
          </div>
        </div>
      </section>

      {/* Domain Benchmark Bars */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Capability &amp; Domain Breakdown
          </h2>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-emerald-900">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />
              {modelA.name}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-800">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-700" />
              {modelB.name}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {domainMetrics.map((dm) => {
            const valAnum = typeof dm.a === 'number' && Number.isFinite(dm.a) ? dm.a : null;
            const valBnum = typeof dm.b === 'number' && Number.isFinite(dm.b) ? dm.b : null;
            const maxVal = Math.max(valAnum ?? 0, valBnum ?? 0, 100);
            const pctA = valAnum !== null ? Math.min(100, Math.max(4, (valAnum / maxVal) * 100)) : 0;
            const pctB = valBnum !== null ? Math.min(100, Math.max(4, (valBnum / maxVal) * 100)) : 0;

            return (
              <div key={dm.key} className="rounded-lg border border-slate-200/80 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{dm.label}</span>
                  <span className="font-mono text-slate-700">
                    {valAnum !== null ? valAnum : 'N/A'} vs {valBnum !== null ? valBnum : 'N/A'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-700"
                      style={{ width: `${pctA}%` }}
                    />
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-700"
                      style={{ width: `${pctB}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Full Comparison Matrix with Winner Badges */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left border-collapse">
          <caption className="sr-only">
            Side-by-side comparison of {modelA.name} and {modelB.name} across scores, official API token prices, speed, context window, and task metrics.
          </caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100 text-xs sm:text-sm font-semibold text-slate-900">
              <th scope="col" className="py-3 px-3.5">Metric</th>
              <th scope="col" className="py-3 px-3.5">
                <Link
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[36px] items-center font-bold text-slate-900 underline hover:text-emerald-800"
                >
                  {modelA.name}
                </Link>
              </th>
              <th scope="col" className="py-3 px-3.5">
                <Link
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[36px] items-center font-bold text-slate-900 underline hover:text-emerald-800"
                >
                  {modelB.name}
                </Link>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs sm:text-sm font-mono">
            {rows.map((r, idx) => (
              <tr key={r.label} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <th scope="row" className="py-3 px-3.5 font-sans font-medium text-slate-800 text-left">
                  {r.label}
                </th>
                <td
                  className={`py-3 px-3.5 ${
                    r.winner === 'A' ? 'bg-emerald-50/80 font-bold text-emerald-950' : 'text-slate-950'
                  }`}
                >
                  <span>{r.aVal}</span>
                  {r.winner === 'A' && r.badge ? (
                    <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                      {r.badge}
                    </span>
                  ) : null}
                </td>
                <td
                  className={`py-3 px-3.5 ${
                    r.winner === 'B' ? 'bg-emerald-50/80 font-bold text-emerald-950' : 'text-slate-950'
                  }`}
                >
                  <span>{r.bVal}</span>
                  {r.winner === 'B' && r.badge ? (
                    <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                      {r.badge}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Related Matchups */}
      {relatedMatchups.length > 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Related Model Comparisons</h2>
            <Link href="/compare" className="text-xs font-semibold text-emerald-800 hover:underline">
              Browse all matchups →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {relatedMatchups.map((rel) => (
              <Link
                key={rel.slug}
                href={`/compare/${rel.slug}`}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors"
              >
                <div className="text-xs font-bold text-slate-900">{rel.label}</div>
                <div className="mt-1 font-mono text-[11px] text-slate-600">
                  Scores: {rel.scoreA} vs {rel.scoreB}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
