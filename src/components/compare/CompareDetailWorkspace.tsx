"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CatalogModel } from "@/lib/catalog";
import { getEffectiveModelRates, type EndpointSelectionMode } from "@/lib/endpointPricing";
import { formatCurrency } from "@/lib/pricingEngine";
import { normalizeProvider } from "@/lib/taxonomy";
import { FixedSideRail } from "@/components/models/FixedSideRail";
import { ModelStickyNav, type NavItem } from "@/components/models/ModelStickyNav";
import { ProviderBrandBadge } from "@/components/models/ProviderBrandBadge";
import { EndpointModeSwitcher } from "@/components/EndpointModeSwitcher";
import {
  Play,
  RotateCcw,
  Trophy,
  DollarSign,
  Gauge,
  Code2,
  ArrowLeftRight,
  Search,
  Sparkles,
} from "lucide-react";

interface CompareDetailWorkspaceProps {
  modelA: CatalogModel;
  modelB: CatalogModel;
  allModels: CatalogModel[];
}

type TaskScenarioId = "coding" | "rag" | "reasoning" | "extraction";

interface TaskScenario {
  id: TaskScenarioId;
  title: string;
  prompt: string;
  sampleTokens: string[];
  inputTokens: number;
  outputTokens: number;
}

const TASK_SCENARIOS: readonly TaskScenario[] = [
  {
    id: "coding",
    title: "Code & Diff Review",
    prompt: "Audit Next.js route caching & race conditions in token billing pipeline.",
    sampleTokens: [
      "Analyzing ",
      "async ",
      "billing ",
      "handler... ",
      "Found ",
      "stale ",
      "cache ",
      "read ",
      "before ",
      "ledger ",
      "commit. ",
      "Recommending ",
      "atomic ",
      "idempotency ",
      "key ",
      "+ ",
      "revalidateTag ",
      "after ",
      "settlement.",
    ],
    inputTokens: 4800,
    outputTokens: 900,
  },
  {
    id: "rag",
    title: "RAG Grounded Answer",
    prompt: "Synthesize API rate limits, cache TTL, and fallback routing from 6 docs.",
    sampleTokens: [
      "Cross-checking ",
      "6 ",
      "retrieved ",
      "chunks... ",
      "Official ",
      "tier ",
      "allows ",
      "burst ",
      "reads ",
      "while ",
      "prefix ",
      "cache ",
      "cuts ",
      "input ",
      "cost ",
      "during ",
      "repeated ",
      "system ",
      "prompts.",
    ],
    inputTokens: 7200,
    outputTokens: 520,
  },
  {
    id: "reasoning",
    title: "Multi-Step Reasoning",
    prompt: "Compare blended cost per 1,000 quality-adjusted tasks across traffic spikes.",
    sampleTokens: [
      "Evaluating ",
      "3:1 ",
      "blended ",
      "rate ",
      "against ",
      "output-heavy ",
      "responses. ",
      "Higher ",
      "output ",
      "share ",
      "shifts ",
      "break-even ",
      "volume ",
      "toward ",
      "cheaper ",
      "output ",
      "tiers.",
    ],
    inputTokens: 3400,
    outputTokens: 1600,
  },
  {
    id: "extraction",
    title: "Structured JSON Extraction",
    prompt: "Extract schema-validated pricing tiers, context limits, and latency notes.",
    sampleTokens: [
      "{ ",
      '"status": ',
      '"verified", ',
      '"unit": ',
      '"per_1m_tokens", ',
      '"cache_discount": ',
      "true, ",
      '"fallback": ',
      '"router"',
      " }",
    ],
    inputTokens: 2600,
    outputTokens: 380,
  },
];

type WorkloadPresetId = "rag" | "coding" | "scale" | "extract";

const WORKLOAD_PRESETS: readonly {
  id: WorkloadPresetId;
  label: string;
  callsPerDay: number;
  inputTokens: number;
  outputTokens: number;
  cacheHit: number;
}[] = [
  { id: "rag", label: "Chat / RAG (4:1)", callsPerDay: 5000, inputTokens: 6400, outputTokens: 1600, cacheHit: 35 },
  { id: "coding", label: "Code & Agents (6:1)", callsPerDay: 2500, inputTokens: 9000, outputTokens: 1500, cacheHit: 25 },
  { id: "scale", label: "High Volume (10k/d)", callsPerDay: 10000, inputTokens: 4000, outputTokens: 800, cacheHit: 40 },
  { id: "extract", label: "Extraction (12:1)", callsPerDay: 8000, inputTokens: 6000, outputTokens: 500, cacheHit: 15 },
];

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Verdict & Summary" },
  { id: "live-arena", label: "Live Race & Cost" },
  { id: "benchmarks", label: "Benchmarks" },
  { id: "specs", label: "Specs & Pricing" },
  { id: "peers", label: "Related & Peers" },
];

function fmtScore(val: number | null | undefined): string {
  return typeof val === "number" && Number.isFinite(val) ? val.toFixed(1) : "N/A";
}

function fmtSpeed(val: number | null | undefined, isNonGen?: boolean): string {
  if (isNonGen) return "Single-pass";
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? `${val} tok/s` : "N/A";
}

function fmtMetric(val: number | null | undefined): string {
  return typeof val === "number" && Number.isFinite(val) ? String(val) : "N/A";
}

function buildCanonicalSlug(aSlug: string, bSlug: string, models: CatalogModel[]): string {
  const rankMap = new Map<string, number>();
  for (const m of models) {
    if (typeof m.rank === "number" && Number.isFinite(m.rank)) {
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

export const CompareDetailWorkspace: React.FC<CompareDetailWorkspaceProps> = ({
  modelA,
  modelB,
  allModels,
}) => {
  const router = useRouter();
  const provA = normalizeProvider(modelA.provider);
  const provB = normalizeProvider(modelB.provider);

  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>("cheapest");
  const [activePreset, setActivePreset] = useState<WorkloadPresetId>("rag");
  const [callsPerDay, setCallsPerDay] = useState<number>(5000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(6400);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(1600);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(35);

  // Quick model swapper state
  const [swapTarget, setSwapTarget] = useState<"A" | "B">("B");
  const [swapQuery, setSwapQuery] = useState<string>("");

  // Live race state
  const [scenarioId, setScenarioId] = useState<TaskScenarioId>("coding");
  const [isRacing, setIsRacing] = useState<boolean>(false);
  const [progressA, setProgressA] = useState<number>(0);
  const [progressB, setProgressB] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const scenario = useMemo(
    () => TASK_SCENARIOS.find((s) => s.id === scenarioId) || TASK_SCENARIOS[0],
    [scenarioId]
  );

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
    typeof inA === "number" && typeof outA === "number" ? (3 * inA + outA) / 4 : null;
  const blendB =
    typeof inB === "number" && typeof outB === "number" ? (3 * inB + outB) / 4 : null;

  const valA =
    typeof modelA.score === "number" && typeof outA === "number" && outA > 0
      ? Number((modelA.score / outA).toFixed(1))
      : null;
  const valB =
    typeof modelB.score === "number" && typeof outB === "number" && outB > 0
      ? Number((modelB.score / outB).toFixed(1))
      : null;

  const speedA = !modelA.isNonGenerative ? (effA.tokPerSec ?? modelA.tokPerSec ?? 65) : 120;
  const speedB = !modelB.isNonGenerative ? (effB.tokPerSec ?? modelB.tokPerSec ?? 65) : 120;

  // One Clear Answer across dimensions
  const dimensions = useMemo(() => {
    const overallWinner =
      typeof modelA.score === "number" && typeof modelB.score === "number" && modelA.score !== modelB.score
        ? modelA.score > modelB.score
          ? modelA
          : modelB
        : modelA;

    const valueWinner =
      valA !== null && valB !== null && valA !== valB
        ? valA > valB
          ? modelA
          : modelB
        : blendA !== null && blendB !== null && blendA !== blendB
        ? blendA < blendB
          ? modelA
          : modelB
        : modelA;

    const speedWinner =
      !modelA.isNonGenerative && !modelB.isNonGenerative && modelA.tokPerSec && modelB.tokPerSec && modelA.tokPerSec !== modelB.tokPerSec
        ? modelA.tokPerSec > modelB.tokPerSec
          ? modelA
          : modelB
        : modelA;

    const codingWinner =
      typeof modelA.co === "number" && typeof modelB.co === "number" && modelA.co !== modelB.co
        ? modelA.co > modelB.co
          ? modelA
          : modelB
        : overallWinner;

    const primaryPick =
      effA.monthlyTotalCost !== null &&
      effB.monthlyTotalCost !== null &&
      overallWinner.slug !== valueWinner.slug
        ? `${overallWinner.name} leads capability (${fmtScore(overallWinner.score)}), while ${valueWinner.name} leads cost efficiency.`
        : `${overallWinner.name} is the clear overall pick here with a ${fmtScore(overallWinner.score)} benchmark score and ${
            blendA !== null && blendB !== null
              ? `${formatCurrency(Math.min(blendA, blendB))} lowest 3:1 blended rate`
              : "competitive API pricing"
          }.`;

    return {
      primaryPick,
      overallWinner,
      valueWinner,
      speedWinner,
      codingWinner,
    };
  }, [modelA, modelB, valA, valB, blendA, blendB, effA.monthlyTotalCost, effB.monthlyTotalCost]);

  // Live Race loop
  useEffect(() => {
    if (!isRacing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    startTimeRef.current = performance.now() - elapsedMs;
    const totalTokens = scenario.sampleTokens.length;

    // Speed ratio mapped to visual race duration (faster tok/s completes sooner)
    const maxSpd = Math.max(speedA, speedB, 20);
    const baseDurationMs = 3600;
    const durationA = Math.max(1200, Math.round(baseDurationMs * (maxSpd / Math.max(speedA, 20))));
    const durationB = Math.max(1200, Math.round(baseDurationMs * (maxSpd / Math.max(speedB, 20))));

    const tick = (now: number) => {
      const dt = now - (startTimeRef.current ?? now);
      setElapsedMs(dt);

      const pA = Math.min(1, dt / durationA);
      const pB = Math.min(1, dt / durationB);
      setProgressA(pA);
      setProgressB(pB);

      if (pA >= 1 && pB >= 1) {
        setIsRacing(false);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isRacing, scenario, speedA, speedB, elapsedMs]);

  const startRace = () => {
    setProgressA(0);
    setProgressB(0);
    setElapsedMs(0);
    setIsRacing(true);
  };

  const resetRace = () => {
    setIsRacing(false);
    setProgressA(0);
    setProgressB(0);
    setElapsedMs(0);
  };

  const visibleTokensA = Math.min(
    scenario.sampleTokens.length,
    Math.floor(progressA * scenario.sampleTokens.length)
  );
  const visibleTokensB = Math.min(
    scenario.sampleTokens.length,
    Math.floor(progressB * scenario.sampleTokens.length)
  );

  const liveEstCostA = useMemo(() => {
    if (typeof inA !== "number" || typeof outA !== "number") return null;
    const genOut = Math.round(progressA * scenario.outputTokens);
    return (scenario.inputTokens * inA + genOut * outA) / 1_000_000;
  }, [inA, outA, progressA, scenario]);

  const liveEstCostB = useMemo(() => {
    if (typeof inB !== "number" || typeof outB !== "number") return null;
    const genOut = Math.round(progressB * scenario.outputTokens);
    return (scenario.inputTokens * inB + genOut * outB) / 1_000_000;
  }, [inB, outB, progressB, scenario]);

  const swapCandidates = useMemo(() => {
    const q = swapQuery.trim().toLowerCase();
    return allModels
      .filter((m) => !m.archived && m.slug !== modelA.slug && m.slug !== modelB.slug)
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q) ||
          m.slug.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [allModels, modelA.slug, modelB.slug, swapQuery]);

  const handleSwapSelect = (targetSlug: string) => {
    const a = swapTarget === "A" ? targetSlug : modelA.slug;
    const b = swapTarget === "B" ? targetSlug : modelB.slug;
    if (a === b) return;
    router.push(`/compare/${buildCanonicalSlug(a, b, allModels)}`);
  };

  const benchmarkDims = [
    { key: "co", label: "Coding", code: "CO", a: modelA.co, b: modelB.co },
    { key: "re", label: "Reasoning", code: "RE", a: modelA.re, b: modelB.re },
    { key: "ag", label: "Agentic", code: "AG", a: modelA.ag, b: modelB.ag },
    { key: "ma", label: "Math", code: "MA", a: modelA.ma, b: modelB.ma },
    { key: "mm", label: "Multimodal", code: "MM", a: modelA.mm, b: modelB.mm },
    { key: "kn", label: "Knowledge", code: "KN", a: modelA.kn, b: modelB.kn },
    { key: "ml", label: "Multilingual", code: "ML", a: modelA.ml, b: modelB.ml },
    { key: "if", label: "Instruction Following", code: "IF", a: modelA.if, b: modelB.if },
  ];

  const relatedMatchups = useMemo(() => {
    const list: { slug: string; label: string; meta: string }[] = [];
    for (const m of allModels) {
      if (m.archived || m.slug === modelA.slug || m.slug === modelB.slug) continue;
      const canon = buildCanonicalSlug(modelA.slug, m.slug, allModels);
      if (list.some((x) => x.slug === canon)) continue;
      list.push({
        slug: canon,
        label: `${modelA.name} vs ${m.name}`,
        meta: `Score ${fmtScore(modelA.score)} vs ${fmtScore(m.score)}`,
      });
      if (list.length >= 4) break;
    }
    return list;
  }, [allModels, modelA, modelB.slug]);

  const specRows: { label: string; a: string; b: string; win: "A" | "B" | "none" }[] = [
    {
      label: "Composite Benchmark Score",
      a: fmtScore(modelA.score),
      b: fmtScore(modelB.score),
      win:
        typeof modelA.score === "number" && typeof modelB.score === "number" && modelA.score !== modelB.score
          ? modelA.score > modelB.score
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Value (Score / $ Output)",
      a: valA !== null ? `${valA.toFixed(1)} pts/$` : "N/A",
      b: valB !== null ? `${valB.toFixed(1)} pts/$` : "N/A",
      win: valA !== null && valB !== null && valA !== valB ? (valA > valB ? "A" : "B") : "none",
    },
    {
      label: "Input / 1M Tokens",
      a: typeof inA === "number" ? formatCurrency(inA) : "N/A",
      b: typeof inB === "number" ? formatCurrency(inB) : "N/A",
      win: typeof inA === "number" && typeof inB === "number" && inA !== inB ? (inA < inB ? "A" : "B") : "none",
    },
    {
      label: "Output / 1M Tokens",
      a: typeof outA === "number" ? formatCurrency(outA) : "N/A",
      b: typeof outB === "number" ? formatCurrency(outB) : "N/A",
      win: typeof outA === "number" && typeof outB === "number" && outA !== outB ? (outA < outB ? "A" : "B") : "none",
    },
    {
      label: "3:1 Blended / 1M Tokens",
      a: blendA !== null ? formatCurrency(blendA) : "N/A",
      b: blendB !== null ? formatCurrency(blendB) : "N/A",
      win: blendA !== null && blendB !== null && blendA !== blendB ? (blendA < blendB ? "A" : "B") : "none",
    },
    {
      label: "Throughput",
      a: fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative),
      b: fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative),
      win:
        !modelA.isNonGenerative &&
        !modelB.isNonGenerative &&
        typeof modelA.tokPerSec === "number" &&
        typeof modelB.tokPerSec === "number" &&
        modelA.tokPerSec !== modelB.tokPerSec
          ? modelA.tokPerSec > modelB.tokPerSec
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Context Window",
      a: modelA.contextWindow ?? "N/A",
      b: modelB.contextWindow ?? "N/A",
      win: "none",
    },
    {
      label: "Max Output Tokens",
      a: modelA.maxOutputTokens ?? "N/A",
      b: modelB.maxOutputTokens ?? "N/A",
      win: "none",
    },
  ];

  return (
    <div className="min-h-screen bg-[#fffbf5] text-stone-900">
      <div className="mx-auto flex flex-col lg:flex-row">
        {/* Left Navigation Rail matching /models/[slug] */}
        <FixedSideRail>
          <div className="space-y-3">
            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs lg:block space-y-2.5">
              <div className="flex items-center justify-between">
                <ProviderBrandBadge provider={provA.name} providerSlug={provA.slug} size="sm" />
                <span className="font-mono text-[10px] font-bold text-stone-400">VS</span>
                <ProviderBrandBadge provider={provB.name} providerSlug={provB.slug} size="sm" />
              </div>
              <div className="text-xs font-extrabold text-stone-900 leading-snug">
                {modelA.name} vs {modelB.name}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-stone-500">
                <span>Score {fmtScore(modelA.score)}</span>
                <span>Score {fmtScore(modelB.score)}</span>
              </div>
            </div>

            <ModelStickyNav items={NAV_ITEMS} />

            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs lg:block space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Inspect Models
              </div>
              <div className="flex flex-col gap-1.5 text-xs">
                <Link
                  href={`/models/${modelA.slug}`}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelA.name} Page →
                </Link>
                <Link
                  href={`/models/${modelB.slug}`}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelB.name} Page →
                </Link>
              </div>
            </div>
          </div>
        </FixedSideRail>

        {/* Main Content Column */}
        <main className="w-full flex-1 px-4 py-6 sm:px-8 lg:pl-[268px] lg:pr-8">
          <div className="mx-auto max-w-5xl space-y-8">
            {/* 1. VERDICT & SUMMARY */}
            <section
              id="overview"
              data-geo-facts="true"
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <ProviderBrandBadge provider={provA.name} providerSlug={provA.slug} size="md" />
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-950">
                    VS
                  </span>
                  <ProviderBrandBadge provider={provB.name} providerSlug={provB.slug} size="md" />
                </div>
                <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
              </div>

              <div className="space-y-3">
                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-stone-950">
                  {modelA.name} vs {modelB.name}
                </h1>

                {/* One Clear Primary Answer */}
                <div className="rounded-2xl border border-amber-300/90 bg-amber-50/70 p-4 sm:p-5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-950">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Clear Bottom-Line Verdict</span>
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-stone-950 leading-relaxed">
                    {dimensions.primaryPick}
                  </p>
                </div>
              </div>

              {/* Multi-Dimensional Clear Winners */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    <Trophy className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Overall Score</span>
                  </div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {dimensions.overallWinner.name}
                  </div>
                  <div className="font-mono text-xs text-stone-600">
                    {fmtScore(modelA.score)} vs {fmtScore(modelB.score)}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Best Cost / Value</span>
                  </div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {dimensions.valueWinner.name}
                  </div>
                  <div className="font-mono text-xs text-stone-600">
                    3:1 Blend: {blendA !== null ? formatCurrency(blendA) : "N/A"} vs{" "}
                    {blendB !== null ? formatCurrency(blendB) : "N/A"}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    <Gauge className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Fastest Speed</span>
                  </div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {dimensions.speedWinner.name}
                  </div>
                  <div className="font-mono text-xs text-stone-600">
                    {fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative)} vs{" "}
                    {fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    <Code2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Coding Edge</span>
                  </div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {dimensions.codingWinner.name}
                  </div>
                  <div className="font-mono text-xs text-stone-600">
                    CO: {fmtMetric(modelA.co)} vs {fmtMetric(modelB.co)}
                  </div>
                </div>
              </div>

              {/* Interactive Challenger Swapper */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-stone-700">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-700" />
                    Swap model:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSwapTarget("A")}
                    className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                      swapTarget === "A" ? "bg-stone-900 text-white" : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    {modelA.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSwapTarget("B")}
                    className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                      swapTarget === "B" ? "bg-stone-900 text-white" : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    {modelB.name}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={swapQuery}
                      onChange={(e) => setSwapQuery(e.target.value)}
                      placeholder="Filter models..."
                      aria-label="Filter models to swap"
                      className="h-9 w-full sm:w-48 rounded-xl border border-stone-300 bg-white pl-8 pr-3 text-xs text-stone-900"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {swapCandidates.slice(0, 3).map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => handleSwapSelect(c.slug)}
                        className="h-9 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:border-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        vs {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 2. LIVE VISUALIZATION RACE & 30-DAY COST SIMULATOR */}
            <section
              id="live-arena"
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Interactive Simulation
                  </div>
                  <h2 className="text-xl font-extrabold text-stone-950">
                    Live Token Streaming Race
                  </h2>
                  <p className="text-xs text-stone-600 mt-0.5">
                    Choose a task below and run a live side-by-side output race calibrated to each model&apos;s throughput and token rates.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={startRace}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isRacing ? "Running..." : "Run Live Race"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetRace}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Scenario Selector */}
              <div className="flex flex-wrap gap-2">
                {TASK_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setScenarioId(sc.id);
                      resetRace();
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      scenarioId === sc.id
                        ? "bg-stone-900 text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {sc.title}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-[#fffbf5] border border-stone-200/80 px-4 py-3 text-xs text-stone-700">
                <span className="font-bold text-stone-900">Prompt:</span> {scenario.prompt}{" "}
                <span className="font-mono text-stone-500">
                  ({scenario.inputTokens.toLocaleString()} in / {scenario.outputTokens.toLocaleString()} out tokens)
                </span>
              </div>

              {/* Dual Live Lanes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-stone-200 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-stone-900">{modelA.name}</span>
                    <span className="font-mono text-xs font-bold text-emerald-800">
                      {fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full bg-emerald-700 transition-all duration-75"
                      style={{ width: `${Math.round(progressA * 100)}%` }}
                    />
                  </div>
                  <div className="min-h-[84px] rounded-xl bg-stone-50 p-3 font-mono text-xs text-stone-800 leading-relaxed">
                    {scenario.sampleTokens.slice(0, visibleTokensA).join("")}
                    {isRacing && progressA < 1 ? <span className="animate-pulse">▍</span> : null}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-stone-600">
                    <span>
                      Est. tokens: {Math.round(progressA * scenario.outputTokens)} / {scenario.outputTokens}
                    </span>
                    <span>
                      Req cost: {liveEstCostA !== null ? formatCurrency(liveEstCostA) : "N/A"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-stone-900">{modelB.name}</span>
                    <span className="font-mono text-xs font-bold text-stone-800">
                      {fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                    <div
                      className="h-full bg-stone-800 transition-all duration-75"
                      style={{ width: `${Math.round(progressB * 100)}%` }}
                    />
                  </div>
                  <div className="min-h-[84px] rounded-xl bg-stone-50 p-3 font-mono text-xs text-stone-800 leading-relaxed">
                    {scenario.sampleTokens.slice(0, visibleTokensB).join("")}
                    {isRacing && progressB < 1 ? <span className="animate-pulse">▍</span> : null}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-stone-600">
                    <span>
                      Est. tokens: {Math.round(progressB * scenario.outputTokens)} / {scenario.outputTokens}
                    </span>
                    <span>
                      Req cost: {liveEstCostB !== null ? formatCurrency(liveEstCostB) : "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 30-Day Workload Calculator inside Live Arena */}
              <div className="pt-5 border-t border-stone-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-stone-900">
                    30-Day Monthly Spend Calculator
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {WORKLOAD_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setActivePreset(p.id);
                          setCallsPerDay(p.callsPerDay);
                          setInputTokensPerCall(p.inputTokens);
                          setOutputTokensPerCall(p.outputTokens);
                          setCacheHitPercent(p.cacheHit);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                          activePreset === p.id
                            ? "bg-emerald-800 text-white"
                            : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <label className="rounded-xl border border-stone-200 bg-[#fffbf5] p-3 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>Calls / Day</span>
                      <span className="font-mono">{callsPerDay.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={50000}
                      step={100}
                      value={callsPerDay}
                      onChange={(e) => setCallsPerDay(Number(e.target.value))}
                      className="w-full accent-emerald-800"
                    />
                  </label>
                  <label className="rounded-xl border border-stone-200 bg-[#fffbf5] p-3 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>Input / Call</span>
                      <span className="font-mono">{inputTokensPerCall.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min={500}
                      max={64000}
                      step={500}
                      value={inputTokensPerCall}
                      onChange={(e) => setInputTokensPerCall(Number(e.target.value))}
                      className="w-full accent-emerald-800"
                    />
                  </label>
                  <label className="rounded-xl border border-stone-200 bg-[#fffbf5] p-3 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>Output / Call</span>
                      <span className="font-mono">{outputTokensPerCall.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={16000}
                      step={100}
                      value={outputTokensPerCall}
                      onChange={(e) => setOutputTokensPerCall(Number(e.target.value))}
                      className="w-full accent-emerald-800"
                    />
                  </label>
                  <label className="rounded-xl border border-stone-200 bg-[#fffbf5] p-3 space-y-1.5">
                    <div className="flex justify-between font-semibold">
                      <span>Cache Hit %</span>
                      <span className="font-mono">{cacheHitPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      step={5}
                      value={cacheHitPercent}
                      onChange={(e) => setCacheHitPercent(Number(e.target.value))}
                      className="w-full accent-emerald-800"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
                    <div className="text-xs font-bold text-stone-600">{modelA.name} (30-Day)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-stone-950">
                      {effA.monthlyTotalCost !== null ? formatCurrency(effA.monthlyTotalCost) : "N/A"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">via {effA.host}</div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
                    <div className="text-xs font-bold text-stone-600">{modelB.name} (30-Day)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-stone-950">
                      {effB.monthlyTotalCost !== null ? formatCurrency(effB.monthlyTotalCost) : "N/A"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">via {effB.host}</div>
                  </div>
                </div>
              </div>
            </section>

            {/* 3. BENCHMARKS */}
            <section
              id="benchmarks"
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Task Capabilities
                </div>
                <h2 className="text-xl font-extrabold text-stone-950">
                  Benchmark Breakdown
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {benchmarkDims.map((d) => {
                  const vA = typeof d.a === "number" && Number.isFinite(d.a) ? d.a : null;
                  const vB = typeof d.b === "number" && Number.isFinite(d.b) ? d.b : null;
                  const maxD = Math.max(vA ?? 0, vB ?? 0, 100);
                  const wA = vA !== null ? Math.min(100, Math.max(4, (vA / maxD) * 100)) : 0;
                  const wB = vB !== null ? Math.min(100, Math.max(4, (vB / maxD) * 100)) : 0;

                  return (
                    <div key={d.key} className="rounded-2xl border border-stone-200/80 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-stone-900">
                        <span>
                          {d.label} <span className="font-mono text-stone-400">({d.code})</span>
                        </span>
                        <span className="font-mono text-stone-700">
                          {vA ?? "N/A"} vs {vB ?? "N/A"}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-700" style={{ width: `${wA}%` }} />
                        </div>
                        <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                          <div className="h-full rounded-full bg-stone-700" style={{ width: `${wB}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. SPECS & PRICING */}
            <section
              id="specs"
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-4"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Technical Matrix
                </div>
                <h2 className="text-xl font-extrabold text-stone-950">
                  Specifications &amp; API Rates
                </h2>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-stone-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#fffbf5] text-xs font-bold text-stone-900">
                      <th className="py-3.5 px-4">Metric</th>
                      <th className="py-3.5 px-4">{modelA.name}</th>
                      <th className="py-3.5 px-4">{modelB.name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 text-xs sm:text-sm font-mono">
                    {specRows.map((r) => (
                      <tr key={r.label}>
                        <th className="py-3 px-4 font-sans font-semibold text-stone-800 text-left">
                          {r.label}
                        </th>
                        <td
                          className={`py-3 px-4 ${
                            r.win === "A" ? "bg-emerald-50/70 font-bold text-emerald-950" : "text-stone-900"
                          }`}
                        >
                          {r.a}
                        </td>
                        <td
                          className={`py-3 px-4 ${
                            r.win === "B" ? "bg-emerald-50/70 font-bold text-emerald-950" : "text-stone-900"
                          }`}
                        >
                          {r.b}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 5. RELATED & PEERS */}
            <section
              id="peers"
              className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-stone-950">
                  Related Comparisons &amp; Provider Hubs
                </h2>
                <Link href="/compare" className="text-xs font-bold text-emerald-800 hover:underline">
                  All comparisons →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {relatedMatchups.map((rel) => (
                  <Link
                    key={rel.slug}
                    href={`/compare/${rel.slug}`}
                    className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-3.5 hover:border-emerald-700 transition-colors"
                  >
                    <div className="text-xs font-bold text-stone-900">{rel.label}</div>
                    <div className="mt-1 font-mono text-[11px] text-stone-600">{rel.meta}</div>
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 text-xs">
                <Link
                  href={`/providers/${provA.slug}`}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {provA.name} API Pricing
                </Link>
                <Link
                  href={`/providers/${provB.slug}`}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {provB.name} API Pricing
                </Link>
                <Link
                  href="/pricing"
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  Cost Calculator
                </Link>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};
