"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ShareChartAction } from "@/components/models/ShareChartAction";
import { formatTokenPrice } from "@/lib/formatPrice";
import { workloadValue } from "@/lib/ranking";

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
  return formatTokenPrice(val, { compactLarge: true });
}

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "N/A";
  return `${sec.toFixed(2)}s`;
}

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
  const [selectedParetoSlug, setSelectedParetoSlug] = useState<string>(primarySlug);

  // Reset pareto selection when the primary model changes (render-phase
  // adjustment per React docs — replaces the post-mount sync effect).
  const [prevPrimarySlug, setPrevPrimarySlug] = useState(primarySlug);
  if (primarySlug !== prevPrimarySlug) {
    setPrevPrimarySlug(primarySlug);
    setSelectedParetoSlug(primarySlug);
  }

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

  const paretoPoints = useMemo(() => {
    const valid = uniqueModels.filter(
      (m) => Number.isFinite(m.score) && m.score > 0 && (m.inputPer1M > 0 || m.outputPer1M > 0)
    );
    const withPrimary = ensurePrimaryIncluded(valid, primarySlug, 9);
    return withPrimary.map((m) => {
      const blended = (3 * m.inputPer1M + m.outputPer1M) / 4;
      const scorePerDollar = workloadValue(m.score, m.inputPer1M, m.outputPer1M);
      return {
        ...m,
        blended,
        scorePerDollar,
        isPrimary: m.slug === primarySlug,
      };
    });
  }, [uniqueModels, primarySlug]);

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
    const paddedMinS = Math.max(0, Math.floor((minS - 3) / 2) * 2);
    const paddedMaxS = Math.min(100, Math.ceil((maxS + 3) / 2) * 2);
    return {
      minPrice: minP * 0.72,
      maxPrice: maxP * 1.3,
      minScore: paddedMinS,
      maxScore: paddedMaxS > paddedMinS ? paddedMaxS : paddedMinS + 10,
    };
  }, [paretoPoints]);

  const positionedParetoPoints = useMemo(() => {
    const logMin = Math.log10(Math.max(0.005, paretoBounds.minPrice));
    const logMax = Math.log10(Math.max(0.02, paretoBounds.maxPrice));
    const sSpan = Math.max(1, paretoBounds.maxScore - paretoBounds.minScore);

    return paretoPoints.map((pt) => {
      const logVal = Math.log10(Math.max(0.005, pt.blended));
      const xPct =
        logMax > logMin
          ? Math.min(93, Math.max(8, ((logVal - logMin) / (logMax - logMin)) * 85 + 8))
          : 50;
      const yPct = Math.min(
        88,
        Math.max(12, 90 - ((pt.score - paretoBounds.minScore) / sSpan) * 76)
      );
      return {
        ...pt,
        xPct,
        yPct,
      };
    });
  }, [paretoPoints, paretoBounds]);

  // Compute Pareto-optimal curve (non-dominated points: lower price + higher score)
  const paretoFrontierSvgPoints = useMemo(() => {
    if (positionedParetoPoints.length === 0) return "";
    const sorted = [...positionedParetoPoints].sort((a, b) => a.blended - b.blended);
    let bestScoreSoFar = -Infinity;
    const frontier: typeof sorted = [];
    for (const pt of sorted) {
      if (pt.score > bestScoreSoFar) {
        frontier.push(pt);
        bestScoreSoFar = pt.score;
      }
    }
    if (frontier.length < 2) return "";
    return frontier
      .map((p) => `${(p.xPct * 6).toFixed(1)},${(p.yPct * 2.4).toFixed(1)}`)
      .join(" ");
  }, [positionedParetoPoints]);

  const yTicks = useMemo(() => {
    const { minScore, maxScore } = paretoBounds;
    const midScore = Math.round((minScore + maxScore) / 2);
    return [
      { score: maxScore, topPct: 12 },
      { score: midScore, topPct: 51 },
      { score: minScore, topPct: 90 },
    ];
  }, [paretoBounds]);

  const xTicks = useMemo(() => {
    const midPrice = Math.sqrt(paretoBounds.minPrice * paretoBounds.maxPrice);
    return [
      { label: fmtMoney(paretoBounds.minPrice), leftPct: 8 },
      { label: fmtMoney(midPrice), leftPct: 50.5 },
      { label: fmtMoney(paretoBounds.maxPrice), leftPct: 93 },
    ];
  }, [paretoBounds]);

  const activeParetoPoint = useMemo(() => {
    return (
      positionedParetoPoints.find((p) => p.slug === selectedParetoSlug) ??
      positionedParetoPoints.find((p) => p.isPrimary) ??
      positionedParetoPoints[0] ??
      null
    );
  }, [positionedParetoPoints, selectedParetoSlug]);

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

  const sliderProgress = `${((dailyReqs - 1000) / (100000 - 1000)) * 100}%`;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 1. Pareto Efficiency Map */}
        <figure
          id="pareto-efficiency-chart"
          aria-labelledby="pareto-chart-title"
          className="pb-card flex flex-col p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="pb-eyebrow">Pareto Efficiency Map</p>
              <h2 id="pareto-chart-title" className="pb-h3 mt-1 text-lg">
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
          <figcaption className="mt-1 text-xs text-[var(--pb-ink-muted)]">
            Top-left = highest intelligence per $ (3:1 input/output blended rate). Click or hover
            any point to inspect value efficiency.
          </figcaption>

          {positionedParetoPoints.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              <div className="relative h-64 w-full overflow-hidden rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)]">
                {/* High Value Frontier Zone */}
                <div className="pointer-events-none absolute top-2.5 left-11 z-0 h-24 w-44 rounded-[var(--pb-radius-sm)] border border-[var(--pb-verified-border)] bg-[var(--pb-verified-soft)] px-2.5 py-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--pb-verified)]">
                    High Value Frontier
                  </span>
                </div>

                {/* Y-Axis Score Gridlines & Labels */}
                {yTicks.map((tick) => (
                  <div
                    key={tick.score}
                    style={{ top: `${tick.topPct}%` }}
                    className="pointer-events-none absolute inset-x-0 z-0 flex -translate-y-1/2 items-center"
                  >
                    <span className="pb-mono w-10 pr-2 text-right text-[10px] font-semibold text-[var(--pb-ink-muted)]">
                      {tick.score}
                    </span>
                    <div className="h-px flex-1 border-t border-dashed border-[var(--pb-border-strong)] opacity-60" />
                  </div>
                ))}

                {/* X-Axis Log Price Gridlines */}
                {xTicks.map((xt) => (
                  <div
                    key={xt.label}
                    style={{ left: `${xt.leftPct}%` }}
                    className="pointer-events-none absolute top-2 bottom-5 z-0 w-px border-l border-dashed border-[var(--pb-border-strong)] opacity-60"
                  />
                ))}

                {/* Pareto Frontier Connector */}
                {paretoFrontierSvgPoints ? (
                  <svg
                    viewBox="0 0 600 240"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10 h-full w-full"
                  >
                    <polyline
                      fill="none"
                      stroke="var(--pb-verified)"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      strokeOpacity="0.7"
                      points={paretoFrontierSvgPoints}
                    />
                  </svg>
                ) : null}

                {/* Model Dots */}
                {positionedParetoPoints.map((pt) => {
                  const isSelected = activeParetoPoint?.slug === pt.slug;
                  return (
                    <button
                      key={pt.slug}
                      type="button"
                      onClick={() => setSelectedParetoSlug(pt.slug)}
                      onMouseEnter={() => setSelectedParetoSlug(pt.slug)}
                      style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
                      aria-label={`${pt.name}: score ${pt.score}, blended ${fmtMoney(pt.blended)} per 1M tokens`}
                      className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`flex items-center justify-center rounded-full transition-transform group-hover:scale-110 ${
                            pt.isPrimary
                              ? "border-2 border-[var(--pb-surface)] bg-[var(--pb-accent)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pb-accent-ink)] shadow-[var(--pb-shadow-sm)]"
                              : isSelected
                                ? "h-4 w-4 border-2 border-[var(--pb-surface)] bg-[var(--pb-verified)] ring-2 ring-[var(--pb-verified-border)] shadow-xs"
                                : "h-3.5 w-3.5 border-2 border-[var(--pb-surface)] bg-[var(--pb-dot-default)]"
                          }`}
                        >
                          {pt.isPrimary ? <span className="whitespace-nowrap">{pt.name}</span> : null}
                        </span>
                        {!pt.isPrimary ? (
                          <span className="pb-mono hidden rounded border border-[var(--pb-border)] bg-[var(--pb-surface)] px-1 py-0.5 text-[9px] font-medium text-[var(--pb-ink-secondary)] shadow-2xs sm:inline-block">
                            {pt.name.split(" ").slice(-1)[0]}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}

                {/* Bottom Axis Price Markers */}
                <div className="pb-mono pointer-events-none absolute inset-x-0 bottom-1 z-10 flex items-center justify-between px-11 text-[10px] text-[var(--pb-ink-muted)]">
                  <span>{xTicks[0]?.label}</span>
                  <span>{xTicks[1]?.label}</span>
                  <span>{xTicks[2]?.label}</span>
                </div>
              </div>

              {/* Selected Point Readout Strip */}
              {activeParetoPoint ? (
                <div className="pb-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--pb-ink)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: activeParetoPoint.isPrimary
                          ? "var(--pb-accent)"
                          : "var(--pb-verified)",
                      }}
                    />
                    <span>{activeParetoPoint.name}</span>
                    <span className="text-[11px] font-normal text-[var(--pb-ink-muted)]">
                      ({activeParetoPoint.provider})
                    </span>
                  </div>
                  <div className="pb-mono flex flex-wrap items-center gap-3 text-[11px] text-[var(--pb-ink-secondary)]">
                    <span>
                      Score: <strong className="text-[var(--pb-ink)]">{activeParetoPoint.score}</strong>
                    </span>
                    <span>
                      3:1 Blended:{" "}
                      <strong className="text-[var(--pb-ink)]">
                        {fmtMoney(activeParetoPoint.blended)}/1M
                      </strong>
                    </span>
                    <span>
                      Score/$ (1K std reqs):{" "}
                      <strong className="text-[var(--pb-verified)]">
                        {activeParetoPoint.scorePerDollar !== null &&
                        activeParetoPoint.scorePerDollar > 0
                          ? `${activeParetoPoint.scorePerDollar.toFixed(1)} Score/$`
                          : "N/A"}
                      </strong>
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center justify-between text-[11px] text-[var(--pb-ink-muted)]">
                <span>← Cheaper ({fmtMoney(paretoBounds.minPrice)}/1M)</span>
                <span>
                  Score: {paretoBounds.minScore}–{paretoBounds.maxScore}
                </span>
                <span>Higher Cost ({fmtMoney(paretoBounds.maxPrice)}/1M) →</span>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-[var(--pb-radius-md)] border border-dashed border-[var(--pb-border-strong)] p-8 text-center text-xs text-[var(--pb-ink-muted)]">
              Insufficient benchmark score data to plot Pareto efficiency frontier.
            </div>
          )}
        </figure>

        {/* 2. 30-Day Spend Across Peer Models */}
        <figure
          id="peer-spend-chart"
          aria-labelledby="peer-spend-chart-title"
          className="pb-card flex flex-col p-5 sm:p-6"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="pb-eyebrow" style={{ color: "var(--pb-verified)" }}>
                  Real-World Economics
                </p>
                <h2 id="peer-spend-chart-title" className="pb-h3 mt-1 text-lg">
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

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Workload preset">
              {WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={workloadId === preset.id}
                  onClick={() => setWorkloadId(preset.id)}
                  className="pb-chip"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium text-[var(--pb-ink-secondary)]">
                Daily Volume:{" "}
                <strong className="pb-mono text-[var(--pb-ink)]">
                  {dailyReqs.toLocaleString("en-US")} requests/day
                </strong>
              </span>
              <div className="w-40 max-w-full">
                <input
                  type="range"
                  min={1000}
                  max={100000}
                  step={1000}
                  value={dailyReqs}
                  onChange={(e) => setDailyReqs(Number(e.target.value))}
                  aria-label="Daily request volume"
                  className="pb-slider"
                  style={{ ["--pb-progress" as string]: sliderProgress }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {spendBars.map((bar) => {
              const widthPct = Math.max(4, Math.min(100, (bar.monthlySpend / maxSpend) * 100));
              return (
                <div key={bar.slug} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`truncate font-semibold ${
                        bar.isPrimary ? "text-[var(--pb-accent-text)]" : "text-[var(--pb-ink-secondary)]"
                      }`}
                    >
                      {bar.name}
                      {bar.isPrimary ? (
                        <span className="pb-badge-accent ml-1.5 !py-0">Target</span>
                      ) : null}
                    </span>
                    <span className="pb-mono shrink-0 font-semibold text-[var(--pb-ink)]">
                      {fmtMoney(bar.monthlySpend)}/mo
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--pb-surface-subtle)]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: bar.isPrimary
                          ? "var(--pb-accent)"
                          : "var(--pb-dot-default)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </figure>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* 3. End-to-End UX Latency */}
        <figure
          id="ux-latency-chart"
          aria-labelledby="ux-latency-chart-title"
          className="pb-card flex flex-col p-5 sm:p-6"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="pb-eyebrow" style={{ color: "var(--pb-info)" }}>
                  End-to-End UX Latency
                </p>
                <h2 id="ux-latency-chart-title" className="pb-h3 mt-1 text-lg">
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
            <figcaption className="mt-1 text-xs text-[var(--pb-ink-muted)]">
              Stacked total latency = Time-To-First-Token (TTFT) + 240-token generation duration.
            </figcaption>
          </div>

          {latencyBars.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              {latencyBars.map((bar) => {
                const ttftPct = Math.max(2, (bar.ttftSec / maxTotalSec) * 100);
                const genPct = Math.max(2, (bar.genSec / maxTotalSec) * 100);

                return (
                  <div
                    key={bar.slug}
                    className={`rounded-[var(--pb-radius-sm)] border p-2.5 transition-colors ${
                      bar.isPrimary
                        ? "border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)]"
                        : "border-[var(--pb-border-hairline)] bg-[var(--pb-surface-subtle)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--pb-ink)]">
                        <span>{bar.name}</span>
                        {bar.isPrimary ? (
                          <span className="pb-badge-accent !py-0">Target</span>
                        ) : null}
                      </div>
                      <div className="pb-mono text-[11px] text-[var(--pb-ink-muted)]">
                        <span>{fmtSec(bar.ttftSec)} TTFT</span>
                        <span className="mx-1">+</span>
                        <span>{fmtSec(bar.genSec)} gen</span>
                        <span className="mx-1">=</span>
                        <strong className="font-semibold text-[var(--pb-ink)]">
                          {fmtSec(bar.totalSec)}
                        </strong>
                      </div>
                    </div>

                    <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--pb-border)]">
                      <div
                        title={`TTFT: ${fmtSec(bar.ttftSec)}`}
                        className="h-full"
                        style={{ width: `${ttftPct}%`, backgroundColor: "var(--pb-chart-3)" }}
                      />
                      <div
                        title={`Generation (240 tokens @ ${bar.tps} tok/s): ${fmtSec(bar.genSec)}`}
                        className="h-full"
                        style={{
                          width: `${genPct}%`,
                          backgroundColor: bar.isPrimary
                            ? "var(--pb-accent)"
                            : "var(--pb-verified)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[var(--pb-ink-muted)]">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: "var(--pb-chart-3)" }}
                  />
                  TTFT (First Token Wait)
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: "var(--pb-verified)" }}
                  />
                  Peer Streaming (240 tok)
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: "var(--pb-accent)" }}
                  />
                  Target Model Streaming
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-[var(--pb-radius-md)] border border-dashed border-[var(--pb-border-strong)] p-8 text-center text-xs text-[var(--pb-ink-muted)]">
              {primaryModel?.isNonGenerative
                ? `${primaryModel.name} is a single-pass non-generative model rather than a streaming token generator.`
                : "Throughput telemetry is unavailable for end-to-end token latency modeling."}
            </div>
          )}
        </figure>

        {/* 4. Live 240-Token Stream Race */}
        <figure
          id="live-token-race"
          aria-labelledby="live-race-chart-title"
          className="pb-card flex flex-col p-5 sm:p-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="pb-eyebrow">Real-Time Throughput Simulation</p>
                <h2 id="live-race-chart-title" className="pb-h3 mt-1 text-lg">
                  Live 240-Token Stream Race
                </h2>
              </div>
              <button
                type="button"
                onClick={handleStartRace}
                className="pb-btn-primary pb-btn-sm"
              >
                {raceRunning ? `Racing (${raceElapsedSec.toFixed(1)}s)...` : "Run Stream Race"}
              </button>
            </div>
            <figcaption className="mt-1 text-xs text-[var(--pb-ink-muted)]">
              Simulates initial TTFT wait followed by live token streaming up to 240 tokens.
            </figcaption>
          </div>

          {latencyBars.length > 0 ? (
            <div className="mt-4 space-y-2.5">
              <div className="pb-panel flex items-center justify-between px-3 py-1.5 text-[11px] text-[var(--pb-ink-secondary)]">
                <span>
                  {raceRunning
                    ? `Elapsed: ${raceElapsedSec.toFixed(1)}s / ${raceDurationSec.toFixed(1)}s`
                    : raceElapsedSec > 0
                      ? "Simulation complete (240 tokens)"
                      : "Baseline snapshot (240 tokens) — click Run Stream Race to animate"}
                </span>
                {raceElapsedSec > 0 && !raceRunning ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRaceRunning(false);
                      setRaceElapsedSec(0);
                    }}
                    className="pb-link text-xs"
                  >
                    Reset
                  </button>
                ) : null}
              </div>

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
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`truncate font-semibold ${
                          bar.isPrimary
                            ? "text-[var(--pb-accent-text)]"
                            : "text-[var(--pb-ink-secondary)]"
                        }`}
                      >
                        {bar.name}{" "}
                        <span className="pb-mono text-[11px] font-normal text-[var(--pb-ink-muted)]">
                          ({bar.tps} tok/s)
                        </span>
                      </span>
                      <span className="pb-mono shrink-0 text-[11px] text-[var(--pb-ink-muted)]">
                        {isWaitingTtft
                          ? "Waiting TTFT..."
                          : `${tokensGenerated}/240 tok (${fmtSec(bar.totalSec)})`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--pb-surface-subtle)]">
                      <div
                        className="h-full rounded-full transition-all duration-75"
                        style={{
                          width: `${isWaitingTtft ? 6 : pct}%`,
                          backgroundColor: isWaitingTtft
                            ? "var(--pb-chart-3)"
                            : bar.isPrimary
                              ? "var(--pb-accent)"
                              : "var(--pb-verified)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-[var(--pb-radius-md)] border border-dashed border-[var(--pb-border-strong)] p-8 text-center text-xs text-[var(--pb-ink-muted)]">
              Stream race is only applicable to autoregressive generative models.
            </div>
          )}
        </figure>
      </div>
    </div>
  );
}
