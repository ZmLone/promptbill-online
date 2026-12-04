"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Plus,
  Award,
  ArrowDownToLine,
  ArrowUpFromLine,
  Timer,
  Zap,
  Maximize2,
  Building2,
} from 'lucide-react';
import type { ModelEntry } from '../lib/catalog';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { normalizeProvider } from '../lib/taxonomy';

function fmtPrice(v: unknown): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'N/A';
  if (v === 0) return '$0.00';
  return `$${v.toFixed(2)}`;
}

function fmtScore(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : 'N/A';
}

function fmtLatency(ms: unknown): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return 'N/A';
  return `${ms.toFixed(1)} ms`;
}

function fmtThroughput(tps: unknown, isNonGen?: boolean): string {
  if (isNonGen) return 'N/A';
  if (typeof tps !== 'number' || !Number.isFinite(tps) || tps <= 0) return 'N/A';
  return `${tps.toFixed(1)}`;
}

function fmtContext(ctx: unknown): string {
  if (typeof ctx === 'number' && Number.isFinite(ctx)) return String(ctx);
  if (typeof ctx === 'string' && ctx.trim()) {
    const numMatch = ctx.trim().match(/^([\d.]+)\s*[kK]/);
    if (numMatch) return String(Number(numMatch[1]));
    return ctx.trim();
  }
  return 'N/A';
}

function ScoreRing({
  score,
  isTopScore,
}: {
  score: number | null;
  isTopScore: boolean;
}) {
  const clamped =
    typeof score === 'number' && Number.isFinite(score)
      ? Math.max(0, Math.min(100, score))
      : 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth="6.5"
        />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={isTopScore ? '#0d7a4a' : '#94a3b8'}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`text-base font-extrabold tracking-tight leading-none ${
            isTopScore ? 'text-emerald-800' : 'text-slate-900'
          }`}
        >
          {typeof score === 'number' && Number.isFinite(score) ? score.toFixed(1) : '—'}
        </span>
        {isTopScore ? (
          <span className="mt-1 rounded-full bg-emerald-800 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
            Top Score
          </span>
        ) : null}
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function DynamicCompareClient({
  models,
  initialSlugs,
  initialA,
  initialB,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
  initialSlugs: string[];
  initialA?: string;
  initialB?: string;
}) {
  const sortedCatalog = useMemo(() => {
    return [...models].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [models]);

  const [modelASlug, setModelASlug] = useState<string>(() => {
    if (initialA && models.some((m) => String(m.slug) === initialA)) return initialA;
    if (initialSlugs[0] && models.some((m) => String(m.slug) === initialSlugs[0])) return initialSlugs[0];
    return String(sortedCatalog[0]?.slug || models[0]?.slug || '');
  });

  const [modelBSlug, setModelBSlug] = useState<string>(() => {
    if (initialB && models.some((m) => String(m.slug) === initialB)) return initialB;
    if (initialSlugs[1] && models.some((m) => String(m.slug) === initialSlugs[1])) return initialSlugs[1];
    const second = sortedCatalog.find(
      (m) => String(m.slug) !== (initialA || initialSlugs[0] || sortedCatalog[0]?.slug)
    );
    return String(second?.slug || sortedCatalog[1]?.slug || models[1]?.slug || models[0]?.slug || '');
  });

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => initialSlugs.slice(2, 4));
  const [showAddRow, setShowAddRow] = useState<boolean>(initialSlugs.length > 2);
  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => String(m.slug) !== modelASlug && String(m.slug) !== modelBSlug
    );
    return String(unused?.slug || sortedCatalog[0]?.slug || '');
  });

  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');

  useEffect(() => {
    if (initialA && models.some((m) => String(m.slug) === initialA)) {
      setModelASlug(initialA);
    } else if (initialSlugs[0] && models.some((m) => String(m.slug) === initialSlugs[0])) {
      setModelASlug(initialSlugs[0]);
    }

    if (initialB && models.some((m) => String(m.slug) === initialB)) {
      setModelBSlug(initialB);
    } else if (initialSlugs[1] && models.some((m) => String(m.slug) === initialSlugs[1])) {
      setModelBSlug(initialSlugs[1]);
    }

    if (initialSlugs.length > 2) {
      setExtraSlugs(initialSlugs.slice(2, 4));
      setShowAddRow(true);
    }
  }, [initialA, initialB, initialSlugs, models]);

  const activeSlugs = useMemo(() => {
    return Array.from(new Set([modelASlug, modelBSlug, ...extraSlugs].filter(Boolean)));
  }, [modelASlug, modelBSlug, extraSlugs]);

  const comparedModels = useMemo(() => {
    return activeSlugs
      .map((slug) => models.find((m) => String(m.slug) === slug))
      .filter(Boolean)
      .map((m) => {
        const modeForRates: EndpointSelectionMode =
          endpointMode === 'first_party' ? 'official' : 'cheapest';
        const eff = getEffectiveModelRates(m as ModelEntry, modeForRates);
        const isNonGen = Boolean(m.isNonGenerative || eff.isNonGenerative);
        const rawSpeed = eff.tokPerSec ?? m.tokPerSec;
        const cleanSpeed =
          !isNonGen && typeof rawSpeed === 'number' && rawSpeed > 0 ? rawSpeed : null;
        const providerInfo = normalizeProvider(m.provider);
        return {
          ...m,
          providerName: providerInfo.name,
          providerSlug: providerInfo.slug,
          inputPer1M: eff.inputPer1M ?? m.inputPer1M,
          outputPer1M: eff.outputPer1M ?? m.outputPer1M,
          tokPerSec: cleanSpeed,
          isNonGenerative: isNonGen,
          _activeLatencyMs: eff.latencyMs ?? m.latencyMs ?? null,
          _activeHost: eff.host || `${providerInfo.name} API Pricing`,
        };
      });
  }, [activeSlugs, models, endpointMode]);

  const topScoreVal = useMemo(() => {
    const scores = comparedModels
      .map((m) => (typeof m.score === 'number' && Number.isFinite(m.score) ? m.score : null))
      .filter((n): n is number => n !== null);
    return scores.length > 0 ? Math.max(...scores) : null;
  }, [comparedModels]);

  function handleSwapModels() {
    setModelASlug(modelBSlug);
    setModelBSlug(modelASlug);
  }

  function handleAddExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    setExtraSlugs((prev) => (prev.includes(slug) ? prev : [...prev.slice(-1), slug]));
  }

  function handleRemoveExtraModel(slug: string) {
    setExtraSlugs((prev) => prev.filter((s) => s !== slug));
  }

  const cardModels = comparedModels.slice(0, 2);

  return (
    <section className="space-y-5 pb-12" aria-label="Head-to-Head LLM Comparisons">
      {/* Page Kicker & Title */}
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-emerald-800">
          PROMPTBILL.ONLINE/COMPARE · OFFICIAL API PRICING, BENCHMARKS &amp; SPEED
        </p>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 leading-tight">
          Head-to-Head LLM Comparisons (A vs B)
        </h1>
      </div>

      {/* Selector & Mode Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2.5 flex-1">
            <div className="space-y-1">
              <label
                htmlFor="pb-select-model-a"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Select Model A
              </label>
              <select
                id="pb-select-model-a"
                value={modelASlug}
                onChange={(e) => setModelASlug(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
              >
                {sortedCatalog.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name} ({normalizeProvider(m.provider).name} · Score {fmtScore(m.score)})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwapModels}
              aria-label="Swap Model A and Model B"
              title="Swap Model A and Model B"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-950 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <label
                htmlFor="pb-select-model-b"
                className="block text-[11px] font-semibold text-slate-600"
              >
                Select Model B
              </label>
              <select
                id="pb-select-model-b"
                value={modelBSlug}
                onChange={(e) => setModelBSlug(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
              >
                {sortedCatalog.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name} ({normalizeProvider(m.provider).name} · Score {fmtScore(m.score)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Endpoint mode"
              className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                onClick={() => setEndpointMode('cheapest')}
                className={`h-full rounded-md px-3 transition-colors cursor-pointer whitespace-nowrap ${
                  endpointMode === 'cheapest'
                    ? 'bg-white font-semibold text-slate-950 shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cheapest Endpoint
              </button>
              <button
                type="button"
                onClick={() => setEndpointMode('first_party' as EndpointSelectionMode)}
                className={`h-full rounded-md px-3 transition-colors cursor-pointer whitespace-nowrap ${
                  (endpointMode as string) === 'first_party' || endpointMode === 'official'
                    ? 'bg-white font-semibold text-slate-950 shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                First-Party API
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddRow((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Model</span>
            </button>
          </div>
        </div>

        {showAddRow ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {extraSlugs.map((slug) => {
                const found = models.find((m) => String(m.slug) === slug);
                return (
                  <span
                    key={slug}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-800"
                  >
                    <span>{found?.name || slug}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExtraModel(slug)}
                      aria-label={`Remove ${found?.name || slug}`}
                      className="text-slate-500 hover:text-slate-950 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={pickerSlug}
                onChange={(e) => setPickerSlug(e.target.value)}
                aria-label="Choose additional model"
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
              >
                {sortedCatalog.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleAddExtraModel(pickerSlug)}
                className="h-8 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Two Summary Cards with Circular Score Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cardModels.map((m) => {
          const isTop =
            topScoreVal !== null &&
            typeof m.score === 'number' &&
            m.score === topScoreVal;
          return (
            <div
              key={m.slug}
              className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs flex items-center gap-4 sm:gap-5"
            >
              <ScoreRing score={m.score} isTopScore={isTop} />
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  href={`/models/${m.slug}`}
                  className="block truncate text-base sm:text-lg font-bold text-slate-950 hover:text-emerald-800"
                >
                  {m.name} • {m.providerName}
                </Link>
                <div className="text-[11px] font-medium text-slate-500">
                  API Cost Summary
                </div>
                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-0.5 font-mono text-sm sm:text-[15px] font-bold text-slate-950">
                  <span>{fmtPrice(m.inputPer1M)} / 1M tokens input</span>
                  <span>{fmtPrice(m.outputPer1M)} / 1M tokens output</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70">
              <th className="py-3.5 px-4 sm:px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 w-44 sm:w-52">
                METRIC
              </th>
              {comparedModels.map((m) => (
                <th key={m.slug} className="py-3.5 px-4 sm:px-5 min-w-[180px]">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[9px] font-bold text-white">
                      {m.providerName.slice(0, 1)}
                    </span>
                    <Link
                      href={`/models/${m.slug}`}
                      className="text-xs sm:text-sm font-bold text-slate-950 hover:text-emerald-800"
                    >
                      {m.name}
                    </Link>
                  </div>
                  <div className="mt-0.5 pl-6 text-[11px] font-normal text-slate-500">
                    {m.providerName} API Pricing
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
            {/* Benchmark Score */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Benchmark Score</span>
                </span>
              </td>
              {comparedModels.map((m) => {
                const isTop =
                  topScoreVal !== null &&
                  typeof m.score === 'number' &&
                  m.score === topScoreVal;
                return (
                  <td
                    key={m.slug}
                    className={`py-3.5 px-4 sm:px-5 font-mono ${
                      isTop ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <span
                      className={`font-bold ${
                        isTop ? 'text-emerald-800' : 'text-slate-900'
                      }`}
                    >
                      {fmtScore(m.score)}
                    </span>
                    {isTop ? (
                      <span className="ml-2 inline-flex items-center rounded-full bg-emerald-800 px-2 py-0.5 font-sans text-[10px] font-semibold text-white">
                        Top Score
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>

            {/* Input Cost / 1M */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowDownToLine className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Input Cost / 1M</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtPrice(m.inputPer1M)}
                </td>
              ))}
            </tr>

            {/* Output Cost / 1M */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowUpFromLine className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Output Cost / 1M</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtPrice(m.outputPer1M)}
                </td>
              ))}
            </tr>

            {/* Latency (avg) */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Timer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Latency (avg)</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtLatency(m._activeLatencyMs)}
                </td>
              ))}
            </tr>

            {/* Throughput (t/s) */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Throughput (t/s)</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtThroughput(m.tokPerSec, m.isNonGenerative)}
                </td>
              ))}
            </tr>

            {/* Context Window */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Maximize2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Context Window</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-mono font-medium text-slate-900"
                >
                  {fmtContext(m.contextWindow)}
                </td>
              ))}
            </tr>

            {/* Provider */}
            <tr>
              <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Provider</span>
                </span>
              </td>
              {comparedModels.map((m) => (
                <td
                  key={m.slug}
                  className="py-3.5 px-4 sm:px-5 font-medium text-slate-900"
                >
                  {m.providerName}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
