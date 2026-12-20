'use client';
/**
 * @deprecated The homepage Top-10 curated calculator was removed and replaced
 * by HomeCommunityPlayground (Community Voting + Try Model Playground).
 * This module is retained only for the HomeSpeedHint type; it is no longer
 * imported by any route and must not be re-linked from the homepage.
 */

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  Gauge,
  Layers,
  Scale,
  Search,
  X,
  Zap,
} from 'lucide-react';
import {
  isActivelyTrackedModel,
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '../lib/catalogClient';
import { calculateModelCost, formatCurrency } from '../lib/pricingEngine';
import { modelSupportsModality, type ModelModality } from '../lib/modelTypes';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';

export interface HomeSpeedHint {
  tokPerSec: number | null;
  latencyMs: number | null;
}

type ModalityTab = 'text' | 'image' | 'audio' | 'video';
type SortKey = 'cost' | 'score' | 'input' | 'output' | 'speed' | 'name';

const MODALITY_TABS: Array<{ id: ModalityTab; label: string }> = [
  { id: 'text', label: 'Text' },
  { id: 'image', label: 'Image' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
];

const PRESETS = [
  { id: 'chat', label: 'Chat', inputTokens: 2000, outputTokens: 400, callsPerDay: 3000, cachePct: 20 },
  { id: 'rag', label: 'RAG', inputTokens: 8000, outputTokens: 600, callsPerDay: 2000, cachePct: 50 },
  { id: 'coding', label: 'Coding', inputTokens: 24000, outputTokens: 1500, callsPerDay: 800, cachePct: 60 },
  { id: 'batch', label: 'Batch', inputTokens: 1200, outputTokens: 80, callsPerDay: 25000, cachePct: 0 },
] as const;

/** Curated homepage shortlist size — the full catalog lives at /models. */
const SHORTLIST_SIZE = 10;

function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

function numOrInf(val: number | null | undefined): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : Number.POSITIVE_INFINITY;
}

function cacheBadgeLabel(input: number | null, cached: number | null): string | null {
  if (typeof input !== 'number' || input <= 0) return null;
  if (typeof cached !== 'number' || !Number.isFinite(cached)) return null;
  const ratio = cached / input;
  if (ratio >= 0.99) return null;
  if (ratio <= 0.001) return 'Cache free';
  return `Cache ${Math.round(ratio * 100)}% of in`;
}

function costInputsFor(
  entry: CatalogIndexEntry,
  w: { inputTokens: number; outputTokens: number; callsPerDay: number; cachePct: number; batchOn: boolean },
) {
  return {
    inputTokensPerCall: Math.max(0, w.inputTokens),
    outputTokensPerCall: entry.isNonGenerative ? 0 : Math.max(0, w.outputTokens),
    reasoningTokensPerCall: 0,
    callsPerDay: Math.max(0, w.callsPerDay),
    cacheHitPercent: Math.max(0, Math.min(100, w.cachePct)),
    cacheWriteSharePercent: 0,
    // Batch-aware only when the user opts in and the model offers a batch rate.
    batchPercent: w.batchOn ? 100 : 0,
    retriesPercent: 0,
  };
}

export function HomeCalculatorWorkbench({
  initialEntries,
  initialSpeed = {},
}: {
  initialEntries: CatalogIndexEntry[];
  initialSpeed?: Record<string, HomeSpeedHint>;
}) {
  const [entries, setEntries] = useState<CatalogIndexEntry[]>(initialEntries);
  const [modality, setModality] = useState<ModalityTab>('text');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('cost');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [inputTokens, setInputTokens] = useState(8000);
  const [outputTokens, setOutputTokens] = useState(600);
  const [callsPerDay, setCallsPerDay] = useState(2000);
  const [cachePct, setCachePct] = useState(50);
  const [batchOn, setBatchOn] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadCatalogIndex()
      .then((fresh) => {
        if (!cancelled && Array.isArray(fresh) && fresh.length > 0) {
          setEntries(fresh.filter(isActivelyTrackedModel));
        }
      })
      .catch(() => {
        /* keep server-rendered initial entries */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<ModalityTab, number> = { text: 0, image: 0, audio: 0, video: 0 };
    for (const e of entries) {
      for (const tab of MODALITY_TABS) {
        if (modelSupportsModality(e, tab.id as ModelModality)) c[tab.id] += 1;
      }
    }
    return c;
  }, [entries]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const workload = { inputTokens, outputTokens, callsPerDay, cachePct, batchOn };
    const list = entries
      .filter((e) => modelSupportsModality(e, modality as ModelModality))
      .filter((e) => {
        if (!q) return true;
        return (
          (e.name ?? '').toLowerCase().includes(q) ||
          (e.provider ?? '').toLowerCase().includes(q) ||
          e.slug.toLowerCase().includes(q)
        );
      })
      .map((entry) => {
        const breakdown = calculateModelCost(
          {
            id: entry.id,
            slug: entry.slug,
            name: entry.name ?? entry.slug,
            provider: entry.provider ?? 'Unknown',
            modality: (entry.modality as ModelModality) ?? 'text',
            modalities: (entry.modalities as ModelModality[]) ?? undefined,
            inputPer1M: entry.inputPer1M,
            cachedInputPer1M: entry.cachedInputPer1M,
            cacheWritePer1M: entry.cacheWritePer1M,
            outputPer1M: entry.outputPer1M,
            batchDiscount: entry.batchDiscount,
            longContextMultiplierInput: entry.longContextMultiplierInput,
            longContextMultiplierOutput: entry.longContextMultiplierOutput,
            longContextThresholdTokens: entry.longContextThresholdTokens,
            contextWindow: entry.contextWindow,
            score: entry.score,
            tokPerSec: entry.tokPerSec,
          },
          costInputsFor(entry, workload),
        );
        const hint = initialSpeed[entry.slug];
        const tokPerSec =
          typeof entry.tokPerSec === 'number' && entry.tokPerSec > 0
            ? entry.tokPerSec
            : hint?.tokPerSec ?? null;
        return { entry, breakdown, tokPerSec, latencyMs: hint?.latencyMs ?? null };
      });
    const dir = sortDir === 'asc' ? 1 : -1;
    const byKey = (a: (typeof list)[number], b: (typeof list)[number]) => {
      switch (sortKey) {
        case 'score':
          return numOrInf(b.entry.score) - numOrInf(a.entry.score);
        case 'input':
          return numOrInf(a.entry.inputPer1M) - numOrInf(b.entry.inputPer1M);
        case 'output':
          return numOrInf(a.entry.outputPer1M) - numOrInf(b.entry.outputPer1M);
        case 'speed':
          return numOrInf(b.tokPerSec) - numOrInf(a.tokPerSec);
        case 'name':
          return (a.entry.name ?? a.entry.slug).localeCompare(b.entry.name ?? b.entry.slug);
        case 'cost':
        default:
          return numOrInf(a.breakdown.monthlyTotalCost) - numOrInf(b.breakdown.monthlyTotalCost);
      }
    };
    return [...list].sort((a, b) => byKey(a, b) * dir);
  }, [entries, modality, query, inputTokens, outputTokens, callsPerDay, cachePct, batchOn, sortKey, sortDir, initialSpeed]);

  // Curated Top-10 at the current workload/sort — never dump the full catalog here.
  const visibleRows = rows.slice(0, SHORTLIST_SIZE);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'score' || key === 'speed' ? 'desc' : 'asc');
    }
  };

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      return prev.length >= 2 ? [slug] : [...prev, slug];
    });
  };

  const compareHref = useMemo(() => {
    if (compareSlugs.length < 2) return null;
    const params = new URLSearchParams();
    params.set('models', compareSlugs.join(','));
    params.set('a', compareSlugs[0]);
    params.set('b', compareSlugs[1]);
    return `/compare?${params.toString()}`;
  }, [compareSlugs]);

  const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
    { key: 'cost', label: 'Monthly cost' },
    { key: 'score', label: 'BenchLM score' },
    { key: 'input', label: 'Input /1M' },
    { key: 'output', label: 'Output /1M' },
    { key: 'speed', label: 'Speed' },
    { key: 'name', label: 'Name' },
  ];

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setInputTokens(p.inputTokens);
    setOutputTokens(p.outputTokens);
    setCallsPerDay(p.callsPerDay);
    setCachePct(p.cachePct);
  };

  const numInputCls =
    'h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-[13px] font-semibold text-slate-950 focus:border-emerald-700 focus:outline-none';

  return (
    <section
      id="estimator"
      className="scroll-mt-24 rounded-xl border border-slate-300 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div>
          <h2 id="home-calculator-heading" className="text-base font-extrabold tracking-tight text-slate-950 sm:text-lg">
            Curated Top 10 · Pricing &amp; Cost Calculator
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            30-day cost at your workload · input, cached read &amp; output rates per 1M tokens
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Model modality">
          {MODALITY_TABS.map((tab) => {
            const active = modality === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModality(tab.id)}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  active ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 font-mono text-[10px] ${active ? 'text-slate-300' : 'text-slate-600'}`}>
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <div>
          <label htmlFor="home-wb-input" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
            Input tokens / req
          </label>
          <input id="home-wb-input" type="number" min={0} step={250} value={inputTokens} onChange={(e) => setInputTokens(Math.max(0, Number(e.target.value) || 0))} className={numInputCls} />
        </div>
        <div>
          <label htmlFor="home-wb-output" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
            Output tokens / req
          </label>
          <input id="home-wb-output" type="number" min={0} step={50} value={outputTokens} onChange={(e) => setOutputTokens(Math.max(0, Number(e.target.value) || 0))} className={numInputCls} />
        </div>
        <div>
          <label htmlFor="home-wb-calls" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
            Requests / day
          </label>
          <input id="home-wb-calls" type="number" min={0} step={100} value={callsPerDay} onChange={(e) => setCallsPerDay(Math.max(0, Number(e.target.value) || 0))} className={numInputCls} />
        </div>
        <div>
          <label htmlFor="home-wb-cache" className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-600">
            <span>Cache hit</span>
            <span className="font-mono text-slate-950">{cachePct}%</span>
          </label>
          <input id="home-wb-cache" type="range" min={0} max={100} step={5} value={cachePct} onChange={(e) => setCachePct(Number(e.target.value))} className="h-9 w-full accent-emerald-800" />
        </div>
        <div className="col-span-2 flex flex-wrap items-end gap-1.5 lg:col-span-1">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              title={`${p.inputTokens.toLocaleString('en-US')} in · ${p.outputTokens.toLocaleString('en-US')} out · ${p.callsPerDay.toLocaleString('en-US')}/day · ${p.cachePct}% cache`}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 transition-colors hover:border-emerald-700 hover:text-emerald-900"
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setBatchOn((on) => !on)}
            aria-pressed={batchOn}
            title="Apply each model's batch discount to the 30-day estimate"
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
              batchOn
                ? 'border-slate-950 bg-slate-950 text-white'
                : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-700 hover:text-emerald-900'
            }`}
          >
            {batchOn ? <Check className="h-3.5 w-3.5" /> : <Layers className="h-3.5 w-3.5" />}
            Batch rates
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter models in this tab…"
            aria-label="Filter models"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-[13px] font-medium text-slate-950 placeholder:text-slate-500 focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <span className="text-xs text-slate-600">
          Showing <strong className="text-slate-950">{visibleRows.length}</strong> of {rows.length} {modality} models · {entries.length} models in catalog
          {compareSlugs.length > 0 && (
            <>
              {' '}· <strong className="text-emerald-900">{compareSlugs.length}/2</strong> selected to compare
            </>
          )}
        </span>
        <label className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          Sort
          <select
            value={sortKey}
            onChange={(e) => toggleSort(e.target.value as SortKey)}
            aria-label="Sort model cards"
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>{opt.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            aria-label={`Sort ${sortDir === 'asc' ? 'descending' : 'ascending'}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:border-emerald-700 hover:text-emerald-900"
          >
            {sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
          </button>
        </label>
        {query && (
          <button type="button" onClick={() => setQuery('')} className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <X className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {/* Model Cost Cards — live 30-day cost at the workload above. */}
      <div className="bg-slate-50/70 px-4 py-4 sm:px-5">
        {visibleRows.length > 0 ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleRows.map(({ entry, breakdown, tokPerSec, latencyMs }, i) => {
              const inCompare = compareSlugs.includes(entry.slug);
              const monthly = breakdown.monthlyTotalCost;
              const cacheBadge = cacheBadgeLabel(entry.inputPer1M, entry.cachedInputPer1M);
              const batchBadge =
                typeof entry.batchDiscount === 'number' && entry.batchDiscount > 0
                  ? `Batch -${Math.round(entry.batchDiscount * 100)}%`
                  : null;
              const contextLabel = entry.contextWindow?.trim() ? entry.contextWindow.trim() : null;
              const speedLabel =
                typeof tokPerSec === 'number' && tokPerSec > 0
                  ? `~${tokPerSec.toLocaleString('en-US')} tok/s`
                  : entry.isNonGenerative
                    ? 'Single-pass'
                    : null;
              return (
                <li
                  key={entry.slug}
                  className={`flex flex-col rounded-xl border bg-white p-4 shadow-2xs transition-colors ${
                    inCompare ? 'border-emerald-700 ring-1 ring-emerald-700/30' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-50 ring-1 ring-slate-200">
                      <ProviderLogo provider={entry.provider ?? ''} providerSlug={entry.providerSlug ?? undefined} modelId={entry.id} modelName={entry.name ?? ''} modelSlug={entry.slug} size="sm" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/models/${entry.slug}`} className="block min-h-[28px] truncate text-sm font-bold text-slate-950 hover:text-emerald-900 hover:underline">
                        {entry.name ?? entry.slug}
                      </Link>
                      <p className="truncate text-[11px] text-slate-600">
                        {entry.provider ?? 'N/A'} · {entry.evidence === 'Verified' ? 'Verified pricing' : entry.evidence === 'Estimated' ? 'Estimated pricing' : 'Pricing unavailable'}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-600">#{i + 1}</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-slate-50 px-3 py-2.5">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">Input / 1M</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-950">{fmtRate(entry.inputPer1M)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">Output / 1M</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-950">{fmtRate(entry.outputPer1M)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">Cached read / 1M</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-950">{fmtRate(entry.cachedInputPer1M)}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">BenchLM score</span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-950">{typeof entry.score === 'number' ? entry.score.toFixed(1) : 'N/A'}</span>
                    </div>
                  </div>

                  {(cacheBadge || batchBadge) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {cacheBadge && <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 ring-1 ring-emerald-700/15">{cacheBadge}</span>}
                      {batchBadge && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">{batchBadge}</span>}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    {contextLabel && (
                      <span className="inline-flex items-center gap-1"><Layers className="h-3.5 w-3.5 text-slate-600" />{contextLabel} context</span>
                    )}
                    {speedLabel && (
                      <span className="inline-flex items-center gap-1"><Zap className="h-3.5 w-3.5 text-slate-600" />{speedLabel}</span>
                    )}
                    {typeof latencyMs === 'number' && (
                      <span className="inline-flex items-center gap-1"><Gauge className="h-3.5 w-3.5 text-slate-600" />&lt;{latencyMs}ms TTFT</span>
                    )}
                  </div>

                  <div className="mt-auto pt-4">
                    <div className="flex items-end justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-600">Your workload · 30 days</span>
                        <span className="block font-mono text-lg font-bold leading-tight tabular-nums text-slate-950">{typeof monthly === 'number' ? formatCurrency(monthly) : 'N/A'}</span>
                        {typeof monthly === 'number' && <span className="block font-mono text-[11px] text-slate-500">{formatCurrency(monthly / 30)}/day</span>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleCompare(entry.slug)}
                          aria-pressed={inCompare}
                          className={`inline-flex min-h-[40px] items-center gap-1 rounded-md border px-2.5 text-xs font-bold transition-colors ${
                            inCompare
                              ? 'border-emerald-800 bg-emerald-800 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-700 hover:text-emerald-900'
                          }`}
                        >
                          {inCompare ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                          {inCompare ? 'Added' : 'Compare'}
                        </button>
                        <Link href={`/models/${entry.slug}`} className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 hover:border-emerald-700 hover:text-emerald-900">
                          Model page <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-10 text-center text-sm text-slate-600">
            No {modality} models match{query ? <> &ldquo;{query}&rdquo;</> : ''}. Try another tab or clear the filter.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
        <p className="text-[11px] text-slate-600">
          Cost = 30 days × requests/day × (input tokens at the blended cache rate + output tokens) / 1M. Use “Batch rates” to apply a model&apos;s batch discount; long-context tiers apply where configured. Each card labels its pricing Verified or Estimated.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {compareHref ? (
            <Link href={compareHref} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-800 px-4 text-xs font-bold text-white hover:bg-emerald-900">
              <Scale className="h-3.5 w-3.5" /> Compare {compareSlugs.length} models →
            </Link>
          ) : compareSlugs.length > 0 ? (
            <span className="text-xs font-semibold text-slate-600">Select one more model to compare</span>
          ) : null}
          <Link href="/models" className="inline-flex min-h-[40px] items-center text-xs font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
            View all models →
          </Link>
          <Link href="/pricing" className="text-xs font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
            Full pricing table →
          </Link>
        </div>
      </div>
    </section>
  );
}
