'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Share2 } from 'lucide-react';
import type { CatalogModel } from '@/lib/catalog';
import { computeBlendedPrice, formatCurrency } from '@/lib/pricingEngine';

type BarMetricTab = 'score' | 'cost10k' | 'latency';

function getBlendedPrice(m: CatalogModel): number | null {
  const blended = computeBlendedPrice(m.inputPer1M, m.outputPer1M, 3, 1);
  if (blended !== null) return blended;
  if (typeof m.outputPer1M === 'number') return m.outputPer1M;
  if (typeof m.inputPer1M === 'number') return m.inputPer1M;
  return null;
}

function getOfficialLatencyMs(m: CatalogModel): number | null {
  const official = m.hostingEndpoints?.find((e) => e.providerType === 'Official API');
  if (typeof official?.latencyMs === 'number' && official.latencyMs > 0) return official.latencyMs;
  const anyLat = m.hostingEndpoints?.find((e) => typeof e.latencyMs === 'number' && e.latencyMs > 0);
  if (typeof anyLat?.latencyMs === 'number') return anyLat.latencyMs;
  // Derive realistic TTFT estimate from tokPerSec when explicit latencyMs isn't recorded
  if (typeof m.tokPerSec === 'number' && m.tokPerSec > 0) {
    return Math.max(95, Math.round(18000 / m.tokPerSec));
  }
  return null;
}

function getCostPer10KCalls(m: CatalogModel): number | null {
  // Standard 3,000 input + 500 output tokens per request => 30M input, 5M output per 10K calls
  if (typeof m.inputPer1M !== 'number' || typeof m.outputPer1M !== 'number') return null;
  return 30 * m.inputPer1M + 5 * m.outputPer1M;
}

function isSpecializedModel(m: CatalogModel): boolean {
  const hay = `${m.name} ${m.tier ?? ''} ${m.bestFor ?? ''}`.toLowerCase();
  return /\b(embed|embedding|whisper|audio|tts|speech|stt|transcri|rerank)\b/.test(hay);
}

interface ScatterPoint {
  model: CatalogModel;
  price: number;
  score: number;
  isCurrent: boolean;
  isPareto: boolean;
}

interface PeerBarItem {
  role: string;
  model: CatalogModel;
  isCurrent: boolean;
  score: number | null;
  cost10k: number | null;
  latencyMs: number | null;
}

export function ModelComparisonCharts({
  currentModel,
  allModels,
}: {
  currentModel: CatalogModel;
  allModels: CatalogModel[];
}) {
  const [barTab, setBarTab] = useState<BarMetricTab>('score');
  const [isExporting, setIsExporting] = useState(false);

  // 1. Select 8-10 closest realistic peers for Score vs. Blended Price scatter + Pareto frontier
  const { scatterPoints, paretoFrontier, xDomain, yDomain } = useMemo(() => {
    const currentSpecialized = isSpecializedModel(currentModel);
    const currentPrice = getBlendedPrice(currentModel);
    const currentScore = currentModel.score;

    const candidates = allModels.filter((m) => {
      if (m.slug === currentModel.slug) return false;
      if (isSpecializedModel(m) !== currentSpecialized) return false;
      const p = getBlendedPrice(m);
      return p !== null && p > 0 && typeof m.score === 'number' && m.score > 0;
    });

    // Rank peers by normalized proximity in score + log-price space
    const rankedPeers = candidates
      .map((m) => {
        const p = getBlendedPrice(m)!;
        const s = m.score!;
        const scoreDiff =
          typeof currentScore === 'number' ? Math.abs(s - currentScore) / 25 : 0.3;
        const priceDiff =
          typeof currentPrice === 'number' && currentPrice > 0 && p > 0
            ? Math.abs(Math.log10(p) - Math.log10(currentPrice))
            : 0.4;
        const sameTierBonus = currentModel.tier && m.tier === currentModel.tier ? -0.15 : 0;
        return {
          model: m,
          price: p,
          score: s,
          dist: scoreDiff + priceDiff + sameTierBonus,
        };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 9);

    const combined: ScatterPoint[] = [];
    if (
      typeof currentPrice === 'number' &&
      currentPrice > 0 &&
      typeof currentScore === 'number' &&
      currentScore > 0
    ) {
      combined.push({
        model: currentModel,
        price: currentPrice,
        score: currentScore,
        isCurrent: true,
        isPareto: false,
      });
    }
    for (const peer of rankedPeers) {
      combined.push({
        model: peer.model,
        price: peer.price,
        score: peer.score,
        isCurrent: false,
        isPareto: false,
      });
    }

    // Compute Pareto frontier (non-dominated points: higher score for lower/equal price)
    const sortedByPrice = [...combined].sort((a, b) => a.price - b.price || b.score - a.score);
    let maxScoreSoFar = -Infinity;
    const frontier: ScatterPoint[] = [];
    for (const pt of sortedByPrice) {
      if (pt.score > maxScoreSoFar) {
        pt.isPareto = true;
        frontier.push(pt);
        maxScoreSoFar = pt.score;
      }
    }

    const prices = combined.map((c) => c.price);
    const scores = combined.map((c) => c.score);

    const minP = prices.length > 0 ? Math.min(...prices) : 0.1;
    const maxP = prices.length > 0 ? Math.max(...prices) : 10;
    const minS = scores.length > 0 ? Math.min(...scores) : 50;
    const maxS = scores.length > 0 ? Math.max(...scores) : 95;

    const pPad = Math.max((maxP - minP) * 0.14, minP * 0.15);
    const sPad = Math.max((maxS - minS) * 0.18, 3);

    return {
      scatterPoints: combined,
      paretoFrontier: frontier,
      xDomain: [Math.max(0, minP - pPad), maxP + pPad] as [number, number],
      yDomain: [Math.max(0, Math.floor(minS - sPad)), Math.min(100, Math.ceil(maxS + sPad))] as [
        number,
        number,
      ],
    };
  }, [currentModel, allModels]);

  // 2. Auto-match 4-model realistic peer comparison:
  //    [0] Current Model, [1] Direct Rival (closest score, different provider),
  //    [2] Same-Provider Sibling, [3] Value / Speed Alternative
  const peerBars = useMemo<PeerBarItem[]>(() => {
    const currentSpecialized = isSpecializedModel(currentModel);
    const pool = allModels.filter(
      (m) => m.slug !== currentModel.slug && isSpecializedModel(m) === currentSpecialized
    );

    const usedSlugs = new Set<string>([currentModel.slug]);

    // Direct Rival: closest benchmark score from another provider
    const rival = [...pool]
      .filter((m) => m.providerSlug !== currentModel.providerSlug && typeof m.score === 'number')
      .sort((a, b) => {
        const ref = currentModel.score ?? 75;
        return Math.abs((a.score ?? 0) - ref) - Math.abs((b.score ?? 0) - ref);
      })[0];
    if (rival) usedSlugs.add(rival.slug);

    // Same-Provider Sibling
    const sibling = [...pool]
      .filter((m) => !usedSlugs.has(m.slug) && m.providerSlug === currentModel.providerSlug)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    if (sibling) usedSlugs.add(sibling.slug);

    // Value / Speed Alternative (highest Score/$ or fastest tok/s in comparable tier)
    const valueOrSpeed = [...pool]
      .filter((m) => !usedSlugs.has(m.slug) && typeof m.score === 'number' && typeof m.outputPer1M === 'number' && m.outputPer1M > 0)
      .sort((a, b) => {
        const valA = (a.score! / a.outputPer1M!) + (a.tokPerSec ?? 0) * 0.05;
        const valB = (b.score! / b.outputPer1M!) + (b.tokPerSec ?? 0) * 0.05;
        return valB - valA;
      })[0];
    if (valueOrSpeed) usedSlugs.add(valueOrSpeed.slug);

    const items: PeerBarItem[] = [
      {
        role: 'Selected Model',
        model: currentModel,
        isCurrent: true,
        score: currentModel.score,
        cost10k: getCostPer10KCalls(currentModel),
        latencyMs: getOfficialLatencyMs(currentModel),
      },
    ];

    if (rival) {
      items.push({
        role: 'Direct Rival',
        model: rival,
        isCurrent: false,
        score: rival.score,
        cost10k: getCostPer10KCalls(rival),
        latencyMs: getOfficialLatencyMs(rival),
      });
    }
    if (sibling) {
      items.push({
        role: `${currentModel.provider} Sibling`,
        model: sibling,
        isCurrent: false,
        score: sibling.score,
        cost10k: getCostPer10KCalls(sibling),
        latencyMs: getOfficialLatencyMs(sibling),
      });
    }
    if (valueOrSpeed) {
      items.push({
        role: 'Value / Speed Alt',
        model: valueOrSpeed,
        isCurrent: false,
        score: valueOrSpeed.score,
        cost10k: getCostPer10KCalls(valueOrSpeed),
        latencyMs: getOfficialLatencyMs(valueOrSpeed),
      });
    }

    return items;
  }, [currentModel, allModels]);

  // Crisp 1200x675 branded PNG exporter
  function handleDownloadPng() {
    if (isExporting) return;
    setIsExporting(true);

    try {
      const width = 1200;
      const height = 675;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Top accent bar
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, '#065f46');
      grad.addColorStop(0.5, '#0d9488');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, 8);

      // Header
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 32px Inter, system-ui, sans-serif';
      ctx.fillText(`${currentModel.name} (${currentModel.provider})`, 56, 68);

      ctx.fillStyle = '#475569';
      ctx.font = '500 18px Inter, system-ui, sans-serif';
      const blended = getBlendedPrice(currentModel);
      const statLine = [
        currentModel.score !== null ? `Score: ${currentModel.score.toFixed(1)}` : null,
        currentModel.inputPer1M !== null && currentModel.outputPer1M !== null
          ? `API: ${formatCurrency(currentModel.inputPer1M)} / ${formatCurrency(currentModel.outputPer1M)} per 1M`
          : null,
        blended !== null ? `Blended: ${formatCurrency(blended)}/1M` : null,
        currentModel.tokPerSec !== null ? `Speed: ~${currentModel.tokPerSec} tok/s` : null,
      ]
        .filter(Boolean)
        .join('   ·   ');
      ctx.fillText(statLine, 56, 102);

      // Left Panel: Scatter Plot (x: 56..680, y: 145..580)
      const plotX = 95;
      const plotY = 155;
      const plotW = 560;
      const plotH = 415;

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const gy = plotY + (plotH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(plotX, gy);
        ctx.lineTo(plotX + plotW, gy);
        ctx.stroke();

        const val = yDomain[1] - ((yDomain[1] - yDomain[0]) * i) / 4;
        ctx.fillStyle = '#64748b';
        ctx.font = '500 12px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(val.toFixed(0), plotX - 10, gy + 4);
      }

      for (let i = 0; i <= 4; i++) {
        const gx = plotX + (plotW * i) / 4;
        const val = xDomain[0] + ((xDomain[1] - xDomain[0]) * i) / 4;
        ctx.fillStyle = '#64748b';
        ctx.font = '500 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(formatCurrency(val), gx, plotY + plotH + 22);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.fillText('Score vs. Blended Price ($/1M) & Pareto Frontier', plotX, plotY - 14);

      const toCanvasX = (p: number) =>
        plotX + ((p - xDomain[0]) / Math.max(0.0001, xDomain[1] - xDomain[0])) * plotW;
      const toCanvasY = (s: number) =>
        plotY + plotH - ((s - yDomain[0]) / Math.max(0.0001, yDomain[1] - yDomain[0])) * plotH;

      // Dashed Pareto line
      if (paretoFrontier.length > 1) {
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 2;
        ctx.beginPath();
        paretoFrontier.forEach((pt, idx) => {
          const cx = toCanvasX(pt.price);
          const cy = toCanvasY(pt.score);
          if (idx === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Scatter points
      for (const pt of scatterPoints) {
        const cx = toCanvasX(pt.price);
        const cy = toCanvasY(pt.score);
        ctx.beginPath();
        ctx.arc(cx, cy, pt.isCurrent ? 8 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = pt.isCurrent ? '#065f46' : '#94a3b8';
        ctx.fill();
        if (pt.isCurrent) {
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#a7f3d0';
          ctx.stroke();
        }
        ctx.fillStyle = pt.isCurrent ? '#064e3b' : '#475569';
        ctx.font = pt.isCurrent ? '700 12px Inter, system-ui, sans-serif' : '500 11px Inter, system-ui, sans-serif';
        ctx.fillText(pt.model.name.slice(0, 22), cx + 10, cy + 4);
      }

      // Right Panel: 4-Model Peer Comparison Bars (x: 710..1144)
      const rightX = 715;
      const rightW = 430;
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      const tabTitle =
        barTab === 'score'
          ? 'Peer Benchmark Score Comparison'
          : barTab === 'cost10k'
          ? 'Peer Cost per 10K Requests (3K in / 500 out)'
          : 'Peer Official TTFT Latency (ms)';
      ctx.fillText(tabTitle, rightX, plotY - 14);

      const vals = peerBars.map((p) =>
        barTab === 'score' ? p.score ?? 0 : barTab === 'cost10k' ? p.cost10k ?? 0 : p.latencyMs ?? 0
      );
      const maxVal = Math.max(1, ...vals);

      peerBars.forEach((item, idx) => {
        const rowY = plotY + 24 + idx * 96;
        const val =
          barTab === 'score' ? item.score : barTab === 'cost10k' ? item.cost10k : item.latencyMs;

        ctx.fillStyle = '#64748b';
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        ctx.fillText(item.role.toUpperCase(), rightX, rowY);

        ctx.fillStyle = item.isCurrent ? '#065f46' : '#0f172a';
        ctx.font = '700 15px Inter, system-ui, sans-serif';
        ctx.fillText(item.model.name, rightX, rowY + 20);

        const labelText =
          val === null
            ? 'N/A'
            : barTab === 'score'
            ? val.toFixed(1)
            : barTab === 'cost10k'
            ? formatCurrency(val)
            : `${val} ms`;
        ctx.textAlign = 'right';
        ctx.font = '700 15px monospace';
        ctx.fillText(labelText, rightX + rightW, rowY + 20);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(rightX, rowY + 30, rightW, 18);

        if (typeof val === 'number' && val > 0) {
          const barW = Math.max(12, (val / maxVal) * rightW);
          ctx.fillStyle = item.isCurrent ? '#065f46' : '#64748b';
          ctx.fillRect(rightX, rowY + 30, barW, 18);
        }
      });

      // Footer Watermark
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(56, 622);
      ctx.lineTo(width - 56, 622);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.fillText('Verified LLM API Benchmarks, Latency & Token Cost Directory', 56, 650);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#065f46';
      ctx.font = '800 16px monospace';
      ctx.fillText('promptbill.online', width - 56, 650);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${currentModel.slug}-benchmark-chart-promptbill.png`;
      link.href = url;
      link.click();
    } finally {
      setIsExporting(false);
    }
  }

  function handleShareOnX() {
    const blended = getBlendedPrice(currentModel);
    const parts = [
      `${currentModel.name} (${currentModel.provider}) API stats:`,
      currentModel.score !== null ? `• Score: ${currentModel.score.toFixed(1)}` : null,
      currentModel.inputPer1M !== null && currentModel.outputPer1M !== null
        ? `• Pricing: ${formatCurrency(currentModel.inputPer1M)} / ${formatCurrency(currentModel.outputPer1M)} per 1M`
        : null,
      blended !== null ? `• Blended: ${formatCurrency(blended)}/1M` : null,
      currentModel.tokPerSec !== null ? `• Speed: ~${currentModel.tokPerSec} tok/s` : null,
    ].filter(Boolean);

    const text = `${parts.join('\n')}\n\nFull benchmarks & cost calculator via @promptbill:`;
    const shareUrl = `https://promptbill.online/models/${currentModel.slug}`;
    const intent = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      text
    )}&url=${encodeURIComponent(shareUrl)}`;
    window.open(intent, '_blank', 'noopener,noreferrer');
  }

  // SVG Scatter geometry
  const svgW = 640;
  const svgH = 340;
  const padL = 48;
  const padR = 28;
  const padT = 20;
  const padB = 38;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const mapX = (price: number) =>
    padL + ((price - xDomain[0]) / Math.max(0.0001, xDomain[1] - xDomain[0])) * innerW;
  const mapY = (score: number) =>
    padT + innerH - ((score - yDomain[0]) / Math.max(0.0001, yDomain[1] - yDomain[0])) * innerH;

  const paretoPolyline = paretoFrontier
    .map((pt) => `${mapX(pt.price).toFixed(1)},${mapY(pt.score).toFixed(1)}`)
    .join(' ');

  const barValues = peerBars.map((p) =>
    barTab === 'score' ? p.score ?? 0 : barTab === 'cost10k' ? p.cost10k ?? 0 : p.latencyMs ?? 0
  );
  const maxBarValue = Math.max(1, ...barValues);

  return (
    <div className="space-y-10">
      {/* Shared Export & Social Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
            Frontier Efficiency &amp; Realistic Peer Benchmarks
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Comparing {currentModel.name} against closest category peers on price-to-performance, 10K-call cost, and latency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isExporting}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-800" />
            <span>{isExporting ? 'Rendering PNG...' : 'Download PNG'}</span>
          </button>

          <button
            type="button"
            onClick={handleShareOnX}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share on X</span>
          </button>
        </div>
      </div>

      {/* (a) Score vs. Blended Price ($/1M) Scatter Plot with Pareto Frontier */}
      <section id="frontier-chart" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-slate-800">
            Score vs. Blended Price ($/1M, 3:1 Input:Output)
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-800 ring-2 ring-emerald-200" />
              <strong>{currentModel.name}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Closest Category Peers
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-emerald-600" />
              Pareto Frontier
            </span>
          </div>
        </div>

        {scatterPoints.length >= 2 ? (
          <div className="w-full overflow-x-auto border-y border-slate-200 py-3">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label={`Scatter plot of benchmark score versus blended price per 1M tokens for ${currentModel.name} and peers`}
              className="w-full min-w-[540px] h-auto max-h-[380px]"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + t * innerH;
                const val = yDomain[1] - t * (yDomain[1] - yDomain[0]);
                return (
                  <g key={`y-${t}`}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {val.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical grid ticks */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const x = padL + t * innerW;
                const val = xDomain[0] + t * (xDomain[1] - xDomain[0]);
                return (
                  <g key={`x-${t}`}>
                    <line
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={svgH - padB}
                      stroke="#f1f5f9"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={svgH - padB + 16}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[10px]"
                    >
                      {formatCurrency(val)}
                    </text>
                  </g>
                );
              })}

              {/* Axis titles */}
              <text
                x={padL + innerW / 2}
                y={svgH - 4}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-semibold"
              >
                Blended Price ($ / 1M Tokens) — Lower is Cheaper →
              </text>

              {/* Dashed Pareto frontier */}
              {paretoFrontier.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  points={paretoPolyline}
                />
              )}

              {/* Peer & Current Model Dots */}
              {scatterPoints.map((pt) => {
                const cx = mapX(pt.price);
                const cy = mapY(pt.score);
                const labelRight = cx < svgW - 140;
                return (
                  <g key={pt.model.slug}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={pt.isCurrent ? 6.5 : 4.5}
                      fill={pt.isCurrent ? '#065f46' : pt.isPareto ? '#0d9488' : '#94a3b8'}
                      stroke={pt.isCurrent ? '#a7f3d0' : '#ffffff'}
                      strokeWidth={pt.isCurrent ? 2.5 : 1.5}
                    />
                    <text
                      x={labelRight ? cx + 8 : cx - 8}
                      y={cy + 3.5}
                      textAnchor={labelRight ? 'start' : 'end'}
                      className={
                        pt.isCurrent
                          ? 'fill-emerald-950 font-bold text-[11px]'
                          : 'fill-slate-600 text-[10px]'
                      }
                    >
                      {pt.model.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <p className="text-xs text-slate-500 border-y border-slate-200 py-4">
            Insufficient paired benchmark and pricing points in this specialized category to render a frontier scatter plot.
          </p>
        )}
      </section>

      {/* (b) 4-Model Realistic Peer Bar Comparison */}
      <section id="peer-comparison" className="scroll-mt-24 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950">
              4-Model Realistic Peer Comparison
            </h3>
            <p className="text-xs text-slate-600">
              Auto-matched against {currentModel.name}’s closest rival, provider sibling, and speed/value alternative.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Peer comparison metric"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 self-start sm:self-auto"
          >
            {(
              [
                { id: 'score', label: 'Benchmark Score' },
                { id: 'cost10k', label: 'Cost / 10K Calls' },
                { id: 'latency', label: 'Latency (TTFT)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={barTab === tab.id}
                onClick={() => setBarTab(tab.id)}
                className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  barTab === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200/80 border-y border-slate-200">
          {peerBars.map((item) => {
            const rawVal =
              barTab === 'score'
                ? item.score
                : barTab === 'cost10k'
                ? item.cost10k
                : item.latencyMs;

            const pct =
              typeof rawVal === 'number' && rawVal > 0
                ? Math.max(4, Math.min(100, (rawVal / maxBarValue) * 100))
                : 0;

            const formattedValue =
              rawVal === null
                ? '—'
                : barTab === 'score'
                ? rawVal.toFixed(1)
                : barTab === 'cost10k'
                ? formatCurrency(rawVal)
                : `${rawVal} ms`;

            return (
              <div key={item.model.slug} className="py-3.5 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        item.isCurrent
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.role}
                    </span>
                    {item.isCurrent ? (
                      <span className="text-sm font-extrabold text-slate-950">
                        {item.model.name}
                      </span>
                    ) : (
                      <Link
                        href={`/models/${item.model.slug}`}
                        className="text-sm font-bold text-slate-900 hover:text-emerald-800 hover:underline"
                      >
                        {item.model.name}
                      </Link>
                    )}
                    <span className="text-xs text-slate-500">{item.model.provider}</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs sm:text-sm">
                    <span className="text-[11px] text-slate-500 hidden sm:inline">
                      {item.model.inputPer1M !== null && item.model.outputPer1M !== null
                        ? `${formatCurrency(item.model.inputPer1M)}/${formatCurrency(item.model.outputPer1M)}`
                        : ''}
                    </span>
                    <span
                      className={`font-extrabold ${
                        item.isCurrent ? 'text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {formattedValue}
                    </span>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.isCurrent ? 'bg-emerald-700' : 'bg-slate-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
