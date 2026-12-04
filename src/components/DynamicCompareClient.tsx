"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { EndpointModeSwitcher } from './EndpointModeSwitcher';

function fmtPrice(v: unknown): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'N/A';
  if (v === 0) return '$0.00';
  if (v < 0.01) return `$${v.toFixed(4)}`;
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

function toCanonicalPairSlug(
  slugA: string,
  slugB: string,
  models: Array<{ slug?: unknown; rank?: unknown }>
): string {
  const rankMap = new Map<string, number>();
  for (const m of models) {
    if (m.slug && typeof m.rank === 'number' && Number.isFinite(m.rank)) {
      rankMap.set(String(m.slug), m.rank);
    }
  }
  const rA = rankMap.get(slugA) ?? 999999;
  const rB = rankMap.get(slugB) ?? 999999;
  if (rA !== rB) {
    return rA < rB ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
  }
  return [slugA, slugB].sort()[0] === slugA ? `${slugA}-vs-${slugB}` : `${slugB}-vs-${slugA}`;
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
  const router = useRouter();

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

  const [extraSlugs, setExtraSlugs] = useState<string[]>(() => initialSlugs.slice(2, 6));
  const [showAddRow, setShowAddRow] = useState<boolean>(initialSlugs.length > 2);
  const [pickerSlug, setPickerSlug] = useState<string>(() => {
    const unused = sortedCatalog.find(
      (m) => String(m.slug) !== modelASlug && String(m.slug) !== modelBSlug
    );
    return String(unused?.slug || sortedCatalog[0]?.slug || '');
  });

  const [providerTab, setProviderTab] = useState<string>('ALL');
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
      setExtraSlugs(initialSlugs.slice(2, 6));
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
        const eff = getEffectiveModelRates(m as ModelEntry, endpointMode);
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

  const modelA = useMemo(
    () => models.find((m) => String(m.slug) === modelASlug) || comparedModels[0],
    [models, modelASlug, comparedModels]
  );

  const modelB = useMemo(
    () => models.find((m) => String(m.slug) === modelBSlug) || comparedModels[1],
    [models, modelBSlug, comparedModels]
  );

  const topScoreVal = useMemo(() => {
    const scores = comparedModels
      .map((m) => (typeof m.score === 'number' && Number.isFinite(m.score) ? m.score : null))
      .filter((n): n is number => n !== null);
    return scores.length > 0 ? Math.max(...scores) : null;
  }, [comparedModels]);

  function handleCompareUrlSync(nextA: string, nextB: string, nextExtra: string[]) {
    const list = Array.from(new Set([nextA, nextB, ...nextExtra].filter(Boolean)));
    const params = new URLSearchParams();
    if (list.length > 0) params.set('models', list.join(','));
    if (nextA) params.set('a', nextA);
    if (nextB) params.set('b', nextB);
    router.replace(`/compare?${params.toString()}`, { scroll: false });
  }

  function handleSwapModels() {
    setModelASlug(modelBSlug);
    setModelBSlug(modelASlug);
    handleCompareUrlSync(modelBSlug, modelASlug, extraSlugs);
  }

  function handleAddExtraModel(slug: string) {
    if (!slug || slug === modelASlug || slug === modelBSlug) return;
    setExtraSlugs((prev) => {
      const updated = prev.includes(slug) ? prev : [...prev.slice(-3), slug];
      handleCompareUrlSync(modelASlug, modelBSlug, updated);
      return updated;
    });
  }

  function handleRemoveExtraModel(slug: string) {
    setExtraSlugs((prev) => {
      const updated = prev.filter((s) => s !== slug);
      handleCompareUrlSync(modelASlug, modelBSlug, updated);
      return updated;
    });
  }

  const popularMatchups = useMemo(() => {
    const top = sortedCatalog.slice(0, 8);
    const pairs: Array<{ a: (typeof top)[number]; b: (typeof top)[number] }> = [];
    for (let i = 0; i < top.length && pairs.length < 6; i++) {
      for (let j = i + 1; j < top.length && pairs.length < 6; j++) {
        pairs.push({ a: top[i], b: top[j] });
      }
    }
    return pairs;
  }, [sortedCatalog]);

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of sortedCatalog) {
      if (m.provider) set.add(normalizeProvider(m.provider).name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sortedCatalog]);

  const groupedMatchups = useMemo(() => {
    const filteredModels =
      providerTab === 'ALL'
        ? sortedCatalog
        : sortedCatalog.filter((m) => normalizeProvider(m.provider).name === providerTab);

    return filteredModels.slice(0, 12).map((primary) => {
      const opponents = sortedCatalog
        .filter((other) => String(other.slug) !== String(primary.slug))
        .slice(0, 4);
      return {
        primary,
        opponents,
      };
    });
  }, [sortedCatalog, providerTab]);

  const dedicatedCanonicalHref =
    modelA && modelB && String(modelA.slug) !== String(modelB.slug)
      ? `/compare/${toCanonicalPairSlug(String(modelA.slug), String(modelB.slug), models)}`
      : null;

  const cardModels = comparedModels.slice(0, 2);

  return (
    <section className="space-y-6 pb-14" aria-label="Head-to-Head LLM Comparisons">
      {/* Page Kicker & Title */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-emerald-800">
            PROMPTBILL.ONLINE/COMPARE · OFFICIAL API PRICING, BENCHMARKS &amp; SPEED
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-950 leading-tight">
            Head-to-Head LLM Comparisons (A vs B)
          </h1>
        </div>
        <Link
          href="/leaderboard"
          className="text-xs font-semibold text-emerald-800 hover:underline"
        >
          ← Back to Leaderboard
        </Link>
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
                onChange={(e) => {
                  const next = e.target.value;
                  setModelASlug(next);
                  handleCompareUrlSync(next, modelBSlug, extraSlugs);
                }}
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
                onChange={(e) => {
                  const next = e.target.value;
                  setModelBSlug(next);
                  handleCompareUrlSync(modelASlug, next, extraSlugs);
                }}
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
            <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />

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
                    <Link
                      href={`/providers/${m.providerSlug}`}
                      className="hover:text-emerald-800 hover:underline"
                    >
                      {m.providerName} API Pricing
                    </Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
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

      {/* Popular & Trending Matchups */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-950">Popular &amp; Trending Matchups</h2>
          {dedicatedCanonicalHref && modelA && modelB ? (
            <Link
              href={dedicatedCanonicalHref}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              Open dedicated page: {modelA.name} vs {modelB.name} →
            </Link>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {popularMatchups.map(({ a, b }) => {
            const pairHref = `/compare/${toCanonicalPairSlug(
              String(a.slug),
              String(b.slug),
              models
            )}`;
            return (
              <div
                key={`${a.slug}-${b.slug}`}
                className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <Link
                    href={pairHref}
                    className="text-xs sm:text-sm font-bold text-slate-950 hover:text-emerald-800"
                  >
                    {a.name} vs. {b.name}
                  </Link>
                  <div className="text-[11px] font-mono text-slate-600">
                    Score {fmtScore(a.score)} vs {fmtScore(b.score)} · {fmtPrice(a.inputPer1M)}/
                    {fmtPrice(a.outputPer1M)} vs {fmtPrice(b.inputPer1M)}/{fmtPrice(b.outputPer1M)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModelASlug(String(a.slug));
                    setModelBSlug(String(b.slug));
                    handleCompareUrlSync(String(a.slug), String(b.slug), extraSlugs);
                  }}
                  className="text-left text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                >
                  Load into comparator above ↑
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* All Head-to-Head Model Matchups */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              All Head-to-Head Model Matchups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grouped by primary model with scores, official API pricing, and throughput.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setProviderTab('ALL')}
              className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                providerTab === 'ALL'
                  ? 'bg-slate-950 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All
            </button>
            {providers.map((prov) => (
              <button
                key={prov}
                type="button"
                onClick={() => setProviderTab(prov)}
                className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                  providerTab === prov
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {prov}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedMatchups.map(({ primary, opponents }) => (
            <div
              key={primary.slug}
              className="rounded-xl border border-slate-200/80 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-950">
                  {primary.name} Comparisons
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Score {fmtScore(primary.score)} · {fmtPrice(primary.inputPer1M)}/
                  {fmtPrice(primary.outputPer1M)}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {opponents.map((opp) => {
                  const pairHref = `/compare/${toCanonicalPairSlug(
                    String(primary.slug),
                    String(opp.slug),
                    models
                  )}`;
                  return (
                    <li key={opp.slug} className="flex items-center justify-between gap-2">
                      <Link
                        href={pairHref}
                        className="font-semibold text-slate-700 hover:text-emerald-800"
                      >
                        {primary.name} vs. {opp.name}
                      </Link>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {fmtScore(primary.score)} vs {fmtScore(opp.score)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
