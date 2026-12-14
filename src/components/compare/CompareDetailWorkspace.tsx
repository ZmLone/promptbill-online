"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CatalogModel } from "@/lib/catalog";
import { isActivelyTrackedModel } from "@/lib/catalogClient";
import { getEffectiveModelRates, type EndpointSelectionMode } from "@/lib/endpointPricing";
import { formatCurrency } from "@/lib/pricingEngine";
import { normalizeProvider } from "@/lib/taxonomy";
import { FixedSideRail } from "@/components/models/FixedSideRail";
import { ModelStickyNav, type NavAction, type NavItem } from "@/components/models/ModelStickyNav";
import { LazyProviderLogo as ProviderLogo } from "../LazyProviderLogo";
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
  BookOpen,
  Scale,
  Layers,
  CheckCircle2,
} from "lucide-react";

interface CompareDetailWorkspaceProps {
  modelA: CatalogModel;
  modelB: CatalogModel;
  allModels: CatalogModel[];
}

function ProviderMark({
  provider,
  providerSlug,
  size = "md",
}: {
  provider: string;
  providerSlug?: string;
  size?: "sm" | "md";
}) {
  return (
    <ProviderLogo
      provider={provider}
      providerSlug={providerSlug}
      size={size}
      showBadge
    />
  );
}

type TaskScenarioId = "coding" | "rag" | "reasoning" | "extraction";

interface TaskScenario {
  id: TaskScenarioId;
  title: string;
  workloadSummary: string;
  prompt: string;
  sampleTokens: string[];
  inputTokens: number;
  outputTokens: number;
}

const TASK_SCENARIOS: readonly TaskScenario[] = [
  {
    id: "coding",
    title: "Code & Diff Review",
    workloadSummary:
      "4,800 input tokens (repo diff + AST context) and 900 output tokens (patch + unit tests).",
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
    workloadSummary:
      "7,200 input tokens (retrieved documentation chunks) and 520 output tokens (cited answer).",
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
    workloadSummary:
      "3,400 input tokens (problem specification) and 1,600 output tokens (chain-of-thought + final proof).",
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
    workloadSummary:
      "2,600 input tokens (unstructured invoice text) and 380 output tokens (strict JSON schema).",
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
  description: string;
  callsPerDay: number;
  inputTokens: number;
  outputTokens: number;
  cacheHit: number;
}[] = [
  {
    id: "rag",
    label: "Chat / RAG (4:1)",
    description:
      "5,000 daily requests · 6,400 input tokens · 1,600 output tokens · 35% prompt cache hit rate",
    callsPerDay: 5000,
    inputTokens: 6400,
    outputTokens: 1600,
    cacheHit: 35,
  },
  {
    id: "coding",
    label: "Code & Agents (6:1)",
    description:
      "2,500 daily requests · 9,000 input tokens · 1,500 output tokens · 25% prompt cache hit rate",
    callsPerDay: 2500,
    inputTokens: 9000,
    outputTokens: 1500,
    cacheHit: 25,
  },
  {
    id: "scale",
    label: "High Volume (10k/d)",
    description:
      "10,000 daily requests · 4,000 input tokens · 800 output tokens · 40% prompt cache hit rate",
    callsPerDay: 10000,
    inputTokens: 4000,
    outputTokens: 800,
    cacheHit: 40,
  },
  {
    id: "extract",
    label: "Extraction (12:1)",
    description:
      "8,000 daily requests · 6,000 input tokens · 500 output tokens · 15% prompt cache hit rate",
    callsPerDay: 8000,
    inputTokens: 6000,
    outputTokens: 500,
    cacheHit: 15,
  },
];

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview" },
  { id: "winners", label: "Category Winners" },
  { id: "analysis", label: "Detailed Analysis" },
  { id: "live-arena", label: "Simulators & Race" },
  { id: "benchmarks", label: "Benchmarks" },
  { id: "specs", label: "Specs & Pricing" },
  { id: "peers", label: "Related & FAQ" },
];

const NAV_ACTIONS: NavAction[] = [
  { label: "Try in Playground", href: "/playground" },
  { label: "Compare", href: "/compare" },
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

function parseContextNum(ctx: string | null | undefined): number | null {
  if (!ctx) return null;
  const m = ctx.match(/([\d.]+)\s*([kKmM])?/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = (m[2] || "").toLowerCase();
  if (unit === "m") return num * 1_000_000;
  if (unit === "k") return num * 1_000;
  return num;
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
  const sameProvider = provA.slug === provB.slug;
  const sameModality = modelA.modality === modelB.modality;

  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>("cheapest");
  const [activePreset, setActivePreset] = useState<WorkloadPresetId>("rag");
  const [callsPerDay, setCallsPerDay] = useState<number>(5000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(6400);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(1600);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(35);

  const [swapTarget, setSwapTarget] = useState<"A" | "B">("B");
  const [swapQuery, setSwapQuery] = useState<string>("");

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
    modelA.pricingUnit === "per_1m_tokens" &&
    typeof inA === "number" &&
    typeof outA === "number"
      ? (3 * inA + outA) / 4
      : null;
  const blendB =
    modelB.pricingUnit === "per_1m_tokens" &&
    typeof inB === "number" &&
    typeof outB === "number"
      ? (3 * inB + outB) / 4
      : null;

  const valA =
    sameModality &&
    modelA.pricingUnit === "per_1m_tokens" &&
    typeof modelA.score === "number" &&
    typeof outA === "number" &&
    outA > 0
      ? Number((modelA.score / outA).toFixed(1))
      : null;
  const valB =
    sameModality &&
    modelB.pricingUnit === "per_1m_tokens" &&
    typeof modelB.score === "number" &&
    typeof outB === "number" &&
    outB > 0
      ? Number((modelB.score / outB).toFixed(1))
      : null;

  const rawSpeedA = !modelA.isNonGenerative ? (effA.tokPerSec ?? modelA.tokPerSec) : null;
  const rawSpeedB = !modelB.isNonGenerative ? (effB.tokPerSec ?? modelB.tokPerSec) : null;

  const raceSpeedA = typeof rawSpeedA === "number" && rawSpeedA > 0 ? rawSpeedA : 65;
  const raceSpeedB = typeof rawSpeedB === "number" && rawSpeedB > 0 ? rawSpeedB : 65;

  const ctxNumA = parseContextNum(modelA.contextWindow);
  const ctxNumB = parseContextNum(modelB.contextWindow);

  const analysis = useMemo(() => {
    const scoreA =
      sameModality && typeof modelA.score === "number" ? modelA.score : null;
    const scoreB =
      sameModality && typeof modelB.score === "number" ? modelB.score : null;

    const qualityWinner =
      scoreA !== null && scoreB !== null && scoreA !== scoreB
        ? scoreA > scoreB
          ? modelA
          : modelB
        : scoreA !== null
        ? modelA
        : scoreB !== null
        ? modelB
        : null;

    const qualityRunnerUp =
      qualityWinner?.slug === modelA.slug
        ? modelB
        : qualityWinner?.slug === modelB.slug
        ? modelA
        : null;

    const scoreGap =
      scoreA !== null && scoreB !== null ? Math.abs(scoreA - scoreB).toFixed(1) : null;

    const qualityProof = !sameModality
      ? `Benchmark scores are not compared across different modalities (${modelA.modality} and ${modelB.modality}).`
      : qualityWinner && qualityRunnerUp && scoreGap && Number(scoreGap) > 0
        ? `${qualityWinner.name} leads by +${scoreGap} composite points (${fmtScore(
            qualityWinner.score
          )} vs ${fmtScore(qualityRunnerUp.score)})${
            typeof qualityWinner.elo === "number" && typeof qualityRunnerUp.elo === "number"
              ? ` and posts an Elo of ${qualityWinner.elo.toFixed(0)} vs ${qualityRunnerUp.elo.toFixed(
                  0
                )}`
              : ""
          }.`
        : scoreA !== null && scoreB !== null
        ? `Both models tie on composite benchmark score at ${fmtScore(scoreA)} points.`
        : `Composite benchmark score is ${fmtScore(scoreA)} for ${modelA.name} and ${fmtScore(
            scoreB
          )} for ${modelB.name}.`;

    const blendedTie =
      blendA !== null && blendB !== null && Math.abs(blendA - blendB) < 0.0001;
    const costWinner = blendedTie
      ? null
      : blendA !== null && blendB !== null
      ? blendA < blendB
        ? modelA
        : modelB
      : valA !== null && valB !== null && valA !== valB
      ? valA > valB
        ? modelA
        : modelB
      : null;

    const costRunnerUp =
      costWinner?.slug === modelA.slug
        ? modelB
        : costWinner?.slug === modelB.slug
        ? modelA
        : null;

    const winBlend = costWinner?.slug === modelA.slug ? blendA : blendB;
    const loseBlend = costWinner?.slug === modelA.slug ? blendB : blendA;
    const pctCheaper =
      winBlend !== null && loseBlend !== null && loseBlend > 0 && winBlend < loseBlend
        ? Math.round(((loseBlend - winBlend) / loseBlend) * 100)
        : null;

    const costProof = blendedTie
      ? `${modelA.name} and ${modelB.name} tie on 3:1 blended pricing at ${formatCurrency(blendA ?? loseBlend ?? 0)}/1M. Neither model is cheaper on this basis; compare cached-input and batch rates below.`
      : costWinner && costRunnerUp && winBlend !== null && loseBlend !== null
        ? `${costWinner.name} costs ${formatCurrency(winBlend)}/1M on a 3:1 blended basis versus ${formatCurrency(
            loseBlend
          )}/1M for ${costRunnerUp.name}${
            pctCheaper ? ` (${pctCheaper}% lower token spend)` : ""
          }, yielding ${
            costWinner.slug === modelA.slug
              ? valA !== null
                ? `${valA.toFixed(1)} pts/$`
                : "N/A"
              : valB !== null
              ? `${valB.toFixed(1)} pts/$`
              : "N/A"
          } output value.`
        : `3:1 blended API pricing is ${blendA !== null ? formatCurrency(blendA) : "N/A"}/1M for ${
            modelA.name
          } and ${blendB !== null ? formatCurrency(blendB) : "N/A"}/1M for ${modelB.name}.`;

    const speedWinner =
      typeof rawSpeedA === "number" && typeof rawSpeedB === "number" && rawSpeedA !== rawSpeedB
        ? rawSpeedA > rawSpeedB
          ? modelA
          : modelB
        : typeof rawSpeedA === "number"
        ? modelA
        : typeof rawSpeedB === "number"
        ? modelB
        : null;

    const speedRunnerUp =
      speedWinner?.slug === modelA.slug
        ? modelB
        : speedWinner?.slug === modelB.slug
        ? modelA
        : null;

    const winTps = speedWinner?.slug === modelA.slug ? rawSpeedA : rawSpeedB;
    const loseTps = speedWinner?.slug === modelA.slug ? rawSpeedB : rawSpeedA;
    const speedPctFaster =
      typeof winTps === "number" && typeof loseTps === "number" && loseTps > 0 && winTps > loseTps
        ? Math.round(((winTps - loseTps) / loseTps) * 100)
        : null;

    const speedProof =
      speedWinner && speedRunnerUp && typeof winTps === "number" && typeof loseTps === "number"
        ? `${speedWinner.name} generates ${winTps} tok/s compared to ${loseTps} tok/s for ${
            speedRunnerUp.name
          }${
            speedPctFaster ? ` (${speedPctFaster}% higher output throughput)` : ""
          }, cutting response time on longer generations.`
        : `Measured throughput is ${fmtSpeed(rawSpeedA, modelA.isNonGenerative)} for ${
            modelA.name
          } versus ${fmtSpeed(rawSpeedB, modelB.isNonGenerative)} for ${modelB.name}.`;

    const coA = sameModality && typeof modelA.co === "number" ? modelA.co : null;
    const coB = sameModality && typeof modelB.co === "number" ? modelB.co : null;
    const reA = sameModality && typeof modelA.re === "number" ? modelA.re : null;
    const reB = sameModality && typeof modelB.re === "number" ? modelB.re : null;

    const techScoreA = (coA ?? 0) + (reA ?? 0);
    const techScoreB = (coB ?? 0) + (reB ?? 0);

    const codingWinner = !sameModality
      ? null
      :
      (coA !== null || reA !== null || coB !== null || reB !== null) && techScoreA !== techScoreB
        ? techScoreA > techScoreB
          ? modelA
          : modelB
        : qualityWinner;

    const codingProof = !sameModality
      ? "Domain benchmark scores are not compared across different modalities."
      : coA !== null || coB !== null || reA !== null || reB !== null
        ? `${modelA.name} scores ${fmtMetric(coA)} in Coding (CO) and ${fmtMetric(
            reA
          )} in Reasoning (RE), compared to ${fmtMetric(coB)} (CO) and ${fmtMetric(reB)} (RE) for ${
            modelB.name
          }.`
        : `Domain sub-scores for Coding (CO) and Reasoning (RE) are ${fmtMetric(
            coA
          )}/${fmtMetric(reA)} vs ${fmtMetric(coB)}/${fmtMetric(reB)}.`;

    const contextProof =
      modelA.contextWindow || modelB.contextWindow
        ? `${modelA.name} supports ${modelA.contextWindow ?? "N/A"} context (${
            modelA.maxOutputTokens ?? "N/A"
          } max output) versus ${modelB.contextWindow ?? "N/A"} context (${
            modelB.maxOutputTokens ?? "N/A"
          } max output) for ${modelB.name}.`
        : "Context window specifications are listed in the technical table below.";

    // Elaborate, helpful, SEO & GEO-ready answer without a label header
    let elaborateLead = "";
    let elaborateDetail = "";

    if (qualityWinner && costWinner && qualityWinner.slug === costWinner.slug) {
      const other = qualityWinner.slug === modelA.slug ? modelB : modelA;
      elaborateLead = `${qualityWinner.name} is the stronger overall choice over ${other.name} for most production workloads, combining higher benchmark accuracy (${fmtScore(
        qualityWinner.score
      )} vs ${fmtScore(other.score)}) with lower 3:1 blended token pricing (${
        winBlend !== null ? formatCurrency(winBlend) : "N/A"
      }/1M vs ${loseBlend !== null ? formatCurrency(loseBlend) : "N/A"}/1M).`;
      elaborateDetail = `Because ${qualityWinner.name} outperforms ${other.name} on quality while costing less per blended million tokens, you get better output reliability without paying a price premium. Consider ${other.name} (${
        other.contextWindow ?? "N/A"
      } context, ${fmtSpeed(
        other.slug === modelA.slug ? rawSpeedA : rawSpeedB,
        other.slug === modelA.slug ? modelA.isNonGenerative : modelB.isNonGenerative
      )}) primarily when you need its specific context window, latency profile, or existing provider integration.`;
    } else if (qualityWinner && costWinner) {
      elaborateLead = `Pick ${qualityWinner.name} when accuracy, complex reasoning, or coding reliability matters most (${fmtScore(
        qualityWinner.score
      )} score), and pick ${costWinner.name} when controlling API cost at scale is your priority (${
        winBlend !== null ? formatCurrency(winBlend) : "N/A"
      }/1M 3:1 blended vs ${loseBlend !== null ? formatCurrency(loseBlend) : "N/A"}/1M${
        pctCheaper ? `, saving ${pctCheaper}% on token rates` : ""
      }).`;
      elaborateDetail = `In real-world deployments comparing ${modelA.name} (${provA.name}) and ${
        modelB.name
      } (${provB.name}), teams often pair both: send high-stakes planning, debugging, and agentic tool calls to ${
        qualityWinner.name
      }, while routing high-frequency lookups, summarization, and cost-sensitive traffic to ${
        costWinner.name
      }. Throughput stands at ${fmtSpeed(rawSpeedA, modelA.isNonGenerative)} for ${
        modelA.name
      } and ${fmtSpeed(rawSpeedB, modelB.isNonGenerative)} for ${modelB.name}, with context windows of ${
        modelA.contextWindow ?? "N/A"
      } and ${modelB.contextWindow ?? "N/A"}.`;
    } else {
      elaborateLead = `${modelA.name} (${provA.name}) and ${modelB.name} (${provB.name}) offer distinct cost, speed, and capability profiles across API workloads.`;
      elaborateDetail = `${modelA.name} prices at ${
        typeof inA === "number" ? formatCurrency(inA) : "N/A"
      } input and ${typeof outA === "number" ? formatCurrency(outA) : "N/A"} output per 1M tokens (${fmtSpeed(
        rawSpeedA,
        modelA.isNonGenerative
      )}), while ${modelB.name} prices at ${
        typeof inB === "number" ? formatCurrency(inB) : "N/A"
      } input and ${typeof outB === "number" ? formatCurrency(outB) : "N/A"} output per 1M tokens (${fmtSpeed(
        rawSpeedB,
        modelB.isNonGenerative
      )}).`;
    }

    return {
      elaborateLead,
      elaborateDetail,
      qualityWinner,
      qualityProof,
      costWinner,
      blendedTie,
      costProof,
      speedWinner,
      speedProof,
      codingWinner,
      codingProof,
      contextProof,
      pctCheaper,
      scoreGap,
    };
  }, [
    modelA,
    modelB,
    sameModality,
    provA.name,
    provB.name,
    inA,
    outA,
    inB,
    outB,
    blendA,
    blendB,
    valA,
    valB,
    rawSpeedA,
    rawSpeedB,
  ]);

  useEffect(() => {
    if (!isRacing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    startTimeRef.current = performance.now() - elapsedMs;
    const maxSpd = Math.max(raceSpeedA, raceSpeedB, 20);
    const baseDurationMs = 3600;
    const durationA = Math.max(1200, Math.round(baseDurationMs * (maxSpd / Math.max(raceSpeedA, 20))));
    const durationB = Math.max(1200, Math.round(baseDurationMs * (maxSpd / Math.max(raceSpeedB, 20))));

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
  }, [isRacing, scenario, raceSpeedA, raceSpeedB, elapsedMs]);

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
  }, [allModels, modelA.slug, modelB.slug, swapQuery]);

  const handleSwapSelect = (targetSlug: string) => {
    const a = swapTarget === "A" ? targetSlug : modelA.slug;
    const b = swapTarget === "B" ? targetSlug : modelB.slug;
    if (a === b) return;
    router.push(`/compare/${buildCanonicalSlug(a, b, allModels)}`);
  };

  const benchmarkDims = [
    {
      key: "co",
      label: "Coding & Software Engineering",
      code: "CO",
      meaning:
        "Code generation, multi-file debugging, refactoring, and automated unit test synthesis.",
      a: sameModality ? modelA.co : null,
      b: sameModality ? modelB.co : null,
    },
    {
      key: "re",
      label: "Multi-Step Reasoning",
      code: "RE",
      meaning:
        "Logical deduction, chain-of-thought planning, and complex constraint satisfaction.",
      a: sameModality ? modelA.re : null,
      b: sameModality ? modelB.re : null,
    },
    {
      key: "ag",
      label: "Agentic & Tool Calling",
      code: "AG",
      meaning:
        "Autonomous function calling, API orchestration, and multi-turn workflow execution.",
      a: sameModality ? modelA.ag : null,
      b: sameModality ? modelB.ag : null,
    },
    {
      key: "ma",
      label: "Quantitative & Math",
      code: "MA",
      meaning:
        "Symbolic math, quantitative modeling, and formal step-by-step problem solving.",
      a: sameModality ? modelA.ma : null,
      b: sameModality ? modelB.ma : null,
    },
    {
      key: "mm",
      label: "Multimodal Understanding",
      code: "MM",
      meaning:
        "Document layout parsing, chart interpretation, and visual-text reasoning.",
      a: sameModality ? modelA.mm : null,
      b: sameModality ? modelB.mm : null,
    },
    {
      key: "kn",
      label: "World & Domain Knowledge",
      code: "KN",
      meaning:
        "Factual recall across science, medicine, law, finance, and technical domains.",
      a: sameModality ? modelA.kn : null,
      b: sameModality ? modelB.kn : null,
    },
    {
      key: "ml",
      label: "Multilingual Fluency",
      code: "ML",
      meaning:
        "Cross-lingual comprehension, translation fidelity, and non-English reasoning.",
      a: sameModality ? modelA.ml : null,
      b: sameModality ? modelB.ml : null,
    },
    {
      key: "if",
      label: "Instruction Following",
      code: "IF",
      meaning:
        "Strict adherence to JSON schemas, formatting rules, and negative constraints.",
      a: sameModality ? modelA.if : null,
      b: sameModality ? modelB.if : null,
    },
  ];

  const relatedMatchups = useMemo(() => {
    const list: { slug: string; label: string; meta: string }[] = [];
    for (const m of allModels) {
      if (!isActivelyTrackedModel(m) || m.slug === modelA.slug || m.slug === modelB.slug) continue;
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

  const specRows: {
    label: string;
    meaning: string;
    a: string;
    b: string;
    win: "A" | "B" | "none";
  }[] = [
    {
      label: "Composite Benchmark Score",
      meaning:
        "Weighted aggregate accuracy across coding, reasoning, knowledge, and agent evaluations (higher is better).",
      a: sameModality ? fmtScore(modelA.score) : "Not comparable",
      b: sameModality ? fmtScore(modelB.score) : "Not comparable",
      win:
        sameModality &&
        typeof modelA.score === "number" &&
        typeof modelB.score === "number" &&
        modelA.score !== modelB.score
          ? modelA.score > modelB.score
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Efficiency Value (Score / $ Output)",
      meaning:
        "Composite benchmark points earned per $1.00 of output token spend (higher means better intelligence per dollar).",
      a: valA !== null ? `${valA.toFixed(1)} pts/$` : "N/A",
      b: valB !== null ? `${valB.toFixed(1)} pts/$` : "N/A",
      win: valA !== null && valB !== null && valA !== valB ? (valA > valB ? "A" : "B") : "none",
    },
    {
      label: "Input Token Rate (per 1M)",
      meaning:
        "Cost per 1,000,000 uncached prompt tokens sent to the model API (lower is cheaper).",
      a: typeof inA === "number" ? formatCurrency(inA) : "N/A",
      b: typeof inB === "number" ? formatCurrency(inB) : "N/A",
      win:
        typeof inA === "number" && typeof inB === "number" && inA !== inB
          ? inA < inB
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Output Token Rate (per 1M)",
      meaning:
        "Cost per 1,000,000 generated completion and reasoning tokens (lower is cheaper).",
      a: typeof outA === "number" ? formatCurrency(outA) : "N/A",
      b: typeof outB === "number" ? formatCurrency(outB) : "N/A",
      win:
        typeof outA === "number" && typeof outB === "number" && outA !== outB
          ? outA < outB
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "3:1 Blended Rate (per 1M)",
      meaning:
        "Weighted average assuming 3 input tokens per 1 output token: (3 × Input + Output) ÷ 4.",
      a: blendA !== null ? formatCurrency(blendA) : "N/A",
      b: blendB !== null ? formatCurrency(blendB) : "N/A",
      win: blendA !== null && blendB !== null && blendA !== blendB ? (blendA < blendB ? "A" : "B") : "none",
    },
    {
      label: "Cached Input Rate (per 1M)",
      meaning:
        "Discounted rate per 1,000,000 repeated context tokens served from prompt cache.",
      a:
        typeof modelA.cachedInputPer1M === "number"
          ? formatCurrency(modelA.cachedInputPer1M)
          : "N/A",
      b:
        typeof modelB.cachedInputPer1M === "number"
          ? formatCurrency(modelB.cachedInputPer1M)
          : "N/A",
      win:
        typeof modelA.cachedInputPer1M === "number" &&
        typeof modelB.cachedInputPer1M === "number" &&
        modelA.cachedInputPer1M !== modelB.cachedInputPer1M
          ? modelA.cachedInputPer1M < modelB.cachedInputPer1M
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Output Throughput (tok/s)",
      meaning:
        "Sustained generation speed in tokens per second once streaming starts (higher is faster).",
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
      meaning:
        "Maximum combined prompt and completion tokens supported in a single request.",
      a: modelA.contextWindow ?? "N/A",
      b: modelB.contextWindow ?? "N/A",
      win:
        ctxNumA !== null && ctxNumB !== null && ctxNumA !== ctxNumB
          ? ctxNumA > ctxNumB
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Max Output Tokens",
      meaning: "Hard limit on generated tokens returned per response.",
      a: modelA.maxOutputTokens ?? "N/A",
      b: modelB.maxOutputTokens ?? "N/A",
      win: "none",
    },
    {
      label: "Selected Endpoint",
      meaning: "Active routing endpoint used for token pricing and speed figures.",
      a: effA.host,
      b: effB.host,
      win: "none",
    },
    {
      label: "Standard vs Cached vs Batch (30-day)",
      meaning:
        "Monthly spend at current sliders: standard rates, cached rate with your cache-hit %, and batch rate with each model's listed discount. Equal totals are reported as a tie.",
      a: `${effA.monthlyTotalCost !== null ? formatCurrency(effA.monthlyTotalCost) : "N/A"} cached · ${effA.batchDiscount !== null && effA.batchDiscount !== undefined ? `batch −${Math.round(effA.batchDiscount * 100)}%` : "no batch discount"}`,
      b: `${effB.monthlyTotalCost !== null ? formatCurrency(effB.monthlyTotalCost) : "N/A"} cached · ${effB.batchDiscount !== null && effB.batchDiscount !== undefined ? `batch −${Math.round(effB.batchDiscount * 100)}%` : "no batch discount"}`,
      win:
        effA.monthlyTotalCost !== null &&
        effB.monthlyTotalCost !== null &&
        Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost) >= 0.01
          ? effA.monthlyTotalCost < effB.monthlyTotalCost
            ? "A"
            : "B"
          : "none",
    },
  ];

  const monthlyDiff =
    effA.monthlyTotalCost !== null && effB.monthlyTotalCost !== null
      ? Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost)
      : null;
  const cheaperMonthlyModel =
    effA.monthlyTotalCost !== null &&
    effB.monthlyTotalCost !== null &&
    Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost) >= 0.01
      ? effA.monthlyTotalCost < effB.monthlyTotalCost
        ? modelA
        : modelB
      : null;

  return (
    <div className="bg-[#fffbf5] text-stone-900">
      {/* Sticky section sub-nav on mobile/tablet (single-row scroll);
          the desktop side rail below carries the same sections. */}
      <div className="sticky top-[calc(4rem+var(--site-banner-offset))] z-30 border-b border-stone-200/80 bg-[#fffbf5]/95 backdrop-blur-md lg:hidden">
        <ModelStickyNav items={NAV_ITEMS} actions={NAV_ACTIONS} ariaLabel="Comparison sections" />
      </div>
      <div className="mx-auto flex flex-col lg:flex-row">
        {/* Left Navigation Rail matching /models/[slug] */}
        <FixedSideRail className="hidden lg:block">
          <div className="space-y-3">
            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs lg:block space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <ProviderMark provider={provA.name} providerSlug={provA.slug} size="sm" />
                {!sameProvider ? (
                  <>
                    <span className="font-mono text-[10px] font-bold text-stone-600">/</span>
                    <ProviderMark provider={provB.name} providerSlug={provB.slug} size="sm" />
                  </>
                ) : null}
              </div>
              <div className="text-xs font-extrabold text-stone-900 leading-snug">
                {modelA.name} vs {modelB.name}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-stone-500">
                <span>Score {fmtScore(modelA.score)}</span>
                <span>Score {fmtScore(modelB.score)}</span>
              </div>
            </div>

            <ModelStickyNav items={NAV_ITEMS} actions={NAV_ACTIONS} variant="rail" ariaLabel="Comparison sections" />

            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs lg:block space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Inspect Models
              </div>
              <div className="flex flex-col gap-1.5 text-xs">
                <Link
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelA.name} Specs →
                </Link>
                <Link
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelB.name} Specs →
                </Link>
                <Link
                  href={`/cost/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelA.name} Cost Calculator →
                </Link>
                <Link
                  href={`/cost/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 font-semibold text-stone-800 hover:border-amber-400 hover:bg-amber-50/60"
                >
                  {modelB.name} Cost Calculator →
                </Link>
              </div>
            </div>
          </div>
        </FixedSideRail>

        {/* Main Content Column */}
        <div className="w-full flex-1 px-4 py-6 sm:px-8 lg:pl-[268px] lg:pr-8">
          <div className="mx-auto max-w-5xl space-y-8">
            {!sameModality ? (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
              >
                <strong>Different modalities:</strong> {modelA.name} is {modelA.modality} and{' '}
                {modelB.name} is {modelB.modality}. Benchmark scores and domain metrics are not
                compared across modalities.
              </div>
            ) : null}

            {/* 1. OVERVIEW & ELABORATE ANSWER */}
            <section
              id="overview"
              data-geo-facts="true"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <ProviderMark provider={provA.name} providerSlug={provA.slug} size="md" />
                  {!sameProvider ? (
                    <>
                      <span className="font-mono text-xs font-bold text-stone-600">/</span>
                      <ProviderMark provider={provB.name} providerSlug={provB.slug} size="md" />
                    </>
                  ) : null}
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-0.5 font-mono text-[11px] font-semibold text-stone-700">
                    Head-to-Head Comparison
                  </span>
                </div>
                <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
              </div>

              <div className="space-y-4">
                {/* Not an h1: the server page renders the route's single h1. */}
                <p className="text-2xl sm:text-4xl font-black tracking-tight text-stone-950">
                  {modelA.name} vs {modelB.name}
                </p>

                {/* Unlabeled, clean, elaborate answer block for users, SEO, and GEO */}
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-4 sm:p-6 space-y-2.5 border-l-4 border-l-emerald-700">
                  <p className="text-sm sm:text-base font-bold text-stone-950 leading-relaxed">
                    {analysis.elaborateLead}
                  </p>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {analysis.elaborateDetail}
                  </p>
                </div>
              </div>

              {/* 6-Tile KPI Strip matching /models/[slug] */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">Benchmark Score</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-stone-950">
                    {sameModality
                      ? `${fmtScore(modelA.score)} vs ${fmtScore(modelB.score)}`
                      : "Not comparable"}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">Input / 1M</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-stone-950">
                    {typeof inA === "number" ? formatCurrency(inA) : "N/A"}{" "}
                    <span className="font-normal text-stone-600">vs</span>{" "}
                    {typeof inB === "number" ? formatCurrency(inB) : "N/A"}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">Output / 1M</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-stone-950">
                    {typeof outA === "number" ? formatCurrency(outA) : "N/A"}{" "}
                    <span className="font-normal text-stone-600">vs</span>{" "}
                    {typeof outB === "number" ? formatCurrency(outB) : "N/A"}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">3:1 Blended / 1M</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-emerald-900">
                    {blendA !== null ? formatCurrency(blendA) : "N/A"}{" "}
                    <span className="font-normal text-stone-600">vs</span>{" "}
                    {blendB !== null ? formatCurrency(blendB) : "N/A"}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">Throughput</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-stone-950">
                    {fmtSpeed(rawSpeedA, modelA.isNonGenerative)}{" "}
                    <span className="font-normal text-stone-600">vs</span>{" "}
                    {fmtSpeed(rawSpeedB, modelB.isNonGenerative)}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="text-[11px] font-semibold text-stone-500">Context Window</div>
                  <div className="mt-1 font-mono text-xs sm:text-sm font-extrabold text-stone-950">
                    {modelA.contextWindow ?? "N/A"}{" "}
                    <span className="font-normal text-stone-600">vs</span>{" "}
                    {modelB.contextWindow ?? "N/A"}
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
                    aria-pressed={swapTarget === "A"}
                    onClick={() => setSwapTarget("A")}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1.5 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                      swapTarget === "A"
                        ? "bg-stone-900 text-white"
                        : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    {modelA.name}
                  </button>
                  <button
                    type="button"
                    aria-pressed={swapTarget === "B"}
                    onClick={() => setSwapTarget("B")}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1.5 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                      swapTarget === "B"
                        ? "bg-stone-900 text-white"
                        : "bg-white text-stone-700 border border-stone-200"
                    }`}
                  >
                    {modelB.name}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-600 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={swapQuery}
                      onChange={(e) => setSwapQuery(e.target.value)}
                      placeholder="Filter models..."
                      aria-label="Filter models to swap"
                      className="min-h-[40px] w-full sm:w-48 rounded-xl border border-stone-300 bg-white pl-8 pr-3 text-xs text-stone-900"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {swapCandidates.slice(0, 3).map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => handleSwapSelect(c.slug)}
                        className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:border-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        vs {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 2. MULTI-DIMENSIONAL WINNERS WITH PROOF */}
            <section
              id="winners"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Category Winners &amp; Proof
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-stone-950">
                  Dimension-by-Dimension Breakdown
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  Each winner below is backed by benchmark scores, 3:1 blended token pricing, and measured throughput.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      <Trophy className="w-4 h-4 text-emerald-700" />
                      Overall Benchmark Winner
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                      {!sameModality
                        ? "Not comparable"
                        : analysis.qualityWinner
                        ? analysis.qualityWinner.name
                        : "Pending"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                    <strong>Evidence:</strong> {analysis.qualityProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      <DollarSign className="w-4 h-4 text-emerald-700" />
                      Cost &amp; Token Value Winner
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                      {analysis.blendedTie
                        ? "Tied pricing"
                        : analysis.costWinner
                        ? analysis.costWinner.name
                        : "Comparable"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                    <strong>Evidence:</strong> {analysis.costProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      <Gauge className="w-4 h-4 text-emerald-700" />
                      Throughput &amp; Speed Winner
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                      {analysis.speedWinner ? analysis.speedWinner.name : "Comparable"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                    <strong>Evidence:</strong> {analysis.speedProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      <Code2 className="w-4 h-4 text-emerald-700" />
                      Coding &amp; Reasoning Winner
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-950">
                      {!sameModality
                        ? "Not comparable"
                        : analysis.codingWinner
                        ? analysis.codingWinner.name
                        : "Pending"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                    <strong>Evidence:</strong> {analysis.codingProof}
                  </p>
                </div>
              </div>
            </section>

            {/* 3. DETAILED EDITORIAL & TECHNICAL ANALYSIS */}
            <section
              id="analysis"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-800" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    In-Depth Evaluation
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-stone-950">
                    Detailed Analysis: {modelA.name} vs {modelB.name}
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs sm:text-sm text-stone-800 leading-relaxed">
                <article className="rounded-2xl border border-stone-200/80 bg-[#fffbf5] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-stone-950 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-emerald-800" />
                    1. Token Economics &amp; Scaling Cost
                  </h3>
                  <p>
                    {analysis.costProof} In production workloads where prompt-to-completion ratios exceed 3:1 (such as RAG pipelines, document review, and multi-turn agents), input token efficiency and prompt caching discounts dominate monthly infrastructure spend. {analysis.contextProof}
                  </p>
                </article>

                <article className="rounded-2xl border border-stone-200/80 bg-[#fffbf5] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-stone-950 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-800" />
                    2. Reasoning, Coding &amp; Agent Reliability
                  </h3>
                  <p>
                    {analysis.qualityProof} {analysis.codingProof} Higher coding and agentic scores translate directly into fewer retry loops, cleaner JSON schema compliance, and lower total token waste when orchestrating autonomous multi-step tool calls.
                  </p>
                </article>

                <article className="rounded-2xl border border-stone-200/80 bg-[#fffbf5] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-stone-950 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-800" />
                    3. Deployment &amp; Workload Fit
                  </h3>
                  <p>
                    <strong>When to deploy {modelA.name}:</strong>{" "}
                    {modelA.bestFor ||
                      `Best suited when you prioritize ${provA.name}'s ecosystem, ${fmtScore(
                        modelA.score
                      )} benchmark accuracy, and ${modelA.contextWindow ?? "standard"} context capacity.`}{" "}
                    <strong>When to deploy {modelB.name}:</strong>{" "}
                    {modelB.bestFor ||
                      `Best suited when you prioritize ${provB.name}'s API routing, ${fmtScore(
                        modelB.score
                      )} benchmark performance, and ${fmtSpeed(
                        rawSpeedB,
                        modelB.isNonGenerative
                      )} throughput.`}
                  </p>
                </article>
              </div>
            </section>

            {/* 4. INTERACTIVE SIMULATORS & LIVE STREAMING RACE */}
            <section
              id="live-arena"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Interactive Simulators
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-stone-950">
                    Live Throughput Race &amp; 30-Day API Spend Simulator
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 mt-1">
                    Simulate real-time token generation speed and calculate 30-day API bills for {modelA.name} vs {modelB.name} across realistic production traffic profiles.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={startRace}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isRacing ? "Running..." : "Run Live Race"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetRace}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {TASK_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setScenarioId(sc.id);
                        resetRace();
                      }}
                      className={`inline-flex min-h-[40px] items-center rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        scenarioId === sc.id
                          ? "bg-stone-900 text-white"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      {sc.title}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-stone-600">
                  <strong>Simulated Activity ({scenario.title}):</strong> {scenario.workloadSummary}
                </p>
              </div>

              <div className="rounded-2xl bg-[#fffbf5] border border-stone-200/80 px-4 py-3 text-xs text-stone-700">
                <span className="font-bold text-stone-900">Benchmark Task Prompt:</span>{" "}
                {scenario.prompt}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-stone-200 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-stone-900">{modelA.name}</span>
                    <span className="font-mono text-xs font-bold text-emerald-800">
                      {fmtSpeed(rawSpeedA, modelA.isNonGenerative)}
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
                      Output: {Math.round(progressA * scenario.outputTokens)} /{" "}
                      {scenario.outputTokens} tokens
                    </span>
                    <span>
                      Est. req cost: {liveEstCostA !== null ? formatCurrency(liveEstCostA) : "N/A"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 p-4 space-y-3 bg-white">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-stone-900">{modelB.name}</span>
                    <span className="font-mono text-xs font-bold text-stone-800">
                      {fmtSpeed(rawSpeedB, modelB.isNonGenerative)}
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
                      Output: {Math.round(progressB * scenario.outputTokens)} /{" "}
                      {scenario.outputTokens} tokens
                    </span>
                    <span>
                      Est. req cost: {liveEstCostB !== null ? formatCurrency(liveEstCostB) : "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 30-Day Workload Calculator */}
              <div className="pt-5 border-t border-stone-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-stone-900">
                      30-Day Production API Cost Simulator ({modelA.name} vs {modelB.name})
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {WORKLOAD_PRESETS.find((p) => p.id === activePreset)?.description}
                    </p>
                  </div>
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
                      <span className="font-mono">{callsPerDay.toLocaleString('en-US')}</span>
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
                      <span>Input Tokens / Call</span>
                      <span className="font-mono">{inputTokensPerCall.toLocaleString('en-US')}</span>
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
                      <span>Output Tokens / Call</span>
                      <span className="font-mono">{outputTokensPerCall.toLocaleString('en-US')}</span>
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
                      <span>Prompt Cache Hit %</span>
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

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
                    <div className="text-xs font-bold text-stone-600">{modelA.name} (30-Day Spend)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-stone-950">
                      {effA.monthlyTotalCost !== null
                        ? formatCurrency(effA.monthlyTotalCost)
                        : "N/A"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">routed via {effA.host}</div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
                    <div className="text-xs font-bold text-stone-600">{modelB.name} (30-Day Spend)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-stone-950">
                      {effB.monthlyTotalCost !== null
                        ? formatCurrency(effB.monthlyTotalCost)
                        : "N/A"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-0.5">routed via {effB.host}</div>
                  </div>
                  <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 border-l-4 border-l-emerald-700">
                    <div className="text-xs font-bold text-emerald-950">30-Day Cost Summary</div>
                    <p className="mt-1 text-xs font-semibold text-stone-900 leading-relaxed">
                      {cheaperMonthlyModel && monthlyDiff !== null
                        ? `At ${callsPerDay.toLocaleString('en-US')} requests/day (${inputTokensPerCall.toLocaleString('en-US')} in / ${outputTokensPerCall.toLocaleString('en-US')} out, ${cacheHitPercent}% cache), ${
                            cheaperMonthlyModel.name
                          } saves ${formatCurrency(monthlyDiff)} per month.`
                        : `Both models incur comparable monthly spend at ${callsPerDay.toLocaleString('en-US')} requests/day.`}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 5. BENCHMARKS */}
            <section
              id="benchmarks"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Evaluated Capabilities
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-stone-950">
                  Domain Benchmark Comparison (What Each Score Measures)
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  {sameModality
                    ? `Every domain metric below is normalized on a 0–100 scale so engineering teams can see where ${modelA.name} or ${modelB.name} holds an advantage.`
                    : "Domain benchmark scores are omitted because these models use different modalities."}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {benchmarkDims.map((d) => {
                  const vA = typeof d.a === "number" && Number.isFinite(d.a) ? d.a : null;
                  const vB = typeof d.b === "number" && Number.isFinite(d.b) ? d.b : null;
                  const maxD = Math.max(vA ?? 0, vB ?? 0, 100);
                  const wA = vA !== null ? Math.min(100, Math.max(4, (vA / maxD) * 100)) : 0;
                  const wB = vB !== null ? Math.min(100, Math.max(4, (vB / maxD) * 100)) : 0;

                  return (
                    <div
                      key={d.key}
                      className="rounded-2xl border border-stone-200/80 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-stone-900">
                        <span>
                          {d.label} <span className="font-mono text-stone-500">({d.code})</span>
                        </span>
                        <span className="font-mono text-stone-800">
                          {vA ?? "N/A"} vs {vB ?? "N/A"}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 leading-relaxed">{d.meaning}</p>
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-mono text-stone-700">
                          <span>{modelA.name}</span>
                          <span>{vA ?? "N/A"}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-700"
                            style={{ width: `${wA}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-stone-700">
                          <span>{modelB.name}</span>
                          <span>{vB ?? "N/A"}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-stone-700"
                            style={{ width: `${wB}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 6. SPECS & PRICING TABLE */}
            <section
              id="specs"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-4"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Technical &amp; Billing Matrix
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-stone-950">
                  Full Specifications, Pricing &amp; Metric Definitions
                </h2>
                <p className="text-xs sm:text-sm text-stone-600 mt-1">
                  Each row below defines the exact billing or performance metric alongside verified values for {modelA.name} and {modelB.name}.
                </p>
              </div>

              <div className="rounded-2xl border border-stone-300">
                <table className="w-full text-left border-collapse">
                  <caption className="sr-only">
                    Detailed comparison of {modelA.name} and {modelB.name} specifications, API token pricing, and metric definitions.
                  </caption>
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#fffbf5] text-xs font-bold text-stone-900">
                      <th scope="col" className="py-3.5 px-4">
                        Metric &amp; Definition
                      </th>
                      <th scope="col" className="py-3.5 px-4">
                        {modelA.name}
                      </th>
                      <th scope="col" className="py-3.5 px-4">
                        {modelB.name}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200/80 text-xs sm:text-sm">
                    {specRows.map((r) => (
                      <tr key={r.label}>
                        <th scope="row" className="py-3.5 px-4 font-sans text-left align-top">
                          <div className="font-bold text-stone-900">{r.label}</div>
                          <div className="mt-0.5 text-[11px] font-normal text-stone-600 leading-snug max-w-md">
                            {r.meaning}
                          </div>
                        </th>
                        <td
                          className={`py-3.5 px-4 font-mono align-top ${
                            r.win === "A"
                              ? "bg-emerald-50/70 font-bold text-emerald-950"
                              : "text-stone-900"
                          }`}
                        >
                          {r.a}
                          {r.win === "A" ? (
                            <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                              Better
                            </span>
                          ) : null}
                        </td>
                        <td
                          className={`py-3.5 px-4 font-mono align-top ${
                            r.win === "B"
                              ? "bg-emerald-50/70 font-bold text-emerald-950"
                              : "text-stone-900"
                          }`}
                        >
                          {r.b}
                          {r.win === "B" ? (
                            <span className="ml-2 inline-block rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                              Better
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 7. RELATED COMPARISONS & PROVIDER HUBS */}
            <section
              id="peers"
              className="scroll-mt-subnav rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-4"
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
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {provA.name} API Pricing
                </Link>
                {!sameProvider ? (
                  <Link
                    href={`/providers/${provB.slug}`}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                  >
                    {provB.name} API Pricing
                  </Link>
                ) : null}
                <Link
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {modelA.name} Specs
                </Link>
                <Link
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {modelB.name} Specs
                </Link>
                <Link
                  href={`/cost/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {modelA.name} Cost Calculator
                </Link>
                <Link
                  href={`/cost/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  {modelB.name} Cost Calculator
                </Link>
                <Link
                  href="/leaderboard"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  Full Leaderboard
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-1.5 font-semibold text-stone-800 hover:border-stone-400"
                >
                  Cost Calculator
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
