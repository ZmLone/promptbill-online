'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Cpu,
  Info,
  Scale,
  Server,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import {
  calculateSelfHostingComparison,
  classifySelfHostingLicense,
  DEFAULT_SELF_HOSTING_INPUTS,
  MAX_GPU_COUNT,
  MAX_GPU_HOURLY_RATE_USD,
  MAX_HOURS_PER_DAY,
  MAX_OPS_OVERHEAD_USD,
  MAX_PEAK_MULTIPLIER,
  MAX_REQUESTS_PER_DAY,
  MAX_SELF_HOSTED_TOK_PER_SEC,
  MAX_TOKENS_PER_REQUEST,
  MIN_HOURS_PER_DAY,
  SELF_HOSTING_PRESETS,
  type SelfHostingInputs,
} from '@/lib/selfHostingCalculator';
import {
  buildCalculatorShareUrl,
  parseCalculatorParams,
  SELF_HOSTING_PARAM_SCHEMA,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';
import { formatCurrency } from '@/lib/pricingEngine';
import { readWorkspace } from '@/lib/workspaceStorage';
import type { SelfHostingToolModelData } from '@/lib/toolModelData';

type SavedWorkload = ReturnType<typeof readWorkspace<'workloads'>>[number];

interface SelfHostingCalculatorClientProps {
  models: SelfHostingToolModelData[];
  guideSlot?: React.ReactNode;
}

function formatNumber(val: number | null | undefined, digits = 0): string {
  if (val == null || !Number.isFinite(val)) return 'N/A';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatCompactTokens(tokens: number | null | undefined): string {
  if (tokens == null || !Number.isFinite(tokens)) return 'N/A';
  if (tokens >= 1_000_000_000) return `${(tokens / 1_000_000_000).toFixed(2)}B`;
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return `${Math.round(tokens)}`;
}

function formatBreakEvenReqPerDay(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return 'N/A';
  if (val === 0) return '0 req / day';
  return `${formatNumber(Math.ceil(val))} req / day`;
}

function pickDefaultModel(models: SelfHostingToolModelData[]): SelfHostingToolModelData | undefined {
  return (
    models.find(
      (m) =>
        classifySelfHostingLicense(m.licenseLabel, m.license).category === 'open_permissive' &&
        (m.inputPer1M ?? 0) > 0 &&
        (m.outputPer1M ?? 0) > 0
    ) ??
    models.find((m) => (m.inputPer1M ?? 0) > 0 && (m.outputPer1M ?? 0) > 0) ??
    models[0]
  );
}

export default function SelfHostingCalculatorClient({ models, guideSlot }: SelfHostingCalculatorClientProps) {
  const defaultModel = useMemo(() => pickDefaultModel(models), [models]);

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [openWeightOnly, setOpenWeightOnly] = useState<boolean>(false);
  const [inputs, setInputs] = useState<SelfHostingInputs>(DEFAULT_SELF_HOSTING_INPUTS);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [activeWorkloadId, setActiveWorkloadId] = useState<string>('');
  const [workloadNotice, setWorkloadNotice] = useState<string | null>(null);
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadWorkloads = () => {
      if (typeof window === 'undefined') return;
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (!cancelled && Array.isArray(list)) {
          setSavedWorkloads(list);
        }
      } catch {
        if (!cancelled) setSavedWorkloads([]);
      }
    };

    queueMicrotask(() => {
      if (cancelled) return;
      loadWorkloads();

      if (typeof window === 'undefined' || !window.location.search) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        SELF_HOSTING_PARAM_SCHEMA,
        DEFAULT_SELF_HOSTING_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL query exceeded maximum length and was ignored.');
      } else {
        if (parsed.modelParamInvalid) {
          notices.push('Ignored invalid model parameter in URL.');
        } else if (parsed.modelSlug) {
          const matched = models.find((m) => m.slug === parsed.modelSlug);
          if (matched?.slug) {
            setSelectedSlug(matched.slug);
          } else {
            notices.push(
              `Model "${parsed.modelSlug}" was not found in the active catalog; using default model.`
            );
          }
        }
        if (parsed.hasInputParams) {
          setInputs(parsed.inputs);
        }
        if (parsed.ignoredInvalidParams.length > 0) {
          notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
        }
      }
      if (notices.length > 0) {
        setUrlNotice(notices.join(' '));
      }
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', loadWorkloads);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', loadWorkloads);
      }
    };
  }, [models]);

  const filteredModels = useMemo(() => {
    if (!openWeightOnly) return models;
    return models.filter(
      (m) => classifySelfHostingLicense(m.licenseLabel, m.license).isOpenWeightFilterEligible
    );
  }, [models, openWeightOnly]);

  const selectedModel = useMemo(() => {
    return models.find((m) => m.slug === selectedSlug) ?? defaultModel;
  }, [models, selectedSlug, defaultModel]);

  const result = useMemo(() => {
    if (!selectedModel) return null;
    return calculateSelfHostingComparison(selectedModel, inputs);
  }, [selectedModel, inputs]);

  const updateNumericInput = <K extends keyof SelfHostingInputs>(key: K, rawValue: string) => {
    setActiveWorkloadId('');
    setWorkloadNotice(null);
    const parsed = rawValue.trim() === '' ? 0 : Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    setInputs((prev) => ({ ...prev, [key]: parsed }));
  };

  const applyPreset = (presetInputs: SelfHostingInputs) => {
    setActiveWorkloadId('');
    setWorkloadNotice(null);
    setInputs(presetInputs);
  };

  const handleLoadWorkload = (workloadId: string) => {
    setActiveWorkloadId(workloadId);
    setWorkloadNotice(null);
    const wl = savedWorkloads.find((w) => w.id === workloadId);
    if (!wl) return;

    const notices: string[] = [];
    if (wl.slug) {
      const matched = models.find((m) => m.slug === wl.slug);
      if (matched?.slug) {
        setSelectedSlug(matched.slug);
        if (
          openWeightOnly &&
          !classifySelfHostingLicense(matched.licenseLabel, matched.license).isOpenWeightFilterEligible
        ) {
          setOpenWeightOnly(false);
          notices.push(
            `Turned off "Open-weight only" because saved workload "${wl.name}" uses ${matched.name}.`
          );
        }
      } else {
        notices.push(
          `Saved workload model "${wl.slug}" is not in the active catalog; kept current model.`
        );
      }
    }

    const safeCalls = Number.isFinite(wl.calls)
      ? Math.min(MAX_REQUESTS_PER_DAY, Math.max(0, Math.round(wl.calls)))
      : DEFAULT_SELF_HOSTING_INPUTS.requestsPerDay;
    const safeIn = Number.isFinite(wl.input)
      ? Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, Math.round(wl.input)))
      : DEFAULT_SELF_HOSTING_INPUTS.inputTokensPerRequest;
    const safeOut = Number.isFinite(wl.output)
      ? Math.min(MAX_TOKENS_PER_REQUEST, Math.max(0, Math.round(wl.output)))
      : DEFAULT_SELF_HOSTING_INPUTS.outputTokensPerRequest;
    const safeCache = Number.isFinite(wl.cacheHitPercent)
      ? Math.min(100, Math.max(0, wl.cacheHitPercent))
      : 0;
    const safeBatch = Number.isFinite(wl.batchPercent)
      ? Math.min(100, Math.max(0, wl.batchPercent))
      : 0;
    const safeRetries = Number.isFinite(wl.retriesPercent)
      ? Math.min(100, Math.max(0, wl.retriesPercent))
      : 0;

    setInputs((prev) => ({
      ...prev,
      requestsPerDay: safeCalls,
      inputTokensPerRequest: safeIn,
      outputTokensPerRequest: safeOut,
      cacheHitPercent: safeCache,
      batchPercent: safeBatch,
      retriesPercent: safeRetries,
    }));

    if (notices.length > 0) {
      setWorkloadNotice(notices.join(' '));
    }
  };

  const sanitizedInputs = result?.inputs ?? inputs;

  const getShareUrl = useCallback(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/self-hosting-calculator',
      selectedModel?.slug ?? null,
      sanitizedInputs,
      SELF_HOSTING_PARAM_SCHEMA
    );
  }, [selectedModel, sanitizedInputs]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const shareUrl = getShareUrl();
    const res = result;
    const safe = res?.inputs ?? sanitizedInputs;
    return {
      toolId: 'self-hosting',
      toolTitle: 'Self-Hosting vs. API Cost & Break-Even Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl,
      sourceNote:
        'API spend uses PromptBill catalog rates via pricingEngine.ts (30-day month). Self-hosted GPU rate, billed uptime, ops overhead, and per-replica throughput are user-supplied assumptions, not live cloud quotes or verified VRAM-fit guarantees.',
      model: selectedModel
        ? {
            name: selectedModel.name,
            slug: selectedModel.slug,
            provider: selectedModel.provider,
            inputPer1M: selectedModel.inputPer1M,
            outputPer1M: selectedModel.outputPer1M,
            cachedInputPer1M: selectedModel.cachedInputPer1M,
            batchDiscount: selectedModel.batchDiscount,
            contextWindow: selectedModel.contextWindow,
          }
        : null,
      assumptions: [
        { label: 'Logical Requests per Day', value: safe.requestsPerDay, unit: 'req/day' },
        { label: 'Input Tokens per Request', value: safe.inputTokensPerRequest, unit: 'tokens' },
        { label: 'Output Tokens per Request', value: safe.outputTokensPerRequest, unit: 'tokens' },
        { label: 'Prompt Cache Hit Rate', value: safe.cacheHitPercent, unit: '%' },
        { label: 'Batch API Share', value: safe.batchPercent, unit: '%' },
        { label: 'Retry Overhead', value: safe.retriesPercent, unit: '%' },
        { label: 'GPUs per Replica', value: safe.gpusPerReplica, unit: 'GPUs/replica' },
        { label: 'GPU Hourly Rate', value: safe.gpuHourlyRateUsd, unit: 'USD/GPU-hr' },
        { label: 'GPU Billed Uptime', value: safe.gpuBilledHoursPerDay, unit: 'hrs/day' },
        { label: 'Traffic Active Window', value: safe.trafficActiveHoursPerDay, unit: 'hrs/day' },
        { label: 'Monthly Ops Overhead (Fixed)', value: safe.monthlyOpsOverheadUsd, unit: 'USD/month' },
        { label: 'Throughput per Replica', value: safe.replicaTokPerSec, unit: 'tok/s/replica' },
        { label: 'Peak-to-Average Burst Multiplier', value: safe.peakToAverageMultiplier, unit: 'x' },
      ],
      results: res
        ? [
            { label: 'Catalog License Assessment', value: res.license.label, unit: '' },
            { label: 'Logical Monthly Requests (30d)', value: res.monthlyRequests, unit: 'req/month' },
            {
              label: 'Effective Monthly Requests (with retries)',
              value: Number(res.effectiveMonthlyRequests.toFixed(2)),
              unit: 'req/month',
            },
            {
              label: 'Total Effective Monthly Tokens (30d)',
              value: Math.round(res.totalMonthlyTokens),
              unit: 'tokens/month',
            },
            {
              label: 'API Monthly Cost (30d)',
              value: res.apiMonthlyCostUsd != null ? Number(res.apiMonthlyCostUsd.toFixed(4)) : null,
              unit: 'USD/month',
              note: res.hasApiPricing ? res.activeContextTierLabel : 'Missing catalog API pricing',
            },
            {
              label: 'API Blended Cost per 1M Tokens',
              value:
                res.apiCostPer1MBlendedTokens != null
                  ? Number(res.apiCostPer1MBlendedTokens.toFixed(4))
                  : null,
              unit: 'USD/1M tokens',
            },
            {
              label: 'Derived Throughput per GPU',
              value: Number(res.impliedTokPerSecPerGpu.toFixed(2)),
              unit: 'tok/s/GPU',
            },
            {
              label: 'Required Replicas for Peak (100% cap)',
              value: res.requiredReplicas,
              unit: 'replicas',
            },
            {
              label: 'Recommended Replicas (80% headroom target)',
              value: res.recommendedReplicasWithHeadroom,
              unit: 'replicas',
            },
            {
              label: 'Total GPUs Required',
              value: res.totalGpusRequired,
              unit: 'GPUs',
            },
            {
              label: 'Total Cluster Throughput',
              value: Number(res.totalClusterTokPerSec.toFixed(2)),
              unit: 'tok/s',
            },
            {
              label: 'Peak Demand Required',
              value: Number(res.peakTokensPerSecRequired.toFixed(2)),
              unit: 'tok/s',
            },
            {
              label: '1× Replica Peak Utilization',
              value: Number(res.singleReplicaPeakUtilizationPercent.toFixed(1)),
              unit: '%',
            },
            {
              label: 'Scaled Cluster Peak Utilization',
              value: Number(res.clusterPeakUtilizationPercent.toFixed(1)),
              unit: '%',
            },
            {
              label: 'Scaled Cluster Peak Headroom',
              value: Number(res.clusterPeakHeadroomPercent.toFixed(1)),
              unit: '%',
            },
            {
              label: 'GPU Rental Uptime',
              value: Number(res.gpuRentalUptimePercent.toFixed(1)),
              unit: '% of 24h day',
            },
            {
              label: 'Avg Inference Utilization (over billed hours)',
              value: Number(res.averageInferenceUtilizationOverBilledHoursPercent.toFixed(1)),
              unit: '%',
            },
            {
              label: '1× Replica Monthly Cost (Compute + Ops)',
              value: Number(res.singleReplicaMonthlyTotalCostUsd.toFixed(4)),
              unit: 'USD/month',
            },
            {
              label: 'Scaled Self-Hosted Compute Cost',
              value: Number(res.scaledMonthlyComputeCostUsd.toFixed(4)),
              unit: 'USD/month',
            },
            {
              label: 'Scaled Self-Hosted Total Monthly Cost',
              value: Number(res.scaledSelfHostedMonthlyCostUsd.toFixed(4)),
              unit: 'USD/month',
            },
            {
              label: 'Scaled Self-Hosted Blended Cost per 1M Tokens',
              value:
                res.scaledCostPer1MBlendedTokens != null
                  ? Number(res.scaledCostPer1MBlendedTokens.toFixed(4))
                  : null,
              unit: 'USD/1M tokens',
            },
            {
              label: 'Capacity-Adjusted Monthly Savings with Self-Hosting',
              value:
                res.scaledMonthlySavingsWithSelfHostingUsd != null
                  ? Number(res.scaledMonthlySavingsWithSelfHostingUsd.toFixed(4))
                  : null,
              unit: 'USD/month',
              note:
                res.scaledCheaperOption === 'self-hosted'
                  ? 'Self-hosting cheaper'
                  : res.scaledCheaperOption === 'api'
                  ? 'API cheaper'
                  : res.scaledCheaperOption === 'tie'
                  ? 'Tie'
                  : 'API pricing unavailable',
            },
            {
              label: 'Fixed-Capacity (1× Replica) Theoretical Break-Even',
              value:
                res.fixedBreakEvenRequestsPerDay != null
                  ? Math.ceil(res.fixedBreakEvenRequestsPerDay)
                  : null,
              unit: 'req/day',
              note:
                res.fixedBreakEvenFitsSingleReplica === false
                  ? 'Exceeds 1× replica peak capacity'
                  : res.fixedBreakEvenStatus,
            },
            {
              label: 'Capacity-Adjusted (Replica-Scaled) Break-Even',
              value:
                res.capacityAdjustedBreakEvenRequestsPerDay != null
                  ? Math.ceil(res.capacityAdjustedBreakEvenRequestsPerDay)
                  : null,
              unit: 'req/day',
              note:
                res.capacityAdjustedBreakEvenStatus === 'feasible' &&
                res.capacityAdjustedBreakEvenReplicas != null
                  ? `At ${res.capacityAdjustedBreakEvenReplicas}× replica(s)`
                  : res.capacityAdjustedBreakEvenReason ?? res.capacityAdjustedBreakEvenStatus,
            },
          ]
        : [],
    };
  }, [getShareUrl, result, selectedModel, sanitizedInputs]);

  if (!selectedModel || !result) {
    return (
      <SiteShell currentPath="/tools/self-hosting-calculator">
        <div className="mx-auto max-w-4xl py-12 text-center text-slate-600">
          No catalog models available for self-hosting comparison.
        </div>
      </SiteShell>
    );
  }

  const licenseBadgeClasses =
    result.license.category === 'open_permissive'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : result.license.category === 'open_restricted'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-slate-100 text-slate-800';

  const capacityBadgeClasses =
    result.capacityStatus === 'ok'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : result.capacityStatus === 'tight'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-rose-200 bg-rose-50 text-rose-900';

  const verdictBannerClasses =
    result.scaledCheaperOption === 'self-hosted'
      ? 'border-emerald-200 bg-emerald-50/70'
      : result.scaledCheaperOption === 'api'
      ? 'border-sky-200 bg-sky-50/70'
      : 'border-slate-200 bg-slate-50';

  return (
    <SiteShell currentPath="/tools/self-hosting-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            PromptBill · Self-Hosting vs. API
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Self-Hosting vs. API Cost &amp; Break-Even Calculator
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Compare verified 30-day API spend against capacity-adjusted GPU replica and ops costs, distinguish fixed 1-replica vs. replica-scaled break-even volume, and review conservative license classifications.
          </p>
        </header>

        <CalculatorActionBar
          currentToolId="self-hosting"
          modelSlug={selectedModel.slug ?? null}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left column: Inputs */}
          <div className="space-y-5 lg:col-span-5">
            {/* Model & Workload Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                  <Cpu className="size-4 text-teal-700" aria-hidden="true" />
                  API Baseline &amp; Workload
                </h2>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={openWeightOnly}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setOpenWeightOnly(checked);
                      if (
                        checked &&
                        selectedModel &&
                        !classifySelfHostingLicense(selectedModel.licenseLabel, selectedModel.license)
                          .isOpenWeightFilterEligible
                      ) {
                        const firstOpen = models.find(
                          (m) =>
                            classifySelfHostingLicense(m.licenseLabel, m.license)
                              .isOpenWeightFilterEligible
                        );
                        if (firstOpen?.slug) setSelectedSlug(firstOpen.slug);
                      }
                    }}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Open-weight only
                </label>
              </div>

              <div>
                <label htmlFor="sh-model-select" className="block text-xs font-semibold text-slate-700">
                  Catalog Model
                </label>
                <select
                  id="sh-model-select"
                  value={selectedModel.slug}
                  onChange={(e) => {
                    setActiveWorkloadId('');
                    setWorkloadNotice(null);
                    setSelectedSlug(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                >
                  {filteredModels.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name} ({m.provider}) —{' '}
                      {m.inputPer1M != null && m.outputPer1M != null
                        ? `$${m.inputPer1M}/$${m.outputPer1M} per 1M`
                        : 'Pricing N/A'}
                    </option>
                  ))}
                </select>
              </div>

              <div className={`rounded-xl border px-3 py-2.5 text-xs ${licenseBadgeClasses}`}>
                <div className="font-semibold">License: {result.license.label}</div>
                <p className="mt-1 leading-relaxed opacity-90">{result.license.note}</p>
              </div>

              {savedWorkloads.length > 0 && (
                <div>
                  <label
                    htmlFor="sh-workload-select"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <BookmarkCheck className="size-3.5 text-teal-700" aria-hidden="true" />
                    Load Saved Workload
                  </label>
                  <select
                    id="sh-workload-select"
                    value={activeWorkloadId}
                    onChange={(e) => handleLoadWorkload(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    <option value="">Select a saved workload...</option>
                    {savedWorkloads.map((wl) => (
                      <option key={wl.id} value={wl.id}>
                        {wl.name} ({formatNumber(wl.calls)} req/day)
                      </option>
                    ))}
                  </select>
                  {workloadNotice && (
                    <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                      {workloadNotice}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sh-rpd" className="block text-xs font-semibold text-slate-700">
                    Requests / day
                  </label>
                  <input
                    id="sh-rpd"
                    type="number"
                    min={0}
                    max={MAX_REQUESTS_PER_DAY}
                    step={100}
                    value={inputs.requestsPerDay}
                    onChange={(e) => updateNumericInput('requestsPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-cache" className="block text-xs font-semibold text-slate-700">
                    API Cache Hit (%)
                  </label>
                  <input
                    id="sh-cache"
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={inputs.cacheHitPercent}
                    onChange={(e) => updateNumericInput('cacheHitPercent', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-in-tok" className="block text-xs font-semibold text-slate-700">
                    Input tokens / req
                  </label>
                  <input
                    id="sh-in-tok"
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_REQUEST}
                    step={100}
                    value={inputs.inputTokensPerRequest}
                    onChange={(e) => updateNumericInput('inputTokensPerRequest', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-out-tok" className="block text-xs font-semibold text-slate-700">
                    Output tokens / req
                  </label>
                  <input
                    id="sh-out-tok"
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_REQUEST}
                    step={50}
                    value={inputs.outputTokensPerRequest}
                    onChange={(e) => updateNumericInput('outputTokensPerRequest', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-batch" className="block text-xs font-semibold text-slate-700">
                    Batch API share (%)
                  </label>
                  <input
                    id="sh-batch"
                    type="number"
                    min={0}
                    max={100}
                    step={10}
                    value={inputs.batchPercent}
                    onChange={(e) => updateNumericInput('batchPercent', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-retries" className="block text-xs font-semibold text-slate-700">
                    Retries overhead (%)
                  </label>
                  <input
                    id="sh-retries"
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    value={inputs.retriesPercent}
                    onChange={(e) => updateNumericInput('retriesPercent', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            </section>

            {/* Infrastructure Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                  <Server className="size-4 text-teal-700" aria-hidden="true" />
                  Self-Hosted Infrastructure (1× Replica Baseline)
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Enter your own GPU rental or amortized hardware rates and measured per-replica throughput. Presets are illustrative starting points—not live cloud quotes or verified VRAM-fit checks.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <strong>Hardware compatibility note:</strong> Selecting a GPU count does not verify that{' '}
                {selectedModel.name} fits in your GPU VRAM. Actual throughput depends on GPU model, quantization (FP16/FP8/INT4), continuous batching, concurrency, context length, and KV-cache memory.
              </div>

              <div className="flex flex-wrap gap-2">
                {SELF_HOSTING_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.inputs)}
                    title={preset.description}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-teal-500 hover:bg-teal-50 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sh-gpus" className="block text-xs font-semibold text-slate-700">
                    GPUs per replica
                  </label>
                  <input
                    id="sh-gpus"
                    type="number"
                    min={1}
                    max={MAX_GPU_COUNT}
                    step={1}
                    value={inputs.gpusPerReplica}
                    onChange={(e) => updateNumericInput('gpusPerReplica', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-gpu-rate" className="block text-xs font-semibold text-slate-700">
                    GPU rate (USD / GPU-hr)
                  </label>
                  <input
                    id="sh-gpu-rate"
                    type="number"
                    min={0}
                    max={MAX_GPU_HOURLY_RATE_USD}
                    step={0.1}
                    value={inputs.gpuHourlyRateUsd}
                    onChange={(e) => updateNumericInput('gpuHourlyRateUsd', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-gpu-hours" className="block text-xs font-semibold text-slate-700">
                    GPU billed uptime (hrs/day)
                  </label>
                  <input
                    id="sh-gpu-hours"
                    type="number"
                    min={MIN_HOURS_PER_DAY}
                    max={MAX_HOURS_PER_DAY}
                    step={1}
                    value={inputs.gpuBilledHoursPerDay}
                    onChange={(e) => updateNumericInput('gpuBilledHoursPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sh-traffic-hours"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Traffic active window (hrs/day)
                  </label>
                  <input
                    id="sh-traffic-hours"
                    type="number"
                    min={MIN_HOURS_PER_DAY}
                    max={MAX_HOURS_PER_DAY}
                    step={1}
                    value={inputs.trafficActiveHoursPerDay}
                    onChange={(e) => updateNumericInput('trafficActiveHoursPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-ops" className="block text-xs font-semibold text-slate-700">
                    Fixed ops overhead (USD / mo)
                  </label>
                  <input
                    id="sh-ops"
                    type="number"
                    min={0}
                    max={MAX_OPS_OVERHEAD_USD}
                    step={50}
                    value={inputs.monthlyOpsOverheadUsd}
                    onChange={(e) => updateNumericInput('monthlyOpsOverheadUsd', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-tps" className="block text-xs font-semibold text-slate-700">
                    Throughput / replica (tok/s)
                  </label>
                  <input
                    id="sh-tps"
                    type="number"
                    min={1}
                    max={MAX_SELF_HOSTED_TOK_PER_SEC}
                    step={20}
                    value={inputs.replicaTokPerSec}
                    onChange={(e) => updateNumericInput('replicaTokPerSec', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Derived per-GPU: {formatNumber(result.impliedTokPerSecPerGpu, 1)} tok/s/GPU
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="sh-burst" className="block text-xs font-semibold text-slate-700">
                    Peak-to-average traffic burst multiplier (×)
                  </label>
                  <input
                    id="sh-burst"
                    type="number"
                    min={1}
                    max={MAX_PEAK_MULTIPLIER}
                    step={0.5}
                    value={inputs.peakToAverageMultiplier}
                    onChange={(e) => updateNumericInput('peakToAverageMultiplier', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right column: Results */}
          <div className="space-y-5 lg:col-span-7">
            {/* Capacity-Adjusted Verdict Banner */}
            <section className={`rounded-2xl border p-5 shadow-xs ${verdictBannerClasses}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Scale className="size-4 text-teal-700" aria-hidden="true" />
                  30-Day Capacity-Adjusted Verdict ({result.requiredReplicas}×{' '}
                  {result.requiredReplicas === 1 ? 'Replica' : 'Replicas'} · {result.totalGpusRequired}{' '}
                  {result.totalGpusRequired === 1 ? 'GPU' : 'GPUs'})
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {formatNumber(result.monthlyRequests)} req/mo ·{' '}
                  {formatCompactTokens(result.totalMonthlyTokens)} eff. tokens/mo
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-950 sm:text-3xl">
                {result.scaledCheaperOption === 'unavailable'
                  ? 'API pricing unavailable in catalog'
                  : result.scaledCheaperOption === 'self-hosted'
                  ? `Self-hosting saves ${formatCurrency(result.scaledMonthlySavingsWithSelfHostingUsd)}/mo`
                  : result.scaledCheaperOption === 'api'
                  ? `API is cheaper by ${formatCurrency(Math.abs(result.scaledMonthlySavingsWithSelfHostingUsd ?? 0))}/mo`
                  : 'API and self-hosting are tied'}
              </div>
              {result.requiredReplicas > 1 && (
                <p className="mt-2 text-xs font-medium text-slate-700">
                  Peak traffic requires {result.requiredReplicas}× replicas ({result.totalGpusRequired} total
                  GPUs). A single 1× replica ({formatCurrency(result.singleReplicaMonthlyTotalCostUsd)}/mo)
                  would saturate at {formatNumber(result.singleReplicaPeakUtilizationPercent, 1)}% peak load.
                </p>
              )}
            </section>

            {/* Side-by-side comparison cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  API Spend ({selectedModel.name})
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-950">
                  {result.hasApiPricing ? formatCurrency(result.apiMonthlyCostUsd) : 'N/A'}
                  {result.hasApiPricing && (
                    <span className="text-sm font-medium text-slate-500"> / mo</span>
                  )}
                </div>
                <dl className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Blended $/1M eff. tokens</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.apiCostPer1MBlendedTokens != null
                        ? formatCurrency(result.apiCostPer1MBlendedTokens)
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Cost / logical request</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.unitApiCostPerLogicalRequestUsd != null
                        ? `$${result.unitApiCostPerLogicalRequestUsd.toFixed(6)}`
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Catalog rates (in / out)</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedModel.inputPer1M != null && selectedModel.outputPer1M != null
                        ? `$${selectedModel.inputPer1M} / $${selectedModel.outputPer1M}`
                        : 'N/A'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Self-Hosted ({result.requiredReplicas}×{' '}
                  {result.requiredReplicas === 1 ? 'Replica' : 'Replicas'} · {result.totalGpusRequired}{' '}
                  GPUs)
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-950">
                  {formatCurrency(result.scaledSelfHostedMonthlyCostUsd)}
                  <span className="text-sm font-medium text-slate-500"> / mo</span>
                </div>
                <dl className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Blended $/1M eff. tokens</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.scaledCostPer1MBlendedTokens != null
                        ? formatCurrency(result.scaledCostPer1MBlendedTokens)
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>GPU compute ({result.totalGpusRequired} GPUs × {result.inputs.gpuBilledHoursPerDay}h/d)</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatCurrency(result.scaledMonthlyComputeCostUsd)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Fixed ops overhead (30d)</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatCurrency(result.monthlyOpsOverheadUsd)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Break-Even & Peak Capacity */}
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-950">
                  <Sparkles className="size-4 text-teal-700" aria-hidden="true" />
                  Break-Even Volume
                </h3>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-teal-800">
                    Capacity-Adjusted (Replica-Scaled)
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-slate-950">
                    {result.capacityAdjustedBreakEvenStatus === 'feasible' ||
                    result.capacityAdjustedBreakEvenStatus === 'immediate'
                      ? formatBreakEvenReqPerDay(result.capacityAdjustedBreakEvenRequestsPerDay)
                      : result.capacityAdjustedBreakEvenStatus === 'no_feasible_breakeven'
                      ? 'No feasible break-even'
                      : 'Unavailable'}
                  </div>
                  {result.capacityAdjustedBreakEvenStatus === 'feasible' &&
                    result.capacityAdjustedBreakEvenReplicas != null && (
                      <p className="mt-0.5 text-xs text-slate-600">
                        Reached at {result.capacityAdjustedBreakEvenReplicas}×{' '}
                        {result.capacityAdjustedBreakEvenReplicas === 1 ? 'replica' : 'replicas'} (
                        {formatCompactTokens(result.capacityAdjustedBreakEvenMonthlyTokens)} eff. tokens/mo).
                      </p>
                    )}
                  {result.capacityAdjustedBreakEvenReason && (
                    <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                      {result.capacityAdjustedBreakEvenReason}
                    </p>
                  )}
                </div>

                <dl className="border-t border-slate-100 pt-2.5 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between gap-2">
                    <dt>Fixed 1× replica theoretical</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {result.fixedBreakEvenStatus === 'feasible' ||
                      result.fixedBreakEvenStatus === 'immediate'
                        ? formatBreakEvenReqPerDay(result.fixedBreakEvenRequestsPerDay)
                        : result.fixedBreakEvenStatus === 'no_feasible_breakeven'
                        ? 'None'
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Max 1× replica peak capacity</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {result.maxLogicalRequestsPerDayPerReplica != null
                        ? `${formatNumber(Math.floor(result.maxLogicalRequestsPerDayPerReplica))} req / day`
                        : 'Unbounded (0 tok/req)'}
                    </dd>
                  </div>
                  {result.fixedBreakEvenFitsSingleReplica === false && (
                    <div className="text-[11px] font-medium text-amber-800">
                      1× replica saturates before theoretical break-even; replica scaling is required.
                    </div>
                  )}
                </dl>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-950">
                    {result.capacityStatus === 'ok' ? (
                      <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="size-4 text-amber-700" aria-hidden="true" />
                    )}
                    Cluster Throughput &amp; Utilization
                  </h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${capacityBadgeClasses}`}
                  >
                    {result.capacityStatus === 'ok'
                      ? '1× Healthy'
                      : result.capacityStatus === 'tight'
                      ? '1× Tight'
                      : 'Needs Scaling'}
                  </span>
                </div>
                <div className="text-xl font-extrabold text-slate-950">
                  {formatNumber(result.clusterPeakUtilizationPercent, 1)}% peak load
                  <span className="ml-1.5 text-xs font-semibold text-slate-500">
                    ({formatNumber(result.clusterPeakHeadroomPercent, 1)}% headroom)
                  </span>
                </div>
                <dl className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between gap-2">
                    <dt>Avg / Peak demand</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {formatNumber(result.avgTokensPerSecRequired, 1)} /{' '}
                      {formatNumber(result.peakTokensPerSecRequired, 1)} tok/s
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Per-GPU / Replica / Cluster</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {formatNumber(result.impliedTokPerSecPerGpu, 0)} /{' '}
                      {formatNumber(result.replicaTokPerSec, 0)} /{' '}
                      {formatNumber(result.totalClusterTokPerSec, 0)} tok/s
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>GPU billed uptime vs. avg load</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {formatNumber(result.gpuRentalUptimePercent, 0)}% billed ·{' '}
                      {formatNumber(result.averageInferenceUtilizationOverBilledHoursPercent, 1)}% avg load
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Replicas (100% cap / 80% target)</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {result.requiredReplicas}× / {result.recommendedReplicasWithHeadroom}×
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Warnings */}
            {result.warnings.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 space-y-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldAlert className="size-4 text-amber-700 shrink-0" aria-hidden="true" />
                  Disclosures &amp; Capacity Warnings
                </div>
                <ul className="list-disc pl-5 space-y-1">
                  {result.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Formulas & Unsupported Factors */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs text-slate-600">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-950">
                <Info className="size-4 text-teal-700" aria-hidden="true" />
                Formulas, Units &amp; Unsupported Factors
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
                <li>
                  <strong>API 30-Day Spend:</strong> Computed via shared{' '}
                  <code>pricingEngine.ts</code> (<code>calculateModelCost</code>) using verified
                  catalog rates
                  {selectedModel.lastVerified ? ` (verified ${selectedModel.lastVerified})` : ''},
                  prompt cache hit %, Batch API share %, retries %, and long-context multipliers.
                </li>
                <li>
                  <strong>Self-Hosted 30-Day Cost:</strong>{' '}
                  <code>
                    (Required Replicas × GPUs/Replica × GPU Hourly Rate × GPU Billed Hours/Day × 30) +
                    Fixed Monthly Ops Overhead
                  </code>
                  . GPU rental uptime is modeled separately from active traffic hours and average
                  inference load.
                </li>
                <li>
                  <strong>Break-Even (Fixed vs. Capacity-Adjusted):</strong> Fixed theoretical
                  break-even divides 1-replica monthly cost by API cost per logical request. When
                  that exceeds 1-replica peak capacity, capacity-adjusted break-even solves the
                  minimum integer replica count <code>k</code> where{' '}
                  <code>k × (max API value/replica − GPU compute/replica) ≥ fixed ops</code>; if
                  each replica’s GPU compute equals or exceeds its max displaced API value, no
                  feasible break-even exists.
                </li>
                <li>
                  <strong>Not verified or modeled automatically:</strong> VRAM/weight fit on your
                  chosen GPU count, quantization accuracy deltas (FP16/FP8/INT4), continuous batching
                  curves, concurrency/TTFT queuing latency, cold-start autoscaling lag, multi-region
                  failover, data egress fees, or per-replica ops scaling.
                </li>
              </ul>
              <div className="pt-2">
                <Link
                  href={`/models/${selectedModel.slug}`}
                  prefetch={false}
                  className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
                >
                  View full {selectedModel.name} pricing &amp; endpoints
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
