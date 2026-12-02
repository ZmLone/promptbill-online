'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildXShareIntentUrl,
  exportSocialChartPng,
} from '@/lib/chartExport';
import { computeBlendedPrice, formatCurrency } from '@/lib/pricingEngine';

export interface BenchmarkModelPoint {
  slug: string;
  name: string;
  provider: string;
  score: number; // 0 - 100 intelligence/quality index
  inputPer1M: number;
  outputPer1M: number;
  ttftMs: number;
  throughputTokSec: number;
  isCurrent?: boolean;
}

interface PositionedPoint extends BenchmarkModelPoint {
  blendedPrice: number;
  px: number;
  py: number;
  labelX: number;
  labelY: number;
  labelAnchor: 'start' | 'end' | 'middle';
  needsLeader: boolean;
  onFrontier: boolean;
}

function calcBlended(inputPer1M: number, outputPer1M: number, inRatio = 3, outRatio = 1) {
  return (
    computeBlendedPrice(inputPer1M, outputPer1M, inRatio, outRatio) ??
    (inputPer1M * inRatio + outputPer1M * outRatio) / (inRatio + outRatio)
  );
}

function calcTotalResponseSec(ttftMs: number, throughputTokSec: number, tokens = 500) {
  const safeTokSec = Math.max(1, throughputTokSec || 60);
  return ttftMs / 1000 + tokens / safeTokSec;
}

export function ModelChartsSuite({
  currentModel,
  peers,
  canonicalUrl,
}: {
  currentModel: BenchmarkModelPoint;
  peers: BenchmarkModelPoint[];
  canonicalUrl?: string;
}) {
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Token Stream Race state
  const [raceRunning, setRaceRunning] = useState<boolean>(false);
  const [raceElapsedMs, setRaceElapsedMs] = useState<number>(0);
  const [raceStartedOnce, setRaceStartedOnce] = useState<boolean>(false);
  const [recordingClip, setRecordingClip] = useState<boolean>(false);
  const raceContainerRef = useRef<HTMLDivElement | null>(null);

  const frontierSvgRef = useRef<SVGSVGElement | null>(null);
  const workloadSvgRef = useRef<SVGSVGElement | null>(null);
  const latencySvgRef = useRef<SVGSVGElement | null>(null);

  const allModels = useMemo(() => {
    const map = new Map<string, BenchmarkModelPoint>();
    map.set(currentModel.slug, { ...currentModel, isCurrent: true });
    for (const p of peers) {
      if (!map.has(p.slug)) {
        map.set(p.slug, { ...p, isCurrent: false });
      }
    }
    return Array.from(map.values());
  }, [currentModel, peers]);

  // Closest rival by score/price for head-to-head race & curves
  const topRivals = useMemo(() => {
    const others = allModels.filter((m) => !m.isCurrent);
    return [...others]
      .sort((a, b) => Math.abs(b.score - currentModel.score) - Math.abs(a.score - currentModel.score))
      .reverse()
      .slice(0, 3);
  }, [allModels, currentModel.score]);

  const primaryRival = topRivals[0] ?? allModels[0];

  // ---------------------------------------------------------------------------
  // 1. COLLISION-FREE PARETO FRONTIER SCATTER DATA
  // ---------------------------------------------------------------------------
  const frontierLayout = useMemo(() => {
    const width = 840;
    const height = 370;
    const pad = { top: 28, right: 44, bottom: 48, left: 56 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const enriched = allModels.map((m) => ({
      ...m,
      blendedPrice: calcBlended(m.inputPer1M, m.outputPer1M, 3, 1),
    }));

    const prices = enriched.map((d) => d.blendedPrice);
    const scores = enriched.map((d) => d.score);

    const rawMinPrice = Math.min(...prices);
    const minPrice = Math.max(0, rawMinPrice * 0.72);
    const maxPrice = Math.max(0.05, Math.max(...prices) * 1.14);
    const minScore = Math.max(50, Math.floor(Math.min(...scores) - 3));
    const maxScore = Math.min(100, Math.ceil(Math.max(...scores) + 2));

    // Compute Pareto Frontier (cheapest price for a given or higher score)
    const sortedByPrice = [...enriched].sort((a, b) => a.blendedPrice - b.blendedPrice);
    const frontierSlugs = new Set<string>();
    let bestScoreSoFar = -Infinity;
    for (const item of sortedByPrice) {
      if (item.score > bestScoreSoFar) {
        frontierSlugs.add(item.slug);
        bestScoreSoFar = item.score;
      }
    }

    const toX = (price: number) =>
      pad.left + ((price - minPrice) / Math.max(0.001, maxPrice - minPrice)) * plotW;
    const toY = (score: number) =>
      pad.top + plotH - ((score - minScore) / Math.max(0.5, maxScore - minScore)) * plotH;

    const rawPoints: PositionedPoint[] = enriched.map((m) => {
      const px = toX(m.blendedPrice);
      const py = toY(m.score);
      const nearRight = px > width - pad.right - 135;
      return {
        ...m,
        px,
        py,
        labelX: nearRight ? px - 11 : px + 11,
        labelY: py + 4,
        labelAnchor: nearRight ? 'end' : 'start',
        needsLeader: false,
        onFrontier: frontierSlugs.has(m.slug),
      };
    });

    // Iterative vertical/horizontal repulsion to prevent label overlap
    const placed: PositionedPoint[] = [];
    const ordered = [...rawPoints].sort((a, b) =>
      a.isCurrent ? -1 : b.isCurrent ? 1 : b.score - a.score
    );

    const candidateOffsets = [
      { dx: 11, dy: 4, anchor: 'start' as const, leader: false },
      { dx: -11, dy: 4, anchor: 'end' as const, leader: false },
      { dx: 0, dy: -14, anchor: 'middle' as const, leader: true },
      { dx: 0, dy: 20, anchor: 'middle' as const, leader: true },
      { dx: 14, dy: -14, anchor: 'start' as const, leader: true },
      { dx: 14, dy: 18, anchor: 'start' as const, leader: true },
      { dx: -14, dy: -14, anchor: 'end' as const, leader: true },
      { dx: -14, dy: 18, anchor: 'end' as const, leader: true },
    ];

    for (const pt of ordered) {
      let chosen = candidateOffsets[0];
      let bestPenalty = Infinity;

      for (const cand of candidateOffsets) {
        const lx = pt.px + cand.dx;
        const ly = pt.py + cand.dy;
        const estWidth = pt.name.length * 6.4 + 10;
        const leftEdge =
          cand.anchor === 'start'
            ? lx
            : cand.anchor === 'end'
            ? lx - estWidth
            : lx - estWidth / 2;
        const rightEdge = leftEdge + estWidth;

        let penalty = 0;
        if (leftEdge < pad.left + 4 || rightEdge > width - pad.right - 4) penalty += 500;
        if (ly < pad.top + 12 || ly > height - pad.bottom - 6) penalty += 500;

        for (const other of placed) {
          const otherW = other.name.length * 6.4 + 10;
          const oLeft =
            other.labelAnchor === 'start'
              ? other.labelX
              : other.labelAnchor === 'end'
              ? other.labelX - otherW
              : other.labelX - otherW / 2;
          const oRight = oLeft + otherW;

          const xOverlap = Math.max(0, Math.min(rightEdge, oRight) - Math.max(leftEdge, oLeft));
          const yDist = Math.abs(ly - other.labelY);
          if (xOverlap > 0 && yDist < 17) {
            penalty += (17 - yDist) * 25 + xOverlap * 2;
          }
          const dotDist = Math.hypot(lx - other.px, ly - other.py);
          if (dotDist < 18) penalty += 120;
        }

        if (penalty < bestPenalty) {
          bestPenalty = penalty;
          chosen = cand;
        }
      }

      placed.push({
        ...pt,
        labelX: pt.px + chosen.dx,
        labelY: pt.py + chosen.dy,
        labelAnchor: chosen.anchor,
        needsLeader: chosen.leader,
      });
    }

    const frontierPoints = placed
      .filter((p) => p.onFrontier)
      .sort((a, b) => a.px - b.px);

    const xTicks = Array.from({ length: 5 }, (_, i) => {
      const val = minPrice + ((maxPrice - minPrice) * i) / 4;
      return { val, x: toX(val) };
    });

    const yTicks = Array.from({ length: 5 }, (_, i) => {
      const val = minScore + ((maxScore - minScore) * i) / 4;
      return { val, y: toY(val) };
    });

    return {
      width,
      height,
      pad,
      plotW,
      plotH,
      points: placed,
      frontierPoints,
      xTicks,
      yTicks,
      currentBlended: calcBlended(currentModel.inputPer1M, currentModel.outputPer1M, 3, 1),
    };
  }, [allModels, currentModel]);

  // ---------------------------------------------------------------------------
  // 2. WORKLOAD TOKEN RATIO SENSITIVITY (30-DAY COST ACROSS REAL WORKLOADS)
  // ---------------------------------------------------------------------------
  const workloadLayout = useMemo(() => {
    const scenarios = [
      { key: 'rag', label: 'RAG / Doc QA (20:1)', inTokens: 10000, outTokens: 500 },
      { key: 'chat', label: 'Standard API (4:1)', inTokens: 4000, outTokens: 1000 },
      { key: 'agent', label: 'Balanced Agent (1:1)', inTokens: 2500, outTokens: 2500 },
      { key: 'code', label: 'Code / Reasoning (1:3)', inTokens: 1500, outTokens: 4500 },
    ];
    const callsPerMonth = 30000;
    const seriesModels = [currentModel, ...topRivals.slice(0, 2)];

    const series = seriesModels.map((m, idx) => {
      const values = scenarios.map((sc) => {
        const costPerCall =
          (sc.inTokens / 1_000_000) * m.inputPer1M +
          (sc.outTokens / 1_000_000) * m.outputPer1M;
        return costPerCall * callsPerMonth;
      });
      return {
        model: m,
        color: idx === 0 ? '#059669' : idx === 1 ? '#0f172a' : '#d97706',
        values,
      };
    });

    const maxCost = Math.max(10, ...series.flatMap((s) => s.values)) * 1.12;
    const width = 840;
    const height = 310;
    const pad = { top: 28, right: 36, bottom: 46, left: 66 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const getX = (i: number) =>
      pad.left + (i / Math.max(1, scenarios.length - 1)) * plotW;
    const getY = (val: number) => pad.top + plotH - (val / maxCost) * plotH;

    return {
      width,
      height,
      pad,
      plotW,
      plotH,
      scenarios,
      series,
      maxCost,
      getX,
      getY,
      callsPerMonth,
    };
  }, [currentModel, topRivals]);

  // ---------------------------------------------------------------------------
  // 3. REAL-WORLD 500-TOKEN END-TO-END LATENCY BREAKDOWN (TTFT + GENERATION)
  // ---------------------------------------------------------------------------
  const latencyLayout = useMemo(() => {
    const models = [currentModel, ...topRivals].slice(0, 4);
    const items = models.map((m) => {
      const ttftSec = Math.max(0.05, (m.ttftMs || 500) / 1000);
      const genSec = 500 / Math.max(1, m.throughputTokSec || 60);
      return {
        model: m,
        ttftSec,
        genSec,
        totalSec: ttftSec + genSec,
      };
    });
    const maxTotal = Math.max(2, ...items.map((i) => i.totalSec)) * 1.18;
    return { items, maxTotal };
  }, [currentModel, topRivals]);

  // ---------------------------------------------------------------------------
  // 4. LIVE TOKEN STREAM RACE ANIMATION (240-TOKEN PAYLOAD + DEEP LINK + CLIP)
  // ---------------------------------------------------------------------------
  const raceTargetTokens = 240;
  const raceSampleCode = `// PromptBill Live Stream Benchmark (240 output tokens)
export async function routeRequest(prompt: string) {
  const quote = estimateTokenCost({
    model: "${currentModel.slug}",
    inputTokens: 3000,
    outputTokens: 240,
  });
  if (quote.latencyMs < 1200 && quote.withinBudget) {
    return await executePrimaryInference(prompt, quote);
  }
  return await fallbackEdgeRouter(prompt);
}`;

  const raceDurationCapMs = useMemo(() => {
    const aTotal =
      calcTotalResponseSec(currentModel.ttftMs, currentModel.throughputTokSec, raceTargetTokens) *
      1000;
    const bTotal = primaryRival
      ? calcTotalResponseSec(
          primaryRival.ttftMs,
          primaryRival.throughputTokSec,
          raceTargetTokens
        ) * 1000
      : aTotal;
    const rawMax = Math.max(aTotal, bTotal, 1500);
    return Math.min(rawMax, 14000);
  }, [currentModel, primaryRival]);

  // Auto-scroll and start race when ?autoplay=1 is present in URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autoplay') === '1') {
      setRaceStartedOnce(true);
      setRaceElapsedMs(0);
      setRaceRunning(true);
      raceContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  useEffect(() => {
    const el = raceContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined' || raceStartedOnce) return;

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRaceStartedOnce(true);
          setRaceElapsedMs(0);
          setRaceRunning(true);
          obs.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [raceStartedOnce]);

  useEffect(() => {
    if (!raceRunning) return;
    let rafId = 0;
    let last = performance.now();
    const speedFactor = raceDurationCapMs > 5500 ? raceDurationCapMs / 5500 : 1;

    const tick = (now: number) => {
      const dt = (now - last) * speedFactor;
      last = now;
      setRaceElapsedMs((prev) => {
        const next = prev + dt;
        if (next >= raceDurationCapMs) {
          setRaceRunning(false);
          return raceDurationCapMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [raceRunning, raceDurationCapMs]);

  const computeRaceStatsAtElapsed = useCallback((m: BenchmarkModelPoint, elapsedMs: number) => {
    const ttft = Math.max(50, m.ttftMs || 400);
    const tokSec = Math.max(1, m.throughputTokSec || 65);
    const totalMs = ttft + (raceTargetTokens / tokSec) * 1000;

    if (elapsedMs <= ttft) {
      return {
        status: 'Waiting TTFT...' as const,
        tokens: 0,
        done: false,
        elapsedSec: Math.min(elapsedMs, ttft) / 1000,
        costUsd: (3000 / 1_000_000) * m.inputPer1M,
      };
    }

    const genElapsedSec = (elapsedMs - ttft) / 1000;
    const generated = Math.min(raceTargetTokens, Math.floor(genElapsedSec * tokSec));
    const done = generated >= raceTargetTokens || elapsedMs >= totalMs;
    const finalTokens = done ? raceTargetTokens : generated;
    const finalTimeSec = done ? totalMs / 1000 : elapsedMs / 1000;
    const costUsd =
      (3000 / 1_000_000) * m.inputPer1M +
      (finalTokens / 1_000_000) * m.outputPer1M;

    return {
      status: done ? ('Complete' as const) : ('Streaming' as const),
      tokens: finalTokens,
      done,
      elapsedSec: finalTimeSec,
      costUsd,
    };
  }, []);

  const currentRace = computeRaceStatsAtElapsed(currentModel, raceElapsedMs);
  const rivalRace = primaryRival ? computeRaceStatsAtElapsed(primaryRival, raceElapsedMs) : null;

  const raceShareUrl = useMemo(() => {
    const base =
      canonicalUrl ||
      (typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : `https://promptbill.online/models/${currentModel.slug}`);
    const rivalParam = primaryRival ? `&race=${encodeURIComponent(primaryRival.slug)}` : '';
    return `${base}?autoplay=1${rivalParam}#live-race`;
  }, [canonicalUrl, currentModel.slug, primaryRival]);

  const handleDownloadRaceClip = useCallback(async () => {
    if (!primaryRival || recordingClip || typeof MediaRecorder === 'undefined') return;
    setRecordingClip(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const stream = canvas.captureStream(30);
      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const clipDurationMs = Math.min(raceDurationCapMs, 4200);
      const speedFactor = raceDurationCapMs / clipDurationMs;

      await new Promise<void>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${currentModel.slug}-vs-${primaryRival.slug}-race.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve();
        };

        recorder.start();
        const startTime = performance.now();

        const drawFrame = (now: number) => {
          const wallElapsed = now - startTime;
          const simElapsed = Math.min(raceDurationCapMs, wallElapsed * speedFactor);

          // Background
          ctx.fillStyle = '#fffbf5';
          ctx.fillRect(0, 0, 1200, 630);

          // Header badge
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.roundRect(48, 36, 210, 32, 16);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 14px ui-sans-serif, system-ui, sans-serif';
          ctx.fillText('PROMPTBILL.ONLINE', 66, 57);

          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.roundRect(272, 36, 300, 32, 16);
          ctx.fill();
          ctx.fillStyle = '#78350f';
          ctx.font = 'bold 14px ui-sans-serif, system-ui, sans-serif';
          ctx.fillText('LIVE TOKEN STREAM SIMULATION', 290, 57);

          // Title
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 34px ui-sans-serif, system-ui, sans-serif';
          ctx.fillText(`${currentModel.name} vs. ${primaryRival.name} (240 Tokens)`, 48, 114);

          // Cards
          const cardSpecs = [
            {
              model: currentModel,
              stats: computeRaceStatsAtElapsed(currentModel, simElapsed),
              x: 48,
              borderColor: '#059669',
              barColor: '#059669',
            },
            {
              model: primaryRival,
              stats: computeRaceStatsAtElapsed(primaryRival, simElapsed),
              x: 616,
              borderColor: '#cbd5e1',
              barColor: '#1e293b',
            },
          ];

          for (const card of cardSpecs) {
            const w = 536;
            const h = 390;
            const y = 145;

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.roundRect(card.x, y, w, h, 18);
            ctx.fill();
            ctx.strokeStyle = card.borderColor;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 22px ui-sans-serif, system-ui, sans-serif';
            ctx.fillText(card.model.name, card.x + 24, y + 40);

            ctx.fillStyle = '#64748b';
            ctx.font = '14px ui-monospace, monospace';
            ctx.fillText(
              `TTFT ${card.model.ttftMs}ms · ~${Math.round(card.model.throughputTokSec)} tok/s`,
              card.x + 24,
              y + 64
            );

            ctx.fillStyle = card.stats.done ? '#065f46' : '#0f172a';
            ctx.font = 'bold 14px ui-sans-serif, system-ui, sans-serif';
            ctx.fillText(card.stats.status, card.x + w - 130, y + 40);

            // Progress bar
            const pct = Math.min(1, card.stats.tokens / raceTargetTokens);
            ctx.fillStyle = '#f1f5f9';
            ctx.beginPath();
            ctx.roundRect(card.x + 24, y + 84, w - 48, 12, 6);
            ctx.fill();

            ctx.fillStyle = card.barColor;
            ctx.beginPath();
            ctx.roundRect(card.x + 24, y + 84, Math.max(8, (w - 48) * pct), 12, 6);
            ctx.fill();

            // Terminal snippet
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.roundRect(card.x + 24, y + 114, w - 48, 180, 12);
            ctx.fill();

            const visibleChars = Math.floor(pct * raceSampleCode.length);
            const snippet =
              card.stats.tokens === 0
                ? `// Waiting ${card.model.ttftMs}ms for first token...`
                : raceSampleCode.slice(0, visibleChars);
            const lines = snippet.split('\n').slice(-7);
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '13px ui-monospace, monospace';
            lines.forEach((line, idx) => {
              ctx.fillText(line.slice(0, 56), card.x + 38, y + 142 + idx * 22);
            });

            // Footer stats
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 16px ui-monospace, monospace';
            ctx.fillText(
              `${card.stats.elapsedSec.toFixed(2)}s  |  ${card.stats.tokens}/${raceTargetTokens} tok  |  $${card.stats.costUsd.toFixed(5)}`,
              card.x + 24,
              y + 345
            );
          }

          ctx.fillStyle = '#64748b';
          ctx.font = '600 15px ui-sans-serif, system-ui, sans-serif';
          ctx.fillText(`promptbill.online/models/${currentModel.slug}`, 48, 582);

          if (wallElapsed < clipDurationMs) {
            requestAnimationFrame(drawFrame);
          } else {
            recorder.stop();
          }
        };

        requestAnimationFrame(drawFrame);
      });
    } finally {
      setRecordingClip(false);
    }
  }, [computeRaceStatsAtElapsed, currentModel, primaryRival, raceDurationCapMs, raceSampleCode, recordingClip]);

  const activePoint =
    frontierLayout.points.find((p) => p.slug === hoveredSlug) ??
    frontierLayout.points.find((p) => p.isCurrent) ??
    frontierLayout.points[0];

  const currentBlendedFormatted = formatCurrency(frontierLayout.currentBlended);

  const shareText = `${currentModel.name} costs ${currentBlendedFormatted}/1M blended tokens (${currentModel.score} benchmark score, ${
    currentModel.ttftMs
  }ms TTFT). Compare live API pricing & latency on PromptBill:`;

  return (
    <div className="space-y-8">
      {/* ===================================================================== */}
      {/* CHART 1: COLLISION-FREE PARETO EFFICIENCY FRONTIER                    */}
      {/* ===================================================================== */}
      <figure className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              <span>Pareto Efficiency Map</span>
              <span>•</span>
              <span>Collision-Free Labels</span>
            </div>
            <h3 className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              {currentModel.name}: Quality Score vs. Blended Token Price
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              3:1 input-to-output blended pricing ($/1M tokens). Top-left models deliver the highest benchmark score per dollar.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exportingKey === 'frontier'}
              onClick={async () => {
                setExportingKey('frontier');
                try {
                  await exportSocialChartPng({
                    title: `${currentModel.name} — Price vs. Benchmark Frontier`,
                    subtitle: `Blended 3:1 Price (${currentBlendedFormatted}/1M) vs. Category Peers`,
                    metricBadge: `Score ${currentModel.score} · ${currentBlendedFormatted}/1M`,
                    svgElement: frontierSvgRef.current,
                    filename: `${currentModel.slug}-frontier-chart.png`,
                  });
                } finally {
                  setExportingKey(null);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
            >
              <span>{exportingKey === 'frontier' ? 'Rendering...' : 'Download PNG'}</span>
            </button>

            <a
              href={buildXShareIntentUrl(shareText, canonicalUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <span>Share on X</span>
            </a>
          </div>
        </div>

        {/* Live Inspector Strip */}
        {activePoint ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  activePoint.isCurrent ? 'bg-emerald-600' : 'bg-slate-600'
                }`}
              />
              <span className="font-bold text-slate-900">{activePoint.name}</span>
              <span className="text-slate-500">({activePoint.provider})</span>
              {activePoint.onFrontier ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  Pareto Optimal
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-slate-700 tabular-nums">
              <span>
                Score: <strong className="text-slate-950">{activePoint.score}</strong>
              </span>
              <span>
                In/Out:{' '}
                <strong className="text-slate-950">
                  {formatCurrency(activePoint.inputPer1M)} / {formatCurrency(activePoint.outputPer1M)}
                </strong>
              </span>
              <span>
                Blended:{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(activePoint.blendedPrice)}/1M
                </strong>
              </span>
              <span>
                Speed:{' '}
                <strong className="text-slate-950">
                  {activePoint.ttftMs}ms · ~{Math.round(activePoint.throughputTokSec)} tok/s
                </strong>
              </span>
            </div>
          </div>
        ) : null}

        {/* Vector Scatter Plot */}
        <div className="mt-4 overflow-x-auto">
          <svg
            ref={frontierSvgRef}
            viewBox={`0 0 ${frontierLayout.width} ${frontierLayout.height}`}
            shapeRendering="geometricPrecision"
            role="img"
            aria-label={`Scatter chart comparing ${currentModel.name} benchmark score and blended price against peer models`}
            className="w-full min-w-[640px] h-auto select-none"
          >
            <defs>
              <linearGradient id="pbSweetSpotGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.10" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            <rect
              x={frontierLayout.pad.left}
              y={frontierLayout.pad.top}
              width={frontierLayout.plotW * 0.48}
              height={frontierLayout.plotH * 0.48}
              fill="url(#pbSweetSpotGrad)"
            />
            <text
              x={frontierLayout.pad.left + 10}
              y={frontierLayout.pad.top + 18}
              fill="#047857"
              fontSize="10"
              fontWeight="700"
              letterSpacing="0.04em"
            >
              VALUE SWEET SPOT (HIGH SCORE · LOW COST)
            </text>

            {frontierLayout.yTicks.map((t, idx) => (
              <g key={`y-${idx}`}>
                <line
                  x1={frontierLayout.pad.left}
                  y1={t.y}
                  x2={frontierLayout.width - frontierLayout.pad.right}
                  y2={t.y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                />
                <text
                  x={frontierLayout.pad.left - 10}
                  y={t.y + 4}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="ui-monospace, monospace"
                >
                  {t.val.toFixed(0)}
                </text>
              </g>
            ))}

            {frontierLayout.xTicks.map((t, idx) => (
              <g key={`x-${idx}`}>
                <line
                  x1={t.x}
                  y1={frontierLayout.pad.top}
                  x2={t.x}
                  y2={frontierLayout.height - frontierLayout.pad.bottom}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
                <text
                  x={t.x}
                  y={frontierLayout.height - frontierLayout.pad.bottom + 20}
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="ui-monospace, monospace"
                >
                  {formatCurrency(t.val)}
                </text>
              </g>
            ))}

            <text
              x={frontierLayout.pad.left + frontierLayout.plotW / 2}
              y={frontierLayout.height - 10}
              textAnchor="middle"
              fill="#475569"
              fontSize="11.5"
              fontWeight="600"
            >
              Blended Price ($ / 1M Tokens, 3:1 Input:Output) — Lower is Cheaper →
            </text>

            {frontierLayout.frontierPoints.length > 1 ? (
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="2"
                strokeDasharray="6 5"
                points={frontierLayout.frontierPoints
                  .map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`)
                  .join(' ')}
              />
            ) : null}

            {frontierLayout.points.map((pt) => {
              const isHovered = hoveredSlug === pt.slug;
              return (
                <g
                  key={pt.slug}
                  onMouseEnter={() => setHoveredSlug(pt.slug)}
                  onMouseLeave={() => setHoveredSlug(null)}
                  className="cursor-pointer"
                >
                  {pt.needsLeader ? (
                    <line
                      x1={pt.px}
                      y1={pt.py}
                      x2={pt.labelX}
                      y2={pt.labelY - 3}
                      stroke={pt.isCurrent ? '#059669' : '#94a3b8'}
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                  ) : null}

                  {pt.isCurrent ? (
                    <circle
                      cx={pt.px}
                      cy={pt.py}
                      r={11}
                      fill="#10b981"
                      fillOpacity="0.18"
                    />
                  ) : null}

                  <circle
                    cx={pt.px}
                    cy={pt.py}
                    r={pt.isCurrent ? 6 : isHovered ? 5.5 : 4.2}
                    fill={pt.isCurrent ? '#059669' : isHovered ? '#0f172a' : '#64748b'}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />

                  <text
                    x={pt.labelX}
                    y={pt.labelY}
                    textAnchor={pt.labelAnchor}
                    fill={pt.isCurrent ? '#0f172a' : isHovered ? '#0f172a' : '#334155'}
                    fontSize={pt.isCurrent ? '12' : '11'}
                    fontWeight={pt.isCurrent || isHovered ? '700' : '500'}
                  >
                    {pt.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <figcaption className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600 leading-relaxed">
          <strong>Key Takeaway:</strong> {currentModel.name} scores{' '}
          <strong>{currentModel.score}</strong> at a 3:1 blended price of{' '}
          <strong>{currentBlendedFormatted}/1M tokens</strong>. Hover any point to inspect exact input/output rates, TTFT, and throughput.
        </figcaption>
      </figure>

      {/* ===================================================================== */}
      {/* CHART 2: LIVE TOKEN STREAM RACE (ANIMATED, DEEP-LINKED & RECORDABLE)   */}
      {/* ===================================================================== */}
      {primaryRival && primaryRival.slug !== currentModel.slug ? (
        <section
          id="live-race"
          ref={raceContainerRef}
          aria-label="Live Token Stream Speed and Cost Race"
          className="scroll-mt-24 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-[#fffbf5] via-white to-slate-50/70 p-5 sm:p-6 shadow-2xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <span>Live Token Stream Simulation</span>
                <span>•</span>
                <span>240-Token Code Payload</span>
              </div>
              <h3 className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                Real-Time Speed &amp; Cost Race: {currentModel.name} vs. {primaryRival.name}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Simulates verified Time-to-First-Token (TTFT) wait followed by live output token streaming and running API cost (3,000 input + 240 output tokens).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setRaceElapsedMs(0);
                  setRaceRunning(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span>{raceRunning ? 'Restart Race' : 'Replay Race'}</span>
              </button>

              <button
                type="button"
                disabled={recordingClip}
                onClick={handleDownloadRaceClip}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{recordingClip ? 'Recording Clip...' : 'Download Race Clip'}</span>
              </button>

              <a
                href={buildXShareIntentUrl(
                  `Speed + Cost Race (${raceTargetTokens} tokens): ${currentModel.name} (${currentModel.ttftMs}ms TTFT, ~${Math.round(
                    currentModel.throughputTokSec
                  )} tok/s) vs ${primaryRival.name} (${primaryRival.ttftMs}ms TTFT, ~${Math.round(
                    primaryRival.throughputTokSec
                  )} tok/s) — watch live simulation:`,
                  raceShareUrl
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <span>Share Race on X</span>
              </a>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { model: currentModel, stats: currentRace, accent: 'emerald' as const },
              { model: primaryRival, stats: rivalRace!, accent: 'slate' as const },
            ].map(({ model, stats, accent }) => {
              const pct = Math.min(100, Math.round((stats.tokens / raceTargetTokens) * 100));
              const visibleChars = Math.floor((pct / 100) * raceSampleCode.length);

              return (
                <div
                  key={model.slug}
                  className={`rounded-xl border p-4 bg-white ${
                    accent === 'emerald' ? 'border-emerald-300/90' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-950">{model.name}</div>
                      <div className="text-[11px] text-slate-500">
                        TTFT {model.ttftMs}ms · ~{Math.round(model.throughputTokSec)} tok/s
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${
                        stats.done
                          ? 'bg-emerald-100 text-emerald-800'
                          : stats.tokens === 0
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-900 text-white'
                      }`}
                    >
                      {stats.status}
                    </span>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-[width] duration-75 ${
                        accent === 'emerald' ? 'bg-emerald-600' : 'bg-slate-800'
                      }`}
                    />
                  </div>

                  <pre className="mt-3 h-28 overflow-hidden rounded-lg bg-slate-950 p-3 font-mono text-[10.5px] leading-relaxed text-slate-200">
                    <code>
                      {stats.tokens === 0
                        ? `// Waiting ${model.ttftMs}ms for first token...`
                        : raceSampleCode.slice(0, visibleChars)}
                    </code>
                  </pre>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 font-mono text-xs tabular-nums">
                    <span className="text-slate-600">
                      Elapsed: <strong className="text-slate-950">{stats.elapsedSec.toFixed(2)}s</strong>
                    </span>
                    <span className="text-slate-600">
                      Tokens: <strong className="text-slate-950">{stats.tokens}/{raceTargetTokens}</strong>
                    </span>
                    <span className="text-slate-600">
                      Cost: <strong className="text-emerald-700">${stats.costUsd.toFixed(5)}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ===================================================================== */}
      {/* CHART 3: WORKLOAD RATIO COST SENSITIVITY (RAG VS CHAT VS CODE)        */}
      {/* ===================================================================== */}
      <figure className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <span>Workload Economics</span>
              <span>•</span>
              <span>30,000 Requests / Month</span>
            </div>
            <h3 className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              30-Day Spend Across Real Input:Output Token Ratios
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Models with asymmetrical input/output rates flip cost rankings depending on whether your app is context-heavy (RAG) or generation-heavy (Code/Reasoning).
            </p>
          </div>

          <button
            type="button"
            disabled={exportingKey === 'workload'}
            onClick={async () => {
              setExportingKey('workload');
              try {
                await exportSocialChartPng({
                  title: `${currentModel.name} — 30-Day Spend by Workload Ratio`,
                  subtitle: 'Monthly API cost across RAG (20:1), Chat (4:1), Agent (1:1), and Code (1:3)',
                  metricBadge: '30K Calls / Mo Comparison',
                  svgElement: workloadSvgRef.current,
                  filename: `${currentModel.slug}-workload-cost-curve.png`,
                });
              } finally {
                setExportingKey(null);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <span>{exportingKey === 'workload' ? 'Rendering...' : 'Download PNG'}</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
          {workloadLayout.series.map((s) => (
            <div key={s.model.slug} className="flex items-center gap-2">
              <span
                style={{ backgroundColor: s.color }}
                className="h-2.5 w-2.5 rounded-full"
              />
              <span className={s.model.isCurrent ? 'font-bold text-slate-950' : 'text-slate-600'}>
                {s.model.name} ({formatCurrency(s.model.inputPer1M)}/{formatCurrency(s.model.outputPer1M)})
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 overflow-x-auto">
          <svg
            ref={workloadSvgRef}
            viewBox={`0 0 ${workloadLayout.width} ${workloadLayout.height}`}
            shapeRendering="geometricPrecision"
            role="img"
            aria-label={`Line chart comparing 30-day API spend of ${currentModel.name} across RAG, Chat, Agent, and Code token ratios`}
            className="w-full min-w-[640px] h-auto"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const val = workloadLayout.maxCost * step;
              const y = workloadLayout.getY(val);
              return (
                <g key={step}>
                  <line
                    x1={workloadLayout.pad.left}
                    y1={y}
                    x2={workloadLayout.width - workloadLayout.pad.right}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                  <text
                    x={workloadLayout.pad.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="11"
                    fontFamily="ui-monospace, monospace"
                  >
                    ${Math.round(val).toLocaleString()}
                  </text>
                </g>
              );
            })}

            {workloadLayout.scenarios.map((sc, idx) => {
              const x = workloadLayout.getX(idx);
              return (
                <g key={sc.key}>
                  <line
                    x1={x}
                    y1={workloadLayout.pad.top}
                    x2={x}
                    y2={workloadLayout.height - workloadLayout.pad.bottom}
                    stroke="#f1f5f9"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={workloadLayout.height - 16}
                    textAnchor="middle"
                    fill="#334155"
                    fontSize="11.5"
                    fontWeight="600"
                  >
                    {sc.label}
                  </text>
                </g>
              );
            })}

            {workloadLayout.series.map((s) => {
              const pts = s.values
                .map((v, idx) => `${workloadLayout.getX(idx).toFixed(1)},${workloadLayout.getY(v).toFixed(1)}`)
                .join(' ');
              return (
                <g key={s.model.slug}>
                  <polyline
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.model.isCurrent ? '3' : '2'}
                    strokeDasharray={s.model.isCurrent ? undefined : '5 4'}
                    points={pts}
                  />
                  {s.values.map((v, idx) => {
                    const cx = workloadLayout.getX(idx);
                    const cy = workloadLayout.getY(v);
                    return (
                      <g key={idx}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={s.model.isCurrent ? 5 : 4}
                          fill={s.color}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        {s.model.isCurrent ? (
                          <text
                            x={cx}
                            y={cy - 10}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize="10.5"
                            fontWeight="700"
                            fontFamily="ui-monospace, monospace"
                          >
                            {formatCurrency(v)}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-3.5 py-2">Model</th>
                {workloadLayout.scenarios.map((sc) => (
                  <th key={sc.key} className="px-3.5 py-2 font-mono">
                    {sc.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {workloadLayout.series.map((s) => (
                <tr key={s.model.slug} className={s.model.isCurrent ? 'bg-emerald-50/40 font-bold' : ''}>
                  <td className="px-3.5 py-2 font-sans font-semibold text-slate-900">
                    {s.model.name}
                  </td>
                  {s.values.map((v, idx) => (
                    <td key={idx} className="px-3.5 py-2 text-slate-800">
                      {formatCurrency(v)}/mo
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>

      {/* ===================================================================== */}
      {/* CHART 4: END-TO-END 500-TOKEN LATENCY BREAKDOWN (TTFT + STREAM)       */}
      {/* ===================================================================== */}
      <figure className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <span>End-to-End UX Latency</span>
              <span>•</span>
              <span>500-Token Response</span>
            </div>
            <h3 className="mt-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950">
              Total Response Time: First-Token Wait (TTFT) + Generation Stream
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Combines initial Time-to-First-Token delay with 500-token output generation time so you can separate real-time chat models from batch/reasoning models.
            </p>
          </div>

          <button
            type="button"
            disabled={exportingKey === 'latency'}
            onClick={async () => {
              setExportingKey('latency');
              try {
                await exportSocialChartPng({
                  title: `${currentModel.name} — End-to-End Response Latency`,
                  subtitle: 'TTFT Wait + 500-Token Generation Time vs. Category Peers',
                  metricBadge: `${calcTotalResponseSec(
                    currentModel.ttftMs,
                    currentModel.throughputTokSec,
                    500
                  ).toFixed(2)}s Total (500 tok)`,
                  svgElement: latencySvgRef.current,
                  filename: `${currentModel.slug}-latency-breakdown.png`,
                });
              } finally {
                setExportingKey(null);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <span>{exportingKey === 'latency' ? 'Rendering...' : 'Download PNG'}</span>
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <svg
            ref={latencySvgRef}
            viewBox={`0 0 840 ${64 + latencyLayout.items.length * 56}`}
            shapeRendering="geometricPrecision"
            role="img"
            aria-label={`Horizontal stacked bar chart showing TTFT wait and 500-token generation time for ${currentModel.name}`}
            className="w-full min-w-[640px] h-auto"
          >
            {latencyLayout.items.map((item, idx) => {
              const y = 24 + idx * 56;
              const barLeft = 220;
              const barMaxW = 480;
              const ttftW = (item.ttftSec / latencyLayout.maxTotal) * barMaxW;
              const genW = (item.genSec / latencyLayout.maxTotal) * barMaxW;

              return (
                <g key={item.model.slug}>
                  <text
                    x={barLeft - 14}
                    y={y + 15}
                    textAnchor="end"
                    fill="#0f172a"
                    fontSize="12"
                    fontWeight={item.model.isCurrent ? '800' : '600'}
                  >
                    {item.model.name}
                  </text>
                  <text
                    x={barLeft - 14}
                    y={y + 30}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="ui-monospace, monospace"
                  >
                    {item.model.ttftMs}ms TTFT · ~{Math.round(item.model.throughputTokSec)} tok/s
                  </text>

                  <rect
                    x={barLeft}
                    y={y + 4}
                    width={barMaxW}
                    height={26}
                    rx={6}
                    fill="#f1f5f9"
                  />

                  <rect
                    x={barLeft}
                    y={y + 4}
                    width={Math.max(4, ttftW)}
                    height={26}
                    rx={6}
                    fill="#f59e0b"
                  />

                  <rect
                    x={barLeft + Math.max(4, ttftW)}
                    y={y + 4}
                    width={Math.max(6, genW)}
                    height={26}
                    rx={4}
                    fill={item.model.isCurrent ? '#059669' : '#1e293b'}
                  />

                  <text
                    x={barLeft + Math.max(4, ttftW) + Math.max(6, genW) + 10}
                    y={y + 21}
                    fill="#0f172a"
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {item.totalSec.toFixed(2)}s
                  </text>
                </g>
              );
            })}

            <g transform={`translate(220, ${28 + latencyLayout.items.length * 56})`}>
              <rect x={0} y={0} width={12} height={12} rx={3} fill="#f59e0b" />
              <text x={18} y={10} fill="#475569" fontSize="11" fontWeight="600">
                Time to First Token (TTFT Wait)
              </text>
              <rect x={225} y={0} width={12} height={12} rx={3} fill="#059669" />
              <text x={243} y={10} fill="#475569" fontSize="11" fontWeight="600">
                500-Token Output Stream Time
              </text>
            </g>
          </svg>
        </div>
      </figure>
    </div>
  );
}
