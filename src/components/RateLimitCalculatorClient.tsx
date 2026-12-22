'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  HelpCircle,
  Layers,
  Search,
  Server,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import type { RateLimitToolModelData } from '@/lib/toolModelData';
import { formatCurrency } from '@/lib/pricingEngine';
import { readWorkspace } from '@/lib/workspaceStorage';
import type { SavedWorkload } from '@/lib/savedWorkloads';
import {
  evaluateRateLimitModel,
  MAX_LIMIT_VALUE,
  MAX_PEAK_BURST,
  MAX_REQUESTS_PER_DAY,
  MAX_TOK_PER_SEC,
  MAX_TOKENS_PER_REQUEST,
  MAX_TTFT_SECONDS,
  rankRateLimitEvaluations,
  RATE_LIMIT_PRESETS,
  type BottleneckKind,
  type LimitCheck,
  type LimitSourceMode,
  type RateLimitInputs,
  type RateLimitModelEvaluation,
  type RateLimitSortKey,
  type RateLimitStatus,
} from '@/lib/rateLimitCalculator';

interface Props {
  models: RateLimitToolModelData[];
}

function formatCompact(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(decimals)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(decimals)}M`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(decimals)}K`;
  if (value >= 100) return Math.round(value).toLocaleString('en-US');
  if (value >= 10) return value.toFixed(1);
  if (value === 0) return '0';
  if (value > 0 && value < 0.01) return '<0.01';
  return value.toFixed(2);
}

function formatSeconds(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value < 0.01) return '<0.01s';
  if (value < 10) return `${value.toFixed(2)}s`;
  if (value < 60) return `${value.toFixed(1)}s`;
  const mins = Math.floor(value / 60);
  const rem = value % 60;
  return `${mins}m ${rem.toFixed(0)}s`;
}

function formatUtilization(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return 'Not set';
  if (pct > 999) return '>999%';
  if (pct >= 100) return `${Math.round(pct)}%`;
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  return `${pct.toFixed(2)}%`;
}

function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  return formatCurrency(value);
}

const STATUS_META: Record<
  RateLimitStatus,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  ok: {
    label: 'Healthy headroom',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />,
  },
  tight: {
    label: 'Tight / SLA risk',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    icon: <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />,
  },
  blocked: {
    label: 'Exceeds limit',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />,
  },
  unverified_limits: {
    label: 'Limits unset',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <HelpCircle className="size-3.5 shrink-0" aria-hidden="true" />,
  },
};

const BOTTLENECK_LABELS: Record<BottleneckKind, string> = {
  context_window: 'Context window overflow',
  max_output: 'Max output token limit',
  rpm: 'Requests / min (RPM)',
  tpm: 'Tokens / min (TPM)',
  rpd: 'Daily requests (RPD)',
  latency_sla: 'End-to-end latency SLA',
  none: 'No configured bottleneck',
};

const SOURCE_LABELS: Record<LimitCheck['source'], string> = {
  catalog: 'Catalog tier',
  custom: 'Custom tier',
  none: 'Not set',
};

function UtilizationBar({
  label,
  unit,
  check,
  note,
}: {
  label: string;
  unit: string;
  check: LimitCheck;
  note?: string;
}) {
  const pct = check.utilizationPercent;
  const clampedWidth = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const barColor =
    pct === null
      ? 'bg-slate-200'
      : check.exceeds
        ? 'bg-rose-500'
        : pct >= 75
          ? 'bg-amber-500'
          : 'bg-emerald-500';

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{label}</span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              check.source === 'catalog'
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : check.source === 'custom'
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            {SOURCE_LABELS[check.source]}
          </span>
        </div>
        <span
          className={`text-sm font-bold tabular-nums ${
            check.exceeds
              ? 'text-rose-700'
              : pct !== null && pct >= 75
                ? 'text-amber-800'
                : 'text-slate-900'
          }`}
        >
          {formatUtilization(pct)}
        </span>
      </div>

      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${clampedWidth}%` }}
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
        <span>
          Peak demand: <strong className="text-slate-900">{formatCompact(check.required)}</strong> {unit}
        </span>
        <span>
          Cap:{' '}
          <strong className="text-slate-900">
            {check.limit !== null ? `${formatCompact(check.limit)} ${unit}` : 'Unset'}
          </strong>
        </span>
      </div>
      {note ? <p className="mt-1 text-[11px] text-slate-500">{note}</p> : null}
    </div>
  );
}

export default function RateLimitCalculatorClient({ models }: Props) {
  const [activePresetId, setActivePresetId] = useState<string>(RATE_LIMIT_PRESETS[0].id);
  const [inputs, setInputs] = useState<RateLimitInputs>(RATE_LIMIT_PRESETS[0].inputs);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [sortBy, setSortBy] = useState<RateLimitSortKey>('status');
  const [onlyDocumentedLimits, setOnlyDocumentedLimits] = useState(false);
  const [onlyFitsWorkload, setOnlyFitsWorkload] = useState(false);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [workloadNotice, setWorkloadNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = () => {
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (Array.isArray(list)) setSavedWorkloads(list);
      } catch {
        // Ignore unavailable localStorage
      }
    };
    let active = true;
    queueMicrotask(() => {
      if (active) load();
    });
    window.addEventListener('storage', load);
    return () => {
      active = false;
      window.removeEventListener('storage', load);
    };
  }, []);

  const allEvaluations = useMemo(
    () => models.map((model) => evaluateRateLimitModel(model, inputs)),
    [models, inputs],
  );

  const rankedEvaluations = useMemo(
    () => rankRateLimitEvaluations(allEvaluations, sortBy),
    [allEvaluations, sortBy],
  );

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const model of models) {
      if (model.provider) set.add(model.provider);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models]);

  const documentedLimitsCount = useMemo(
    () =>
      models.filter(
        (m) => m.rpmLimit !== null || m.tpmLimit !== null || m.tpdLimit !== null,
      ).length,
    [models],
  );

  const selectedEval: RateLimitModelEvaluation | null = useMemo(() => {
    if (allEvaluations.length === 0) return null;
    if (selectedSlug) {
      const match = allEvaluations.find((ev) => ev.model.slug === selectedSlug);
      if (match) return match;
    }
    // Prefer a well-documented model with both speed and catalog RPM/TPM limits as default
    const documentedBoth = allEvaluations.find(
      (ev) =>
        ev.documentedTokPerSec !== null &&
        ev.model.rpmLimit !== null &&
        ev.model.tpmLimit !== null &&
        ev.hasPricingData,
    );
    if (documentedBoth) return documentedBoth;
    const documentedRpm = allEvaluations.find(
      (ev) => ev.documentedTokPerSec !== null && ev.model.rpmLimit !== null,
    );
    return documentedRpm ?? allEvaluations[0];
  }, [allEvaluations, selectedSlug]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedEvaluations.filter((ev) => {
      if (providerFilter !== 'all' && ev.model.provider !== providerFilter) return false;
      if (
        onlyDocumentedLimits &&
        ev.model.rpmLimit === null &&
        ev.model.tpmLimit === null &&
        ev.model.tpdLimit === null
      ) {
        return false;
      }
      if (onlyFitsWorkload && (ev.status === 'blocked' || ev.status === 'unverified_limits')) {
        return false;
      }
      if (q) {
        const hay = `${ev.model.name} ${ev.model.provider} ${ev.model.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rankedEvaluations, providerFilter, onlyDocumentedLimits, onlyFitsWorkload, searchQuery]);

  const visibleRankings = filteredRankings.slice(0, 40);

  const applyPreset = (presetId: string) => {
    const preset = RATE_LIMIT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setInputs(preset.inputs);
    setWorkloadNotice(null);
  };

  const applySavedWorkload = (workload: SavedWorkload) => {
    setActivePresetId('custom');
    setInputs((prev) => ({
      ...prev,
      requestsPerDay: Math.min(MAX_REQUESTS_PER_DAY, Math.max(0, workload.calls)),
      inputTokensPerRequest: Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, workload.input)),
      outputTokensPerRequest: Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, workload.output)),
      cacheHitPercent: Math.min(100, Math.max(0, workload.cacheHitPercent)),
      retriesPercent: Math.min(100, Math.max(0, workload.retriesPercent)),
    }));
    const modelExists = models.some((m) => m.slug === workload.slug);
    if (modelExists) {
      setSelectedSlug(workload.slug);
      setWorkloadNotice(`Loaded "${workload.name}" traffic, tokens, and model.`);
    } else {
      setWorkloadNotice(
        `Loaded "${workload.name}" traffic & tokens. Its saved model (${workload.slug}) is not in the active text catalog, so the current model selection was kept.`,
      );
    }
  };

  const updateNumber = (
    field:
      | 'requestsPerDay'
      | 'activeHoursPerDay'
      | 'peakBurstMultiplier'
      | 'retriesPercent'
      | 'inputTokensPerRequest'
      | 'outputTokensPerRequest'
      | 'ttftSeconds'
      | 'fallbackTokPerSec'
      | 'cacheHitPercent',
    raw: string,
    min: number,
    max: number,
  ) => {
    const parsed = raw === '' ? min : Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    setActivePresetId('custom');
    setInputs((prev) => ({ ...prev, [field]: clamped }));
  };

  const updateOptionalPositive = (
    field: 'customRpmLimit' | 'customTpmLimit' | 'customRpdLimit' | 'targetLatencySeconds',
    raw: string,
    max: number,
  ) => {
    setActivePresetId('custom');
    if (raw.trim() === '') {
      setInputs((prev) => ({ ...prev, [field]: null }));
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setInputs((prev) => ({ ...prev, [field]: null }));
      return;
    }
    setInputs((prev) => ({ ...prev, [field]: Math.min(max, parsed) }));
  };

  const presetIcons: Record<string, React.ReactNode> = {
    'realtime-saas': <Zap className="size-4 shrink-0" aria-hidden="true" />,
    'high-concurrency-agent': <Activity className="size-4 shrink-0" aria-hidden="true" />,
    'free-tier-prototype': <Gauge className="size-4 shrink-0" aria-hidden="true" />,
    'batch-extraction': <Layers className="size-4 shrink-0" aria-hidden="true" />,
  };

  return (
    <SiteShell currentPath="/tools/rate-limit-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-8 py-4">
        {/* Hero */}
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            PromptBill · Capacity &amp; Concurrency Calculator
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            LLM Rate-Limit, Throughput &amp; Concurrency Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Check peak RPM, TPM, and daily RPD headroom, estimate end-to-end latency from measured
            token speed, size concurrent worker pools with Little&apos;s Law, and compare 30-day API
            spend across {models.length} active text models.
          </p>

          {/* Preset pills */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RATE_LIMIT_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-teal-600 bg-white shadow-sm ring-1 ring-teal-600/20'
                      : 'border-emerald-200/80 bg-white/75 hover:border-teal-400 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-teal-800">
                    {presetIcons[preset.id]}
                    <span className="text-sm font-bold text-slate-950">{preset.label}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Saved Workloads import bar */}
          {savedWorkloads.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-teal-200/80 bg-white/90 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-900">
                  <Bookmark className="size-3.5" aria-hidden="true" />
                  Load Saved Workload:
                </span>
                {savedWorkloads.slice(0, 6).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => applySavedWorkload(w)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-teal-500 hover:bg-teal-50"
                  >
                    {w.name}
                  </button>
                ))}
              </div>
              {workloadNotice ? (
                <p className="mt-2 text-xs text-teal-800">{workloadNotice}</p>
              ) : null}
            </div>
          ) : null}
        </header>

        {/* Main 2-column layout */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Inputs */}
          <section className="space-y-5 lg:col-span-5">
            {/* Traffic & Burst Profile */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Activity className="size-4 text-teal-700" aria-hidden="true" />
                Traffic &amp; burst profile
              </h2>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Requests / day</span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_REQUESTS_PER_DAY}
                    step={100}
                    value={inputs.requestsPerDay}
                    onChange={(e) =>
                      updateNumber('requestsPerDay', e.target.value, 0, MAX_REQUESTS_PER_DAY)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Active hours / day</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={1}
                    value={inputs.activeHoursPerDay}
                    onChange={(e) => updateNumber('activeHoursPerDay', e.target.value, 1, 24)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Peak burst multiplier (×)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_PEAK_BURST}
                    step={0.5}
                    value={inputs.peakBurstMultiplier}
                    onChange={(e) =>
                      updateNumber('peakBurstMultiplier', e.target.value, 1, MAX_PEAK_BURST)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Retries (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={inputs.retriesPercent}
                    onChange={(e) => updateNumber('retriesPercent', e.target.value, 0, 100)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Token & Latency Profile */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Clock className="size-4 text-teal-700" aria-hidden="true" />
                Tokens &amp; latency assumptions
              </h2>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Input tokens / req</span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_REQUEST}
                    step={100}
                    value={inputs.inputTokensPerRequest}
                    onChange={(e) =>
                      updateNumber(
                        'inputTokensPerRequest',
                        e.target.value,
                        0,
                        MAX_TOKENS_PER_REQUEST,
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Output tokens / req</span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_REQUEST}
                    step={50}
                    value={inputs.outputTokensPerRequest}
                    onChange={(e) =>
                      updateNumber(
                        'outputTokensPerRequest',
                        e.target.value,
                        0,
                        MAX_TOKENS_PER_REQUEST,
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Assumed TTFT (sec)</span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_TTFT_SECONDS}
                    step={0.1}
                    value={inputs.ttftSeconds}
                    onChange={(e) =>
                      updateNumber('ttftSeconds', e.target.value, 0, MAX_TTFT_SECONDS)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Fallback speed (tok/s)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_TOK_PER_SEC}
                    step={5}
                    value={inputs.fallbackTokPerSec}
                    onChange={(e) =>
                      updateNumber('fallbackTokPerSec', e.target.value, 1, MAX_TOK_PER_SEC)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Target latency SLA (sec)
                  </span>
                  <input
                    type="number"
                    min={0.1}
                    max={3600}
                    step={0.5}
                    placeholder="Optional"
                    value={inputs.targetLatencySeconds ?? ''}
                    onChange={(e) =>
                      updateOptionalPositive('targetLatencySeconds', e.target.value, 3600)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Prompt cache hit (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={inputs.cacheHitPercent}
                    onChange={(e) => updateNumber('cacheHitPercent', e.target.value, 0, 100)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="mt-3.5 flex items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={inputs.tpmCountsOutputTokens}
                  onChange={(e) => {
                    setActivePresetId('custom');
                    setInputs((prev) => ({ ...prev, tpmCountsOutputTokens: e.target.checked }));
                  }}
                  className="mt-0.5 size-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  Count both input and output tokens toward TPM (standard combined TPM; uncheck to
                  evaluate input-only ITPM).
                </span>
              </label>
            </div>

            {/* API Tier / Quota Overrides */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Server className="size-4 text-teal-700" aria-hidden="true" />
                API tier limits (RPM / TPM / RPD)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {documentedLimitsCount} active models include documented catalog limits. Supply your
                own API tier caps below as a fallback or override.
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {(
                  [
                    ['catalog_or_custom', 'Catalog + fallback'],
                    ['custom_only', 'Custom tier only'],
                  ] as Array<[LimitSourceMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setActivePresetId('custom');
                      setInputs((prev) => ({ ...prev, limitSourceMode: mode }));
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      inputs.limitSourceMode === mode
                        ? 'border-teal-600 bg-teal-50 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Custom RPM</span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_LIMIT_VALUE}
                    placeholder="Unset"
                    value={inputs.customRpmLimit ?? ''}
                    onChange={(e) =>
                      updateOptionalPositive('customRpmLimit', e.target.value, MAX_LIMIT_VALUE)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Custom TPM</span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_LIMIT_VALUE}
                    placeholder="Unset"
                    value={inputs.customTpmLimit ?? ''}
                    onChange={(e) =>
                      updateOptionalPositive('customTpmLimit', e.target.value, MAX_LIMIT_VALUE)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Custom RPD</span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_LIMIT_VALUE}
                    placeholder="Unset"
                    value={inputs.customRpdLimit ?? ''}
                    onChange={(e) =>
                      updateOptionalPositive('customRpdLimit', e.target.value, MAX_LIMIT_VALUE)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Right: Selected Model Analysis */}
          <section className="space-y-5 lg:col-span-7">
            {selectedEval ? (
              <>
                {/* Model selector + status */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor="rate-limit-model-select"
                        className="text-xs font-bold uppercase tracking-wide text-slate-500"
                      >
                        Inspecting model
                      </label>
                      <select
                        id="rate-limit-model-select"
                        value={selectedEval.model.slug}
                        onChange={(e) => setSelectedSlug(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 focus:border-teal-600 focus:outline-none"
                      >
                        {models.map((m) => {
                          const speedTag = m.tokPerSec ? `${Math.round(m.tokPerSec)} tok/s` : 'est. speed';
                          const limitTag = m.rpmLimit ? `${m.rpmLimit} RPM` : 'custom tier';
                          return (
                            <option key={m.slug} value={m.slug}>
                              {m.name} ({m.provider}) · {speedTag} · {limitTag}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="pt-5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                          STATUS_META[selectedEval.status].badgeClass
                        }`}
                      >
                        {STATUS_META[selectedEval.status].icon}
                        {STATUS_META[selectedEval.status].label}
                      </span>
                    </div>
                  </div>

                  {/* 4 KPI cards */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-xs font-semibold text-slate-600">Peak demand (with retries)</p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatCompact(selectedEval.traffic.peakRpm)} RPM
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {formatCompact(selectedEval.traffic.peakTpm)} TPM · Avg{' '}
                        {formatCompact(selectedEval.traffic.averageRpm)} RPM
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-xs font-semibold text-slate-600">Est. end-to-end latency</p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatSeconds(selectedEval.estimatedLatencySeconds)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {formatSeconds(inputs.ttftSeconds)} TTFT +{' '}
                        {formatSeconds(selectedEval.generationSeconds)} @{' '}
                        {Math.round(selectedEval.effectiveTokPerSec)} tok/s{' '}
                        {selectedEval.usesEstimatedSpeed ? '(fallback)' : '(catalog)'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-xs font-semibold text-slate-600">
                        Peak in-flight concurrency
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatCompact(selectedEval.peakConcurrency)} reqs
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        Recommended pool:{' '}
                        <strong className="text-slate-900">
                          {selectedEval.recommendedWorkerSlots.toLocaleString('en-US')} worker slots
                        </strong>{' '}
                        (+25% buffer)
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-xs font-semibold text-slate-600">Est. 30-day API spend</p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatUsd(selectedEval.monthlyCost)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {selectedEval.supportsBatch && selectedEval.monthlyBatchCost !== null
                          ? `Batch API offload: ${formatUsd(selectedEval.monthlyBatchCost)}/mo`
                          : `${formatCompact(selectedEval.traffic.effectiveMonthlyRequests)} billed reqs/mo`}
                      </p>
                    </div>
                  </div>

                  {/* Rate-limit utilization bars */}
                  <div className="mt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-950">
                        Quota utilization &amp; headroom
                      </h3>
                      <span className="text-xs font-medium text-slate-600">
                        Primary constraint:{' '}
                        <strong className="text-slate-900">
                          {BOTTLENECK_LABELS[selectedEval.primaryBottleneck]}
                        </strong>
                      </span>
                    </div>

                    <UtilizationBar label="Requests per minute (RPM)" unit="RPM" check={selectedEval.rpmCheck} />
                    <UtilizationBar
                      label="Tokens per minute (TPM)"
                      unit="TPM"
                      check={selectedEval.tpmCheck}
                      note={
                        inputs.tpmCountsOutputTokens
                          ? 'Counts input + output tokens per request toward TPM.'
                          : 'Input-only TPM mode (excludes output tokens).'
                      }
                    />
                    <UtilizationBar
                      label="Daily requests (RPD)"
                      unit="req/day"
                      check={selectedEval.rpdCheck}
                      note="Uses catalog daily request cap (tpdLimit) when documented, e.g. free-tier RPD quotas."
                    />
                  </div>

                  {/* Context / Max Output / Headroom chips */}
                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                        selectedEval.exceedsContextWindow === true
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : selectedEval.exceedsContextWindow === false
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      Context:{' '}
                      {selectedEval.contextWindowTokens !== null
                        ? `${formatCompact(selectedEval.traffic.totalTokensPerRequest)} / ${formatCompact(selectedEval.contextWindowTokens)}`
                        : 'Unknown'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                        selectedEval.exceedsMaxOutput === true
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : selectedEval.exceedsMaxOutput === false
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      Max output:{' '}
                      {selectedEval.maxOutputTokens !== null
                        ? `${formatCompact(inputs.outputTokensPerRequest)} / ${formatCompact(selectedEval.maxOutputTokens)}`
                        : 'Unknown'}
                    </span>

                    {selectedEval.headroomMultiplier !== null ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                          selectedEval.headroomMultiplier < 1
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : selectedEval.headroomMultiplier < 1.33
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-teal-200 bg-teal-50 text-teal-800'
                        }`}
                      >
                        Burst headroom: {selectedEval.headroomMultiplier.toFixed(2)}× peak
                      </span>
                    ) : null}

                    {selectedEval.exceedsLatencySla !== null ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
                          selectedEval.exceedsLatencySla
                            ? 'border-amber-200 bg-amber-50 text-amber-900'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        SLA ({inputs.targetLatencySeconds}s):{' '}
                        {selectedEval.exceedsLatencySla ? 'Exceeded' : 'Within target'}
                      </span>
                    ) : null}
                  </div>

                  {/* Actionable guidance banner when blocked or tight */}
                  {selectedEval.status === 'blocked' ? (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs leading-relaxed text-rose-900">
                      <p className="font-bold">
                        Throttling or limit breach detected ({BOTTLENECK_LABELS[selectedEval.primaryBottleneck]}).
                      </p>
                      <p className="mt-1">
                        {selectedEval.headroomMultiplier !== null && selectedEval.headroomMultiplier < 1
                          ? `Peak demand exceeds sustainable RPM/TPM capacity by ${(1 / selectedEval.headroomMultiplier).toFixed(2)}×. Consider upgrading API tier, spreading load across multiple regions/endpoints, or queuing async jobs.`
                          : 'Reduce per-request tokens, lower peak burst concurrency, or choose a model with larger limits.'}
                        {selectedEval.supportsBatch && selectedEval.monthlyBatchCost !== null
                          ? ` Non-realtime traffic can also use Batch API (${formatUsd(selectedEval.monthlyBatchCost)}/mo).`
                          : ''}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>
                      Speed provenance: {selectedEval.model.speedProvenanceStatus ?? 'Unavailable'}
                      {selectedEval.model.lastVerified
                        ? ` · Catalog verified ${selectedEval.model.lastVerified.slice(0, 10)}`
                        : ''}
                    </span>
                    <Link
                      href={`/models/${selectedEval.model.slug}`}
                      prefetch={false}
                      className="font-semibold text-teal-700 hover:underline"
                    >
                      View model details →
                    </Link>
                  </div>
                </div>
              </>
            ) : null}
          </section>
        </div>

        {/* Comparison table across catalog */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-950">
                <Cpu className="size-5 text-teal-700" aria-hidden="true" />
                Compare models for this traffic profile
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Click any row to inspect its full quota utilization, worker sizing, and cost breakdown above.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search model or provider…"
                  aria-label="Search models"
                  className="w-52 rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-xs text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                aria-label="Filter by provider"
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="all">All providers ({providers.length})</option>
                {providers.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as RateLimitSortKey)}
                aria-label="Sort models"
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="status">Sort: Fits first, then cost</option>
                <option value="latency">Sort: Fastest latency</option>
                <option value="speed">Sort: Highest tok/s</option>
                <option value="headroom">Sort: Most headroom</option>
                <option value="cost">Sort: Lowest 30-day cost</option>
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={onlyDocumentedLimits}
                onChange={(e) => setOnlyDocumentedLimits(e.target.checked)}
                className="size-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Documented catalog limits only ({documentedLimitsCount})
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={onlyFitsWorkload}
                onChange={(e) => setOnlyFitsWorkload(e.target.checked)}
                className="size-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              Verified fit (no breaches &amp; limits set)
            </label>
            <span className="ml-auto text-slate-500 tabular-nums">
              Showing {visibleRankings.length} of {filteredRankings.length} matching models
            </span>
          </div>

          {filteredRankings.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No models match your current filters. Clear search, disable &ldquo;Verified fit&rdquo;,
              or raise your custom API tier limits above.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-3">Model</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="px-2.5 py-2.5 text-right">Speed</th>
                    <th className="px-2.5 py-2.5 text-right">Est. latency</th>
                    <th className="px-2.5 py-2.5 text-right">Workers</th>
                    <th className="px-2.5 py-2.5 text-right">Tightest quota</th>
                    <th className="px-2.5 py-2.5 text-right">Headroom</th>
                    <th className="py-2.5 pl-2.5 text-right">30-day cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRankings.map((row) => {
                    const isSelected = selectedEval?.model.slug === row.model.slug;
                    return (
                      <tr
                        key={row.model.slug ?? row.model.id}
                        onClick={() => {
                          if (row.model.slug) setSelectedSlug(row.model.slug);
                        }}
                        className={`cursor-pointer transition-colors hover:bg-teal-50/50 ${
                          isSelected ? 'bg-teal-50/80' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (row.model.slug) setSelectedSlug(row.model.slug);
                            }}
                            className="text-left focus:outline-none focus-visible:underline"
                          >
                            <div className="font-semibold text-slate-950">{row.model.name}</div>
                            <div className="text-[11px] text-slate-500">{row.model.provider}</div>
                          </button>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              STATUS_META[row.status].badgeClass
                            }`}
                          >
                            {STATUS_META[row.status].label}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-800">
                          {row.documentedTokPerSec !== null ? (
                            <span>{Math.round(row.documentedTokPerSec)} tok/s</span>
                          ) : (
                            <span className="text-slate-400">
                              ~{Math.round(row.effectiveTokPerSec)}*
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-2.5 py-2.5 text-right font-semibold tabular-nums ${
                            row.exceedsLatencySla ? 'text-amber-800' : 'text-slate-900'
                          }`}
                        >
                          {formatSeconds(row.estimatedLatencySeconds)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-800">
                          {row.recommendedWorkerSlots.toLocaleString('en-US')}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-800">
                          {row.tightestUtilizationPercent !== null
                            ? formatUtilization(row.tightestUtilizationPercent)
                            : '—'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-800">
                          {row.headroomMultiplier !== null
                            ? `${row.headroomMultiplier.toFixed(2)}×`
                            : '—'}
                        </td>
                        <td className="py-2.5 pl-2.5 text-right font-semibold tabular-nums text-slate-950">
                          {formatUsd(row.monthlyCost)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredRankings.length > 40 ? (
            <p className="mt-3 text-xs text-slate-500">
              Showing the top 40 of {filteredRankings.length} matching models. Use search or provider
              filters to narrow down further.
            </p>
          ) : null}
        </section>

        {/* Formulas, Assumptions & Privacy Disclosure */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 text-xs leading-relaxed text-slate-600">
          <h2 className="text-sm font-bold text-slate-950">
            Formulas, units &amp; known limitations
          </h2>
          <ul className="mt-2.5 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Peak traffic &amp; retries:</strong>{' '}
              <code>effectiveDailyReqs = requestsPerDay × (1 + retries% / 100)</code>,{' '}
              <code>avgRPM = effectiveDailyReqs / (activeHours × 60)</code>, and{' '}
              <code>peakRPM = avgRPM × peakBurstMultiplier</code>.
            </li>
            <li>
              <strong>Latency &amp; Little&apos;s Law concurrency:</strong>{' '}
              <code>latency = TTFT + outputTokens / tokPerSec</code>;{' '}
              <code>peakConcurrency = (peakRPM / 60) × latency</code>. Recommended worker slots add
              a 25% headroom buffer (<code>ceil(peakConcurrency × 1.25)</code>) for burst jitter.
              Models marked with <code>*</code> lack a documented throughput measurement and use your
              fallback speed.
            </li>
            <li>
              <strong>Quota sources &amp; unsupported factors:</strong> Catalog RPM, TPM, and daily
              RPD limits reflect published baseline tiers and vary by account spend tier, region, and
              provisioned throughput. Real-world TTFT scales with prompt prefill length, queue depth,
              and reasoning/thinking tokens (not modeled separately here). Prompt caching reduces
              30-day API spend via PromptBill&apos;s shared pricing engine, while TPM utilization
              conservatively counts full input tokens because not all providers exempt cached reads
              from TPM quotas.
            </li>
            <li>
              <strong>Privacy:</strong> All traffic, tier, and saved-workload calculations run
              locally in your browser; no usage numbers are sent to PromptBill servers.
            </li>
          </ul>
        </section>
      </div>
    </SiteShell>
  );
}
