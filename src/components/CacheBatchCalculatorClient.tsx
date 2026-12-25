'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '../lib/toolModelData';
import { SiteShell } from './SiteShell';
import {
  CACHE_BATCH_PRESETS,
  DEFAULT_CACHE_BATCH_INPUTS,
  MAX_CALLS_PER_DAY,
  MAX_TOKENS_PER_CALL,
  evaluateCacheBatchScenario,
  rankCacheBatchModels,
  type CacheBatchInputs,
} from '../lib/cacheBatchCalculator';
import { formatCurrency, formatTokenThreshold } from '../lib/pricingEngine';
import { readWorkspace } from '../lib/workspaceStorage';
import type { SavedWorkload } from '../lib/savedWorkloads';
import CalculatorActionBar from './CalculatorActionBar';
import {
  CACHE_BATCH_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '../lib/calculatorShare';

function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

function fmtUsd(val: number | null): string {
  return val === null ? 'N/A' : formatCurrency(val);
}

function fmtTokens(val: number | null): string {
  if (val === null) return 'Unknown';
  return val.toLocaleString('en-US');
}

export default function CacheBatchCalculatorClient({ models, guideSlot }: { models: ToolModelData[]; guideSlot?: React.ReactNode }) {
  const defaultModelSlug = useMemo(() => {
    const withBoth = models.find(
      (m) =>
        m.inputPer1M != null &&
        m.inputPer1M > 0 &&
        m.cachedInputPer1M != null &&
        m.batchDiscount != null &&
        m.batchDiscount > 0
    );
    return withBoth?.slug ?? models[0]?.slug ?? '';
  }, [models]);

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModelSlug);
  const [inputs, setInputs] = useState<CacheBatchInputs>(DEFAULT_CACHE_BATCH_INPUTS);
  const [hideFree, setHideFree] = useState(true);
  const [onlyFittingContext, setOnlyFittingContext] = useState(true);
  const [onlyWithSavingsSupport, setOnlyWithSavingsSupport] = useState(false);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [workloadNotice, setWorkloadNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = () => {
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (Array.isArray(list)) setSavedWorkloads(list);
      } catch {
        // Ignore blocked or unavailable localStorage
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

  const sortedModels = useMemo(
    () =>
      [...models]
        .filter((m) => m.inputPer1M != null && m.outputPer1M != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [models]
  );

  const activeModel = useMemo(
    () => sortedModels.find((m) => m.slug === selectedSlug) ?? sortedModels[0] ?? null,
    [sortedModels, selectedSlug]
  );

  const evaluation = useMemo(
    () => (activeModel ? evaluateCacheBatchScenario(activeModel, inputs) : null),
    [activeModel, inputs]
  );

  const rankedModels = useMemo(
    () =>
      rankCacheBatchModels(models, inputs, {
        hideFree,
        onlyFittingContext,
        onlyWithSavingsSupport,
        limit: 12,
      }),
    [models, inputs, hideFree, onlyFittingContext, onlyWithSavingsSupport]
  );

  const updateNumber = (field: keyof CacheBatchInputs, raw: string, max?: number) => {
    const parsed = Number(raw);
    const nonNeg = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    const clamped = max !== undefined ? Math.min(max, nonNeg) : nonNeg;
    setInputs((prev) => ({ ...prev, [field]: clamped }));
  };

  const applySavedWorkload = (id: string) => {
    const w = savedWorkloads.find((item) => item.id === id);
    if (!w) return;
    if (w.slug && sortedModels.some((m) => m.slug === w.slug)) {
      setSelectedSlug(w.slug);
      setWorkloadNotice(null);
    } else if (w.slug) {
      setWorkloadNotice(
        `Loaded traffic from "${w.name}", but its saved model (${w.slug}) is not in the active priced catalog. Keeping the currently selected model.`
      );
    } else {
      setWorkloadNotice(null);
    }
    setInputs({
      inputTokensPerCall: w.input,
      outputTokensPerCall: w.output,
      callsPerDay: w.calls,
      cacheHitPercent: w.cacheHitPercent ?? 0,
      cacheWriteSharePercent: 0,
      batchPercent: w.batchPercent ?? 0,
      retriesPercent: w.retriesPercent ?? 0,
    });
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
        CACHE_BATCH_PARAM_SCHEMA,
        DEFAULT_CACHE_BATCH_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL parameters exceeded the maximum length and were ignored.');
      } else {
        if (parsed.modelParamPresent) {
          if (parsed.modelParamInvalid || !parsed.modelSlug) {
            notices.push('The model parameter in the URL was invalid and was ignored.');
          } else if (sortedModels.some((m) => m.slug === parsed.modelSlug)) {
            setSelectedSlug(parsed.modelSlug);
          } else {
            notices.push(
              `Requested model "${parsed.modelSlug}" is unavailable, unpriced, or deprecated in the active catalog. Showing the default model instead.`
            );
          }
        }
        if (parsed.hasInputParams) {
          setInputs(parsed.inputs);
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
  }, [sortedModels]);

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/cache-batch-calculator',
      activeModel?.slug ?? null,
      inputs,
      CACHE_BATCH_PARAM_SCHEMA
    );
  };

  const getExportPayload = (): CalculatorExportPayload => ({
    toolId: 'cache-batch',
    toolTitle: 'Prompt Cache, Batch API & Context-Fit Calculator',
    exportedAt: new Date().toISOString(),
    shareUrl: getShareUrl(),
    sourceNote:
      'Uses PromptBill shared 30-day pricing engine (per 1M tokens). Models without documented cache or batch rates show $0 savings. Positive delta = savings; negative delta = net surcharge.',
    model: activeModel
      ? {
          name: activeModel.name,
          slug: activeModel.slug,
          provider: activeModel.provider,
          inputPer1M: activeModel.inputPer1M,
          outputPer1M: activeModel.outputPer1M,
          cachedInputPer1M: activeModel.cachedInputPer1M,
          cacheWritePer1M: activeModel.cacheWritePer1M,
          batchDiscount: activeModel.batchDiscount,
          contextWindow: activeModel.contextWindow,
        }
      : null,
    assumptions: [
      { label: 'Input tokens / call', value: inputs.inputTokensPerCall, unit: 'tokens' },
      { label: 'Output tokens / call', value: inputs.outputTokensPerCall, unit: 'tokens' },
      { label: 'Calls / day', value: inputs.callsPerDay, unit: 'calls/day' },
      { label: 'Cache hit rate', value: inputs.cacheHitPercent, unit: '%' },
      { label: 'Cache write share', value: inputs.cacheWriteSharePercent, unit: '%' },
      { label: 'Batch API share', value: inputs.batchPercent, unit: '%' },
      { label: 'Retries overhead', value: inputs.retriesPercent, unit: '%' },
    ],
    results: evaluation
      ? [
          { label: 'Standard 30-day cost', value: evaluation.baseline.monthlyTotalCost, unit: 'USD / 30 days' },
          { label: 'Cache-only 30-day cost', value: evaluation.cacheOnly.monthlyTotalCost, unit: 'USD / 30 days' },
          {
            label: 'Cache-only 30-day delta',
            value: evaluation.cacheSavings.monthlyDeltaUsd,
            unit: 'USD / 30 days',
            note: evaluation.capabilities.hasCacheRead
              ? 'Positive = savings vs standard; negative = net surcharge'
              : 'No documented cache read rate',
          },
          { label: 'Cache-only delta %', value: evaluation.cacheSavings.savingsPercent, unit: '%' },
          { label: 'Batch-only 30-day cost', value: evaluation.batchOnly.monthlyTotalCost, unit: 'USD / 30 days' },
          {
            label: 'Batch-only 30-day delta',
            value: evaluation.batchSavings.monthlyDeltaUsd,
            unit: 'USD / 30 days',
            note: evaluation.capabilities.hasBatch ? 'Positive = savings vs standard' : 'No documented batch discount',
          },
          { label: 'Batch-only delta %', value: evaluation.batchSavings.savingsPercent, unit: '%' },
          { label: 'Combined 30-day cost', value: evaluation.combined.monthlyTotalCost, unit: 'USD / 30 days' },
          {
            label: 'Combined 30-day delta',
            value: evaluation.combinedSavings.monthlyDeltaUsd,
            unit: 'USD / 30 days',
            note: 'Positive = savings vs standard; negative = net surcharge',
          },
          { label: 'Combined delta %', value: evaluation.combinedSavings.savingsPercent, unit: '%' },
          { label: 'Cache read supported', value: evaluation.capabilities.hasCacheRead, unit: '' },
          { label: 'Cache write supported', value: evaluation.capabilities.hasCacheWrite, unit: '' },
          { label: 'Batch API supported', value: evaluation.capabilities.hasBatch, unit: '' },
          {
            label: 'Fits context window',
            value:
              evaluation.contextFit.exceedsContextWindow === null
                ? null
                : !evaluation.contextFit.exceedsContextWindow,
            unit: '',
            note: evaluation.contextFit.maxContextTokens === null ? 'Context window unknown' : '',
          },
          { label: 'Context window tier', value: evaluation.contextFit.activeContextTierLabel, unit: '' },
        ]
      : [],
  });

  return (
    <SiteShell
      title="Prompt Cache, Batch API & Context-Fit Calculator"
      subtitle="COST TOOLS · SHARED PRICING ENGINE"
      currentPath="/tools/cache-batch-calculator"
    >
      <div className="space-y-6">
        <CalculatorActionBar
          currentToolId="cache-batch"
          modelSlug={activeModel?.slug ?? null}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs sm:text-sm text-slate-800 leading-relaxed space-y-1">
            <p>
              <strong>Shared catalog rates:</strong> Calculations use the same 30-day pricing engine (per 1M tokens) as PromptBill&apos;s estimator and saved workloads. Models without documented cache or batch rates show $0 savings rather than assumed discounts.
            </p>
            <p className="text-xs text-slate-700">
              All inputs stay local in your browser. Combined estimates multiply cache and batch factors per the shared pricing engine; check your provider&apos;s stacking rules and compare Cache-only vs. Batch-only if they cannot be combined. Unsupported factors: provider cache TTLs, minimum cacheable prompt lengths, and batch turnaround SLAs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Presets:</span>
            {CACHE_BATCH_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setWorkloadNotice(null);
                  setInputs(preset.inputs);
                }}
                title={preset.description}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-teal-500 hover:bg-teal-50"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium text-slate-800">
              <span>Inspect model</span>
              <select
                value={activeModel?.slug ?? ''}
                onChange={(e) => {
                  setWorkloadNotice(null);
                  setSelectedSlug(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
              >
                {sortedModels.map((m) => (
                  <option key={m.slug ?? m.id} value={m.slug ?? m.id}>
                    {m.name} ({m.provider})
                  </option>
                ))}
              </select>
            </label>

            {savedWorkloads.length > 0 ? (
              <label className="grid gap-1.5 text-sm font-medium text-slate-800">
                <span>Load from Saved Workloads</span>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) applySavedWorkload(e.target.value);
                  }}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="">Choose a saved workload…</option>
                  {savedWorkloads.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.calls.toLocaleString('en-US')}/day)
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="flex items-end">
                <p className="text-xs text-slate-600">
                  Have recurring traffic?{' '}
                  <Link href="/workloads" prefetch={false} className="font-semibold text-teal-800 underline">
                    Save a workload
                  </Link>{' '}
                  to load its settings here.
                </p>
              </div>
            )}
          </div>

          {workloadNotice && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {workloadNotice}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Input tokens / call</span>
              <input
                type="number"
                min={0}
                max={MAX_TOKENS_PER_CALL}
                step={500}
                value={inputs.inputTokensPerCall}
                onChange={(e) => updateNumber('inputTokensPerCall', e.target.value, MAX_TOKENS_PER_CALL)}
                className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Output tokens / call</span>
              <input
                type="number"
                min={0}
                max={MAX_TOKENS_PER_CALL}
                step={100}
                value={inputs.outputTokensPerCall}
                onChange={(e) => updateNumber('outputTokensPerCall', e.target.value, MAX_TOKENS_PER_CALL)}
                className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Calls / day (30-day month)</span>
              <input
                type="number"
                min={0}
                max={MAX_CALLS_PER_DAY}
                step={100}
                value={inputs.callsPerDay}
                onChange={(e) => updateNumber('callsPerDay', e.target.value, MAX_CALLS_PER_DAY)}
                className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Retries overhead (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={inputs.retriesPercent}
                onChange={(e) => updateNumber('retriesPercent', e.target.value, 100)}
                className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Prompt cache hit rate ({inputs.cacheHitPercent}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={inputs.cacheHitPercent}
                onChange={(e) => updateNumber('cacheHitPercent', e.target.value, 100)}
                className="accent-teal-700"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Cache write share of misses ({inputs.cacheWriteSharePercent}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={inputs.cacheWriteSharePercent}
                onChange={(e) => updateNumber('cacheWriteSharePercent', e.target.value, 100)}
                className="accent-teal-700"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-slate-700">
              <span>Batch API traffic share ({inputs.batchPercent}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={inputs.batchPercent}
                onChange={(e) => updateNumber('batchPercent', e.target.value, 100)}
                className="accent-teal-700"
              />
            </label>
          </div>
        </section>

        {evaluation && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Standard baseline
                </p>
                <p className="mt-2 text-2xl font-extrabold text-slate-950">
                  {fmtUsd(evaluation.baseline.monthlyTotalCost)}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  / 30 days ·{' '}
                  {Math.round(evaluation.baseline.effectiveCallsWithRetries).toLocaleString('en-US')}{' '}
                  billed calls
                  {inputs.retriesPercent > 0 ? ` (incl. ${inputs.retriesPercent}% retries)` : ''}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  With prompt caching
                </p>
                <p className="mt-2 text-2xl font-extrabold text-slate-950">
                  {fmtUsd(evaluation.cacheOnly.monthlyTotalCost)}
                </p>
                <p
                  className={`mt-1 text-xs ${
                    (evaluation.cacheSavings.monthlyDeltaUsd ?? 0) < 0
                      ? 'text-amber-800'
                      : !evaluation.capabilities.hasCacheRead
                      ? 'text-slate-600'
                      : 'text-emerald-800'
                  }`}
                >
                  {(evaluation.cacheSavings.monthlyDeltaUsd ?? 0) < 0
                    ? `Adds ${fmtUsd(Math.abs(evaluation.cacheSavings.monthlyDeltaUsd ?? 0))} (+${Math.abs(evaluation.cacheSavings.savingsPercent ?? 0)}%)${!evaluation.capabilities.hasCacheRead ? ' · no cache-read rate' : ''}`
                    : !evaluation.capabilities.hasCacheRead
                    ? 'No documented cache-read rate'
                    : `Saves ${fmtUsd(evaluation.cacheSavings.monthlyDeltaUsd)} (${evaluation.cacheSavings.savingsPercent ?? 0}%)`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  With Batch API
                </p>
                <p className="mt-2 text-2xl font-extrabold text-slate-950">
                  {fmtUsd(evaluation.batchOnly.monthlyTotalCost)}
                </p>
                <p
                  className={`mt-1 text-xs ${
                    evaluation.capabilities.hasBatch ? 'text-emerald-800' : 'text-slate-600'
                  }`}
                >
                  {evaluation.capabilities.hasBatch
                    ? `Saves ${fmtUsd(evaluation.batchSavings.monthlyDeltaUsd)} (${evaluation.batchSavings.savingsPercent ?? 0}%)`
                    : 'No documented batch discount'}
                </p>
              </div>

              <div className="rounded-xl border border-teal-300 bg-teal-50/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-900">
                  Combined estimate
                </p>
                <p className="mt-2 text-2xl font-extrabold text-teal-950">
                  {fmtUsd(evaluation.combined.monthlyTotalCost)}
                </p>
                <p
                  className={`mt-1 text-xs font-medium ${
                    (evaluation.combinedSavings.monthlyDeltaUsd ?? 0) < 0
                      ? 'text-amber-900'
                      : 'text-teal-900'
                  }`}
                >
                  {(evaluation.combinedSavings.monthlyDeltaUsd ?? 0) < 0
                    ? `Adds ${fmtUsd(Math.abs(evaluation.combinedSavings.monthlyDeltaUsd ?? 0))} (+${Math.abs(evaluation.combinedSavings.savingsPercent ?? 0)}%) vs. standard`
                    : `Saves ${fmtUsd(evaluation.combinedSavings.monthlyDeltaUsd)} (${evaluation.combinedSavings.savingsPercent ?? 0}%) vs. standard`}
                </p>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-950">
                  Context-Fit &amp; Rate Breakdown · {evaluation.model.name}
                </h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  {evaluation.model.slug && (
                    <Link
                      href={`/cost/${evaluation.model.slug}`}
                      prefetch={false}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-800 hover:border-teal-500"
                    >
                      Model cost page
                    </Link>
                  )}
                  {evaluation.model.slug && (
                    <Link
                      href={`/compare?models=${encodeURIComponent(evaluation.model.slug)}`}
                      prefetch={false}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-800 hover:border-teal-500"
                    >
                      Compare model
                    </Link>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">Context window fit</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        evaluation.contextFit.exceedsContextWindow === true
                          ? 'bg-rose-100 text-rose-800'
                          : evaluation.contextFit.exceedsContextWindow === false
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {evaluation.contextFit.exceedsContextWindow === true
                        ? 'Exceeds window'
                        : evaluation.contextFit.exceedsContextWindow === false
                        ? 'Fits context'
                        : 'Window unknown'}
                    </span>
                  </div>
                  <p className="text-slate-700">
                    Request total: <strong>{fmtTokens(evaluation.contextFit.requestTokens)}</strong>{' '}
                    tokens ({fmtTokens(inputs.inputTokensPerCall)} in +{' '}
                    {fmtTokens(inputs.outputTokensPerCall)} out) vs.{' '}
                    <strong>{evaluation.model.contextWindow ?? 'Unknown'}</strong> window
                    {evaluation.contextFit.utilizationPercent !== null
                      ? ` (${evaluation.contextFit.utilizationPercent}%)`
                      : ''}
                    .
                  </p>
                  <p className="text-slate-700">
                    Pricing tier: <strong>{evaluation.contextFit.activeContextTierLabel}</strong>
                    {evaluation.contextFit.longContextThresholdTokens
                      ? ` · threshold ${formatTokenThreshold(evaluation.contextFit.longContextThresholdTokens)}`
                      : ''}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 text-xs text-slate-700">
                  <p className="font-semibold text-slate-800">Catalog rates (USD / 1M tokens)</p>
                  <p>
                    Input: <strong>{fmtRate(evaluation.model.inputPer1M)}</strong> · Output:{' '}
                    <strong>{fmtRate(evaluation.model.outputPer1M)}</strong>
                  </p>
                  <p>
                    Cache read: <strong>{fmtRate(evaluation.model.cachedInputPer1M)}</strong> · Cache
                    write: <strong>{fmtRate(evaluation.model.cacheWritePer1M)}</strong>
                  </p>
                  <p>
                    Batch discount:{' '}
                    <strong>
                      {evaluation.capabilities.hasBatch
                        ? `${Math.round(evaluation.combined.batchDiscountRate * 100)}%`
                        : 'Not documented'}
                    </strong>{' '}
                    · Effective input: <strong>{fmtRate(evaluation.combined.effectiveInputRatePer1M)}</strong>
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Lowest-cost models for this cache &amp; batch profile
              </h2>
              <p className="text-xs text-slate-600">
                Ranked by combined 30-day USD estimate using each model&apos;s documented rates.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-slate-700">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={hideFree}
                  onChange={(e) => setHideFree(e.target.checked)}
                />
                <span>Hide free</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyFittingContext}
                  onChange={(e) => setOnlyFittingContext(e.target.checked)}
                />
                <span>Fits context only</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={onlyWithSavingsSupport}
                  onChange={(e) => setOnlyWithSavingsSupport(e.target.checked)}
                />
                <span>Has cache or batch</span>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-3 font-semibold">Model</th>
                  <th className="py-2 px-3 font-semibold">Context</th>
                  <th className="py-2 px-3 font-semibold text-right">Standard / mo</th>
                  <th className="py-2 px-3 font-semibold text-right">Combined / mo</th>
                  <th className="py-2 pl-3 font-semibold text-right">Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedModels.map((item) => (
                  <tr key={item.model.slug ?? item.model.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => item.model.slug && setSelectedSlug(item.model.slug)}
                        className="text-left font-semibold text-slate-900 hover:text-teal-800 hover:underline"
                      >
                        {item.model.name}
                      </button>
                      <div className="text-[11px] text-slate-500">{item.model.provider}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {item.model.contextWindow ?? 'N/A'}
                      {item.contextFit.exceedsContextWindow === true && (
                        <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                          Overflow
                        </span>
                      )}
                      {item.contextFit.exceedsContextWindow === null && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          Unknown ctx
                        </span>
                      )}
                      {item.contextFit.triggersLongContextMultiplier && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          Long-ctx
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {fmtUsd(item.baseline.monthlyTotalCost)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-950">
                      {fmtUsd(item.combined.monthlyTotalCost)}
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right ${
                        (item.combinedSavings.monthlyDeltaUsd ?? 0) < 0
                          ? 'text-amber-800'
                          : 'text-emerald-800'
                      }`}
                    >
                      {item.combinedSavings.monthlyDeltaUsd !== null &&
                      item.combinedSavings.monthlyDeltaUsd > 0
                        ? `-${fmtUsd(item.combinedSavings.monthlyDeltaUsd)} (${item.combinedSavings.savingsPercent ?? 0}%)`
                        : item.combinedSavings.monthlyDeltaUsd !== null &&
                          item.combinedSavings.monthlyDeltaUsd < 0
                        ? `+${fmtUsd(Math.abs(item.combinedSavings.monthlyDeltaUsd))} (+${Math.abs(item.combinedSavings.savingsPercent ?? 0)}%)`
                        : '—'}
                    </td>
                  </tr>
                ))}
                {rankedModels.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No models match the current context-fit and filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
