"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShareChartAction } from "@/components/models/ShareChartAction";

export type ChartModelPoint = {
  slug: string;
  name: string;
  provider: string;
  score: number;
  inputPer1M: number;
  outputPer1M: number;
  throughputTokSec: number | null;
  ttftMs: number | null;
  isNonGenerative?: boolean;
  contextWindow?: string;
  evidence?: string;
};

type ModelChartsSuiteProps = {
  primarySlug: string;
  models: ChartModelPoint[];
};

type WorkloadPreset = {
  id: string;
  label: string;
  inRatio: number;
  outRatio: number;
};

const WORKLOAD_PRESETS: WorkloadPreset[] = [
  { id: "chat", label: "Chat / RAG (4:1)", inRatio: 4, outRatio: 1 },
  { id: "code", label: "Code & Agents (6:1)", inRatio: 6, outRatio: 1 },
  { id: "gen", label: "Content Gen (1:2)", inRatio: 1, outRatio: 2 },
  { id: "extract", label: "Extraction (12:1)", inRatio: 12, outRatio: 1 },
];

function fmtMoney(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  if (val < 10) return `$${val.toFixed(2)}`;
  return `$${Math.round(val).toLocaleString()}`;
}

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "N/A";
  return `${sec.toFixed(2)}s`;
}

/**
 * Guarantees the target model (`primarySlug`) is NEVER omitted when slicing
 * top-N peers by speed, cost, or benchmark score.
 */
function ensurePrimaryIncluded<T extends { slug: string }>(
  items: T[],
  primarySlug: string,
  maxItems = 8
): T[] {
  const primary = items.find((m) => m.slug === primarySlug);
  const others = items.filter((m) => m.slug !== primarySlug);
  if (!primary) return items.slice(0, maxItems);
  const cappedPeers = others.slice(0, Math.max(0, maxItems - 1));
  return [...cappedPeers, primary];
}

export function ModelChartsSuite({ primarySlug, models }: ModelChartsSuiteProps) {
  const [workloadId, setWorkloadId] = useState<string>("chat");
  const [dailyReqs, setDailyReqs] = useState<number>(10000);
  const [raceRunning, setRaceRunning] = useState<boolean>(false);
  const [raceElapsedSec, setRaceElapsedSec] = useState<number>(0);

  const activeWorkload =
    WORKLOAD_PRESETS.find((w) => w.id === workloadId) ?? WORKLOAD_PRESETS[0];

  const uniqueModels = useMemo(() => {
    const map = new Map<string, ChartModelPoint>();
    for (const m of models) {
      if (!map.has(m.slug)) map.set(m.slug, m);
    }
    return Array.from(map.values());
  }, [models]);

  const primaryModel = useMemo(
    () => uniqueModels.find((m) => m.slug === primarySlug) ?? uniqueModels[0],
    [uniqueModels, primarySlug]
  );

  // 1. Pareto Efficiency Map (always includes primarySlug)
  const paretoPoints = useMemo(() => {
    const valid = uniqueModels.filter(
      (m) => Number.isFinite(m.score) && m.score > 0 && (m.inputPer1M > 0 || m.outputPer1M > 0)
    );
    const withPrimary = ensurePrimaryIncluded(valid, primarySlug, 9);
    return withPrimary.map((m) => {
      const blended = (3 * m.inputPer1M + m.outputPer1M) / 4;
      return {
        ...m,
        blended,
        isPrimary: m.slug === primarySlug,
      };
    });
  }, [uniqueModels, primarySlug]);

  // 2. 30-Day Spend Across Peer Models (always includes primarySlug)
  const spendBars = useMemo(() => {
    const avgTokensPerReq = 1200;
    const totalRatio = activeWorkload.inRatio + activeWorkload.outRatio;
    const inTokPerReq = (avgTokensPerReq * activeWorkload.inRatio) / totalRatio;
    const outTokPerReq = (avgTokensPerReq * activeWorkload.outRatio) / totalRatio;
    const monthlyReqs = dailyReqs * 30;

    const computed = uniqueModels
      .filter((m) => m.inputPer1M >= 0 && m.outputPer1M >= 0)
      .map((m) => {
        const monthlySpend =
          ((monthlyReqs * inTokPerReq) / 1_000_000) * m.inputPer1M +
          ((monthlyReqs * outTokPerReq) / 1_000_000) * m.outputPer1M;
        return {
          ...m,
          monthlySpend,
          isPrimary: m.slug === primarySlug,
        };
      })
      .sort((a, b) => a.monthlySpend - b.monthlySpend);

    return ensurePrimaryIncluded(computed, primarySlug, 8).sort(
      (a, b) => a.monthlySpend - b.monthlySpend
    );
  }, [uniqueModels, activeWorkload, dailyReqs, primarySlug]);

  // 3. End-to-End UX Latency: Time to Complete 240-Token Reply
  // Always retains `primarySlug` alongside up to 7 fastest peers even when `primarySlug`
  // has higher total latency (e.g., 9.44s TTFT + 3.29s gen = 12.73s).
  const latencyBars = useMemo(() => {
    const TARGET_TOKENS = 240;

    const candidates = uniqueModels
      .filter(
        (m) =>
          !m.isNonGenerative &&
          typeof m.throughputTokSec === "number" &&
          Number.isFinite(m.throughputTokSec) &&
          m.throughputTokSec > 0
      )
      .map((m) => {
        const tps = m.throughputTokSec as number;
        const hasExplicitTtft =
          typeof m.ttftMs === "number" && Number.isFinite(m.ttftMs) && m.ttftMs > 0;
        const ttftSec = hasExplicitTtft ? (m.ttftMs as number) / 1000 : 0.45;
        const genSec = TARGET_TOKENS / tps;
        const totalSec = ttftSec + genSec;
        return {
          ...m,
          tps,
          ttftSec,
          hasExplicitTtft,
          genSec,
          totalSec,
          isPrimary: m.slug === primarySlug,
        };
      })
      .sort((a, b) => a.totalSec - b.totalSec);

    const guaranteed = ensurePrimaryIncluded(candidates, primarySlug, 8);
    return guaranteed.sort((a, b) => a.totalSec - b.totalSec);
  }, [uniqueModels, primarySlug]);

  const maxTotalSec = useMemo(
    () => Math.max(1, ...latencyBars.map((b) => b.totalSec)),
    [latencyBars]
  );

  const maxSpend = useMemo(
    () => Math.max(1, ...spendBars.map((b) => b.monthlySpend)),
    [spendBars]
  );

  // 4. Live 240-Token Stream Race (uses the exact same guaranteed `latencyBars` list)
  const raceDurationSec = useMemo(() => {
    if (latencyBars.length === 0) return 5;
    return Math.min(20, Math.max(4, Math.max(...latencyBars.map((b) => b.totalSec)) + 0.5));
  }, [latencyBars]);

  useEffect(() => {
    if (!raceRunning) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      if (elapsed >= raceDurationSec) {
        setRaceElapsedSec(raceDurationSec);
        setRaceRunning(false);
        return;
      }
      setRaceElapsedSec(elapsed);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [raceRunning, raceDurationSec]);

  const handleStartRace = () => {
    setRaceElapsedSec(0);
    setRaceRunning(true);
  };

  const paretoBounds = useMemo(() => {
    if (paretoPoints.length === 0) {
      return { minPrice: 0.1, maxPrice: 50, minScore: 20, maxScore: 100 };
    }
    const prices = paretoPoints.map((p) => Math.max(0.01, p.blended));
    const scores = paretoPoints.map((p) => p.score);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const minS = Math.min(...scores);
    const maxS = Math.max(...scores);
    return {
      minPrice: minP * 0.75,
      maxPrice: maxP * 1.25,
      minScore: Math.max(0, Math.floor(minS - 6)),
      maxScore: Math.min(100, Math.ceil(maxS + 4)),
    };
  }, [paretoPoints]);

  return (
    <div className="space-y-6">
      {/* Row 1: Pareto Efficiency Map + 30-Day Spend Across Peer Models */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Card A: Pareto Efficiency Map */}
        <div
          id="pareto-efficiency-chart"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Pareto Efficiency Map
                </div>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  Benchmark Score vs. Blended Token Price
                </h2>
              </div>
              <ShareChartAction
                targetId="pareto-efficiency-chart"
                fileName={`${primarySlug}-pareto-efficiency`}
                shareTitle={`${primaryModel?.name ?? "Model"} Score vs. Token Price`}
                shareText={`Benchmark intelligence vs. blended token cost for ${primaryModel?.name ?? "this model"} on PromptBill:`}
              />
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Top-left = highest intelligence per $ (3:1 input/output blended rate).
            </p>
          </div>

          {paretoPoints.length > 0 ? (
            <div className="mt-4">
              <div className="relative h-64 w-full rounded-xl border border-stone-200/80 bg-stone-50/60 p-4">
                <div className="pointer-events-none absolute top-3 left-3 h-24 w-40 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    High Value Frontier
                  </span>
                </div>

                {paretoPoints.map((pt) => {
                  const logMin = Math.log10(Math.max(0.005, paretoBounds.minPrice));
                  const logMax = Math.log10(Math.max(0.02, paretoBounds.maxPrice));
                  const logVal = Math.log10(Math.max(0.005, pt.blended));
                  const xPct =
                    logMax > logMin
                      ? Math.min(92, Math.max(8, ((logVal - logMin) / (logMax - logMin)) * 84 + 8))
                      : 50;

                  const sSpan = Math.max(1, paretoBounds.maxScore - paretoBounds.minScore);
                  const yPct = Math.min(
                    88,
                    Math.max(10, 90 - ((pt.score - paretoBounds.minScore) / sSpan) * 78)
                  );

                  return (
                    <div
                      key={pt.slug}
                      style={{ left: `${xPct}%`, top: `${yPct}%` }}
                      className="group absolute -translate-x-1/2 -translate-y-1/2"
                    >
                      <div
                        className={`flex items-center gap-1.5 rounded-full transition-transform group-hover:scale-110 ${
                          pt.isPrimary
                            ? "z-20 border-2 border-white bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md"
                            : "h-3 w-3 border border-white bg-indigo-600/80 shadow-xs"
                        }`}
                      >
                        {pt.isPrimary && <span className="whitespace-nowrap">{pt.name}</span>}
                      </div>
                      {!pt.isPrimary && (
                        <div className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-stone-900 px-2 py-1 text-[10px] font-medium text-white shadow-md group-hover:block">
                          {pt.name}: Score {pt.score} · {fmtMoney(pt.blended)}/1M
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
                <span>← Cheaper ({fmtMoney(paretoBounds.minPrice)}/1M)</span>
                <span>Score: {paretoBounds.minScore}–{paretoBounds.maxScore}</span>
                <span>Higher Cost ({fmtMoney(paretoBounds.maxPrice)}/1M) →</span>
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-stone-200 p-8 text-center text-xs text-stone-500">
              Insufficient benchmark score data to plot Pareto efficiency frontier.
            </div>
          )}
        </div>

        {/* Card B: 30-Day Spend Across Peer Models */}
        <div
          id="peer-spend-chart"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Real-World Economics
                </div>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  30-Day Spend Across Peer Models
                </h2>
              </div>
              <ShareChartAction
                targetId="peer-spend-chart"
                fileName={`${primarySlug}-30day-spend`}
                shareTitle={`${primaryModel?.name ?? "Model"} 30-Day API Spend Comparison`}
                shareText={`Compare 30-day production API costs for ${primaryModel?.name ?? "this model"} against peer LLMs:`}
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setWorkloadId(preset.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    workloadId === preset.id
                      ? "bg-stone-900 text-white"
                      : "border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between gap-4 text-xs">
              <span className="font-medium text-stone-600">
                Daily Volume:{" "}
                <strong className="font-mono text-stone-900">
                  {dailyReqs.toLocaleString()} requests/day
                </strong>
              </span>
              <input
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={dailyReqs}
                onChange={(e) => setDailyReqs(Number(e.target.value))}
                aria-label="Daily request volume"
                className="h-1.5 w-36 cursor-pointer accent-amber-600"
              />
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {spendBars.map((bar) => {
              const widthPct = Math.max(4, Math.min(100, (bar.monthlySpend / maxSpend) * 100));
              return (
                <div key={bar.slug} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`truncate font-semibold ${
                        bar.isPrimary ? "text-amber-900" : "text-stone-700"
                      }`}
                    >
                      {bar.name}
                      {bar.isPrimary && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          Target
                        </span>
                      )}
                    </span>
                    <span className="font-mono font-bold text-stone-900">
                      {fmtMoney(bar.monthlySpend)}/mo
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        bar.isPrimary ? "bg-amber-600" : "bg-stone-400"
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: End-to-End UX Latency + Live 240-Token Stream Race */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Card C: Time to Complete 240-Token Reply */}
        <div
          id="ux-latency-chart"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  End-to-End UX Latency
                </div>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  Time to Complete 240-Token Reply
                </h2>
              </div>
              <ShareChartAction
                targetId="ux-latency-chart"
                fileName={`${primarySlug}-240-token-latency`}
                shareTitle={`${primaryModel?.name ?? "Model"} End-to-End UX Latency (240 Tokens)`}
                shareText={`TTFT + 240-token generation latency breakdown for ${primaryModel?.name ?? "this model"} vs. peer LLMs:`}
              />
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Stacked total latency = Time-To-First-Token (TTFT) + 240-token generation duration.
            </p>
          </div>

          {latencyBars.length > 0 ? (
            <div className="mt-4 space-y-3">
              {latencyBars.map((bar) => {
                const ttftPct = Math.max(2, (bar.ttftSec / maxTotalSec) * 100);
                const genPct = Math.max(2, (bar.genSec / maxTotalSec) * 100);

                return (
                  <div
                    key={bar.slug}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      bar.isPrimary
                        ? "border-amber-300 bg-amber-50/70"
                        : "border-transparent bg-stone-50/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                        <span>{bar.name}</span>
                        {bar.isPrimary && (
                          <span className="rounded bg-amber-200/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-950">
                            Target
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-stone-600">
                        <span>{fmtSec(bar.ttftSec)} TTFT</span>
                        <span className="mx-1 text-stone-400">+</span>
                        <span>{fmtSec(bar.genSec)} gen</span>
                        <span className="mx-1 text-stone-400">=</span>
                        <strong className="font-bold text-stone-900">
                          {fmtSec(bar.totalSec)}
                        </strong>
                      </div>
                    </div>

                    <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-stone-200/80">
                      <div
                        title={`TTFT: ${fmtSec(bar.ttftSec)}`}
                        className="h-full bg-indigo-500"
                        style={{ width: `${ttftPct}%` }}
                      />
                      <div
                        title={`Generation (240 tokens @ ${bar.tps} tok/s): ${fmtSec(bar.genSec)}`}
                        className={`h-full ${bar.isPrimary ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${genPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-stone-500">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-indigo-500" />
                  TTFT (First Token Wait)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  Peer Streaming (240 tok)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-500" />
                  Target Model Streaming
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-stone-200 p-8 text-center text-xs text-stone-500">
              {primaryModel?.isNonGenerative
                ? `${primaryModel.name} is a single-pass non-generative model rather than a streaming token generator.`
                : "Throughput telemetry is unavailable for end-to-end token latency modeling."}
            </div>
          )}
        </div>

        {/* Card D: Live 240-Token Stream Race */}
        <div
          id="live-token-race"
          className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  Real-Time Throughput Simulation
                </div>
                <h2 className="mt-0.5 text-lg font-bold text-stone-900">
                  Live 240-Token Stream Race
                </h2>
              </div>
              <button
                type="button"
                onClick={handleStartRace}
                className="rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-stone-800"
              >
                {raceRunning ? `Racing (${raceElapsedSec.toFixed(1)}s)...` : "Run Stream Race"}
              </button>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Simulates initial TTFT wait followed by live token streaming up to 240 tokens.
            </p>
          </div>

          {latencyBars.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {latencyBars.map((bar) => {
                const isWaitingTtft = raceRunning && raceElapsedSec < bar.ttftSec;
                const streamTime = Math.max(0, raceElapsedSec - bar.ttftSec);
                const tokensGenerated =
                  raceElapsedSec === 0 && !raceRunning
                    ? 240
                    : Math.min(240, Math.floor(streamTime * bar.tps));
                const pct = (tokensGenerated / 240) * 100;

                return (
                  <div key={bar.slug} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`font-semibold ${
                          bar.isPrimary ? "text-amber-900" : "text-stone-700"
                        }`}
                      >
                        {bar.name}{" "}
                        <span className="font-mono text-[11px] font-normal text-stone-500">
                          ({bar.tps} tok/s)
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-stone-600">
                        {isWaitingTtft
                          ? "Waiting TTFT..."
                          : `${tokensGenerated}/240 tok (${fmtSec(bar.totalSec)})`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${
                          isWaitingTtft
                            ? "bg-indigo-400"
                            : bar.isPrimary
                            ? "bg-amber-600"
                            : "bg-emerald-600"
                        }`}
                        style={{ width: `${isWaitingTtft ? 6 : pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-stone-200 p-8 text-center text-xs text-stone-500">
              Stream race is only applicable to autoregressive generative models.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
