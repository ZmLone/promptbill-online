"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ShareChartAction } from "./ShareChartAction";

export interface ChartModelPoint {
  slug: string;
  name: string;
  provider: string;
  score: number;
  inputPer1M: number;
  outputPer1M: number;
  throughputTokSec: number | null;
  ttftMs: number | null;
  isNonGenerative?: boolean;
  contextWindow: string;
  evidence: string;
}

interface ModelChartsSuiteProps {
  primarySlug: string;
  models: ChartModelPoint[];
}

const STREAM_SAMPLE =
  "Routing enterprise workloads dynamically across specialized language models reduces monthly token spend by 48% while preserving frontier reasoning accuracy. Cached system prompts cut input latency below 180ms and keep unit economics predictable at scale.";

const WORKLOAD_RATIOS = [
  { id: "chat", label: "Chat / RAG (4:1)", inTok: 4000, outTok: 1000 },
  { id: "coding", label: "Code & Agents (6:1)", inTok: 6000, outTok: 1000 },
  { id: "generation", label: "Content Gen (1:2)", inTok: 1000, outTok: 2000 },
  { id: "extraction", label: "Extraction (12:1)", inTok: 6000, outTok: 500 },
] as const;

const PROVIDER_ACCENTS: Record<string, string> = {
  OpenAI: "#10a37f",
  Anthropic: "#d97757",
  Google: "#2563eb",
  DeepSeek: "#4f46e5",
  Meta: "#0284c7",
  Mistral: "#ea580c",
  Qwen: "#7c3aed",
  xAI: "#18181b",
  Liquid: "#0d9488",
  "Liquid AI": "#0d9488",
};

function getProviderAccent(provider: string): string {
  for (const [k, hex] of Object.entries(PROVIDER_ACCENTS)) {
    if (provider.toLowerCase().includes(k.toLowerCase())) return hex;
  }
  return "#b45309";
}

function fmtUsd(v: number): string {
  if (!Number.isFinite(v)) return "$0.00";
  if (v === 0) return "$0.00";
  if (v < 0.01) return `$${v.toFixed(4)}`;
  if (v < 10) return `$${v.toFixed(2)}`;
  if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
}

function getValidThroughput(m: ChartModelPoint | null | undefined): number | null {
  if (!m || m.isNonGenerative) return null;
  if (typeof m.throughputTokSec !== "number" || !Number.isFinite(m.throughputTokSec) || m.throughputTokSec <= 0) {
    return null;
  }
  return m.throughputTokSec;
}

function getValidTtftMs(m: ChartModelPoint | null | undefined): number | null {
  if (!m) return null;
  if (typeof m.ttftMs !== "number" || !Number.isFinite(m.ttftMs) || m.ttftMs <= 0) {
    return null;
  }
  return m.ttftMs;
}

function formatThroughputLabel(m: ChartModelPoint | null | undefined): string {
  if (!m) return "N/A";
  if (m.isNonGenerative) return "N/A (Single-pass)";
  const tps = getValidThroughput(m);
  return tps !== null ? `~${Math.round(tps)} tok/s` : "N/A";
}

function formatTtftLabel(m: ChartModelPoint | null | undefined): string {
  const ttft = getValidTtftMs(m);
  return ttft !== null ? `${Math.round(ttft)}ms` : "N/A";
}

export function ModelChartsSuite({ primarySlug, models }: ModelChartsSuiteProps) {
  const cleanModels = useMemo(() => {
    const valid = models.filter((m) => Number.isFinite(m.score) && m.score > 0);
    return valid.length > 0 ? valid : models;
  }, [models]);

  const primary = useMemo(
    () => cleanModels.find((m) => m.slug === primarySlug) ?? cleanModels[0],
    [cleanModels, primarySlug]
  );

  // Interactive states
  const [hoveredSlug, setHoveredSlug] = useState<string>(primarySlug);
  const [workloadId, setWorkloadId] = useState<(typeof WORKLOAD_RATIOS)[number]["id"]>("chat");
  const [dailyCalls, setDailyCalls] = useState<number>(10000);
  const [targetTokens, setTargetTokens] = useState<number>(240);

  // Generative models eligible for live autoregressive token streaming
  const generativeModels = useMemo(
    () => cleanModels.filter((m) => !m.isNonGenerative && getValidThroughput(m) !== null),
    [cleanModels]
  );

  const primaryCanStream = useMemo(
    () => Boolean(primary && !primary.isNonGenerative && getValidThroughput(primary) !== null),
    [primary]
  );

  const [leftStreamSlug, setLeftStreamSlug] = useState<string>(() => {
    if (primary && !primary.isNonGenerative && getValidThroughput(primary) !== null) {
      return primary.slug;
    }
    return generativeModels[0]?.slug ?? primarySlug;
  });

  const [rivalSlug, setRivalSlug] = useState<string>(() => {
    const firstLeft =
      primary && !primary.isNonGenerative && getValidThroughput(primary) !== null
        ? primary.slug
        : generativeModels[0]?.slug ?? primarySlug;
    const alt = generativeModels.find((m) => m.slug !== firstLeft) ?? cleanModels.find((m) => m.slug !== firstLeft);
    return alt?.slug ?? firstLeft;
  });

  useEffect(() => {
    if (primaryCanStream) {
      setLeftStreamSlug(primarySlug);
    } else if (generativeModels[0]) {
      setLeftStreamSlug(generativeModels[0].slug);
    }
  }, [primaryCanStream, primarySlug, generativeModels]);

  // Live streaming simulation timer
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);

  const activeWorkload =
    WORKLOAD_RATIOS.find((w) => w.id === workloadId) ?? WORKLOAD_RATIOS[0];

  // 1. Pareto Scatter calculations
  const scatterData = useMemo(() => {
    const pts = cleanModels.map((m) => {
      const blendedPrice = Math.max(0.01, (3 * m.inputPer1M + m.outputPer1M) / 4);
      return { ...m, blendedPrice };
    });
    const scores = pts.map((p) => p.score);
    const minScore = Math.max(0, Math.min(...scores) - 4);
    const maxScore = Math.min(100, Math.max(...scores) + 3);
    const logPrices = pts.map((p) => Math.log10(p.blendedPrice));
    const minLogP = Math.min(...logPrices) - 0.18;
    const maxLogP = Math.max(...logPrices) + 0.18;

    return {
      pts,
      minScore,
      maxScore,
      minLogP,
      maxLogP,
    };
  }, [cleanModels]);

  const inspectedModel =
    scatterData.pts.find((p) => p.slug === hoveredSlug) ??
    scatterData.pts.find((p) => p.slug === primarySlug) ??
    scatterData.pts[0];

  // 2. 30-Day Spend comparison bars
  const spendBars = useMemo(() => {
    return cleanModels
      .map((m) => {
        const monthlyInTokens = dailyCalls * activeWorkload.inTok * 30;
        const monthlyOutTokens = m.isNonGenerative ? 0 : dailyCalls * activeWorkload.outTok * 30;
        const monthlyCost =
          (monthlyInTokens / 1_000_000) * m.inputPer1M +
          (monthlyOutTokens / 1_000_000) * m.outputPer1M;
        return { ...m, monthlyCost };
      })
      .sort((a, b) => a.monthlyCost - b.monthlyCost);
  }, [cleanModels, dailyCalls, activeWorkload]);

  const maxMonthlyCost = Math.max(1, ...spendBars.map((b) => b.monthlyCost));

  // 3. End-to-End Latency Stack (TTFT + Generation Time) — ONLY models with real measured throughput
  const latencyBars = useMemo(() => {
    return cleanModels
      .filter((m) => !m.isNonGenerative && getValidThroughput(m) !== null)
      .map((m) => {
        const ttftMs = getValidTtftMs(m) ?? 0;
        const ttftSec = ttftMs / 1000;
        const tps = getValidThroughput(m)!;
        const genSec = targetTokens / tps;
        const totalSec = ttftSec + genSec;
        return { ...m, ttftSec, hasMeasuredTtft: getValidTtftMs(m) !== null, genSec, totalSec, tps };
      })
      .sort((a, b) => a.totalSec - b.totalSec);
  }, [cleanModels, targetTokens]);

  const maxTotalSec = Math.max(0.5, ...latencyBars.map((l) => l.totalSec));

  // 4. Live Token Stream Simulation loop
  const leftStreamModel =
    generativeModels.find((m) => m.slug === leftStreamSlug) ??
    generativeModels[0] ??
    primary;
  const rivalModel =
    generativeModels.find((m) => m.slug === rivalSlug && m.slug !== leftStreamModel?.slug) ??
    generativeModels.find((m) => m.slug !== leftStreamModel?.slug) ??
    leftStreamModel;

  const hasEnoughGenerativeForRace = generativeModels.length >= 2;

  const leftStreamTps = getValidThroughput(leftStreamModel) ?? 1;
  const rivalStreamTps = getValidThroughput(rivalModel) ?? 1;
  const leftStreamTtft = getValidTtftMs(leftStreamModel) ?? 0;
  const rivalStreamTtft = getValidTtftMs(rivalModel) ?? 0;

  const primaryFinishMs = leftStreamModel
    ? leftStreamTtft + (targetTokens / leftStreamTps) * 1000
    : 0;
  const rivalFinishMs = rivalModel
    ? rivalStreamTtft + (targetTokens / rivalStreamTps) * 1000
    : 0;
  const maxRaceMs = Math.max(primaryFinishMs, rivalFinishMs, 1000);

  useEffect(() => {
    if (!isStreaming) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = (now: number) => {
      if (startTimeRef.current === null) startTimeRef.current = now;
      const dt = now - startTimeRef.current;
      if (dt >= maxRaceMs + 300) {
        setElapsedMs(maxRaceMs + 300);
        setIsStreaming(false);
        return;
      }
      setElapsedMs(dt);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isStreaming, maxRaceMs]);

  const startRace = () => {
    if (!hasEnoughGenerativeForRace) return;
    startTimeRef.current = null;
    setElapsedMs(0);
    setIsStreaming(true);
  };

  const resetRace = () => {
    setIsStreaming(false);
    startTimeRef.current = null;
    setElapsedMs(0);
  };

  const getStreamProgress = (m: ChartModelPoint | undefined) => {
    if (!m || m.isNonGenerative) {
      return { tokens: 0, pct: 0, text: "", status: "Single-pass (non-generative)", cost: 0, sec: "0.00" };
    }
    const tps = getValidThroughput(m);
    if (tps === null) {
      return { tokens: 0, pct: 0, text: "", status: "Throughput N/A", cost: 0, sec: "0.00" };
    }
    const ttft = getValidTtftMs(m) ?? 0;
    const genElapsed = Math.max(0, elapsedMs - ttft);
    const tokens = Math.min(targetTokens, Math.floor((genElapsed / 1000) * tps));
    const pct = Math.min(100, Math.round((tokens / targetTokens) * 100));
    const charRatio = tokens / targetTokens;
    const repeatedSample = (STREAM_SAMPLE + " " + STREAM_SAMPLE).slice(0, 420);
    const visibleChars = Math.floor(repeatedSample.length * charRatio);
    const status =
      elapsedMs === 0
        ? "Ready"
        : elapsedMs < ttft
        ? `Waiting TTFT (${Math.round(ttft)}ms)...`
        : tokens >= targetTokens
        ? "Completed"
        : "Streaming...";
    const cost =
      (activeWorkload.inTok / 1_000_000) * m.inputPer1M +
      (tokens / 1_000_000) * m.outputPer1M;
    const finishSec = Math.min(elapsedMs, ttft + (targetTokens / tps) * 1000) / 1000;
    return { tokens, pct, text: repeatedSample.slice(0, visibleChars), status, cost, sec: finishSec.toFixed(2) };
  };

  const leftStreamState = getStreamProgress(leftStreamModel);
  const rivalStreamState = getStreamProgress(rivalModel);

  const raceShareUrl = useMemo(() => {
    const lSlug = leftStreamModel?.slug ?? primarySlug;
    const rSlug = rivalModel?.slug ?? "";
    const params = new URLSearchParams({ model: lSlug });
    if (rSlug) params.set("rival", rSlug);
    return `https://promptbill.online/api/og/race?${params.toString()}`;
  }, [leftStreamModel?.slug, primarySlug, rivalModel?.slug]);

  if (!primary || cleanModels.length === 0) return null;

  return (
    <div className="space-y-8">
      {/* ROW 1: Pareto Efficiency Map + 30-Day Workload Cost Comparison */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Chart 1: Price vs. Intelligence Frontier */}
        <section
          id="chart-pareto-frontier"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs xl:col-span-7"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Pareto Efficiency Map
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  Benchmark Score vs. Blended Token Price
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">
                  Top-left = highest intelligence per $
                </span>
                <ShareChartAction
                  targetId="chart-pareto-frontier"
                  fileName={`${primary.slug}-pareto-frontier`}
                  shareTitle={`${primary.name} Price vs. Benchmark Frontier`}
                  shareText={`Checking ${primary.name} (${primary.provider}) benchmark score vs. API token pricing on PromptBill:`}
                />
              </div>
            </div>

            {/* Interactive SVG Scatter */}
            <div className="mt-4 overflow-x-auto">
              <svg
                viewBox="0 0 640 310"
                className="h-auto w-full min-w-[500px] select-none"
                role="img"
                aria-label="Scatter plot comparing model benchmark score against blended API price"
              >
                <defs>
                  <linearGradient id="frontierGlow" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Sweet spot quadrant background */}
                <rect x="64" y="20" width="260" height="125" rx="8" fill="url(#frontierGlow)" />
                <text x="74" y="37" fontSize="10" fontWeight="700" fill="#047857">
                  HIGH VALUE FRONTIER
                </text>

                {/* Horizontal Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                  const y = 20 + t * 235;
                  const val = Math.round(
                    scatterData.maxScore - t * (scatterData.maxScore - scatterData.minScore)
                  );
                  return (
                    <g key={i}>
                      <line
                        x1="64"
                        y1={y}
                        x2="616"
                        y2={y}
                        stroke="#e7e5e4"
                        strokeDasharray={t === 1 ? undefined : "3 3"}
                      />
                      <text x="54" y={y + 4} textAnchor="end" fontSize="11" fill="#78716c" fontFamily="monospace">
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* X-Axis Price Ticks */}
                {[0.05, 0.2, 1, 5, 20].map((priceTick) => {
                  const lp = Math.log10(priceTick);
                  if (lp < scatterData.minLogP || lp > scatterData.maxLogP) return null;
                  const x =
                    64 +
                    ((lp - scatterData.minLogP) / (scatterData.maxLogP - scatterData.minLogP)) *
                      552;
                  return (
                    <g key={priceTick}>
                      <line x1={x} y1="20" x2={x} y2="255" stroke="#f5f5f4" />
                      <text x={x} y="274" textAnchor="middle" fontSize="11" fill="#78716c" fontFamily="monospace">
                        ${priceTick < 1 ? priceTick.toFixed(2) : priceTick}
                      </text>
                    </g>
                  );
                })}

                {/* Axis Titles */}
                <text x="340" y="298" textAnchor="middle" fontSize="11" fontWeight="600" fill="#57534e">
                  Blended API Cost per 1M Tokens (3:1 Input:Output, Log Scale)
                </text>
                <text
                  x="16"
                  y="140"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#57534e"
                  transform="rotate(-90 16 140)"
                >
                  Composite Score
                </text>

                {/* Model Points */}
                {scatterData.pts.map((pt) => {
                  const xRatio =
                    (Math.log10(pt.blendedPrice) - scatterData.minLogP) /
                    (scatterData.maxLogP - scatterData.minLogP);
                  const yRatio =
                    (pt.score - scatterData.minScore) /
                    Math.max(1, scatterData.maxScore - scatterData.minScore);
                  const cx = Math.min(608, Math.max(72, 64 + xRatio * 552));
                  const cy = Math.min(248, Math.max(28, 255 - yRatio * 235));
                  const isPrimary = pt.slug === primarySlug;
                  const isInspected = inspectedModel?.slug === pt.slug;
                  const accent = getProviderAccent(pt.provider);

                  return (
                    <g
                      key={pt.slug}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredSlug(pt.slug)}
                      onClick={() => setHoveredSlug(pt.slug)}
                    >
                      {(isPrimary || isInspected) && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isPrimary ? 15 : 12}
                          fill={isPrimary ? "#d97706" : accent}
                          opacity="0.18"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isPrimary ? 7.5 : isInspected ? 6.5 : 5}
                        fill={isPrimary ? "#b45309" : accent}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      {(isPrimary || isInspected) && (
                        <text
                          x={cx}
                          y={cy - 12}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#1c1917"
                        >
                          {pt.name}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Inspected Model Readout Bar */}
          {inspectedModel && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200/90 bg-stone-50 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: getProviderAccent(inspectedModel.provider) }}
                />
                <span className="font-bold text-stone-900">{inspectedModel.name}</span>
                <span className="text-stone-500">({inspectedModel.provider})</span>
              </div>
              <div className="flex flex-wrap items-center gap-4 font-mono text-stone-700">
                <span>Score: {inspectedModel.score}</span>
                <span>Blended: {fmtUsd(inspectedModel.blendedPrice)}/1M</span>
                <span>Speed: {formatThroughputLabel(inspectedModel)}</span>
              </div>
            </div>
          )}
        </section>

        {/* Chart 2: 30-Day Workload Cost Comparison */}
        <section
          id="chart-30day-spend"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs xl:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Real-World Economics
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  30-Day Spend Across Peer Models
                </h2>
              </div>
              <ShareChartAction
                targetId="chart-30day-spend"
                fileName={`${primary.slug}-30day-spend`}
                shareTitle={`${primary.name} 30-Day API Spend vs. Peers`}
                shareText={`30-day API cost comparison for ${primary.name} (${activeWorkload.label}, ${dailyCalls.toLocaleString()} calls/day):`}
              />
            </div>

            {/* Workload & Volume Controls */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {WORKLOAD_RATIOS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWorkloadId(w.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    workloadId === w.id
                      ? "bg-stone-900 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-stone-600">
              <span>Daily Volume: {dailyCalls.toLocaleString()} requests/day</span>
              <input
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={dailyCalls}
                onChange={(e) => setDailyCalls(Number(e.target.value))}
                aria-label="Daily request volume"
                className="w-32 accent-amber-700"
              />
            </div>

            {/* Horizontal Cost Bars */}
            <div className="mt-5 space-y-3">
              {spendBars.slice(0, 7).map((item) => {
                const isPrimary = item.slug === primarySlug;
                const pct = Math.max(4, Math.round((item.monthlyCost / maxMonthlyCost) * 100));
                return (
                  <div key={item.slug} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={isPrimary ? "font-bold text-amber-900" : "font-medium text-stone-700"}>
                        {item.name}
                        {isPrimary && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Current
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-bold text-stone-900">{fmtUsd(item.monthlyCost)}/mo</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isPrimary ? "bg-amber-600" : "bg-stone-700"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-4 border-t border-stone-100 pt-3 text-[11px] text-stone-500">
            Assumes {(dailyCalls * 30).toLocaleString()} monthly calls ({activeWorkload.inTok.toLocaleString()} in
            {primary.isNonGenerative ? " · single-pass output" : ` / ${activeWorkload.outTok.toLocaleString()} out tokens`}).
          </p>
        </section>
      </div>

      {/* ROW 2: Live Token Stream Simulator + End-to-End Response Latency */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Chart 3: Live Token Stream Speed Simulation */}
        <section
          id="chart-token-stream"
          className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                Interactive Throughput Simulation
              </span>
              <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                Live Token Stream Race ({targetTokens} Tokens)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ShareChartAction
                targetId="chart-token-stream"
                fileName={`${leftStreamModel?.slug ?? primary.slug}-vs-${rivalModel?.slug ?? "rival"}-stream-race`}
                shareTitle={`${leftStreamModel?.name ?? primary.name} vs. ${rivalModel?.name ?? "Rival"} Live Token Stream Race`}
                shareText={`Live Token Stream Race (${targetTokens} tokens): ${leftStreamModel?.name ?? primary.name} (${formatThroughputLabel(leftStreamModel)}) vs. ${rivalModel?.name ?? "Rival"} (${formatThroughputLabel(rivalModel)})`}
                shareUrl={raceShareUrl}
              />

              {hasEnoughGenerativeForRace && (
                <>
                  <select
                    value={rivalModel?.slug ?? ""}
                    onChange={(e) => {
                      resetRace();
                      setRivalSlug(e.target.value);
                    }}
                    aria-label="Select comparison model for token race"
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800"
                  >
                    {generativeModels
                      .filter((m) => m.slug !== leftStreamModel?.slug)
                      .map((m) => (
                        <option key={m.slug} value={m.slug}>
                          vs. {m.name} ({Math.round(getValidThroughput(m)!)} tok/s)
                        </option>
                      ))}
                  </select>

                  <button
                    type="button"
                    onClick={startRace}
                    className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-amber-800"
                  >
                    {isStreaming ? "Streaming..." : elapsedMs > 0 ? "Replay Stream" : "Run Live Stream"}
                  </button>
                </>
              )}
            </div>
          </div>

          {!primaryCanStream && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
              {primary.isNonGenerative ? (
                <span>
                  <strong>{primary.name}</strong> is a non-generative single-pass classification model (output is a probability score rather than streamed tokens), so autoregressive token streaming is disabled for it. Compare generative peers below:
                </span>
              ) : (
                <span>
                  Verified throughput telemetry (<code className="font-mono">tok/s</code>) is not yet published for <strong>{primary.name}</strong>. Showing verified generative peers below without synthetic fallbacks:
                </span>
              )}
            </div>
          )}

          {hasEnoughGenerativeForRace && leftStreamModel && rivalModel ? (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                { model: leftStreamModel, state: leftStreamState, highlight: leftStreamModel.slug === primarySlug },
                { model: rivalModel, state: rivalStreamState, highlight: false },
              ].map(({ model: m, state, highlight }) => (
                <div
                  key={m.slug}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    highlight
                      ? "border-amber-300 bg-amber-50/40"
                      : "border-stone-200 bg-stone-50/60"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-stone-900">{m.name}</div>
                        <div className="text-[11px] text-stone-500">
                          TTFT {formatTtftLabel(m)} · {formatThroughputLabel(m)}
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          state.status === "Completed"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {state.status}
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${
                          highlight ? "bg-amber-600" : "bg-sky-600"
                        }`}
                        style={{ width: `${state.pct}%` }}
                      />
                    </div>

                    {/* Simulated Output Terminal */}
                    <div className="mt-3 h-28 overflow-hidden rounded-lg border border-stone-200/90 bg-white p-3 font-mono text-[11px] leading-relaxed text-stone-700">
                      {state.text || (
                        <span className="text-stone-400">
                          Click &ldquo;Run Live Stream&rdquo; to simulate real-time token generation...
                        </span>
                      )}
                      {isStreaming && state.tokens < targetTokens && (
                        <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-amber-600 align-middle" />
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-200/70 pt-2.5 font-mono text-[11px] text-stone-600">
                    <span>
                      {state.tokens}/{targetTokens} tok ({state.sec}s)
                    </span>
                    <span>Est. Call: {fmtUsd(state.cost)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-5 text-xs text-stone-600">
              At least two generative models with verified throughput (<code className="font-mono">tok/s</code>) are required to run the live token stream race.
            </div>
          )}
        </section>

        {/* Chart 4: End-to-End UX Latency Breakdown */}
        <section
          id="chart-ux-latency"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs xl:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                  End-to-End UX Latency
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  Time to Complete {targetTokens}-Token Reply
                </h2>
              </div>
              <ShareChartAction
                targetId="chart-ux-latency"
                fileName={`${primary.slug}-ux-latency`}
                shareTitle={`${primary.name} End-to-End UX Latency`}
                shareText={`End-to-end response time (TTFT + ${targetTokens} tokens generation) across peer models on PromptBill:`}
              />
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs">
              <span className="text-stone-500">Response length:</span>
              {[120, 240, 600].map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => {
                    resetRace();
                    setTargetTokens(tok);
                  }}
                  className={`rounded-md px-2.5 py-1 font-mono font-semibold ${
                    targetTokens === tok
                      ? "bg-stone-900 text-white"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {tok} tok
                </button>
              ))}
            </div>

            {latencyBars.length > 0 ? (
              <div className="mt-5 space-y-3">
                {latencyBars.slice(0, 7).map((item) => {
                  const isPrimary = item.slug === primarySlug;
                  const ttftPct = Math.round((item.ttftSec / maxTotalSec) * 100);
                  const genPct = Math.max(4, Math.round((item.genSec / maxTotalSec) * 100));
                  return (
                    <div key={item.slug} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={isPrimary ? "font-bold text-amber-900" : "font-medium text-stone-700"}>
                          {item.name}
                        </span>
                        <span className="font-mono font-bold text-stone-900">
                          {item.totalSec.toFixed(2)}s{" "}
                          <span className="font-normal text-stone-400">
                            ({item.hasMeasuredTtft ? `${item.ttftSec.toFixed(2)}s TTFT + ` : ""}
                            {item.genSec.toFixed(2)}s gen @ {Math.round(item.tps)} tok/s)
                          </span>
                        </span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                        {item.ttftSec > 0 && (
                          <div
                            title={`TTFT: ${item.ttftSec.toFixed(2)}s`}
                            className="h-full bg-stone-400"
                            style={{ width: `${ttftPct}%` }}
                          />
                        )}
                        <div
                          title={`Generation: ${item.genSec.toFixed(2)}s`}
                          className={`h-full ${isPrimary ? "bg-amber-600" : "bg-sky-600"}`}
                          style={{ width: `${genPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-600">
                No generative peer models with measured throughput (<code className="font-mono">tok/s</code>) are available in this cohort.
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center gap-4 border-t border-stone-100 pt-3 text-[11px] text-stone-500">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-stone-400" /> First-token wait (TTFT)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-sky-600" /> Token streaming time
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
