"use client";
/**
 * @deprecated Superseded by components/compare/CompareDetailWorkspace.tsx
 * (lazy-loaded by /compare/[slug]). Retained for reference only; no route
 * imports this component. Do not re-link without the heading/ARIA fixes
 * already applied to the live workspace.
 */

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogModel } from '../lib/catalog';
import { isActivelyTrackedModel } from '../lib/catalogClient';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { formatCurrency } from '../lib/pricingEngine';
import { normalizeProvider } from '../lib/taxonomy';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import {
  ArrowLeftRight,
  Sparkles,
  Zap,
  ShieldCheck,
  Search,
  Check,
  TrendingDown,
  Gauge,
} from 'lucide-react';

interface CompareSlugInteractiveProps {
  modelA: CatalogModel;
  modelB: CatalogModel;
  allModels: CatalogModel[];
}

type WorkloadPresetId = 'rag' | 'coding' | 'batch' | 'longctx';

interface WorkloadPreset {
  id: WorkloadPresetId;
  label: string;
  tagline: string;
  callsPerDay: number;
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  cacheHitPercent: number;
}

const WORKLOAD_PRESETS: readonly WorkloadPreset[] = [
  {
    id: 'rag',
    label: 'RAG & Support',
    tagline: 'Short answers, high context & cache reuse',
    callsPerDay: 5000,
    inputTokensPerCall: 8500,
    outputTokensPerCall: 550,
    cacheHitPercent: 45,
  },
  {
    id: 'coding',
    label: 'Coding & Agents',
    tagline: 'Multi-step diffs, tool calls & code generation',
    callsPerDay: 2000,
    inputTokensPerCall: 10000,
    outputTokensPerCall: 2800,
    cacheHitPercent: 20,
  },
  {
    id: 'batch',
    label: 'High-Volume Scale',
    tagline: 'Heavy daily throughput with consistent prompts',
    callsPerDay: 25000,
    inputTokensPerCall: 3500,
    outputTokensPerCall: 700,
    cacheHitPercent: 30,
  },
  {
    id: 'longctx',
    label: 'Deep Document Analysis',
    tagline: 'Large input context windows & structured synthesis',
    callsPerDay: 800,
    inputTokensPerCall: 32000,
    outputTokensPerCall: 1800,
    cacheHitPercent: 15,
  },
];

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
  const router = useRouter();

  const [activePreset, setActivePreset] = useState<WorkloadPresetId>('rag');
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');
  const [callsPerDay, setCallsPerDay] = useState<number>(5000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(8500);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(550);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(45);
  const [quickSwapQuery, setQuickSwapQuery] = useState<string>('');
  const [swapTarget, setSwapTarget] = useState<'A' | 'B'>('B');

  const applyPreset = (preset: WorkloadPreset) => {
    setActivePreset(preset.id);
    setCallsPerDay(preset.callsPerDay);
    setInputTokensPerCall(preset.inputTokensPerCall);
    setOutputTokensPerCall(preset.outputTokensPerCall);
    setCacheHitPercent(preset.cacheHitPercent);
  };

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

  const smartRecommendation = useMemo(() => {
    const hasScoreA = typeof modelA.score === 'number' && Number.isFinite(modelA.score);
    const hasScoreB = typeof modelB.score === 'number' && Number.isFinite(modelB.score);
    const higherQuality =
      hasScoreA && hasScoreB && modelA.score !== modelB.score
        ? modelA.score! > modelB.score!
          ? modelA
          : modelB
        : null;

    let lowerCost: CatalogModel | null = null;
    let monthlySavings = 0;
    let savingsPct = 0;

    if (monthlyCostA !== null && monthlyCostB !== null && Math.abs(monthlyCostA - monthlyCostB) >= 0.01) {
      lowerCost = monthlyCostA < monthlyCostB ? modelA : modelB;
      monthlySavings = Math.abs(monthlyCostA - monthlyCostB);
      const maxC = Math.max(monthlyCostA, monthlyCostB);
      savingsPct = maxC > 0 ? Math.round((monthlySavings / maxC) * 100) : 0;
    }

    let fasterModel: CatalogModel | null = null;
    if (typeof speedA === 'number' && typeof speedB === 'number' && speedA !== speedB) {
      fasterModel = speedA > speedB ? modelA : modelB;
    }

    return {
      higherQuality,
      lowerCost,
      monthlySavings,
      savingsPct,
      fasterModel,
    };
  }, [modelA, modelB, monthlyCostA, monthlyCostB, speedA, speedB]);

  const swapCandidates = useMemo(() => {
    const q = quickSwapQuery.trim().toLowerCase();
    return allModels
      .filter((m) => isActivelyTrackedModel(m) && m.slug !== modelA.slug && m.slug !== modelB.slug)
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q) ||
          m.slug.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [allModels, modelA.slug, modelB.slug, quickSwapQuery]);

  const handleQuickSwap = (candidateSlug: string) => {
    const nextA = swapTarget === 'A' ? candidateSlug : modelA.slug;
    const nextB = swapTarget === 'B' ? candidateSlug : modelB.slug;
    if (nextA === nextB) return;
    const canon = buildCanonicalSlug(nextA, nextB, allModels);
    router.push(`/compare/${canon}`);
  };

  const domainMetrics = useMemo(
    () => [
      { key: 'co', label: 'Coding', code: 'CO', a: modelA.co, b: modelB.co },
      { key: 're', label: 'Reasoning', code: 'RE', a: modelA.re, b: modelB.re },
      { key: 'ag', label: 'Agentic', code: 'AG', a: modelA.ag, b: modelB.ag },
      { key: 'ma', label: 'Math', code: 'MA', a: modelA.ma, b: modelB.ma },
      { key: 'mm', label: 'Multimodal', code: 'MM', a: modelA.mm, b: modelB.mm },
      { key: 'kn', label: 'Knowledge', code: 'KN', a: modelA.kn, b: modelB.kn },
    ],
    [modelA, modelB]
  );

  const relatedMatchups = useMemo(() => {
    const candidates = allModels
      .filter((m) => isActivelyTrackedModel(m) && m.slug !== modelA.slug && m.slug !== modelB.slug)
      .slice(0, 8);

    const list: Array<{
      slug: string;
      label: string;
      scoreA: string;
      scoreB: string;
      pricePair: string;
    }> = [];

    for (let i = 0; i < candidates.length; i++) {
      const opp = candidates[i];
      const anchor = i % 2 === 0 ? modelA : modelB;
      const canon = buildCanonicalSlug(anchor.slug, opp.slug, allModels);
      if (canon === `${modelA.slug}-vs-${modelB.slug}` || canon === `${modelB.slug}-vs-${modelA.slug}`) {
        continue;
      }
      if (list.some((item) => item.slug === canon)) continue;
      list.push({
        slug: canon,
        label: `${anchor.name} vs ${opp.name}`,
        scoreA: fmtScore(anchor.score),
        scoreB: fmtScore(opp.score),
        pricePair: `${typeof anchor.inputPer1M === 'number' ? formatCurrency(anchor.inputPer1M) : 'N/A'} vs ${
          typeof opp.inputPer1M === 'number' ? formatCurrency(opp.inputPer1M) : 'N/A'
        }`,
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
      ? Math.round((Math.abs(speedA - speedB) / Math.min(speedA, speedB)) * 100)
      : null;

  const priceDeltaPct =
    typeof blendA === 'number' &&
    typeof blendB === 'number' &&
    blendA > 0 &&
    blendB > 0 &&
    blendA !== blendB
      ? Math.round((Math.abs(blendA - blendB) / Math.max(blendA, blendB)) * 100)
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
    <div className="space-y-8">
      {/* Apple-Minimalist Hero Verdict & Dual Model Stage */}
      <section
        data-geo-facts="true"
        className="rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white via-slate-50/40 to-emerald-50/30 p-5 sm:p-8 shadow-xs space-y-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-[11px] font-semibold text-emerald-900">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              <span>Head-to-Head Intelligence · {WORKLOAD_PRESETS.find((p) => p.id === activePreset)?.label}</span>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-relaxed max-w-3xl">
              <strong>{modelA.name}</strong> ({provA.name}) posts a composite score of{' '}
              <strong>{fmtScore(modelA.score)}</strong> at{' '}
              <strong>
                {typeof inA === 'number' ? formatCurrency(inA) : 'N/A'}/
                {typeof outA === 'number' ? formatCurrency(outA) : 'N/A'}
              </strong>{' '}
              per 1M tokens ({blendA !== null ? formatCurrency(blendA) : 'N/A'} 3:1 blended) and{' '}
              <strong>{fmtSpeed(speedA, modelA.isNonGenerative)}</strong>, versus{' '}
              <strong>{modelB.name}</strong> ({provB.name}) at score{' '}
              <strong>{fmtScore(modelB.score)}</strong>,{' '}
              <strong>
                {typeof inB === 'number' ? formatCurrency(inB) : 'N/A'}/
                {typeof outB === 'number' ? formatCurrency(outB) : 'N/A'}
              </strong>{' '}
              per 1M tokens ({blendB !== null ? formatCurrency(blendB) : 'N/A'} 3:1 blended) and{' '}
              <strong>{fmtSpeed(speedB, modelB.isNonGenerative)}</strong>.
            </p>
          </div>

          <div className="shrink-0">
            <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
          </div>
        </div>

        {/* 3 Decision Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Capability Edge</span>
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              {smartRecommendation.higherQuality
                ? `${smartRecommendation.higherQuality.name} leads (${scoreDelta} pts)`
                : 'Tied on benchmark score'}
            </div>
            <div className="text-xs text-slate-600">
              {modelA.name}: {fmtScore(modelA.score)} · {modelB.name}: {fmtScore(modelB.score)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <TrendingDown className="w-3.5 h-3.5 text-emerald-700" />
              <span>30-Day Cost Advantage</span>
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              {smartRecommendation.lowerCost
                ? `${smartRecommendation.lowerCost.name} saves ${formatCurrency(smartRecommendation.monthlySavings)}/mo`
                : 'Comparable 30-day spend'}
            </div>
            <div className="text-xs text-slate-600">
              {smartRecommendation.savingsPct > 0
                ? `${smartRecommendation.savingsPct}% lower monthly bill at current sliders`
                : `${callsPerDay.toLocaleString('en-US')} calls/day simulated`}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Gauge className="w-3.5 h-3.5 text-emerald-700" />
              <span>Generation Speed</span>
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              {smartRecommendation.fasterModel
                ? `${smartRecommendation.fasterModel.name} is faster`
                : 'Matched throughput'}
            </div>
            <div className="text-xs text-slate-600">
              {fmtSpeed(speedA, modelA.isNonGenerative)} vs {fmtSpeed(speedB, modelB.isNonGenerative)}
            </div>
          </div>
        </div>

        {/* Quick Model Swap Bar */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-700" />
              Swap challenger:
            </span>
            <button
              type="button"
              onClick={() => setSwapTarget('A')}
              className={`rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
                swapTarget === 'A'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Replace {modelA.name}
            </button>
            <button
              type="button"
              onClick={() => setSwapTarget('B')}
              className={`rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
                swapTarget === 'B'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Replace {modelB.name}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickSwapQuery}
                onChange={(e) => setQuickSwapQuery(e.target.value)}
                placeholder="Search model to compare..."
                aria-label="Search model to compare"
                className="h-9 w-full sm:w-56 rounded-xl border border-slate-300 bg-white pl-8 pr-3 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {swapCandidates.slice(0, 3).map((cand) => (
                <button
                  key={cand.slug}
                  type="button"
                  onClick={() => handleQuickSwap(cand.slug)}
                  className="h-9 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  vs {cand.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Direct Deep Links */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={`/models/${modelA.slug}`}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-900 hover:border-emerald-600 hover:text-emerald-900 transition-colors"
          >
            {modelA.name} Specs &amp; Calculator →
          </Link>
          <Link
            href={`/models/${modelB.slug}`}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-900 hover:border-emerald-600 hover:text-emerald-900 transition-colors"
          >
            {modelB.name} Specs &amp; Calculator →
          </Link>
          <Link
            href={`/providers/${provA.slug}`}
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-1.5 font-medium text-slate-700 hover:text-slate-950"
          >
            {provA.name} Pricing
          </Link>
          <Link
            href={`/providers/${provB.slug}`}
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-1.5 font-medium text-slate-700 hover:text-slate-950"
          >
            {provB.name} Pricing
          </Link>
          <Link
            href="/pricing"
            className="rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-1.5 font-medium text-slate-700 hover:text-slate-950"
          >
            Pricing Calculator
          </Link>
        </div>
      </section>

      {/* Interactive 30-Day Workload Cost Simulator */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              30-Day Workload Cost Simulator
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Pick a production workload preset or fine-tune traffic sliders to see exact monthly cost impact.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {WORKLOAD_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-800 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex justify-between font-bold text-slate-800">
              <span>Requests / Day</span>
              <span className="font-mono text-emerald-900">{callsPerDay.toLocaleString('en-US')}</span>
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

          <label className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex justify-between font-bold text-slate-800">
              <span>Input Tokens / Req</span>
              <span className="font-mono text-emerald-900">{inputTokensPerCall.toLocaleString('en-US')}</span>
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

          <label className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex justify-between font-bold text-slate-800">
              <span>Output Tokens / Req</span>
              <span className="font-mono text-emerald-900">{outputTokensPerCall.toLocaleString('en-US')}</span>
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

          <label className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
            <div className="flex justify-between font-bold text-slate-800">
              <span>Prompt Cache Hit %</span>
              <span className="font-mono text-emerald-900">{cacheHitPercent}%</span>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div
            className={`rounded-2xl border p-5 transition-colors ${
              smartRecommendation.lowerCost?.slug === modelA.slug
                ? 'border-emerald-400 bg-emerald-50/50'
                : 'border-slate-200/90 bg-slate-50/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{modelA.name}</span>
              {smartRecommendation.lowerCost?.slug === modelA.slug ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <Check className="w-3 h-3" /> Lower Cost
                </span>
              ) : null}
            </div>
            <div className="mt-2 font-mono text-2xl font-extrabold text-slate-950">
              {monthlyCostA !== null ? formatCurrency(monthlyCostA) : 'N/A'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              30-day estimate via {effA.host}
            </div>
          </div>

          <div
            className={`rounded-2xl border p-5 transition-colors ${
              smartRecommendation.lowerCost?.slug === modelB.slug
                ? 'border-emerald-400 bg-emerald-50/50'
                : 'border-slate-200/90 bg-slate-50/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">{modelB.name}</span>
              {smartRecommendation.lowerCost?.slug === modelB.slug ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-800 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <Check className="w-3 h-3" /> Lower Cost
                </span>
              ) : null}
            </div>
            <div className="mt-2 font-mono text-2xl font-extrabold text-slate-950">
              {monthlyCostB !== null ? formatCurrency(monthlyCostB) : 'N/A'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              30-day estimate via {effB.host}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white flex flex-col justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <Zap className="w-3.5 h-3.5" />
              <span>Projected Monthly Impact</span>
            </div>
            <div className="mt-2 text-base font-extrabold leading-snug">
              {smartRecommendation.lowerCost && smartRecommendation.monthlySavings > 0
                ? `${smartRecommendation.lowerCost.name} saves ${formatCurrency(
                    smartRecommendation.monthlySavings
                  )}/mo (${smartRecommendation.savingsPct}%)`
                : 'Costs are closely matched for this workload'}
            </div>
            <div className="mt-2 font-mono text-[11px] text-slate-600">
              {(callsPerDay * 30).toLocaleString('en-US')} total monthly requests
            </div>
          </div>
        </div>
      </section>

      {/* Capability & Domain Benchmark Bars */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
              Domain Capability Comparison
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Side-by-side task performance across coding, reasoning, agents, math, vision, and knowledge.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold">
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
            const leadLabel =
              valAnum !== null && valBnum !== null && valAnum !== valBnum
                ? valAnum > valBnum
                  ? `${modelA.name} +${(valAnum - valBnum).toFixed(1)}`
                  : `${modelB.name} +${(valBnum - valAnum).toFixed(1)}`
                : 'Balanced';

            return (
              <div
                key={dm.key}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {dm.label} <span className="font-mono text-slate-600">({dm.code})</span>
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    {leadLabel}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px] text-slate-700">
                      <span>{modelA.name}</span>
                      <span className="font-bold">{valAnum !== null ? valAnum : 'N/A'}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                        style={{ width: `${pctA}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px] text-slate-700">
                      <span>{modelB.name}</span>
                      <span className="font-bold">{valBnum !== null ? valBnum : 'N/A'}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/70 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-700 transition-all duration-300"
                        style={{ width: `${pctB}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Clean Data-Dense Specification Matrix */}
      <div className="overflow-x-auto table-scroll-x rounded-3xl border border-slate-200/90 bg-white shadow-xs">
        <table className="w-full text-left border-collapse">
          <caption className="sr-only">
            Side-by-side comparison of {modelA.name} and {modelB.name} across scores, official API token prices, speed, context window, and task metrics.
          </caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-xs sm:text-sm font-bold text-slate-900">
              <th scope="col" className="py-4 px-5">Specification</th>
              <th scope="col" className="py-4 px-5">
                <Link
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[36px] items-center font-extrabold text-slate-900 underline decoration-emerald-600/40 underline-offset-4 hover:text-emerald-800"
                >
                  {modelA.name}
                </Link>
              </th>
              <th scope="col" className="py-4 px-5">
                <Link
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[36px] items-center font-extrabold text-slate-900 underline decoration-emerald-600/40 underline-offset-4 hover:text-emerald-800"
                >
                  {modelB.name}
                </Link>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 text-xs sm:text-sm font-mono">
            {rows.map((r, idx) => (
              <tr key={r.label} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}>
                <th scope="row" className="py-3.5 px-5 font-sans font-semibold text-slate-800 text-left">
                  {r.label}
                </th>
                <td
                  className={`py-3.5 px-5 ${
                    r.winner === 'A' ? 'bg-emerald-50/75 font-bold text-emerald-950' : 'text-slate-900'
                  }`}
                >
                  <span>{r.aVal}</span>
                  {r.winner === 'A' && r.badge ? (
                    <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2.5 py-0.5 font-sans text-[10px] font-bold text-white">
                      {r.badge}
                    </span>
                  ) : null}
                </td>
                <td
                  className={`py-3.5 px-5 ${
                    r.winner === 'B' ? 'bg-emerald-50/75 font-bold text-emerald-950' : 'text-slate-900'
                  }`}
                >
                  <span>{r.bVal}</span>
                  {r.winner === 'B' && r.badge ? (
                    <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2.5 py-0.5 font-sans text-[10px] font-bold text-white">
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
        <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Related Model Comparisons
            </h2>
            <Link href="/compare" className="text-xs font-bold text-emerald-800 hover:underline">
              Explore full directory →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {relatedMatchups.map((rel) => (
              <Link
                key={rel.slug}
                href={`/compare/${rel.slug}`}
                className="group rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 hover:border-emerald-600 hover:bg-emerald-50/40 transition-colors flex flex-col justify-between gap-2"
              >
                <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-emerald-900">
                  {rel.label}
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] text-slate-600">
                  <span>
                    {rel.scoreA} vs {rel.scoreB}
                  </span>
                  <span>{rel.pricePair}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
