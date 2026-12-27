'use client';

import { DataTableContainer } from '@/design-system/components/DataTable';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import CalculatorActionBar from '@/components/CalculatorActionBar';
import type { RateLimitToolModelData } from '@/lib/toolModelData';
import { formatCurrency } from '@/lib/pricingEngine';
import { readWorkspace } from '@/lib/workspaceStorage';
import type { SavedWorkload } from '@/lib/savedWorkloads';
import {
  RATE_LIMIT_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';
import {
  evaluateRateLimitModel,
  hasVerifiedCatalogRateLimit,
  MAX_LIMIT_VALUE,
  MAX_PEAK_BURST,
  MAX_REQUESTS_PER_DAY,
  MAX_TOK_PER_SEC,
  MAX_TOKENS_PER_REQUEST,
  MAX_TTFT_SECONDS,
  parseRateLimitNumber,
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
  guideSlot?: React.ReactNode;
}

function formatCompact(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value >= 1e15) return '>999T';
  if (value >= 1e12) return `${(value / 1e12).toFixed(decimals)}T`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(decimals)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(decimals)}M`;
  if (value >= 10_000) return `${(value / 1e3).toFixed(decimals)}K`;
  if (value >= 100) return Math.round(value).toLocaleString('en-US');
  if (value >= 10) return value.toFixed(1);
  if (value === 0) return '0';
  if (value > 0 && value < 0.01) return '<0.01';
  return value.toFixed(2);
}

function formatSeconds(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0s';
  if (value < 0.01) return '<0.01s';
  if (value < 10) return `${value.toFixed(2)}s`;
  if (value < 60) return `${value.toFixed(1)}s`;
  if (value < 3_600) {
    const mins = Math.floor(value / 60);
    const rem = Math.round(value % 60);
    return rem === 60 ? `${mins + 1}m 0s` : `${mins}m ${rem}s`;
  }
  const hrs = Math.floor(value / 3_600);
  const mins = Math.round((value % 3_600) / 60);
  return mins === 60 ? `${hrs + 1}h 0m` : `${hrs}h ${mins}m`;
}

function formatUtilization(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return 'Not set';
  if (pct > 999) return '>999%';
  if (pct >= 100) return `${Math.round(pct)}%`;
  if (pct >= 10) return `${pct.toFixed(1)}%`;
  if (pct > 0 && pct < 0.01) return '<0.01%';
  return `${pct.toFixed(2)}%`;
}

function formatHeadroom(multiplier: number | null): string {
  if (multiplier === null || !Number.isFinite(multiplier)) return '—';
  if (multiplier > 999) return '>999×';
  if (multiplier > 0 && multiplier < 0.01) return '<0.01×';
  return `${multiplier.toFixed(2)}×`;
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
    label: 'Limits incomplete',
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
  tpd: 'Daily tokens (TPD)',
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
  demandLabel = 'Peak demand',
  unit,
  check,
  note,
}: {
  label: string;
  demandLabel?: string;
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
          {demandLabel}: <strong className="text-slate-900">{formatCompact(check.required)}</strong>{' '}
          {unit}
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

export default function RateLimitCalculatorClient({ models, guideSlot }: Props) {
  const [activePresetId, setActivePresetId] = useState<string>(RATE_LIMIT_PRESETS[0].id);
  const [inputs, setInputs] = useState<RateLimitInputs>(RATE_LIMIT_PRESETS[0].inputs);
  const [targetLatencyDraft, setTargetLatencyDraft] = useState<string>(
    RATE_LIMIT_PRESETS[0].inputs.targetLatencySeconds !== null
      ? String(RATE_LIMIT_PRESETS[0].inputs.targetLatencySeconds)
      : '',
  );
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
    () => models.filter((m) => hasVerifiedCatalogRateLimit(m)).length,
    [models],
  );

  const selectedEval: RateLimitModelEvaluation | null = useMemo(() => {
    if (allEvaluations.length === 0) return null;
    if (selectedSlug) {
      const match = allEvaluations.find((ev) => ev.model.slug === selectedSlug);
      if (match) return match;
    }
    const documentedBoth = allEvaluations.find(
      (ev) =>
        ev.documentedTokPerSec !== null &&
        parseRateLimitNumber(ev.model.rpmLimit, 'RPM') !== null &&
        parseRateLimitNumber(ev.model.tpmLimit, 'TPM') !== null &&
        ev.hasPricingData,
    );
    if (documentedBoth) return documentedBoth;
    const documentedRpm = allEvaluations.find(
      (ev) =>
        ev.documentedTokPerSec !== null && parseRateLimitNumber(ev.model.rpmLimit, 'RPM') !== null,
    );
    return documentedRpm ?? allEvaluations[0];
  }, [allEvaluations, selectedSlug]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedEvaluations.filter((ev) => {
      if (providerFilter !== 'all' && ev.model.provider !== providerFilter) return false;
      if (onlyDocumentedLimits && !ev.hasDocumentedCatalogLimit) {
        return false;
      }
      if (
        onlyFitsWorkload &&
        (ev.status === 'blocked' ||
          ev.status === 'unverified_limits' ||
          ev.exceedsContextWindow !== false)
      ) {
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
    setTargetLatencyDraft(
      preset.inputs.targetLatencySeconds !== null ? String(preset.inputs.targetLatencySeconds) : '',
    );
    setWorkloadNotice(null);
  };

  const applySavedWorkload = (workload: SavedWorkload) => {
    setActivePresetId('custom');
    const safeCalls =
      typeof workload.calls === 'number' && Number.isFinite(workload.calls)
        ? Math.min(MAX_REQUESTS_PER_DAY, Math.max(0, workload.calls))
        : null;
    const safeInput =
      typeof workload.input === 'number' && Number.isFinite(workload.input)
        ? Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, workload.input))
        : null;
    const safeOutput =
      typeof workload.output === 'number' && Number.isFinite(workload.output)
        ? Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, workload.output))
        : null;
    const safeCache =
      typeof workload.cacheHitPercent === 'number' && Number.isFinite(workload.cacheHitPercent)
        ? Math.min(100, Math.max(0, workload.cacheHitPercent))
        : 0;
    const safeRetries =
      typeof workload.retriesPercent === 'number' && Number.isFinite(workload.retriesPercent)
        ? Math.min(100, Math.max(0, workload.retriesPercent))
        : 0;

    setInputs((prev) => ({
      ...prev,
      requestsPerDay: safeCalls ?? prev.requestsPerDay,
      inputTokensPerRequest: safeInput ?? prev.inputTokensPerRequest,
      outputTokensPerRequest: safeOutput ?? prev.outputTokensPerRequest,
      cacheHitPercent: safeCache,
      retriesPercent: safeRetries,
    }));

    const notes: string[] = [];
    if (workload.slug && models.some((m) => m.slug === workload.slug)) {
      setSelectedSlug(workload.slug);
      notes.push(`Loaded "${workload.name}" traffic, tokens, and model.`);
    } else if (workload.slug) {
      notes.push(
        `Loaded "${workload.name}" traffic & tokens, but its saved model (${workload.slug}) is not in the active text catalog. Keeping the currently selected model.`,
      );
    } else {
      notes.push(`Loaded "${workload.name}" traffic & tokens.`);
    }

    if (typeof workload.batchPercent === 'number' && workload.batchPercent > 0) {
      notes.push(
        `Note: ${workload.batchPercent}% Batch API share was saved on this workload; synchronous RPM/TPM/latency checks below evaluate all ${(safeCalls ?? 0).toLocaleString('en-US')} calls/day against synchronous quotas (Batch API cost is shown separately as async).`,
      );
    }
    setWorkloadNotice(notes.join(' '));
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
    field: 'customRpmLimit' | 'customTpmLimit' | 'customRpdLimit' | 'customTpdLimit',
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

  const updateTargetLatency = (raw: string) => {
    setTargetLatencyDraft(raw);
    setActivePresetId('custom');
    const trimmed = raw.trim();
    if (trimmed === '') {
      setInputs((prev) => ({ ...prev, targetLatencySeconds: null }));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setInputs((prev) => ({ ...prev, targetLatencySeconds: null }));
      return;
    }
    setInputs((prev) => ({ ...prev, targetLatencySeconds: Math.min(3_600, parsed) }));
  };

  const presetIcons: Record<string, React.ReactNode> = {
    'realtime-saas': <Zap className="size-4 shrink-0" aria-hidden="true" />,
    'high-concurrency-agent': <Activity className="size-4 shrink-0" aria-hidden="true" />,
    'free-tier-prototype': <Gauge className="size-4 shrink-0" aria-hidden="true" />,
    'batch-extraction': <Layers className="size-4 shrink-0" aria-hidden="true" />,
  };

  const selectModelSlug = (slug: string) => {
    setWorkloadNotice(null);
    setSelectedSlug(slug);
  };

  const [urlNotice, setUrlNotice] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current || typeof window === 'undefined' || !window.location.search) return;
    hydratedRef.current = true;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        RATE_LIMIT_PARAM_SCHEMA,
        RATE_LIMIT_PRESETS[0].inputs
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL parameters exceeded the maximum length and were ignored.');
      } else {
        if (parsed.modelParamPresent) {
          if (parsed.modelParamInvalid || !parsed.modelSlug) {
            notices.push('The model parameter in the URL was invalid and was ignored.');
          } else if (models.some((m) => m.slug === parsed.modelSlug)) {
            setSelectedSlug(parsed.modelSlug);
          } else {
            notices.push(
              `Requested model "${parsed.modelSlug}" is unavailable or deprecated in the active catalog. Showing the default model instead.`
            );
          }
        }
        if (parsed.hasInputParams) {
          setActivePresetId('custom');
          setInputs(parsed.inputs);
          setTargetLatencyDraft(
            parsed.inputs.targetLatencySeconds !== null ? String(parsed.inputs.targetLatencySeconds) : ''
          );
        }
        const nonModelInvalid = parsed.ignoredInvalidParams.filter((p) => p !== 'model');
        if (nonModelInvalid.length > 0) {
          notices.push('Some malformed or duplicate URL parameters were ignored.');
        }
      }
      if (notices.length > 0) {
        setUrlNotice(notices.join(' '));
      }
    });
    return () => {
      active = false;
    };
  }, [models]);

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/rate-limit-calculator',
      selectedEval?.model.slug ?? null,
      inputs,
      RATE_LIMIT_PARAM_SCHEMA
    );
  };

  const getExportPayload = (): CalculatorExportPayload => ({
    toolId: 'rate-limit',
    toolTitle: 'LLM Rate-Limit, Throughput & Concurrency Calculator',
    exportedAt: new Date().toISOString(),
    shareUrl: getShareUrl(),
    sourceNote:
      'Models peak RPM/TPM, separate daily RPD/TPD quotas, Little’s Law concurrency, and synchronous vs. async Batch API 30-day spend via PromptBill pricingEngine. Null/N/A indicates undocumented limit, rate, or SLA.',
    model: selectedEval
      ? {
          name: selectedEval.model.name,
          slug: selectedEval.model.slug,
          provider: selectedEval.model.provider,
          inputPer1M: selectedEval.model.inputPer1M,
          outputPer1M: selectedEval.model.outputPer1M,
          cachedInputPer1M: selectedEval.model.cachedInputPer1M,
          batchDiscount: selectedEval.model.batchDiscount,
          contextWindow: selectedEval.model.contextWindow,
        }
      : null,
    assumptions: [
      { label: 'Requests / day', value: inputs.requestsPerDay, unit: 'requests/day' },
      { label: 'Active hours / day', value: inputs.activeHoursPerDay, unit: 'hours/day' },
      { label: 'Peak burst multiplier', value: inputs.peakBurstMultiplier, unit: 'x' },
      { label: 'Input tokens / request', value: inputs.inputTokensPerRequest, unit: 'tokens' },
      { label: 'Output tokens / request', value: inputs.outputTokensPerRequest, unit: 'tokens' },
      { label: 'Retries overhead', value: inputs.retriesPercent, unit: '%' },
      { label: 'Assumed TTFT', value: inputs.ttftSeconds, unit: 'seconds' },
      { label: 'Fallback throughput speed', value: inputs.fallbackTokPerSec, unit: 'tok/s' },
      { label: 'TPM counts output tokens', value: inputs.tpmCountsOutputTokens, unit: '' },
      { label: 'Cache hit rate', value: inputs.cacheHitPercent, unit: '%' },
      { label: 'Limit source mode', value: inputs.limitSourceMode, unit: '' },
      { label: 'Custom RPM limit', value: inputs.customRpmLimit, unit: 'req/min' },
      { label: 'Custom TPM limit', value: inputs.customTpmLimit, unit: 'tokens/min' },
      { label: 'Custom RPD limit', value: inputs.customRpdLimit, unit: 'req/day' },
      { label: 'Custom TPD limit', value: inputs.customTpdLimit ?? null, unit: 'tokens/day' },
      { label: 'Target end-to-end SLA', value: inputs.targetLatencySeconds, unit: 'seconds' },
    ],
    results: selectedEval
      ? [
          { label: 'Capacity status', value: selectedEval.status, unit: '' },
          { label: 'Has complete core RPM/TPM limits', value: selectedEval.hasCompleteCoreLimits, unit: '' },
          { label: 'Peak RPM required', value: selectedEval.traffic.peakRpm, unit: 'req/min' },
          { label: 'RPM utilization', value: selectedEval.rpmCheck.utilizationPercent, unit: '%', note: `Source: ${selectedEval.rpmCheck.source}` },
          { label: 'Peak TPM required', value: selectedEval.traffic.peakTpm, unit: 'tokens/min' },
          { label: 'TPM utilization', value: selectedEval.tpmCheck.utilizationPercent, unit: '%', note: `Source: ${selectedEval.tpmCheck.source}` },
          { label: 'Effective daily requests (RPD)', value: selectedEval.traffic.effectiveRequestsPerDay, unit: 'req/day' },
          { label: 'RPD utilization', value: selectedEval.rpdCheck.utilizationPercent, unit: '%', note: `Source: ${selectedEval.rpdCheck.source}` },
          { label: 'Effective daily tokens (TPD)', value: selectedEval.traffic.effectiveTokensPerDay, unit: 'tokens/day' },
          { label: 'TPD utilization', value: selectedEval.tpdCheck.utilizationPercent, unit: '%', note: `Source: ${selectedEval.tpdCheck.source}` },
          {
            label: 'Ambiguous unitless catalog daily cap',
            value: selectedEval.ambiguousCatalogDailyLimitRaw,
            unit: '',
            note: selectedEval.ambiguousCatalogDailyLimitRaw
              ? 'Unitless catalog tpdLimit ignored to avoid RPD/TPD conflation'
              : '',
          },
          {
            label: 'Effective throughput speed',
            value: selectedEval.effectiveTokPerSec,
            unit: 'tok/s',
            note: selectedEval.usesEstimatedSpeed ? 'Estimated fallback speed' : 'Documented catalog speed',
          },
          { label: 'End-to-end latency', value: selectedEval.estimatedLatencySeconds, unit: 'seconds' },
          { label: 'Exceeds target latency SLA', value: selectedEval.exceedsLatencySla, unit: '' },
          { label: 'Peak in-flight concurrency (Little’s Law)', value: selectedEval.peakConcurrency, unit: 'requests' },
          { label: 'Recommended worker pool', value: selectedEval.recommendedWorkerSlots, unit: 'workers' },
          { label: 'Synchronous 30-day spend', value: selectedEval.monthlyCost, unit: 'USD / 30 days' },
          {
            label: 'Async Batch API 30-day spend',
            value: selectedEval.monthlyBatchCost,
            unit: 'USD / 30 days',
            note: selectedEval.supportsBatch ? 'Documented batch discount applied' : 'Batch API not documented',
          },
          { label: 'Batch API supported', value: selectedEval.supportsBatch, unit: '' },
        ]
      : [],
  });

  return (
    <>
      <div className="min-w-0 space-y-6">
        {/* Hero */}
        <header className="pb-tool-heading">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            PromptBill · Capacity &amp; Concurrency Calculator
          </p>
          <h1 data-hero-heading="true" className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            LLM Rate-Limit, Throughput &amp; Concurrency Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Check peak RPM, TPM, daily RPD, and daily TPD headroom, estimate synchronous end-to-end
            latency from measured token speed, size concurrent worker pools with Little&apos;s Law,
            and compare 30-day API spend across {models.length} active text models.
          </p>

          {/* Preset pills */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RATE_LIMIT_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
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
          <div className="mt-4 rounded-2xl border border-teal-200/80 bg-white/90 p-3.5">
            {savedWorkloads.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-900">
                    <Bookmark className="size-3.5" aria-hidden="true" />
                    Load from Saved Workloads
                  </span>
                  <Link
                    href="/workloads"
                    prefetch={false}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Manage workloads →
                  </Link>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {savedWorkloads.map((w) => (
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
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                    {workloadNotice}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-slate-600">
                Have recurring traffic?{' '}
                <Link
                  href="/workloads"
                  prefetch={false}
                  className="font-semibold text-teal-800 underline"
                >
                  Save a workload
                </Link>{' '}
                to reuse its daily volume, token profile, and model here.
              </p>
            )}
          </div>
        </header>

        <CalculatorActionBar
          currentToolId="rate-limit"
          modelSlug={selectedEval?.model.slug ?? null}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        {/* Main 2-column layout */}
        <div className="pb-calculation-grid grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left: Inputs */}
          <section className="space-y-5 xl:col-span-5">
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
                    step={0.1}
                    placeholder="Optional"
                    value={targetLatencyDraft}
                    onChange={(e) => updateTargetLatency(e.target.value)}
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
                  Count both input and output tokens toward TPM/TPD (standard combined tokens;
                  uncheck for input-only ITPM/ITPD).
                </span>
              </label>
            </div>

            {/* API Tier / Quota Overrides */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                <Server className="size-4 text-teal-700" aria-hidden="true" />
                API tier limits (RPM / TPM / RPD / TPD)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {documentedLimitsCount} active models include verified catalog limits. Both RPM and
                TPM must be set to verify headroom—unset limits are never treated as unlimited.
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

              <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Custom RPM (req/min)
                  </span>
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
                  <span className="text-xs font-semibold text-slate-700">
                    Custom TPM (tok/min)
                  </span>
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
                  <span className="text-xs font-semibold text-slate-700">
                    Custom RPD (req/day)
                  </span>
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

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Custom TPD (tok/day)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={MAX_LIMIT_VALUE}
                    placeholder="Unset"
                    value={inputs.customTpdLimit ?? ''}
                    onChange={(e) =>
                      updateOptionalPositive('customTpdLimit', e.target.value, MAX_LIMIT_VALUE)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Right: Selected Model Analysis */}
          <section className="space-y-5 xl:col-span-7">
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
                        onChange={(e) => selectModelSlug(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 focus:border-teal-600 focus:outline-none"
                      >
                        {models.map((m) => {
                          const speedTag = m.tokPerSec
                            ? `${Math.round(m.tokPerSec)} tok/s`
                            : 'est. speed';
                          const parsedRpm = parseRateLimitNumber(m.rpmLimit, 'RPM');
                          const limitTag =
                            parsedRpm !== null
                              ? `${formatCompact(parsedRpm)} RPM`
                              : 'no catalog RPM';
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
                      <p className="text-xs font-semibold text-slate-600">
                        Peak sync demand (with retries)
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatCompact(selectedEval.traffic.peakRpm)} RPM
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {formatCompact(selectedEval.traffic.peakTpm)} TPM · Avg (active hrs){' '}
                        {formatCompact(selectedEval.traffic.averageRpm)} RPM
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <p className="text-xs font-semibold text-slate-600">
                        Est. sync end-to-end latency
                      </p>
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
                        Peak sync in-flight concurrency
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
                      <p className="text-xs font-semibold text-slate-600">
                        Est. 30-day sync API spend
                      </p>
                      <p className="mt-1 text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatUsd(selectedEval.monthlyCost)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                        {selectedEval.supportsBatch && selectedEval.monthlyBatchCost !== null
                          ? `Async Batch API (separate quotas, non-realtime): ${formatUsd(selectedEval.monthlyBatchCost)}/mo`
                          : `${formatCompact(selectedEval.traffic.effectiveMonthlyRequests)} billed reqs/mo`}
                      </p>
                    </div>
                  </div>

                  {/* Rate-limit utilization bars */}
                  <div className="mt-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-950">
                        Synchronous quota utilization &amp; headroom
                      </h3>
                      <span className="text-xs font-medium text-slate-600">
                        Primary constraint:{' '}
                        <strong className="text-slate-900">
                          {BOTTLENECK_LABELS[selectedEval.primaryBottleneck]}
                        </strong>
                      </span>
                    </div>

                    <UtilizationBar
                      label="Requests per minute (RPM)"
                      unit="RPM"
                      check={selectedEval.rpmCheck}
                    />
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
                      demandLabel="Daily demand"
                      unit="req/day"
                      check={selectedEval.rpdCheck}
                      note="Request-based daily cap (requests/day). Never conflated with daily token caps (TPD)."
                    />
                    <UtilizationBar
                      label="Daily tokens (TPD)"
                      demandLabel="Daily demand"
                      unit="tok/day"
                      check={selectedEval.tpdCheck}
                      note="Token-based daily cap (tokens/day) using your TPM token scope."
                    />

                    {selectedEval.ambiguousCatalogDailyLimitRaw ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
                        <strong>Ambiguous catalog daily cap omitted:</strong> The source catalog
                        records a unitless daily value (
                        <code>tpdLimit: {selectedEval.ambiguousCatalogDailyLimitRaw}</code>) whose
                        unit (requests/day vs. tokens/day) is not explicitly specified. To avoid
                        conflating RPD and TPD, it is not applied automatically—enter your
                        provider&apos;s verified <strong>Custom RPD</strong> or{' '}
                        <strong>Custom TPD</strong> limit to enforce a daily cap.
                      </div>
                    ) : null}

                    {!selectedEval.hasCompleteCoreLimits ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                        <strong>Incomplete core limits:</strong>{' '}
                        {selectedEval.missingCoreLimits.map((k) => k.toUpperCase()).join(' and ')}{' '}
                        {selectedEval.missingCoreLimits.length === 1 ? 'is' : 'are'} unset. Unknown
                        quotas are not treated as unlimited, so overall headroom remains unverified
                        until both RPM and TPM limits are configured.
                      </div>
                    ) : null}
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
                        Quota headroom: {formatHeadroom(selectedEval.headroomMultiplier)}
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

                  {/* Actionable guidance banner when blocked */}
                  {selectedEval.status === 'blocked' ? (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs leading-relaxed text-rose-900">
                      <p className="font-bold">
                        Limit breach detected:{' '}
                        {selectedEval.activeBreaches.map((b) => BOTTLENECK_LABELS[b]).join(' · ')}.
                      </p>
                      <p className="mt-1">
                        {selectedEval.exceedsContextWindow === true ||
                        selectedEval.exceedsMaxOutput === true
                          ? 'Per-request token counts exceed this model’s context window or max output limit; reduce prompt/output tokens or pick a model with larger token limits.'
                          : null}{' '}
                        {selectedEval.tightestUtilizationPercent !== null &&
                        selectedEval.tightestUtilizationPercent > 100
                          ? `Demand exceeds the configured ${BOTTLENECK_LABELS[selectedEval.primaryBottleneck]} cap by ${(selectedEval.tightestUtilizationPercent / 100).toFixed(2)}×. Consider upgrading API tier, spreading traffic across regions/endpoints, or queuing async jobs.`
                          : null}
                        {selectedEval.supportsBatch &&
                        selectedEval.monthlyBatchCost !== null &&
                        selectedEval.exceedsContextWindow !== true &&
                        selectedEval.exceedsMaxOutput !== true
                          ? ` For non-realtime workloads, async Batch API (separate batch quotas and up to ~24h turnaround) estimates ${formatUsd(selectedEval.monthlyBatchCost)}/mo.`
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
                Click any row to inspect its full quota utilization, worker sizing, and cost
                breakdown above.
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
              Verified fit (RPM+TPM &amp; context verified)
            </label>
            <span className="ml-auto text-slate-500 tabular-nums">
              Showing {visibleRankings.length} of {filteredRankings.length} matching models
            </span>
          </div>

          {filteredRankings.length === 0 ? (
            <div role="status" className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
          No models match your current filters. Clear search, disable &ldquo;Verified fit&rdquo;,
              or set/raise your custom RPM &amp; TPM tier limits above.
            </div>
          ) : (
            <DataTableContainer label="Model rate-limit comparisons" className="mt-4">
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
                    <th className="py-2.5 pl-2.5 text-right">30-day sync cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRankings.map((row) => {
                    const isSelected = selectedEval?.model.slug === row.model.slug;
                    return (
                      <tr
                        key={row.model.slug ?? row.model.id}
                        onClick={() => {
                          if (row.model.slug) selectModelSlug(row.model.slug);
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
                              if (row.model.slug) selectModelSlug(row.model.slug);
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
                          {formatHeadroom(row.headroomMultiplier)}
                        </td>
                        <td className="py-2.5 pl-2.5 text-right font-semibold tabular-nums text-slate-950">
                          {formatUsd(row.monthlyCost)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </DataTableContainer>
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
              <code>avgRPM (active hrs) = effectiveDailyReqs / (activeHours × 60)</code>, and{' '}
              <code>peakRPM = avgRPM × peakBurstMultiplier</code>. Daily token demand is{' '}
              <code>effectiveDailyReqs × tokensPerReq</code>.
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
              <strong>RPD vs. TPD &amp; unknown limits:</strong> Request caps (RPM, RPD) and token
              caps (TPM, TPD) are evaluated separately and never conflated. Unitless legacy catalog{' '}
              <code>tpdLimit</code> entries are surfaced as a warning rather than guessed. Both RPM
              and TPM must be configured to mark headroom verified—unset limits are never assumed
              unlimited.
            </li>
            <li>
              <strong>Synchronous vs. Batch API:</strong> All RPM/TPM/RPD/TPD utilization, latency,
              and worker-slot estimates apply strictly to the <strong>synchronous API</strong>.
              Optional Batch API cost references represent asynchronous batch jobs (typically up to
              24-hour turnaround) with separate provider batch queues/limits; check your provider
              before assuming prompt caching stacks with Batch API discounts.
            </li>
            <li>
              <strong>Unsupported factors &amp; privacy:</strong> Real-world TTFT scales with prompt
              prefill length, queue depth, and hidden reasoning/thinking tokens (not modeled
              separately here). Prompt caching lowers 30-day spend via PromptBill&apos;s shared
              pricing engine while TPM conservatively counts full input tokens. All calculations run
              locally in your browser; no usage numbers are sent to PromptBill servers.
            </li>
          </ul>
        </section>
      </div>
      {guideSlot}
    </>
  );
}
