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

function pickDefaultModel(models: SelfHostingToolModelData[]): SelfHostingToolModelData | undefined {
  return (
    models.find((m) => classifySelfHostingLicense(m.license).category === 'permissive' && (m.inputPer1M ?? 0) > 0) ??
    models.find((m) => (m.inputPer1M ?? 0) > 0) ??
    models[0]
  );
}

export default function SelfHostingCalculatorClient({ models }: SelfHostingCalculatorClientProps) {
  const defaultModel = useMemo(() => pickDefaultModel(models), [models]);

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [openWeightOnly, setOpenWeightOnly] = useState<boolean>(false);
  const [inputs, setInputs] = useState<SelfHostingInputs>(DEFAULT_SELF_HOSTING_INPUTS);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [activeWorkloadId, setActiveWorkloadId] = useState<string>('');
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (typeof window !== 'undefined') {
        try {
          const workloads = readWorkspace(window.localStorage, 'workloads');
          setSavedWorkloads(workloads);
        } catch {
          setSavedWorkloads([]);
        }
      }

      if (typeof window === 'undefined' || !window.location.search) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        SELF_HOSTING_PARAM_SCHEMA,
        DEFAULT_SELF_HOSTING_INPUTS
      );
      const notices: string[] = [];
      if (parsed.modelParamInvalid) {
        notices.push('Ignored invalid model parameter in URL.');
      } else if (parsed.modelSlug) {
        const matched = models.find((m) => m.slug === parsed.modelSlug);
        if (matched?.slug) {
          setSelectedSlug(matched.slug);
        } else {
          notices.push(`Model "${parsed.modelSlug}" was not found in the active catalog; using default model.`);
        }
      }
      if (parsed.hasInputParams) {
        setInputs(parsed.inputs);
      }
      if (parsed.ignoredInvalidParams.length > 0) {
        notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
      }
      if (notices.length > 0) {
        setUrlNotice(notices.join(' '));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [models]);

  const filteredModels = useMemo(() => {
    if (!openWeightOnly) return models;
    return models.filter((m) => classifySelfHostingLicense(m.license).category !== 'proprietary');
  }, [models, openWeightOnly]);

  const selectedModel = useMemo(() => {
    return models.find((m) => m.slug === selectedSlug) ?? defaultModel;
  }, [models, selectedSlug, defaultModel]);

  const result = useMemo(() => {
    if (!selectedModel) return null;
    return calculateSelfHostingComparison(selectedModel, inputs);
  }, [selectedModel, inputs]);

  const updateInput = <K extends keyof SelfHostingInputs>(key: K, value: SelfHostingInputs[K]) => {
    setActiveWorkloadId('');
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (presetInputs: SelfHostingInputs) => {
    setActiveWorkloadId('');
    setInputs(presetInputs);
  };

  const handleLoadWorkload = (workloadId: string) => {
    setActiveWorkloadId(workloadId);
    const wl = savedWorkloads.find((w) => w.id === workloadId);
    if (!wl) return;
    if (wl.slug && models.some((m) => m.slug === wl.slug)) {
      setSelectedSlug(wl.slug);
    }
    setInputs((prev) => ({
      ...prev,
      requestsPerDay: Math.max(0, Math.round(wl.calls)),
      inputTokensPerRequest: Math.max(0, Math.round(wl.input)),
      outputTokensPerRequest: Math.max(0, Math.round(wl.output)),
      cacheHitPercent: Math.min(100, Math.max(0, wl.cacheHitPercent)),
      useBatchApi: wl.batchPercent > 0,
    }));
  };

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/self-hosting-calculator',
      selectedModel?.slug ?? null,
      inputs,
      SELF_HOSTING_PARAM_SCHEMA
    );
  }, [selectedModel, inputs]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const shareUrl = getShareUrl();
    const res = result;
    return {
      toolId: 'self-hosting',
      toolTitle: 'Self-Hosting vs. API Cost & Break-Even Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl,
      sourceNote:
        'API spend uses PromptBill catalog rates via pricingEngine.ts (30-day month). Self-hosted GPU hourly rate, ops overhead, and cluster throughput are user-supplied assumptions, not live cloud quotes.',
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
        { label: 'Requests per Day', value: inputs.requestsPerDay, unit: 'req/day' },
        { label: 'Input Tokens per Request', value: inputs.inputTokensPerRequest, unit: 'tokens' },
        { label: 'Output Tokens per Request', value: inputs.outputTokensPerRequest, unit: 'tokens' },
        { label: 'Prompt Cache Hit Rate', value: inputs.cacheHitPercent, unit: '%' },
        { label: 'Use Batch API', value: inputs.useBatchApi, unit: 'boolean' },
        { label: 'GPU Count (1× Cluster)', value: inputs.gpuCount, unit: 'GPUs' },
        { label: 'GPU Hourly Rate', value: inputs.gpuHourlyRateUsd, unit: 'USD/GPU-hr' },
        { label: 'Active Hours per Day', value: inputs.hoursPerDay, unit: 'hrs/day' },
        { label: 'Monthly Ops Overhead', value: inputs.monthlyOpsOverheadUsd, unit: 'USD/month' },
        { label: 'Self-Hosted Cluster Throughput', value: inputs.selfHostedTokPerSec, unit: 'tok/s' },
        { label: 'Peak-to-Average Burst Multiplier', value: inputs.peakToAverageMultiplier, unit: 'x' },
      ],
      results: res
        ? [
            { label: 'Catalog License', value: res.license.label, unit: '' },
            { label: 'Monthly Requests (30d)', value: res.monthlyRequests, unit: 'req/month' },
            { label: 'Total Monthly Tokens (30d)', value: res.totalMonthlyTokens, unit: 'tokens/month' },
            { label: 'API Monthly Cost', value: Number(res.apiMonthlyCostUsd.toFixed(4)), unit: 'USD/month' },
            {
              label: 'API Blended Cost per 1M Tokens',
              value: res.apiCostPer1MBlendedTokens != null ? Number(res.apiCostPer1MBlendedTokens.toFixed(4)) : null,
              unit: 'USD/1M tokens',
            },
            { label: 'Self-Hosted Compute Cost (1× Cluster)', value: Number(res.monthlyComputeCostUsd.toFixed(4)), unit: 'USD/month' },
            { label: 'Self-Hosted Total Monthly Cost (1× Cluster)', value: Number(res.selfHostedMonthlyCostUsd.toFixed(4)), unit: 'USD/month' },
            {
              label: 'Self-Hosted Blended Cost per 1M Tokens',
              value:
                res.selfHostedCostPer1MBlendedTokens != null
                  ? Number(res.selfHostedCostPer1MBlendedTokens.toFixed(4))
                  : null,
              unit: 'USD/1M tokens',
            },
            {
              label: 'Monthly Savings with Self-Hosting (1× Cluster)',
              value: Number(res.monthlySavingsWithSelfHostingUsd.toFixed(4)),
              unit: 'USD/month',
              note: res.cheaperOption === 'self-hosted' ? 'Self-hosting cheaper' : res.cheaperOption === 'api' ? 'API cheaper' : 'Tie',
            },
            {
              label: 'Break-Even Volume',
              value: res.breakEvenRequestsPerDay != null ? Math.ceil(res.breakEvenRequestsPerDay) : null,
              unit: 'req/day',
            },
            {
              label: 'Peak Demand Required',
              value: Number(res.peakTokensPerSecRequired.toFixed(2)),
              unit: 'tok/s',
            },
            {
              label: 'Peak Cluster Utilization',
              value: Number(res.peakUtilizationPercent.toFixed(1)),
              unit: '%',
            },
            {
              label: 'Estimated Replicas Needed for Peak',
              value: res.estimatedReplicasNeeded,
              unit: 'clusters',
            },
            {
              label: 'Scaled Self-Hosted Monthly Cost',
              value: Number(res.scaledSelfHostedMonthlyCostUsd.toFixed(4)),
              unit: 'USD/month',
            },
          ]
        : [],
    };
  }, [getShareUrl, result, selectedModel, inputs]);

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
    result.license.category === 'permissive'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : result.license.category === 'restricted'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-slate-100 text-slate-800';

  const capacityBadgeClasses =
    result.capacityStatus === 'ok'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : result.capacityStatus === 'tight'
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : 'border-rose-200 bg-rose-50 text-rose-900';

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
            Compare verified 30-day API spend against your GPU cluster and ops budget, find the exact break-even request volume, and check peak throughput headroom and model licensing restrictions.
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
                  API Baseline Model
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
                        classifySelfHostingLicense(selectedModel.license).category === 'proprietary'
                      ) {
                        const firstOpen = models.find(
                          (m) => classifySelfHostingLicense(m.license).category !== 'proprietary'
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
                  onChange={(e) => setSelectedSlug(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                >
                  {filteredModels.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name} ({m.provider}) — ${m.inputPer1M ?? 0}/${m.outputPer1M ?? 0} per 1M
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
                  <label htmlFor="sh-workload-select" className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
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
                    onChange={(e) => updateInput('requestsPerDay', Number(e.target.value))}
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
                    onChange={(e) => updateInput('cacheHitPercent', Number(e.target.value))}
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
                    onChange={(e) => updateInput('inputTokensPerRequest', Number(e.target.value))}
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
                    onChange={(e) => updateInput('outputTokensPerRequest', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inputs.useBatchApi}
                  onChange={(e) => updateInput('useBatchApi', e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Apply Batch API discount (if supported by catalog model)
              </label>
            </section>

            {/* Infrastructure Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-950">
                  <Server className="size-4 text-teal-700" aria-hidden="true" />
                  Self-Hosted Infrastructure
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Enter your own GPU rental or amortized hardware rates. Presets below are illustrative starting points, not live cloud quotes.
                </p>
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
                    GPU count (1× cluster)
                  </label>
                  <input
                    id="sh-gpus"
                    type="number"
                    min={1}
                    max={MAX_GPU_COUNT}
                    step={1}
                    value={inputs.gpuCount}
                    onChange={(e) => updateInput('gpuCount', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-gpu-rate" className="block text-xs font-semibold text-slate-700">
                    GPU rate (USD / hr)
                  </label>
                  <input
                    id="sh-gpu-rate"
                    type="number"
                    min={0}
                    max={MAX_GPU_HOURLY_RATE_USD}
                    step={0.1}
                    value={inputs.gpuHourlyRateUsd}
                    onChange={(e) => updateInput('gpuHourlyRateUsd', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-hours" className="block text-xs font-semibold text-slate-700">
                    Active hours / day
                  </label>
                  <input
                    id="sh-hours"
                    type="number"
                    min={MIN_HOURS_PER_DAY}
                    max={MAX_HOURS_PER_DAY}
                    step={1}
                    value={inputs.hoursPerDay}
                    onChange={(e) => updateInput('hoursPerDay', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-ops" className="block text-xs font-semibold text-slate-700">
                    Ops overhead (USD / mo)
                  </label>
                  <input
                    id="sh-ops"
                    type="number"
                    min={0}
                    max={MAX_OPS_OVERHEAD_USD}
                    step={50}
                    value={inputs.monthlyOpsOverheadUsd}
                    onChange={(e) => updateInput('monthlyOpsOverheadUsd', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-tps" className="block text-xs font-semibold text-slate-700">
                    Cluster throughput (tok/s)
                  </label>
                  <input
                    id="sh-tps"
                    type="number"
                    min={1}
                    max={MAX_SELF_HOSTED_TOK_PER_SEC}
                    step={10}
                    value={inputs.selfHostedTokPerSec}
                    onChange={(e) => updateInput('selfHostedTokPerSec', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="sh-burst" className="block text-xs font-semibold text-slate-700">
                    Peak-to-avg burst (×)
                  </label>
                  <input
                    id="sh-burst"
                    type="number"
                    min={1}
                    max={MAX_PEAK_MULTIPLIER}
                    step={0.5}
                    value={inputs.peakToAverageMultiplier}
                    onChange={(e) => updateInput('peakToAverageMultiplier', Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Right column: Results */}
          <div className="space-y-5 lg:col-span-7">
            {/* Verdict Banner */}
            <section
              className={`rounded-2xl border p-5 shadow-xs ${
                result.cheaperOption === 'self-hosted'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : result.cheaperOption === 'api'
                  ? 'border-sky-200 bg-sky-50/70'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Scale className="size-4 text-teal-700" aria-hidden="true" />
                  30-Day Cost Verdict (1× Cluster)
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {formatNumber(result.monthlyRequests)} req/mo · {formatCompactTokens(result.totalMonthlyTokens)} tokens/mo
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-950 sm:text-3xl">
                {result.cheaperOption === 'self-hosted'
                  ? `Self-hosting saves ${formatCurrency(result.monthlySavingsWithSelfHostingUsd)}/mo`
                  : result.cheaperOption === 'api'
                  ? `API is cheaper by ${formatCurrency(Math.abs(result.monthlySavingsWithSelfHostingUsd))}/mo`
                  : 'API and self-hosting are tied'}
              </div>
              {result.estimatedReplicasNeeded > 1 && (
                <p className="mt-2 text-xs font-medium text-rose-800">
                  Note: Peak traffic requires ~{result.estimatedReplicasNeeded}× clusters (scaled cost{' '}
                  {formatCurrency(result.scaledSelfHostedMonthlyCostUsd)}/mo, net vs. API:{' '}
                  {result.scaledMonthlySavingsWithSelfHostingUsd >= 0
                    ? `saves ${formatCurrency(result.scaledMonthlySavingsWithSelfHostingUsd)}/mo`
                    : `API cheaper by ${formatCurrency(Math.abs(result.scaledMonthlySavingsWithSelfHostingUsd))}/mo`}
                  ).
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
                  {formatCurrency(result.apiMonthlyCostUsd)}
                  <span className="text-sm font-medium text-slate-500"> / mo</span>
                </div>
                <dl className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Blended $/1M tokens</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.apiCostPer1MBlendedTokens != null ? formatCurrency(result.apiCostPer1MBlendedTokens) : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Cost per request</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.apiCostPerRequestUsd != null ? `$${result.apiCostPerRequestUsd.toFixed(6)}` : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Catalog rates (in / out)</dt>
                    <dd className="font-semibold text-slate-900">
                      ${selectedModel.inputPer1M ?? 0} / ${selectedModel.outputPer1M ?? 0}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Self-Hosted (1× Cluster)
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-950">
                  {formatCurrency(result.selfHostedMonthlyCostUsd)}
                  <span className="text-sm font-medium text-slate-500"> / mo</span>
                </div>
                <dl className="mt-4 space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Blended $/1M tokens</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.selfHostedCostPer1MBlendedTokens != null
                        ? formatCurrency(result.selfHostedCostPer1MBlendedTokens)
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>GPU compute (30d)</dt>
                    <dd className="font-semibold text-slate-900">{formatCurrency(result.monthlyComputeCostUsd)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Ops overhead (30d)</dt>
                    <dd className="font-semibold text-slate-900">{formatCurrency(result.monthlyOpsOverheadUsd)}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Break-Even & Peak Capacity */}
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-950">
                  <Sparkles className="size-4 text-teal-700" aria-hidden="true" />
                  Break-Even Volume
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Minimum daily volume where 1× self-hosted cluster equals API cost at your current token mix.
                </p>
                <div className="mt-3 text-xl font-extrabold text-slate-950">
                  {result.breakEvenRequestsPerDay != null
                    ? `${formatNumber(Math.ceil(result.breakEvenRequestsPerDay))} req / day`
                    : 'N/A'}
                </div>
                <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Monthly break-even requests</dt>
                    <dd className="font-semibold text-slate-900">
                      {result.breakEvenMonthlyRequests != null
                        ? formatNumber(Math.ceil(result.breakEvenMonthlyRequests))
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Monthly break-even tokens</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatCompactTokens(result.breakEvenMonthlyTokens)}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-950">
                    {result.capacityStatus === 'ok' ? (
                      <CheckCircle2 className="size-4 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="size-4 text-amber-700" aria-hidden="true" />
                    )}
                    Peak Cluster Headroom
                  </h3>
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${capacityBadgeClasses}`}>
                    {result.capacityStatus === 'ok'
                      ? 'Healthy'
                      : result.capacityStatus === 'tight'
                      ? 'Tight'
                      : 'Exceeded'}
                  </span>
                </div>
                <div className="mt-3 text-xl font-extrabold text-slate-950">
                  {formatNumber(result.peakUtilizationPercent, 1)}% peak utilization
                </div>
                <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Avg / Peak demand</dt>
                    <dd className="font-semibold text-slate-900">
                      {formatNumber(result.avgTokensPerSecRequired, 1)} / {formatNumber(result.peakTokensPerSecRequired, 1)} tok/s
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Est. clusters for peak</dt>
                    <dd className="font-semibold text-slate-900">{result.estimatedReplicasNeeded}×</dd>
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
                  <strong>API 30-Day Spend:</strong> Computed with PromptBill’s shared{' '}
                  <code>pricingEngine.ts</code> using verified catalog rates
                  {selectedModel.lastVerified ? ` (verified ${selectedModel.lastVerified})` : ''}, prompt cache hit rate, and Batch API discount where supported.
                </li>
                <li>
                  <strong>Self-Hosted 30-Day Cost:</strong>{' '}
                  <code>(GPU Count × GPU Hourly Rate × Active Hours/Day × 30) + Monthly Ops Overhead</code>.
                </li>
                <li>
                  <strong>Break-Even Volume:</strong>{' '}
                  <code>Self-Hosted Monthly Cost ÷ API Cost per Request ÷ 30</code> (assumes fixed token mix per request).
                </li>
                <li>
                  <strong>Not modeled automatically:</strong> KV-cache memory/VRAM sizing, quantization quality deltas, cold-start autoscaling lag, multi-region failover, data egress fees, and engineering salaries beyond your ops overhead input.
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
    </SiteShell>
  );
}
