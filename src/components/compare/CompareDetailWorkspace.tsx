"use client";
import { higherPair, workloadValue } from "../../lib/ranking";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isActivelyTrackedModel, loadCatalogIndex } from "@/lib/catalogClient";
import type { EndpointSelectionMode } from "@/lib/endpointPricing";
import {
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
} from "@/lib/compareEngine";
import {
  evaluateComparisonCompatibility,
  formatVerifiedModelPricing,
  isInputOnlyTokenModel,
} from "@/lib/comparisonModality";
import { pricingUnitLabel } from "@/lib/modelTypes";
import { formatCurrency } from "@/lib/pricingEngine";
import { normalizeProvider } from "@/lib/taxonomy";
import { ModelStickyNav, type NavItem } from "@/components/models/ModelStickyNav";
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

interface SwapCandidate {
  slug: string;
  name: string;
  provider: string;
}

interface RelatedMatchupItem {
  slug: string;
  href: string;
  label: string;
  meta: string;
}

interface CompareDetailWorkspaceProps {
  modelA: CompareModelProjection;
  modelB: CompareModelProjection;
  relatedMatchups: RelatedMatchupItem[];
  quickSwapCandidates: SwapCandidate[];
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

export const CompareDetailWorkspace: React.FC<CompareDetailWorkspaceProps> = ({
  modelA,
  modelB,
  relatedMatchups,
  quickSwapCandidates,
}) => {
  const router = useRouter();
  const provA = normalizeProvider(modelA.provider);
  const provB = normalizeProvider(modelB.provider);
  const sameProvider = provA.slug === provB.slug;
  const compat = evaluateComparisonCompatibility(modelA, modelB);
  const sameModality = compat.compatible;
  const inputOnlyA = isInputOnlyTokenModel(modelA);
  const inputOnlyB = isInputOnlyTokenModel(modelB);

  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>("cheapest");
  const [activePreset, setActivePreset] = useState<WorkloadPresetId>("rag");
  const [callsPerDay, setCallsPerDay] = useState<number>(5000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(6400);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(1600);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(35);

  const [swapTarget, setSwapTarget] = useState<"A" | "B">("B");
  const [swapQuery, setSwapQuery] = useState<string>("");
  const [lazySwapModels, setLazySwapModels] = useState<SwapCandidate[] | null>(null);
  const swapLoadRequestedRef = useRef<boolean>(false);

  const ensureSwapCatalogLoaded = () => {
    if (swapLoadRequestedRef.current) return;
    swapLoadRequestedRef.current = true;
    void loadCatalogIndex()
      .then((entries) => {
        setLazySwapModels(
          entries
            .filter((m) => isActivelyTrackedModel(m))
            .map((m) => ({
              slug: m.slug,
              name: m.name || m.slug,
              provider: m.provider || "Other",
            }))
        );
      })
      .catch(() => {
        // Keep quickSwapCandidates fallback if fetch fails
      });
  };

  const [scenarioId, setScenarioId] = useState<TaskScenarioId>("coding");
  const [isRacing, setIsRacing] = useState<boolean>(false);
  const [progressA, setProgressA] = useState<number>(0);
  const [progressB, setProgressB] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const scenario = useMemo(
    () => TASK_SCENARIOS.find((s) => s.id === scenarioId) || TASK_SCENARIOS[0],
    [scenarioId]
  );

  const evalA = useMemo(
    () =>
      evaluateModelForCompareWorkload(
        modelA,
        {
          monthlyInputTokens: callsPerDay * 30 * inputTokensPerCall,
          monthlyOutputTokens: modelA.isNonGenerative ? 0 : callsPerDay * 30 * outputTokensPerCall,
          inputTokensPerCall,
          outputTokensPerCall: modelA.isNonGenerative ? 0 : outputTokensPerCall,
          cacheHitPercent,
          batchPercent: 0,
        },
        endpointMode
      ),
    [modelA, endpointMode, callsPerDay, inputTokensPerCall, outputTokensPerCall, cacheHitPercent]
  );

  const evalB = useMemo(
    () =>
      evaluateModelForCompareWorkload(
        modelB,
        {
          monthlyInputTokens: callsPerDay * 30 * inputTokensPerCall,
          monthlyOutputTokens: modelB.isNonGenerative ? 0 : callsPerDay * 30 * outputTokensPerCall,
          inputTokensPerCall,
          outputTokensPerCall: modelB.isNonGenerative ? 0 : outputTokensPerCall,
          cacheHitPercent,
          batchPercent: 0,
        },
        endpointMode
      ),
    [modelB, endpointMode, callsPerDay, inputTokensPerCall, outputTokensPerCall, cacheHitPercent]
  );

  const effA = useMemo(() => {
    const active = evalA.activeEndpoint;
    const official = evalA.deployments.find((d) => d.providerType === "Official API") ?? evalA.deployments[0];
    const savingsPercent =
      active.monthlyCost !== null &&
      official?.monthlyCost != null &&
      official.monthlyCost > 0 &&
      active.monthlyCost < official.monthlyCost - 0.0001
        ? Math.max(1, Math.round(((official.monthlyCost - active.monthlyCost) / official.monthlyCost) * 100))
        : 0;
    return {
      host: active.host,
      providerType: active.providerType,
      inputPer1M: active.inputPer1M,
      outputPer1M: active.outputPer1M,
      cachedInputPer1M: active.cachedInputPer1M,
      batchDiscount: active.batchDiscount,
      tokPerSec: active.tokPerSec,
      latencyMs: active.latencyMs,
      monthlyTotalCost: active.monthlyCost,
      isCheapestThirdParty: active.providerType !== "Official API",
      savingsPercent,
      endpointCount: evalA.deployments.length,
    };
  }, [evalA]);

  const effB = useMemo(() => {
    const active = evalB.activeEndpoint;
    const official = evalB.deployments.find((d) => d.providerType === "Official API") ?? evalB.deployments[0];
    const savingsPercent =
      active.monthlyCost !== null &&
      official?.monthlyCost != null &&
      official.monthlyCost > 0 &&
      active.monthlyCost < official.monthlyCost - 0.0001
        ? Math.max(1, Math.round(((official.monthlyCost - active.monthlyCost) / official.monthlyCost) * 100))
        : 0;
    return {
      host: active.host,
      providerType: active.providerType,
      inputPer1M: active.inputPer1M,
      outputPer1M: active.outputPer1M,
      cachedInputPer1M: active.cachedInputPer1M,
      batchDiscount: active.batchDiscount,
      tokPerSec: active.tokPerSec,
      latencyMs: active.latencyMs,
      monthlyTotalCost: active.monthlyCost,
      isCheapestThirdParty: active.providerType !== "Official API",
      savingsPercent,
      endpointCount: evalB.deployments.length,
    };
  }, [evalB]);

  const inA = effA.inputPer1M ?? modelA.inputPer1M;
  const outA = effA.outputPer1M ?? modelA.outputPer1M;
  const inB = effB.inputPer1M ?? modelB.inputPer1M;
  const outB = effB.outputPer1M ?? modelB.outputPer1M;

  const blendA =
    compat.isTextPair &&
    modelA.pricingUnit === "per_1m_tokens" &&
    typeof inA === "number" &&
    typeof outA === "number"
      ? (3 * inA + outA) / 4
      : null;
  const blendB =
    compat.isTextPair &&
    modelB.pricingUnit === "per_1m_tokens" &&
    typeof inB === "number" &&
    typeof outB === "number"
      ? (3 * inB + outB) / 4
      : null;

  const valA = compat.isTextPair && modelA.pricingUnit === "per_1m_tokens"
    ? workloadValue(modelA.score, inA, outA) : null;
  const valB = compat.isTextPair && modelB.pricingUnit === "per_1m_tokens"
    ? workloadValue(modelB.score, inB, outB) : null;

  const rawSpeedA = !modelA.isNonGenerative ? (effA.tokPerSec ?? modelA.tokPerSec) : null;
  const rawSpeedB = !modelB.isNonGenerative ? (effB.tokPerSec ?? modelB.tokPerSec) : null;

  const raceSpeedA = typeof rawSpeedA === "number" && rawSpeedA > 0 ? rawSpeedA : 0;
  const raceSpeedB = typeof rawSpeedB === "number" && rawSpeedB > 0 ? rawSpeedB : 0;
  const canRace = compat.isTextPair && raceSpeedA > 0 && raceSpeedB > 0;

  const ctxNumA = parseContextNum(modelA.contextWindow);
  const ctxNumB = parseContextNum(modelB.contextWindow);

  const analysis = useMemo(() => {
    const scoreA =
      compat.isTextPair && typeof modelA.score === "number" ? modelA.score : null;
    const scoreB =
      compat.isTextPair && typeof modelB.score === "number" ? modelB.score : null;

    const qualityWinner = higherPair(scoreA, scoreB, modelA, modelB);

    const qualityRunnerUp =
      qualityWinner?.slug === modelA.slug
        ? modelB
        : qualityWinner?.slug === modelB.slug
        ? modelA
        : null;

    const scoreGap =
      scoreA !== null && scoreB !== null ? Math.abs(scoreA - scoreB).toFixed(1) : null;

    const qualityProof = !sameModality
      ? `Benchmark scores are not compared across different model categories (${compat.labelA} and ${compat.labelB}).`
      : compat.isNonTextSameTask
      ? `Composite text-LLM benchmarks do not apply to ${compat.labelA.toLowerCase()} models.`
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

    const cmpA = compat.isEmbeddingPair ? (typeof inA === "number" ? inA : null) : blendA;
    const cmpB = compat.isEmbeddingPair ? (typeof inB === "number" ? inB : null) : blendB;

    const blendedTie =
      cmpA !== null && cmpB !== null && Math.abs(cmpA - cmpB) < 0.0001;
    const costWinner = blendedTie
      ? null
      : cmpA !== null && cmpB !== null
      ? cmpA < cmpB
        ? modelA
        : modelB
      : null;

    const costRunnerUp =
      costWinner?.slug === modelA.slug
        ? modelB
        : costWinner?.slug === modelB.slug
        ? modelA
        : null;

    const winBlend = costWinner?.slug === modelA.slug ? cmpA : cmpB;
    const loseBlend = costWinner?.slug === modelA.slug ? cmpB : cmpA;
    const pctCheaper =
      winBlend !== null && loseBlend !== null && loseBlend > 0 && winBlend < loseBlend
        ? Math.round(((loseBlend - winBlend) / loseBlend) * 100)
        : null;

    const priceSummary = (m: CompareModelProjection) =>
      m.modalityPricingSummary ||
      formatVerifiedModelPricing(
        {
          ...m,
          inputPer1M: m.slug === modelA.slug ? inA : inB,
          outputPer1M: m.slug === modelA.slug ? outA : outB,
        },
        (n) => formatCurrency(n),
      );

    let costProof: string;
    if (!sameModality) {
      costProof = `${modelA.name} (${compat.labelA}) lists ${priceSummary(modelA)} and ${modelB.name} (${compat.labelB}) lists ${priceSummary(modelB)}. Blended token cost is not comparable across different categories.`;
    } else if (compat.isEmbeddingPair) {
      costProof = blendedTie
        ? `${modelA.name} and ${modelB.name} tie on embedding input pricing at ${formatCurrency(cmpA ?? 0)}/1M input tokens.`
        : costWinner && costRunnerUp && winBlend !== null && loseBlend !== null
        ? `${costWinner.name} costs ${formatCurrency(winBlend)}/1M input tokens versus ${formatCurrency(loseBlend)}/1M for ${costRunnerUp.name}${pctCheaper ? ` (${pctCheaper}% lower input token spend)` : ""}. Embeddings have no output tokens.`
        : `${modelA.name} lists ${priceSummary(modelA)} and ${modelB.name} lists ${priceSummary(modelB)}.`;
    } else if (compat.isNonTextSameTask) {
      costProof = `${modelA.name} lists ${priceSummary(modelA)}, while ${modelB.name} lists ${priceSummary(modelB)}.`;
    } else {
      costProof = blendedTie
        ? `${modelA.name} and ${modelB.name} tie on 3:1 blended pricing at ${formatCurrency(blendA ?? loseBlend ?? 0)}/1M. Neither model is cheaper on this basis; compare cached-input and batch rates below.`
        : costWinner && costRunnerUp && winBlend !== null && loseBlend !== null
        ? `${costWinner.name} costs ${formatCurrency(winBlend)}/1M on a 3:1 blended basis versus ${formatCurrency(
            loseBlend
          )}/1M for ${costRunnerUp.name}${
            pctCheaper ? ` (${pctCheaper}% lower token spend)` : ""
          }.`
        : `3:1 blended API pricing is ${blendA !== null ? formatCurrency(blendA) : "N/A"}/1M for ${
            modelA.name
          } and ${blendB !== null ? formatCurrency(blendB) : "N/A"}/1M for ${modelB.name}.`;
    }

    const speedWinner = compat.isTextPair ? higherPair(rawSpeedA, rawSpeedB, modelA, modelB) : null;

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

    const coA = compat.isTextPair && typeof modelA.co === "number" ? modelA.co : null;
    const coB = compat.isTextPair && typeof modelB.co === "number" ? modelB.co : null;
    const reA = compat.isTextPair && typeof modelA.re === "number" ? modelA.re : null;
    const reB = compat.isTextPair && typeof modelB.re === "number" ? modelB.re : null;

    const codingWinner = higherPair(coA, coB, modelA, modelB);
    const codingProof = !sameModality
      ? "Domain benchmark scores are not compared across different model categories."
      : compat.isNonTextSameTask
      ? `Text coding benchmarks do not apply to ${compat.labelA.toLowerCase()} models.`
      : `Coding scores are ${fmtMetric(coA)} for ${modelA.name} and ${fmtMetric(coB)} for ${modelB.name}. Reasoning scores are shown separately at ${fmtMetric(reA)} and ${fmtMetric(reB)}.`;

    const contextProof =
      modelA.contextWindow || modelB.contextWindow
        ? `${modelA.name} supports ${modelA.contextWindow ?? "N/A"} context (${
            modelA.maxOutputTokens ?? "N/A"
          } max output) versus ${modelB.contextWindow ?? "N/A"} context (${
            modelB.maxOutputTokens ?? "N/A"
          } max output) for ${modelB.name}.`
        : "Context window specifications are listed in the technical table below.";

    // Plain-language comparison summary tailored to model compatibility
    let elaborateLead = "";
    let elaborateDetail = "";

    if (!sameModality) {
      elaborateLead = compat.compatibilityNotice ?? `${modelA.name} and ${modelB.name} belong to different model categories.`;
      elaborateDetail = costProof;
    } else if (compat.isEmbeddingPair) {
      elaborateLead = costProof;
      elaborateDetail = `${modelA.name} lists a ${modelA.contextWindow ?? "unlisted"} context window and ${modelB.name} lists a ${modelB.contextWindow ?? "unlisted"} context window. Evaluate embedding quality on your own retrieval corpus before migrating.`;
    } else if (compat.isNonTextSameTask) {
      elaborateLead = costProof;
      elaborateDetail = `Composite text-LLM benchmarks and 3:1 text blended rates do not apply to ${compat.labelA.toLowerCase()} models. Check each model's page for unit-specific billing details.`;
    } else if (qualityWinner && costWinner && qualityWinner.slug === costWinner.slug) {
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
      elaborateDetail = `${modelA.name} lists ${priceSummary(modelA)} (${fmtSpeed(
        rawSpeedA,
        modelA.isNonGenerative
      )}), while ${modelB.name} lists ${priceSummary(modelB)} (${fmtSpeed(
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
    compat,
    sameModality,
    provA.name,
    provB.name,
    inA,
    outA,
    inB,
    outB,
    blendA,
    blendB,
    rawSpeedA,
    rawSpeedB,
  ]);

  useEffect(() => {
    if (!isRacing || !canRace) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    startTimeRef.current = performance.now();
    const maxSpd = Math.max(raceSpeedA, raceSpeedB);
    const baseDurationMs = 3600;
    const durationA = Math.max(1200, Math.round(baseDurationMs * (maxSpd / raceSpeedA)));
    const durationB = Math.max(1200, Math.round(baseDurationMs * (maxSpd / raceSpeedB)));

    const tick = (now: number) => {
      const dt = now - (startTimeRef.current ?? now);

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
  }, [isRacing, scenario, raceSpeedA, raceSpeedB, canRace]);

  const startRace = () => {
    setProgressA(0);
    setProgressB(0);
    setIsRacing(true);
  };

  const resetRace = () => {
    setIsRacing(false);
    setProgressA(0);
    setProgressB(0);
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
    if (!compat.isTextPair || modelA.pricingUnit !== "per_1m_tokens" || typeof inA !== "number" || typeof outA !== "number") return null;
    const genOut = Math.round(progressA * scenario.outputTokens);
    return (scenario.inputTokens * inA + genOut * outA) / 1_000_000;
  }, [compat.isTextPair, modelA.pricingUnit, inA, outA, progressA, scenario]);

  const liveEstCostB = useMemo(() => {
    if (!compat.isTextPair || modelB.pricingUnit !== "per_1m_tokens" || typeof inB !== "number" || typeof outB !== "number") return null;
    const genOut = Math.round(progressB * scenario.outputTokens);
    return (scenario.inputTokens * inB + genOut * outB) / 1_000_000;
  }, [compat.isTextPair, modelB.pricingUnit, inB, outB, progressB, scenario]);

  const swapCandidates = useMemo(() => {
    const pool = lazySwapModels ?? quickSwapCandidates;
    const q = swapQuery.trim().toLowerCase();
    return pool
      .filter((m) => m.slug !== modelA.slug && m.slug !== modelB.slug)
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q) ||
          m.slug.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [lazySwapModels, quickSwapCandidates, modelA.slug, modelB.slug, swapQuery]);

  const handleSwapSelect = (targetSlug: string) => {
    const a = swapTarget === "A" ? targetSlug : modelA.slug;
    const b = swapTarget === "B" ? targetSlug : modelB.slug;
    if (a === b) return;
    router.push(`/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}&mode=${endpointMode}`);
  };

  const benchmarkDims = [
    {
      key: "co",
      label: "Coding & Software Engineering",
      code: "CO",
      meaning:
        "Code generation, multi-file debugging, refactoring, and automated unit test synthesis.",
      a: compat.isTextPair ? modelA.co : null,
      b: compat.isTextPair ? modelB.co : null,
    },
    {
      key: "re",
      label: "Multi-Step Reasoning",
      code: "RE",
      meaning:
        "Logical deduction, chain-of-thought planning, and complex constraint satisfaction.",
      a: compat.isTextPair ? modelA.re : null,
      b: compat.isTextPair ? modelB.re : null,
    },
    {
      key: "ag",
      label: "Agentic & Tool Calling",
      code: "AG",
      meaning:
        "Autonomous function calling, API orchestration, and multi-turn workflow execution.",
      a: compat.isTextPair ? modelA.ag : null,
      b: compat.isTextPair ? modelB.ag : null,
    },
    {
      key: "ma",
      label: "Quantitative & Math",
      code: "MA",
      meaning:
        "Symbolic math, quantitative modeling, and formal step-by-step problem solving.",
      a: compat.isTextPair ? modelA.ma : null,
      b: compat.isTextPair ? modelB.ma : null,
    },
    {
      key: "mm",
      label: "Multimodal Understanding",
      code: "MM",
      meaning:
        "Document layout parsing, chart interpretation, and visual-text reasoning.",
      a: compat.isTextPair ? modelA.mm : null,
      b: compat.isTextPair ? modelB.mm : null,
    },
    {
      key: "kn",
      label: "World & Domain Knowledge",
      code: "KN",
      meaning:
        "Factual recall across science, medicine, law, finance, and technical domains.",
      a: compat.isTextPair ? modelA.kn : null,
      b: compat.isTextPair ? modelB.kn : null,
    },
    {
      key: "ml",
      label: "Multilingual Fluency",
      code: "ML",
      meaning:
        "Cross-lingual comprehension, translation fidelity, and non-English reasoning.",
      a: compat.isTextPair ? modelA.ml : null,
      b: compat.isTextPair ? modelB.ml : null,
    },
    {
      key: "if",
      label: "Instruction Following",
      code: "IF",
      meaning:
        "Strict adherence to JSON schemas, formatting rules, and negative constraints.",
      a: compat.isTextPair ? modelA.if : null,
      b: compat.isTextPair ? modelB.if : null,
    },
  ];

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
      label: "Value per 1,000 standard calls",
      meaning:
        "Composite score divided by the cost of 1,000 requests at 3,500 input and 500 output tokens each, without caching.",
      a: valA !== null ? `${valA.toFixed(1)} pts/$` : "N/A",
      b: valB !== null ? `${valB.toFixed(1)} pts/$` : "N/A",
      win: valA !== null && valB !== null && valA !== valB ? (valA > valB ? "A" : "B") : "none",
    },
    {
      label: "Input Token Rate (per 1M)",
      meaning:
        "Cost per 1,000,000 uncached prompt tokens sent to the model API (lower is cheaper).",
      a: modelA.pricingUnit !== "per_1m_tokens"
        ? `Not token-billed (${pricingUnitLabel(modelA.pricingUnit)})`
        : typeof inA === "number" ? formatCurrency(inA) : "N/A",
      b: modelB.pricingUnit !== "per_1m_tokens"
        ? `Not token-billed (${pricingUnitLabel(modelB.pricingUnit)})`
        : typeof inB === "number" ? formatCurrency(inB) : "N/A",
      win:
        compat.compatible &&
        modelA.pricingUnit === "per_1m_tokens" &&
        modelB.pricingUnit === "per_1m_tokens" &&
        typeof inA === "number" &&
        typeof inB === "number" &&
        inA !== inB
          ? inA < inB
            ? "A"
            : "B"
          : "none",
    },
    {
      label: "Output Token Rate (per 1M)",
      meaning:
        "Cost per 1,000,000 generated completion and reasoning tokens (lower is cheaper).",
      a: modelA.pricingUnit !== "per_1m_tokens"
        ? `Not token-billed (${pricingUnitLabel(modelA.pricingUnit)})`
        : inputOnlyA ? "N/A (input-only)" : typeof outA === "number" ? formatCurrency(outA) : "See model page",
      b: modelB.pricingUnit !== "per_1m_tokens"
        ? `Not token-billed (${pricingUnitLabel(modelB.pricingUnit)})`
        : inputOnlyB ? "N/A (input-only)" : typeof outB === "number" ? formatCurrency(outB) : "See model page",
      win:
        compat.compatible &&
        modelA.pricingUnit === "per_1m_tokens" &&
        modelB.pricingUnit === "per_1m_tokens" &&
        !inputOnlyA &&
        !inputOnlyB &&
        typeof outA === "number" &&
        typeof outB === "number" &&
        outA !== outB
          ? outA < outB
            ? "A"
            : "B"
          : "none",
    },
    ...(compat.isTextPair
      ? [
          {
            label: "3:1 Blended Rate (per 1M)",
            meaning:
              "Weighted average assuming 3 input tokens per 1 output token: (3 × Input + Output) ÷ 4.",
            a: blendA !== null ? formatCurrency(blendA) : "N/A",
            b: blendB !== null ? formatCurrency(blendB) : "N/A",
            win: (blendA !== null && blendB !== null && blendA !== blendB
              ? blendA < blendB
                ? "A"
                : "B"
              : "none") as "A" | "B" | "none",
          },
        ]
      : []),
    {
      label: "Cached Input Rate (per 1M)",
      meaning:
        "Discounted rate per 1,000,000 repeated context tokens served from prompt cache.",
      a:
        modelA.pricingUnit === "per_1m_tokens" && typeof modelA.cachedInputPer1M === "number"
          ? formatCurrency(modelA.cachedInputPer1M)
          : "N/A",
      b:
        modelB.pricingUnit === "per_1m_tokens" && typeof modelB.cachedInputPer1M === "number"
          ? formatCurrency(modelB.cachedInputPer1M)
          : "N/A",
      win:
        compat.compatible &&
        modelA.pricingUnit === "per_1m_tokens" &&
        modelB.pricingUnit === "per_1m_tokens" &&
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
        compat.isTextPair &&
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
        compat.compatible && ctxNumA !== null && ctxNumB !== null && ctxNumA !== ctxNumB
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
      a: `${(compat.isTextPair || compat.isEmbeddingPair) && effA.monthlyTotalCost !== null ? formatCurrency(effA.monthlyTotalCost) : "N/A"} cached · ${effA.batchDiscount !== null && effA.batchDiscount !== undefined ? `batch −${Math.round(effA.batchDiscount * 100)}%` : "no batch discount"}`,
      b: `${(compat.isTextPair || compat.isEmbeddingPair) && effB.monthlyTotalCost !== null ? formatCurrency(effB.monthlyTotalCost) : "N/A"} cached · ${effB.batchDiscount !== null && effB.batchDiscount !== undefined ? `batch −${Math.round(effB.batchDiscount * 100)}%` : "no batch discount"}`,
      win:
        (compat.isTextPair || compat.isEmbeddingPair) &&
        modelA.pricingUnit === "per_1m_tokens" &&
        modelB.pricingUnit === "per_1m_tokens" &&
        effA.monthlyTotalCost !== null &&
        effB.monthlyTotalCost !== null &&
        Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost) >= 0.01
          ? effA.monthlyTotalCost < effB.monthlyTotalCost
            ? "A"
            : "B"
          : "none",
    },
  ];

  const monthlyCostComparable =
    (compat.isTextPair || compat.isEmbeddingPair) &&
    modelA.pricingUnit === "per_1m_tokens" &&
    modelB.pricingUnit === "per_1m_tokens";

  const monthlyDiff =
    monthlyCostComparable &&
    effA.monthlyTotalCost !== null &&
    effB.monthlyTotalCost !== null
      ? Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost)
      : null;
  const cheaperMonthlyModel =
    monthlyCostComparable &&
    effA.monthlyTotalCost !== null &&
    effB.monthlyTotalCost !== null &&
    Math.abs(effA.monthlyTotalCost - effB.monthlyTotalCost) >= 0.01
      ? effA.monthlyTotalCost < effB.monthlyTotalCost
        ? modelA
        : modelB
      : null;

  return (
    <div className="min-w-0 space-y-5">
      <div className="pb-intelligence-section-nav">
        <ModelStickyNav items={NAV_ITEMS} ariaLabel="Comparison sections" />
      </div>
      <div className="min-w-0">
        <div className="min-w-0">
          <div className="min-w-0 space-y-6">
              <div className="flex flex-wrap gap-2">
                <Link prefetch={false}
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-amber-400 hover:bg-[var(--pb-estimated-soft)]"
                >
                  {modelA.name} Specs →
                </Link>
                <Link prefetch={false}
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-amber-400 hover:bg-[var(--pb-estimated-soft)]"
                >
                  {modelB.name} Specs →
                </Link>
                <Link prefetch={false}
                  href={`/cost/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-amber-400 hover:bg-[var(--pb-estimated-soft)]"
                >
                  {modelA.name} Cost Calculator →
                </Link>
                <Link prefetch={false}
                  href={`/cost/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-amber-400 hover:bg-[var(--pb-estimated-soft)]"
                >
                  {modelB.name} Cost Calculator →
                </Link>
              </div>
            {!sameModality ? (
              <div
                role="alert"
                className="rounded-2xl border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] px-4 py-3 text-sm text-[var(--pb-estimated)]"
              >
                <strong>Different model categories:</strong> {modelA.name} is {compat.labelA} and{' '}
                {modelB.name} is {compat.labelB}. Benchmark scores, throughput, and blended token costs
                are not directly comparable across categories.
              </div>
            ) : null}

            {/* 1. OVERVIEW & SUMMARY */}
            <section
              id="overview"
              data-key-facts="true"
              className="pair-overview scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <ProviderMark provider={provA.name} providerSlug={provA.slug} size="md" />
                  {!sameProvider ? (
                    <>
                      <span className="font-mono text-xs font-bold text-[var(--pb-ink-muted)]">/</span>
                      <ProviderMark provider={provB.name} providerSlug={provB.slug} size="md" />
                    </>
                  ) : null}
                  <span className="rounded-full border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-0.5 font-mono text-[11px] font-semibold text-[var(--pb-ink-muted)]">
                    Head-to-Head Comparison
                  </span>
                </div>
                <EndpointModeSwitcher mode={endpointMode} onChange={mode => { resetRace(); setEndpointMode(mode); }} />
              </div>

              <div className="pb-scroll-x" tabIndex={0} role="region" aria-label="Pricing and performance by model">
              <table className="pair-table">
                <caption className="sr-only">Pricing and performance by model</caption>
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    {[modelA, modelB].map(model => (
                      <th key={model.slug} scope="col">
                        <Link prefetch={false} href={`/models/${model.slug}`}>{model.name}</Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(compat.isEmbeddingPair
                    ? [
                        ["Category", compat.labelA, compat.labelB],
                        ["Billing Unit", pricingUnitLabel(modelA.pricingUnit), pricingUnitLabel(modelB.pricingUnit)],
                        ["Input / 1M (embeddings)", modelA.pricingUnit === "per_1m_tokens" && inA != null ? formatCurrency(inA) : "Not token-billed", modelB.pricingUnit === "per_1m_tokens" && inB != null ? formatCurrency(inB) : "Not token-billed"],
                        ["Processing", "Single-pass", "Single-pass"],
                        ["Context", modelA.contextWindow ?? "N/A", modelB.contextWindow ?? "N/A"],
                      ]
                    : !compat.compatible || compat.isNonTextSameTask
                    ? [
                        ["Category", compat.labelA, compat.labelB],
                        ["Billing Unit", pricingUnitLabel(modelA.pricingUnit), pricingUnitLabel(modelB.pricingUnit)],
                        ["Listed API Rates", modelA.modalityPricingSummary || formatVerifiedModelPricing(modelA, (n) => formatCurrency(n)), modelB.modalityPricingSummary || formatVerifiedModelPricing(modelB, (n) => formatCurrency(n))],
                        ["Context", modelA.contextWindow ?? "N/A", modelB.contextWindow ?? "N/A"],
                      ]
                    : [
                        ["Benchmark", fmtScore(modelA.score), fmtScore(modelB.score)],
                        ["Input / 1M", modelA.pricingUnit === "per_1m_tokens" && inA != null ? formatCurrency(inA) : "N/A", modelB.pricingUnit === "per_1m_tokens" && inB != null ? formatCurrency(inB) : "N/A"],
                        ["Output / 1M", modelA.pricingUnit === "per_1m_tokens" && outA != null ? formatCurrency(outA) : "N/A", modelB.pricingUnit === "per_1m_tokens" && outB != null ? formatCurrency(outB) : "N/A"],
                        ["3:1 blend / 1M", blendA == null ? "N/A" : formatCurrency(blendA), blendB == null ? "N/A" : formatCurrency(blendB)],
                        ["Throughput", fmtSpeed(rawSpeedA, modelA.isNonGenerative), fmtSpeed(rawSpeedB, modelB.isNonGenerative)],
                        ["Context", modelA.contextWindow ?? "N/A", modelB.contextWindow ?? "N/A"],
                      ]
                  ).map(([label, a, b]) => (
                    <tr key={label}><th scope="row">{label}</th><td>{a}</td><td>{b}</td></tr>
                  ))}
                </tbody>
              </table>
              </div>
              {!sameModality && <p>Model categories differ ({compat.labelA} vs {compat.labelB}); benchmark scores and blended costs are not directly comparable.</p>}
              {isActivelyTrackedModel(modelA) && isActivelyTrackedModel(modelB) && <Link prefetch={false} className="detail-back" href={`/playground?models=${modelA.slug},${modelB.slug}`}>Try both in Playground →</Link>}
              <div className="pb-panel space-y-2 p-4 text-sm">
                <p className="font-semibold">{analysis.elaborateLead}</p>
                <details>
                  <summary className="cursor-pointer font-medium text-[var(--pb-accent-text)]">More analysis</summary>
                  <p className="mt-2 text-[var(--pb-ink-muted)]">{analysis.elaborateDetail}</p>
                </details>
              </div>

              {/* Interactive Challenger Swapper */}
              <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--pb-ink-muted)]">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--pb-accent-text)]" />
                    Swap model:
                  </span>
                  <button
                    type="button"
                    aria-pressed={swapTarget === "A"}
                    onClick={() => setSwapTarget("A")}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1.5 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                      swapTarget === "A"
                        ? "bg-[var(--pb-accent)] text-white"
                        : "bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] border border-[var(--pb-border)]"
                    }`}
                  >
                    {modelA.name}
                  </button>
                  <button
                    type="button"
                    aria-pressed={swapTarget === "B"}
                    onClick={() => setSwapTarget("B")}
                    className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1.5 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent)] ${
                      swapTarget === "B"
                        ? "bg-[var(--pb-accent)] text-white"
                        : "bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] border border-[var(--pb-border)]"
                    }`}
                  >
                    {modelB.name}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--pb-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={swapQuery}
                      onFocus={ensureSwapCatalogLoaded}
                      onChange={(e) => {
                        ensureSwapCatalogLoaded();
                        setSwapQuery(e.target.value);
                      }}
                      placeholder="Filter models..."
                      aria-label="Filter models to swap"
                      className="min-h-[40px] w-full sm:w-48 rounded-xl border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] pl-8 pr-3 text-xs text-[var(--pb-ink)]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {swapCandidates.slice(0, 3).map((c) => (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => handleSwapSelect(c.slug)}
                        className="min-h-[40px] rounded-xl border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-xs font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-accent)] hover:text-[var(--pb-accent-text)] cursor-pointer"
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
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-accent-text)]">
                  Category Winners &amp; Proof
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--pb-ink)]">
                  Dimension-by-Dimension Breakdown
                </h2>
                <p className="text-xs sm:text-sm text-[var(--pb-ink-muted)] mt-1">
                  {compat.isEmbeddingPair
                    ? "Comparison based on verified per-1M input token pricing and context windows."
                    : !compat.compatible
                    ? "Side-by-side summary of listed rates and specifications. Metrics across different categories are not ranked."
                    : compat.isNonTextSameTask
                    ? `Comparison based on listed ${compat.labelA.toLowerCase()} API rates and specifications.`
                    : "Each winner below is backed by benchmark scores, 3:1 blended token pricing, and measured throughput."}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                      <Trophy className="w-4 h-4 text-[var(--pb-accent-text)]" />
                      Overall Benchmark Winner
                    </span>
                    <span className="rounded-full bg-[var(--pb-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--pb-accent-text)]">
                      {!compat.isTextPair
                        ? "Not comparable"
                        : analysis.qualityWinner
                        ? analysis.qualityWinner.name
                        : "No clear winner"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--pb-ink)] leading-relaxed">
                    <strong>Evidence:</strong> {analysis.qualityProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                      <DollarSign className="w-4 h-4 text-[var(--pb-accent-text)]" />
                      {compat.isEmbeddingPair
                        ? "Lower input token price"
                        : !compat.compatible || compat.isNonTextSameTask
                        ? "Listed API pricing"
                        : "Lower 3:1 blended price"}
                    </span>
                    <span className="rounded-full bg-[var(--pb-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--pb-accent-text)]">
                      {!compat.compatible || compat.isNonTextSameTask && !compat.isEmbeddingPair
                        ? "Not comparable"
                        : analysis.blendedTie
                        ? "Tied pricing"
                        : analysis.costWinner
                        ? analysis.costWinner.name
                        : "No clear winner"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--pb-ink)] leading-relaxed">
                    <strong>Evidence:</strong> {analysis.costProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                      <Gauge className="w-4 h-4 text-[var(--pb-accent-text)]" />
                      Throughput &amp; Speed Winner
                    </span>
                    <span className="rounded-full bg-[var(--pb-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--pb-accent-text)]">
                      {analysis.speedWinner ? analysis.speedWinner.name : "No clear winner"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--pb-ink)] leading-relaxed">
                    <strong>Evidence:</strong> {analysis.speedProof}
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                      <Code2 className="w-4 h-4 text-[var(--pb-accent-text)]" />
                      Coding benchmark leader
                    </span>
                    <span className="rounded-full bg-[var(--pb-accent-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--pb-accent-text)]">
                      {!compat.isTextPair
                        ? "Not comparable"
                        : analysis.codingWinner
                        ? analysis.codingWinner.name
                        : "No clear winner"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--pb-ink)] leading-relaxed">
                    <strong>Evidence:</strong> {analysis.codingProof}
                  </p>
                </div>
              </div>
            </section>

            {/* 3. DETAILED EDITORIAL & TECHNICAL ANALYSIS */}
            <section
              id="analysis"
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[var(--pb-accent-text)]" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                    In-Depth Evaluation
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--pb-ink)]">
                    Detailed Analysis: {modelA.name} vs {modelB.name}
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs sm:text-sm text-[var(--pb-ink)] leading-relaxed">
                <article className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--pb-ink)] flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-[var(--pb-accent-text)]" />
                    1. Token Economics &amp; Scaling Cost
                  </h3>
                  <p>
                    {analysis.costProof}{' '}
                    {compat.isTextPair
                      ? "In production workloads where prompt-to-completion ratios exceed 3:1 (such as RAG pipelines, document review, and multi-turn agents), input token efficiency and prompt caching discounts dominate monthly infrastructure spend. "
                      : compat.isEmbeddingPair
                      ? "Total indexing spend scales linearly with input token volume and any recorded Batch API discount. "
                      : ""}
                    {analysis.contextProof}
                  </p>
                </article>

                <article className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--pb-ink)] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[var(--pb-accent-text)]" />
                    2. Reasoning, Coding &amp; Agent Reliability
                  </h3>
                  <p>
                    {analysis.qualityProof} {analysis.codingProof} Higher coding and agentic scores translate directly into fewer retry loops, cleaner JSON schema compliance, and lower total token waste when orchestrating autonomous multi-step tool calls.
                  </p>
                </article>

                <article className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-5 space-y-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--pb-ink)] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--pb-accent-text)]" />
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
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--pb-border)] pb-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-accent-text)]">
                    Interactive Simulators
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--pb-ink)]">
                    Throughput simulation &amp; 30-day API spend
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--pb-ink-muted)] mt-1">
                    Speed is simulated from listed throughput with scaled timing. No live API requests are sent.
                    {!canRace && " The simulation requires measured speeds for both models in the same modality."}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canRace || isRacing}
                    onClick={startRace}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--pb-accent)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--pb-accent-hover)] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isRacing ? "Running..." : "Simulate speed"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetRace}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 py-2 text-xs font-semibold text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)] cursor-pointer whitespace-nowrap"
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
                          ? "bg-[var(--pb-accent)] text-white"
                          : "bg-[var(--pb-surface-subtle)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-border)]"
                      }`}
                    >
                      {sc.title}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[var(--pb-ink-muted)]">
                  <strong>Simulated Activity ({scenario.title}):</strong> {scenario.workloadSummary}
                </p>
              </div>

              <div className="rounded-2xl bg-[var(--pb-surface-subtle)] border border-[var(--pb-border)] px-4 py-3 text-xs text-[var(--pb-ink-muted)]">
                <span className="font-bold text-[var(--pb-ink)]">Benchmark Task Prompt:</span>{" "}
                {scenario.prompt}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[var(--pb-border)] p-4 space-y-3 bg-[var(--pb-surface)]">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[var(--pb-ink)]">{modelA.name}</span>
                    <span className="font-mono text-xs font-bold text-[var(--pb-accent-text)]">
                      {fmtSpeed(rawSpeedA, modelA.isNonGenerative)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--pb-surface-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--pb-accent)] transition-all duration-75"
                      style={{ width: `${Math.round(progressA * 100)}%` }}
                    />
                  </div>
                  <div className="min-h-[84px] rounded-xl bg-[var(--pb-surface-subtle)] p-3 font-mono text-xs text-[var(--pb-ink)] leading-relaxed">
                    {scenario.sampleTokens.slice(0, visibleTokensA).join("")}
                    {isRacing && progressA < 1 ? <span className="animate-pulse">▍</span> : null}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--pb-ink-muted)]">
                    <span>
                      Output: {Math.round(progressA * scenario.outputTokens)} /{" "}
                      {scenario.outputTokens} tokens
                    </span>
                    <span>
                      Est. req cost: {liveEstCostA !== null ? formatCurrency(liveEstCostA) : "N/A"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--pb-border)] p-4 space-y-3 bg-[var(--pb-surface)]">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[var(--pb-ink)]">{modelB.name}</span>
                    <span className="font-mono text-xs font-bold text-[var(--pb-ink)]">
                      {fmtSpeed(rawSpeedB, modelB.isNonGenerative)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--pb-surface-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--pb-accent)] transition-all duration-75"
                      style={{ width: `${Math.round(progressB * 100)}%` }}
                    />
                  </div>
                  <div className="min-h-[84px] rounded-xl bg-[var(--pb-surface-subtle)] p-3 font-mono text-xs text-[var(--pb-ink)] leading-relaxed">
                    {scenario.sampleTokens.slice(0, visibleTokensB).join("")}
                    {isRacing && progressB < 1 ? <span className="animate-pulse">▍</span> : null}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--pb-ink-muted)]">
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
              <div className="pt-5 border-t border-[var(--pb-border)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-[var(--pb-ink)]">
                      30-Day Production API Cost Simulator ({modelA.name} vs {modelB.name})
                    </h3>
                    <p className="text-xs text-[var(--pb-ink-muted)] mt-0.5">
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
                            ? "bg-[var(--pb-accent)] text-white"
                            : "bg-[var(--pb-surface-subtle)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-border)]"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <label className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3 space-y-1.5">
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
                      className="w-full accent-[var(--pb-accent)]"
                    />
                  </label>
                  <label className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3 space-y-1.5">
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
                      className="w-full accent-[var(--pb-accent)]"
                    />
                  </label>
                  <label className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3 space-y-1.5">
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
                      className="w-full accent-[var(--pb-accent)]"
                    />
                  </label>
                  <label className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3 space-y-1.5">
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
                      className="w-full accent-[var(--pb-accent)]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
                    <div className="text-xs font-bold text-[var(--pb-ink-muted)]">{modelA.name} (30-Day Spend)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-[var(--pb-ink)]">
                      {monthlyCostComparable && effA.monthlyTotalCost !== null
                        ? formatCurrency(effA.monthlyTotalCost)
                        : monthlyCostComparable
                          ? "N/A"
                          : "Not comparable"}
                    </div>
                    <div className="text-[11px] text-[var(--pb-ink-muted)] mt-0.5">routed via {effA.host}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
                    <div className="text-xs font-bold text-[var(--pb-ink-muted)]">{modelB.name} (30-Day Spend)</div>
                    <div className="mt-1 font-mono text-2xl font-black text-[var(--pb-ink)]">
                      {monthlyCostComparable && effB.monthlyTotalCost !== null
                        ? formatCurrency(effB.monthlyTotalCost)
                        : monthlyCostComparable
                          ? "N/A"
                          : "Not comparable"}
                    </div>
                    <div className="text-[11px] text-[var(--pb-ink-muted)] mt-0.5">routed via {effB.host}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 border-l-4 border-l-emerald-700">
                    <div className="text-xs font-bold text-[var(--pb-accent-text)]">30-Day Cost Summary</div>
                    <p className="mt-1 text-xs font-semibold text-[var(--pb-ink)] leading-relaxed">
                      {!monthlyCostComparable
                        ? "The text-token workload simulator does not rank different model categories or non-text billing units. Use each model's category calculator for unit-specific estimates."
                        : cheaperMonthlyModel && monthlyDiff !== null
                          ? `At ${callsPerDay.toLocaleString('en-US')} requests/day (${inputTokensPerCall.toLocaleString('en-US')} in / ${compat.isEmbeddingPair ? 0 : outputTokensPerCall.toLocaleString('en-US')} out, ${cacheHitPercent}% cache), ${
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
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-5"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                  Evaluated Capabilities
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--pb-ink)]">
                  Domain Benchmark Comparison (What Each Score Measures)
                </h2>
                <p className="text-xs sm:text-sm text-[var(--pb-ink-muted)] mt-1">
                  {compat.isTextPair
                    ? "Domain bars use a 0–100 scale. Values are recorded catalog scores."
                    : "Domain benchmark scores are available for compatible text model pairs."}
                </p>
              </div>

              {compat.isTextPair && (
                <p className="text-xs text-[var(--pb-ink-muted)]">
                  Catalog benchmark evidence · {modelA.name} ({modelA.benchmarkStatus}) · {modelB.name} ({modelB.benchmarkStatus})
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {benchmarkDims.map((d) => {
                  const vA = typeof d.a === "number" && Number.isFinite(d.a) ? d.a : null;
                  const vB = typeof d.b === "number" && Number.isFinite(d.b) ? d.b : null;
                  const wA = Math.min(100, Math.max(0, vA ?? 0));
                  const wB = Math.min(100, Math.max(0, vB ?? 0));

                  return (
                    <div
                      key={d.key}
                      className="rounded-2xl border border-[var(--pb-border)] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[var(--pb-ink)]">
                        <span>
                          {d.label} <span className="font-mono text-[var(--pb-ink-muted)]">({d.code})</span>
                        </span>
                        <span className="font-mono text-[var(--pb-ink)]">
                          {vA ?? "N/A"} vs {vB ?? "N/A"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--pb-ink-muted)] leading-relaxed">{d.meaning}</p>
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--pb-ink-muted)]">
                          <span>{modelA.name}</span>
                          <span>{vA ?? "N/A"}</span>
                        </div>
                        <div aria-hidden="true" className="h-2 w-full rounded-full bg-[var(--pb-surface-subtle)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--pb-accent)]"
                            style={{ width: `${wA}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--pb-ink-muted)]">
                          <span>{modelB.name}</span>
                          <span>{vB ?? "N/A"}</span>
                        </div>
                        <div aria-hidden="true" className="h-2 w-full rounded-full bg-[var(--pb-surface-subtle)] overflow-hidden">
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
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-4"
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                  Technical &amp; Billing Matrix
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--pb-ink)]">
                  Full Specifications, Pricing &amp; Metric Definitions
                </h2>
                <p className="text-xs sm:text-sm text-[var(--pb-ink-muted)] mt-1">
                  Each row below defines the exact billing or performance metric alongside verified values for {modelA.name} and {modelB.name}.
                </p>
              </div>

              <div className="rounded-2xl border border-[var(--pb-border-strong)]">
                <table className="pair-table w-full text-left border-collapse">
                  <caption className="sr-only">
                    Detailed comparison of {modelA.name} and {modelB.name} specifications, API token pricing, and metric definitions.
                  </caption>
                  <thead>
                    <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-xs font-bold text-[var(--pb-ink)]">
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
                  <tbody className="divide-y divide-[var(--pb-border)] text-xs sm:text-sm">
                    {specRows.map((r) => (
                      <tr key={r.label}>
                        <th scope="row" className="py-3.5 px-4 font-sans text-left align-top">
                          <div className="font-bold text-[var(--pb-ink)]">{r.label}</div>
                          <div className="mt-0.5 text-[11px] font-normal text-[var(--pb-ink-muted)] leading-snug max-w-md">
                            {r.meaning}
                          </div>
                        </th>
                        <td
                          className={`py-3.5 px-4 font-mono align-top ${
                            r.win === "A"
                              ? "bg-[var(--pb-accent-soft)] font-bold text-[var(--pb-accent-text)]"
                              : "text-[var(--pb-ink)]"
                          }`}
                        >
                          {r.a}
                          {r.win === "A" ? (
                            <span className="ml-2 inline-block rounded-full bg-[var(--pb-accent)] px-2 py-0.5 font-sans text-[10px] font-bold text-white">
                              Better
                            </span>
                          ) : null}
                        </td>
                        <td
                          className={`py-3.5 px-4 font-mono align-top ${
                            r.win === "B"
                              ? "bg-[var(--pb-accent-soft)] font-bold text-[var(--pb-accent-text)]"
                              : "text-[var(--pb-ink)]"
                          }`}
                        >
                          {r.b}
                          {r.win === "B" ? (
                            <span className="ml-2 inline-block rounded-full bg-[var(--pb-accent)] px-2 py-0.5 font-sans text-[10px] font-bold text-white">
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
              className="scroll-mt-subnav pb-card p-5 sm:p-8 shadow-2xs space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-[var(--pb-ink)]">
                  Related Comparisons &amp; Provider Hubs
                </h2>
                <Link prefetch={false} href="/compare" className="text-xs font-bold text-[var(--pb-accent-text)] hover:underline">
                  All comparisons →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {relatedMatchups.map((rel) => (
                  <Link prefetch={false}
                    key={rel.slug}
                    href={rel.href}
                    className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-3.5 hover:border-[var(--pb-accent)] transition-colors"
                  >
                    <div className="text-xs font-bold text-[var(--pb-ink)]">{rel.label}</div>
                    <div className="mt-1 font-mono text-[11px] text-[var(--pb-ink-muted)]">{rel.meta}</div>
                  </Link>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 text-xs">
                <Link prefetch={false}
                  href={`/alternatives/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)] px-3.5 py-1.5 font-semibold text-[var(--pb-accent-text)] hover:border-emerald-400"
                >
                  {modelA.name} Alternatives
                </Link>
                <Link prefetch={false}
                  href={`/alternatives/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)] px-3.5 py-1.5 font-semibold text-[var(--pb-accent-text)] hover:border-emerald-400"
                >
                  {modelB.name} Alternatives
                </Link>
                <Link prefetch={false}
                  href={`/providers/${provA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  {provA.name} API Pricing
                </Link>
                {!sameProvider ? (
                  <Link prefetch={false}
                    href={`/providers/${provB.slug}`}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                  >
                    {provB.name} API Pricing
                  </Link>
                ) : null}
                <Link prefetch={false}
                  href={`/models/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  {modelA.name} Specs
                </Link>
                <Link prefetch={false}
                  href={`/models/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  {modelB.name} Specs
                </Link>
                <Link prefetch={false}
                  href={`/cost/${modelA.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  {modelA.name} Cost Calculator
                </Link>
                <Link prefetch={false}
                  href={`/cost/${modelB.slug}`}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  {modelB.name} Cost Calculator
                </Link>
                <Link prefetch={false}
                  href="/leaderboard"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
                >
                  Full Leaderboard
                </Link>
                <Link prefetch={false}
                  href="/pricing"
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-1.5 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)]"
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
