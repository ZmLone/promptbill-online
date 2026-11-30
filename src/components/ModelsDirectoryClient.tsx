'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { CatalogModel } from '../lib/catalog';
import { getEffectiveModelRates, type EndpointSelectionMode } from '../lib/endpointPricing';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';

interface ModelsDirectoryClientProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  models: any[];
}

type SortKey = 'score' | 'value' | 'price_asc' | 'price_desc' | 'speed_desc' | 'context_desc';
type WeightFilter = 'ALL' | 'OPEN_WEIGHTS' | 'PROPRIETARY';
type ModalityFilter = 'ALL' | 'IMAGE' | 'AUDIO' | 'VIDEO';
type StatusFilter = 'ACTIVE' | 'DEPRECATED';

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function fmtPrice(v: unknown): string {
  const n = num(v);
  return n !== null ? `$${n.toFixed(2)}` : '—';
}

function fmtScore(v: unknown): string {
  const n = num(v);
  return n !== null ? n.toFixed(1) : '—';
}

function fmtSpeed(v: unknown): string {
  const n = num(v);
  return n !== null ? `${Math.round(n)} tok/s` : '—';
}

function fmtLatency(v: unknown): string {
  const n = num(v);
  return n !== null ? `<${Math.round(n)}ms` : '—';
}

function parseContextTokens(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase().replace(/,/g, '');
    const match = clean.match(/^([0-9]+(?:\.[0-9]+)?)\s*([km])?/);
    if (match) {
      const base = Number(match[1]);
      if (!Number.isFinite(base)) return 0;
      if (match[2] === 'm') return base * 1_000_000;
      if (match[2] === 'k') return base * 1_000;
      return base;
    }
  }
  return 0;
}

function fmtContextLabel(val: unknown): string {
  const tokens = parseContextTokens(val);
  if (tokens <= 0) return typeof val === 'string' && val.trim() ? val.trim() : '—';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const k = tokens / 1_000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return String(tokens);
}

function isOpenWeightModel(m: CatalogModel): boolean {
  const lic = String(m.license || '').toLowerCase();
  const notes = String(m.notes || '').toLowerCase();
  const tags = Array.isArray(m.bestFor) ? m.bestFor.join(' ').toLowerCase() : String(m.bestFor || '').toLowerCase();
  return (
    lic.includes('open') ||
    lic.includes('apache') ||
    lic.includes('mit') ||
    lic.includes('llama') ||
    lic.includes('gemma') ||
    lic.includes('qwen') ||
    lic.includes('deepseek') ||
    notes.includes('open weights') ||
    notes.includes('open-weight') ||
    tags.includes('open weights')
  );
}

function hasModality(m: CatalogModel, target: 'image' | 'audio' | 'video'): boolean {
  const arr = Array.isArray(m.modalities)
    ? m.modalities
    : Array.isArray(m.inputModalities)
    ? m.inputModalities
    : [];
  for (const item of arr) {
    const s = String(item || '').toLowerCase();
    if (target === 'image' && (s.includes('image') || s.includes('vision'))) return true;
    if (target === 'audio' && (s.includes('audio') || s.includes('speech') || s.includes('voice'))) return true;
    if (target === 'video' && s.includes('video')) return true;
  }
  const blob = [
    m.name,
    m.slug,
    m.notes,
    Array.isArray(m.bestFor) ? m.bestFor.join(' ') : m.bestFor,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (target === 'image') return blob.includes('vision') || blob.includes('multimodal') || blob.includes('image');
  if (target === 'audio') return blob.includes('audio') || blob.includes('voice') || blob.includes('speech');
  if (target === 'video') return blob.includes('video');
  return false;
}

function getValuePerDollar(m: CatalogModel & { outputPer1M?: number | null }): number | null {
  const s = num(m.score);
  const out = num(m.outputPer1M);
  if (s === null || out === null || out <= 0) return null;
  return s / out;
}

export function ModelsDirectoryClient({ models }: ModelsDirectoryClientProps) {
  const catalog = models as CatalogModel[];

  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<string>('ALL');
  const [weightFilter, setWeightFilter] = useState<WeightFilter>('ALL');
  const [modalityFilter, setModalityFilter] = useState<ModalityFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [minScore, setMinScore] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortKey>('score');
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('official');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [page, setPage] = useState<number>(1);

  // Guided workload matcher state
  const [showMatcher, setShowMatcher] = useState<boolean>(false);
  const [workloadGoal, setWorkloadGoal] = useState<'balanced' | 'coding' | 'budget' | 'speed' | 'long_context'>('balanced');
  const [maxBudgetOut, setMaxBudgetOut] = useState<string>('ALL');

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of catalog) {
      if (m.provider) set.add(String(m.provider));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalog]);

  const enrichedModels = useMemo(() => {
    return catalog.map((m) => {
      const eff = getEffectiveModelRates(m, endpointMode);
      const inputRate = eff.inputPer1M ?? num(m.inputPer1M);
      const outputRate = eff.outputPer1M ?? num(m.outputPer1M);
      const speed = eff.tokPerSec ?? num(m.tokPerSec);
      const latency = eff.latencyMs ?? num(m.latencyMs);
      const scoreVal = num(m.score);
      const valPerDollar =
        scoreVal !== null && outputRate !== null && outputRate > 0 ? scoreVal / outputRate : null;

      return {
        ...m,
        _input: inputRate,
        _output: outputRate,
        _speed: speed,
        _latency: latency,
        _host: eff.host,
        _score: scoreVal,
        _value: valPerDollar,
        _contextTokens: parseContextTokens(m.contextWindow),
        _isOpenWeights: isOpenWeightModel(m),
        _isDeprecated: String(m.lifecycleStatus || m.status || '').toLowerCase().includes('deprecat') || Boolean(m.archived),
      };
    });
  }, [catalog, endpointMode]);

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    const budgetCap = maxBudgetOut === 'ALL' ? null : Number(maxBudgetOut);

    const list = enrichedModels.filter((m) => {
      if (statusFilter === 'ACTIVE' && m._isDeprecated) return false;
      if (statusFilter === 'DEPRECATED' && !m._isDeprecated) return false;

      if (provider !== 'ALL' && String(m.provider) !== provider) return false;

      if (weightFilter === 'OPEN_WEIGHTS' && !m._isOpenWeights) return false;
      if (weightFilter === 'PROPRIETARY' && m._isOpenWeights) return false;

      if (modalityFilter === 'IMAGE' && !hasModality(m, 'image')) return false;
      if (modalityFilter === 'AUDIO' && !hasModality(m, 'audio')) return false;
      if (modalityFilter === 'VIDEO' && !hasModality(m, 'video')) return false;

      if (minScore > 0 && (m._score === null || m._score < minScore)) return false;

      if (budgetCap !== null && Number.isFinite(budgetCap)) {
        if (m._output === null || m._output > budgetCap) return false;
      }

      if (q) {
        const hay = [
          m.name,
          m.provider,
          m.slug,
          m.notes,
          Array.isArray(m.bestFor) ? m.bestFor.join(' ') : m.bestFor,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'score') return (b._score ?? -1) - (a._score ?? -1);
      if (sortBy === 'value') return (b._value ?? -1) - (a._value ?? -1);
      if (sortBy === 'price_asc') return (a._output ?? Infinity) - (b._output ?? Infinity);
      if (sortBy === 'price_desc') return (b._output ?? -1) - (a._output ?? -1);
      if (sortBy === 'speed_desc') return (b._speed ?? -1) - (a._speed ?? -1);
      if (sortBy === 'context_desc') return b._contextTokens - a._contextTokens;
      return 0;
    });

    return list;
  }, [
    enrichedModels,
    statusFilter,
    provider,
    weightFilter,
    modalityFilter,
    minScore,
    maxBudgetOut,
    query,
    sortBy,
  ]);

  const matchedRecommendations = useMemo(() => {
    const scored = enrichedModels
      .filter((m) => !m._isDeprecated)
      .map((m) => {
        const s = m._score ?? 0;
        const out = m._output ?? 999;
        const spd = m._speed ?? 0;
        const ctx = m._contextTokens;
        let fitScore = s;

        if (workloadGoal === 'coding') {
          const co = num(m.subBenchmarks?.CO) ?? num(m.subBenchmarks?.AG) ?? s;
          fitScore = co * 1.2 + (out > 0 ? Math.min(20, 40 / out) : 0);
        } else if (workloadGoal === 'budget') {
          fitScore = (m._value ?? 0) * 4 + (out > 0 ? Math.min(30, 50 / out) : 0) + s * 0.25;
        } else if (workloadGoal === 'speed') {
          fitScore = spd * 0.45 + s * 0.6;
        } else if (workloadGoal === 'long_context') {
          fitScore = Math.log10(Math.max(1000, ctx)) * 18 + s * 0.5;
        } else {
          fitScore = s * 0.7 + (m._value ?? 0) * 1.5 + spd * 0.12;
        }

        return { model: m, fitScore };
      })
      .sort((a, b) => b.fitScore - a.fitScore);

    return scored.slice(0, 3).map((x) => x.model);
  }, [enrichedModels, workloadGoal]);

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filteredModels.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedModels = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredModels.slice(start, start + pageSize);
  }, [filteredModels, safePage]);

  useEffect(() => {
    setPage(1);
  }, [query, provider, weightFilter, modalityFilter, statusFilter, minScore, maxBudgetOut, sortBy]);

  function toggleCompareSlug(slug: string) {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 4) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  }

  const compareHref = useMemo(() => {
    if (selectedSlugs.length === 0) return '/compare';
    if (selectedSlugs.length === 2) {
      return `/compare/${selectedSlugs[0]}-vs-${selectedSlugs[1]}`;
    }
    const params = new URLSearchParams();
    params.set('models', selectedSlugs.join(','));
    params.set('a', selectedSlugs[0]);
    if (selectedSlugs[1]) params.set('b', selectedSlugs[1]);
    return `/compare?${params.toString()}`;
  }, [selectedSlugs]);

  const topScoreModel = useMemo(() => {
    return [...enrichedModels].sort((a, b) => (b._score ?? -1) - (a._score ?? -1))[0];
  }, [enrichedModels]);

  const topValueModel = useMemo(() => {
    return [...enrichedModels].sort((a, b) => (b._value ?? -1) - (a._value ?? -1))[0];
  }, [enrichedModels]);

  const fastestModel = useMemo(() => {
    return [...enrichedModels].sort((a, b) => (b._speed ?? -1) - (a._speed ?? -1))[0];
  }, [enrichedModels]);

  return (
    <section className="space-y-8 pb-16" aria-label="Models Directory">
      {/* Editorial Header + Key Takeaways (GEO-friendly) */}
      <div className="border-b border-slate-200 pb-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Model Catalog · Pricing, Intelligence, Latency &amp; Throughput
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
              AI Models Directory
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              Compare LLM API token rates per 1M tokens, benchmark scores, Score/$ value, context windows, and tokens per second across providers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
            <button
              type="button"
              onClick={() => setShowMatcher((prev) => !prev)}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              {showMatcher ? 'Hide Model Matcher' : 'Find My Model'}
            </button>
            <Link
              href={compareHref}
              className="min-h-[36px] inline-flex items-center rounded-xl bg-slate-950 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Compare ({selectedSlugs.length})
            </Link>
          </div>
        </div>

        <p data-geo-facts="true" className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          <strong className="font-semibold text-slate-950">Catalog Snapshot: </strong>
          Tracking {enrichedModels.length} models across {providers.length} providers.
          {topScoreModel ? ` Highest benchmark score in catalog: ${topScoreModel.name} (${fmtScore(topScoreModel._score)}).` : ''}
          {topValueModel && topValueModel._value ? ` Strongest Score/$ efficiency: ${topValueModel.name} (${topValueModel._value.toFixed(1)} pts/$).` : ''}
          {fastestModel && fastestModel._speed ? ` Fastest throughput: ${fastestModel.name} (~${Math.round(fastestModel._speed)} tok/s).` : ''}
        </p>
      </div>

      {/* Optional Workload Matcher Strip */}
      {showMatcher ? (
        <div className="border-b border-slate-200 pb-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-950">Workload Model Matcher</h2>
              <p className="text-xs text-slate-600">
                Select your priority workload to surface top-fitting models from the catalog.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  ['balanced', 'Balanced'],
                  ['coding', 'Coding & Agents'],
                  ['budget', 'Best Value / Low Cost'],
                  ['speed', 'Low Latency / High Speed'],
                  ['long_context', 'Long Context'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWorkloadGoal(key)}
                  className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                    workloadGoal === key
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {matchedRecommendations.map((m, idx) => (
              <div key={m.slug} className="border-t border-slate-200 pt-3 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    #{idx + 1} Fit · {m.provider}
                  </div>
                  <Link href={`/models/${m.slug}`} className="text-sm font-bold text-slate-950 hover:text-emerald-800">
                    {m.name}
                  </Link>
                  <div className="font-mono text-xs text-slate-700">
                    Score {fmtScore(m._score)} · {fmtPrice(m._input)}/{fmtPrice(m._output)} per 1M · {fmtSpeed(m._speed)}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <Link href={`/models/${m.slug}`} className="text-emerald-800 hover:underline">
                    View specs →
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleCompareSlug(String(m.slug))}
                    className="text-slate-700 hover:text-slate-950 cursor-pointer"
                  >
                    {selectedSlugs.includes(String(m.slug)) ? 'Selected' : '+ Compare'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Filter & Facet Controls (Clean, Uncluttered) */}
      <div className="space-y-3 border-b border-slate-200 pb-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label htmlFor="pb-model-search" className="sr-only">
              Search models or providers
            </label>
            <input
              id="pb-model-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search model name, provider, or use case..."
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="pb-provider-filter" className="sr-only">
              Filter by provider
            </label>
            <select
              id="pb-provider-filter"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">All Providers ({providers.length})</option>
              {providers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="pb-budget-filter" className="sr-only">
              Max output price per 1M tokens
            </label>
            <select
              id="pb-budget-filter"
              value={maxBudgetOut}
              onChange={(e) => setMaxBudgetOut(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="ALL">Any Output Price</option>
              <option value="1">≤ $1.00 / 1M out</option>
              <option value="5">≤ $5.00 / 1M out</option>
              <option value="15">≤ $15.00 / 1M out</option>
              <option value="50">≤ $50.00 / 1M out</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="pb-sort-select" className="sr-only">
              Sort models
            </label>
            <select
              id="pb-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
            >
              <option value="score">Sort: Benchmark Score</option>
              <option value="value">Sort: Best Value (Score/$)</option>
              <option value="price_asc">Sort: Lowest Output Price</option>
              <option value="price_desc">Sort: Highest Output Price</option>
              <option value="speed_desc">Sort: Fastest Speed (tok/s)</option>
              <option value="context_desc">Sort: Largest Context</option>
            </select>
          </div>
        </div>

        {/* Quick Facet Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', 'All Weights'],
                ['PROPRIETARY', 'Proprietary'],
                ['OPEN_WEIGHTS', 'Open Weights'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setWeightFilter(key)}
                className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                  weightFilter === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            <span className="mx-1 text-slate-300">|</span>

            {(
              [
                ['ALL', 'All Modalities'],
                ['IMAGE', 'Vision / Image'],
                ['AUDIO', 'Audio'],
                ['VIDEO', 'Video'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModalityFilter(key)}
                className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                  modalityFilter === key
                    ? 'bg-emerald-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'ACTIVE' ? 'DEPRECATED' : 'ACTIVE'))}
              className={`rounded-full px-3 py-1 font-semibold cursor-pointer ${
                statusFilter === 'DEPRECATED'
                  ? 'bg-amber-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {statusFilter === 'DEPRECATED' ? 'Showing Deprecated' : 'Active Models'}
            </button>
          </div>

          <div className="flex items-center gap-3 text-slate-600">
            <label className="inline-flex items-center gap-1.5 font-medium">
              <span>Min Score:</span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={minScore}
                onChange={(e) => setMinScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs text-slate-900"
              />
            </label>
            <span className="font-mono text-xs text-slate-500">
              {filteredModels.length} shown
            </span>
          </div>
        </div>
      </div>

      {/* Selected Models for Comparison Strip */}
      {selectedSlugs.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600">Selected to compare:</span>
            {selectedSlugs.map((slug) => {
              const found = enrichedModels.find((m) => String(m.slug) === slug);
              return (
                <button
                  key={slug}
                  type="button"
                  onClick={() => toggleCompareSlug(slug)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-950 ring-1 ring-emerald-200 hover:bg-emerald-100 cursor-pointer"
                >
                  <span>{found?.name || slug}</span>
                  <span>×</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedSlugs([])}
              className="font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Clear
            </button>
            <Link
              href={compareHref}
              className="rounded-xl bg-emerald-800 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-900"
            >
              Open Comparison →
            </Link>
          </div>
        </div>
      ) : null}

      {/* Dense, High-Contrast Comparison Table (Artificial Analysis inspired) */}
      {paginatedModels.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">No models match your active filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setProvider('ALL');
              setWeightFilter('ALL');
              setModalityFilter('ALL');
              setStatusFilter('ACTIVE');
              setMinScore(0);
              setMaxBudgetOut('ALL');
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border-b border-slate-200">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 pr-4">Model &amp; Provider</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">Value</th>
                <th className="py-3 px-3">Input / 1M</th>
                <th className="py-3 px-3">Output / 1M</th>
                <th className="py-3 px-3">Speed</th>
                <th className="py-3 px-3">TTFT</th>
                <th className="py-3 px-3">Context</th>
                <th className="py-3 pl-3 text-right">Compare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {paginatedModels.map((m) => {
                const slugStr = String(m.slug);
                const isChecked = selectedSlugs.includes(slugStr);
                return (
                  <tr key={slugStr} className="pb-clean-row align-middle">
                    <td className="py-3.5 pr-4">
                      <div className="flex flex-col">
                        <Link
                          href={`/models/${slugStr}`}
                          className="font-bold text-slate-950 hover:text-emerald-800"
                        >
                          {m.name}
                        </Link>
                        <span className="text-xs text-slate-500">
                          {m.provider}
                          {m._isOpenWeights ? ' · Open Weights' : ''}
                          {endpointMode !== 'official' && m._host ? ` · ${m._host}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 font-mono font-bold text-slate-950">
                      {fmtScore(m._score)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-700">
                      {m._value !== null ? `${m._value.toFixed(1)} pts/$` : '—'}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-900">
                      {fmtPrice(m._input)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-900">
                      {fmtPrice(m._output)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-teal-800">
                      {fmtSpeed(m._speed)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs text-slate-600">
                      {fmtLatency(m._latency)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-800">
                      {fmtContextLabel(m.contextWindow)}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCompareSlug(slugStr)}
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-800 text-white'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isChecked ? 'Added' : '+ Add'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">
            Page <strong className="font-mono text-slate-950">{safePage}</strong> of{' '}
            <strong className="font-mono text-slate-950">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[36px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              Next →
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
