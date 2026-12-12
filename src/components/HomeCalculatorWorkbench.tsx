'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Scale,
  Search,
  X,
} from 'lucide-react';
import {
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '../lib/catalogClient';
import { calculateModelCost, formatCurrency } from '../lib/pricingEngine';
import { modelSupportsModality, type ModelModality } from '../lib/modelTypes';
import { ProviderLogo } from './ProviderLogo';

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

const PAGE_SIZE = 15;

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

function costInputsFor(entry: CatalogIndexEntry, w: { inputTokens: number; outputTokens: number; callsPerDay: number; cachePct: number }) {
  return {
    inputTokensPerCall: Math.max(0, w.inputTokens),
    outputTokensPerCall: entry.isNonGenerative ? 0 : Math.max(0, w.outputTokens),
    reasoningTokensPerCall: 0,
    callsPerDay: Math.max(0, w.callsPerDay),
    cacheHitPercent: Math.max(0, Math.min(100, w.cachePct)),
    cacheWriteSharePercent: 0,
    batchPercent: 0,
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
  const [showAll, setShowAll] = useState(false);
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);
  const [inputTokens, setInputTokens] = useState(8000);
  const [outputTokens, setOutputTokens] = useState(600);
  const [callsPerDay, setCallsPerDay] = useState(2000);
  const [cachePct, setCachePct] = useState(50);

  useEffect(() => {
    let cancelled = false;
    loadCatalogIndex()
      .then((fresh) => {
        if (!cancelled && Array.isArray(fresh) && fresh.length > 0) setEntries(fresh);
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
    const workload = { inputTokens, outputTokens, callsPerDay, cachePct };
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
  }, [entries, modality, query, inputTokens, outputTokens, callsPerDay, cachePct, sortKey, sortDir, initialSpeed]);

  const visibleRows = showAll ? rows : rows.slice(0, PAGE_SIZE);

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

  const SortHeader = ({ label, k, className = '' }: { label: string; k: SortKey; className?: string }) => {
    const active = sortKey === k;
    return (
      <th scope="col" aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined} className={className}>
        <button
          type="button"
          onClick={() => toggleSort(k)}
          className={`inline-flex items-center gap-1 font-semibold transition-colors ${active ? 'text-emerald-900' : 'text-slate-700 hover:text-slate-950'}`}
        >
          <span>{label}</span>
          {active ? (
            sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-50" />
          )}
        </button>
      </th>
    );
  };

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
      aria-labelledby="home-calculator-heading"
      className="scroll-mt-24 rounded-xl border border-slate-300 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
        <div>
          <h2 id="home-calculator-heading" className="text-base font-extrabold tracking-tight text-slate-950 sm:text-lg">
            Pricing &amp; Cost Calculator
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Live 30-day cost at your workload · USD per 1M tokens · cached-input &amp; batch-aware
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
                onClick={() => {
                  setModality(tab.id);
                  setShowAll(false);
                }}
                className={`h-8 rounded-lg px-3 text-xs font-bold transition-colors ${
                  active ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 font-mono text-[10px] ${active ? 'text-slate-300' : 'text-slate-500'}`}>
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
              title={`${p.inputTokens.toLocaleString()} in · ${p.outputTokens.toLocaleString()} out · ${p.callsPerDay.toLocaleString()}/day · ${p.cachePct}% cache`}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 transition-colors hover:border-emerald-700 hover:text-emerald-900"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowAll(false);
            }}
            placeholder="Filter models in this tab…"
            aria-label="Filter models"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-[13px] font-medium text-slate-950 placeholder:text-slate-500 focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <span className="text-xs text-slate-600">
          Showing <strong className="text-slate-950">{visibleRows.length}</strong> of {rows.length} {modality} models
          {compareSlugs.length > 0 && (
            <>
              {' '}· <strong className="text-emerald-900">{compareSlugs.length}/2</strong> selected to compare
            </>
          )}
        </span>
        {query && (
          <button type="button" onClick={() => setQuery('')} className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <X className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
          <caption className="sr-only">
            LLM API pricing per 1M tokens with live 30-day cost estimates at the selected workload
          </caption>
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-600">
              <SortHeader label="Model" k="name" className="px-4 py-2.5 sm:px-5" />
              <th scope="col" className="px-3 py-2.5 font-semibold">Provider</th>
              <SortHeader label="BenchLM" k="score" className="px-3 py-2.5 text-right" />
              <SortHeader label="Input /1M" k="input" className="px-3 py-2.5 text-right" />
              <SortHeader label="Output /1M" k="output" className="px-3 py-2.5 text-right" />
              <SortHeader label="Live Cost /30d" k="cost" className="px-3 py-2.5 text-right" />
              <SortHeader label="Speed" k="speed" className="px-3 py-2.5 text-right" />
              <th scope="col" className="px-4 py-2.5 text-right font-semibold sm:px-5">Compare</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.map(({ entry, breakdown, tokPerSec, latencyMs }) => {
              const inCompare = compareSlugs.includes(entry.slug);
              const cacheBadge = cacheBadgeLabel(entry.inputPer1M, entry.cachedInputPer1M);
              const batchBadge =
                typeof entry.batchDiscount === 'number' && entry.batchDiscount > 0
                  ? `Batch −${Math.round(entry.batchDiscount * 100)}%`
                  : null;
              const monthly = breakdown.monthlyTotalCost;
              return (
                <tr key={entry.slug} className={inCompare ? 'bg-emerald-50/60' : 'hover:bg-slate-50/70'}>
                  <th scope="row" className="px-4 py-2 text-left font-normal sm:px-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProviderLogo provider={entry.provider ?? ''} providerSlug={entry.providerSlug ?? undefined} modelId={entry.id} modelName={entry.name ?? ''} modelSlug={entry.slug} size="xs" />
                      <Link href={`/models/${entry.slug}`} className="truncate font-bold text-slate-950 hover:text-emerald-900 hover:underline">
                        {entry.name ?? entry.slug}
                      </Link>
                      {entry.evidence === 'Verified' ? (
                        <span title="Pricing verified" className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-label="Verified pricing" />
                      ) : entry.evidence === 'Estimated' ? (
                        <span title="Estimated pricing" className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-label="Estimated pricing" />
                      ) : null}
                    </div>
                  </th>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">{entry.provider ?? 'N/A'}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-950">
                    {typeof entry.score === 'number' ? entry.score.toFixed(1) : 'N/A'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <span className="font-mono font-semibold tabular-nums text-slate-950">{fmtRate(entry.inputPer1M)}</span>
                    {(cacheBadge || batchBadge) && (
                      <span className="ml-1.5 inline-flex flex-wrap justify-end gap-1 align-middle">
                        {cacheBadge && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-950">{cacheBadge}</span>}
                        {batchBadge && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">{batchBadge}</span>}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-950">{fmtRate(entry.outputPer1M)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <span className="font-mono font-bold tabular-nums text-emerald-950">{typeof monthly === 'number' ? formatCurrency(monthly) : 'N/A'}</span>
                    {typeof monthly === 'number' && (
                      <span className="block font-mono text-[11px] text-slate-500">{formatCurrency(monthly / 30)}/day</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs tabular-nums text-slate-700">
                    {typeof tokPerSec === 'number' ? `~${tokPerSec} tok/s` : 'N/A'}
                    {typeof latencyMs === 'number' && <span className="text-slate-500"> · &lt;{latencyMs}ms TTFT</span>}
                  </td>
                  <td className="px-4 py-2 text-right sm:px-5">
                    <button
                      type="button"
                      onClick={() => toggleCompare(entry.slug)}
                      aria-pressed={inCompare}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-bold transition-colors ${
                        inCompare
                          ? 'border-emerald-800 bg-emerald-800 text-white'
                          : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-700 hover:text-emerald-900'
                      }`}
                    >
                      {inCompare ? <Check className="h-3 w-3" /> : <Scale className="h-3 w-3" />}
                      {inCompare ? 'Added' : 'Compare'}
                    </button>
                  </td>
                </tr>
              );
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-600">
                  No {modality} models match{query ? <> &ldquo;{query}&rdquo;</> : ''}. Try another tab or clear the filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
        <p className="text-[11px] text-slate-600">
          Cost = 30d × req/day × (input tokens at blended cache rate + output tokens) / 1M. Batch badge = max batch discount where offered; long-context tiers apply per verifier rules. <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-600 align-middle" /> Verified · <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500 align-middle" /> Estimated
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {compareHref ? (
            <Link href={compareHref} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-800 px-4 text-xs font-bold text-white hover:bg-emerald-900">
              <Scale className="h-3.5 w-3.5" /> Compare {compareSlugs.length} models →
            </Link>
          ) : compareSlugs.length > 0 ? (
            <span className="text-xs font-semibold text-slate-600">Select one more model to compare</span>
          ) : null}
          {!showAll && rows.length > PAGE_SIZE && (
            <button type="button" onClick={() => setShowAll(true)} className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
              Show all {rows.length} {modality} models
            </button>
          )}
          <Link href="/pricing" className="text-xs font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
            Full pricing table →
          </Link>
        </div>
      </div>
    </section>
  );
}
