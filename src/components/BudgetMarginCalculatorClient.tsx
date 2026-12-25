'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '../lib/toolModelData';
import { SiteShell } from './SiteShell';
import {
  BUDGET_MARGIN_PRESETS,
  DAYS_PER_MONTH,
  DEFAULT_BUDGET_MARGIN_INPUTS,
  MAX_ACTIVE_USERS,
  MAX_CALLS_PER_USER_PER_DAY,
  MAX_TOKENS_PER_CALL,
  MAX_USD_INPUT,
  evaluateBudgetMargin,
  rankModelsForBudgetMargin,
  type BudgetMarginInputs,
  type BudgetMarginSortKey,
} from '../lib/budgetMarginCalculator';
import { formatCurrency } from '../lib/pricingEngine';
import { readWorkspace } from '../lib/workspaceStorage';
import type { SavedWorkload } from '../lib/savedWorkloads';
import CalculatorActionBar from './CalculatorActionBar';
import {
  BUDGET_MARGIN_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '../lib/calculatorShare';

const FIELD_MAX: Record<keyof BudgetMarginInputs, number> = {
  monthlyBudgetUsd: MAX_USD_INPUT,
  subscriptionMonthlyUsd: MAX_USD_INPUT,
  seatPriceMonthlyUsd: MAX_USD_INPUT,
  activeUsers: MAX_ACTIVE_USERS,
  callsPerUserPerDay: MAX_CALLS_PER_USER_PER_DAY,
  otherCogsPerUserUsd: MAX_USD_INPUT,
  targetGrossMarginPercent: 100,
  inputTokensPerCall: MAX_TOKENS_PER_CALL,
  outputTokensPerCall: MAX_TOKENS_PER_CALL,
  cacheHitPercent: 100,
  cacheWriteSharePercent: 100,
  batchPercent: 100,
  retriesPercent: 100,
};

function fmtUsd(val: number | null): string {
  return val === null || !Number.isFinite(val) ? 'N/A' : formatCurrency(val);
}

function fmtInt(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return Math.round(val).toLocaleString('en-US');
}

function fmtDecimal(val: number | null, digits = 1): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return `${val.toFixed(1)}%`;
}

export default function BudgetMarginCalculatorClient({ models, guideSlot }: { models: ToolModelData[]; guideSlot?: React.ReactNode }) {
  const pricedModels = useMemo(
    () =>
      [...models]
        .filter((m) => m.inputPer1M != null && m.outputPer1M != null)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [models]
  );

  const defaultModelSlug = useMemo(() => {
    const priced = models.find(
      (m) => m.inputPer1M != null && m.inputPer1M > 0 && m.outputPer1M != null && m.outputPer1M > 0
    );
    return priced?.slug ?? pricedModels[0]?.slug ?? '';
  }, [models, pricedModels]);

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModelSlug);
  const [inputs, setInputs] = useState<BudgetMarginInputs>(DEFAULT_BUDGET_MARGIN_INPUTS);
  const [sortBy, setSortBy] = useState<BudgetMarginSortKey>('margin');
  const [onlyFitBudget, setOnlyFitBudget] = useState(false);
  const [onlyMeetTargetMargin, setOnlyMeetTargetMargin] = useState(false);
  const [onlyFitContext, setOnlyFitContext] = useState(true);
  const [hideFree, setHideFree] = useState(true);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [workloadNotice, setWorkloadNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = () => {
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (Array.isArray(list)) setSavedWorkloads(list);
      } catch {
        // Ignore storage read errors in restricted environments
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

  const selectedModel = useMemo(
    () => pricedModels.find((m) => m.slug === selectedSlug) ?? pricedModels[0] ?? null,
    [pricedModels, selectedSlug]
  );

  const selectedEval = useMemo(
    () => (selectedModel ? evaluateBudgetMargin(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const rankedModels = useMemo(() => {
    const pool = hideFree
      ? pricedModels.filter((m) => (m.inputPer1M ?? 0) > 0 || (m.outputPer1M ?? 0) > 0)
      : pricedModels;
    return rankModelsForBudgetMargin(pool, inputs, {
      onlyFitBudget,
      onlyMeetTargetMargin,
      onlyFitContext,
      sortBy,
    }).slice(0, 30);
  }, [pricedModels, inputs, hideFree, onlyFitBudget, onlyMeetTargetMargin, onlyFitContext, sortBy]);

  function updateField<K extends keyof BudgetMarginInputs>(key: K, raw: string) {
    const num = Number(raw);
    const max = FIELD_MAX[key];
    const clamped = Number.isFinite(num) ? Math.min(max, Math.max(0, num)) : 0;
    setInputs((prev) => ({
      ...prev,
      [key]: clamped,
    }));
  }

  function applyWorkload(workload: SavedWorkload) {
    setInputs((prev) => {
      const users = prev.activeUsers > 0 ? prev.activeUsers : 1;
      const budgetUsd =
        workload.monthlyBudget !== null && workload.unitsPerUsd > 0
          ? Math.min(MAX_USD_INPUT, Math.round((workload.monthlyBudget / workload.unitsPerUsd) * 100) / 100)
          : prev.monthlyBudgetUsd;
      return {
        ...prev,
        activeUsers: users,
        monthlyBudgetUsd: budgetUsd,
        inputTokensPerCall: workload.input ?? prev.inputTokensPerCall,
        outputTokensPerCall: workload.output ?? prev.outputTokensPerCall,
        callsPerUserPerDay:
          workload.calls >= 0
            ? Number((workload.calls / users).toPrecision(12))
            : prev.callsPerUserPerDay,
        cacheHitPercent: workload.cacheHitPercent ?? 0,
        cacheWriteSharePercent: 0,
        batchPercent: workload.batchPercent ?? 0,
        retriesPercent: workload.retriesPercent ?? 0,
      };
    });
    if (workload.slug && pricedModels.some((m) => m.slug === workload.slug)) {
      setSelectedSlug(workload.slug);
      setWorkloadNotice(null);
    } else if (workload.slug) {
      setWorkloadNotice(
        `Loaded traffic from "${workload.name}", but its saved model (${workload.slug}) is not in the active priced catalog. Keeping the currently selected model.`
      );
    } else {
      setWorkloadNotice(null);
    }
  }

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
        BUDGET_MARGIN_PARAM_SCHEMA,
        DEFAULT_BUDGET_MARGIN_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL parameters exceeded the maximum length and were ignored.');
      } else {
        if (parsed.modelParamPresent) {
          if (parsed.modelParamInvalid || !parsed.modelSlug) {
            notices.push('The model parameter in the URL was invalid and was ignored.');
          } else if (pricedModels.some((m) => m.slug === parsed.modelSlug)) {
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
  }, [pricedModels]);

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/budget-margin-calculator',
      selectedModel?.slug ?? null,
      inputs,
      BUDGET_MARGIN_PARAM_SCHEMA
    );
  };

  const getExportPayload = (): CalculatorExportPayload => ({
    toolId: 'budget-margin',
    toolTitle: 'AI Budget, Break-Even & SaaS Margin Calculator',
    exportedAt: new Date().toISOString(),
    shareUrl: getShareUrl(),
    sourceNote:
      'Uses PromptBill shared 30-day pricing engine (per 1M tokens) for API budget capacity, subscription break-even, and SaaS unit economics. Null/N/A indicates unsupported or undefined ratio.',
    model: selectedModel
      ? {
          name: selectedModel.name,
          slug: selectedModel.slug,
          provider: selectedModel.provider,
          inputPer1M: selectedModel.inputPer1M,
          outputPer1M: selectedModel.outputPer1M,
          cachedInputPer1M: selectedModel.cachedInputPer1M,
          cacheWritePer1M: selectedModel.cacheWritePer1M,
          batchDiscount: selectedModel.batchDiscount,
          contextWindow: selectedModel.contextWindow,
        }
      : null,
    assumptions: [
      { label: 'Monthly API budget', value: inputs.monthlyBudgetUsd, unit: 'USD / 30 days' },
      { label: 'Subscription seat price (comparison)', value: inputs.subscriptionMonthlyUsd, unit: 'USD / month' },
      { label: 'SaaS seat price', value: inputs.seatPriceMonthlyUsd, unit: 'USD / user / month' },
      { label: 'Active users', value: inputs.activeUsers, unit: 'users' },
      { label: 'Calls / user / day', value: inputs.callsPerUserPerDay, unit: 'calls/user/day' },
      { label: 'Other COGS / user / month', value: inputs.otherCogsPerUserUsd, unit: 'USD / user / month' },
      { label: 'Target gross margin', value: inputs.targetGrossMarginPercent, unit: '%' },
      { label: 'Input tokens / call', value: inputs.inputTokensPerCall, unit: 'tokens' },
      { label: 'Output tokens / call', value: inputs.outputTokensPerCall, unit: 'tokens' },
      { label: 'Cache hit rate', value: inputs.cacheHitPercent, unit: '%' },
      { label: 'Cache write share', value: inputs.cacheWriteSharePercent, unit: '%' },
      { label: 'Batch API share', value: inputs.batchPercent, unit: '%' },
      { label: 'Retries overhead', value: inputs.retriesPercent, unit: '%' },
    ],
    results: selectedEval
      ? [
          { label: 'Total 30-day API spend', value: selectedEval.budget.monthlyAiSpendUsd, unit: 'USD / 30 days' },
          { label: 'Budget utilization', value: selectedEval.budget.budgetUtilizationPercent, unit: '%' },
          { label: 'Fits monthly budget', value: selectedEval.budget.fitsBudget, unit: '' },
          { label: 'Budget capacity (calls / month)', value: selectedEval.budget.maxCallsPerMonth, unit: 'calls / 30 days' },
          { label: 'Budget capacity (calls / day)', value: selectedEval.budget.maxCallsPerDay, unit: 'calls / day' },
          { label: 'Subscription break-even (calls / day)', value: selectedEval.breakEven.breakEvenCallsPerDay, unit: 'calls / day' },
          {
            label: 'Seat savings vs subscription',
            value: selectedEval.breakEven.seatSavingsVsSubscriptionUsd,
            unit: 'USD / seat / 30 days',
            note: 'Positive = API cheaper than subscription; negative = subscription cheaper',
          },
          { label: 'API cost per user / month', value: selectedEval.saas.aiCogsPerUserUsd, unit: 'USD / user / 30 days' },
          { label: 'Total COGS per user / month', value: selectedEval.saas.totalCogsPerUserUsd, unit: 'USD / user / 30 days' },
          { label: 'Gross profit per user / month', value: selectedEval.saas.grossProfitPerUserUsd, unit: 'USD / user / 30 days' },
          { label: 'Gross margin', value: selectedEval.saas.grossMarginPercent, unit: '%' },
          { label: 'Meets target margin', value: selectedEval.saas.meetsTargetMargin, unit: '' },
          { label: 'Monthly gross profit', value: selectedEval.saas.totalMonthlyGrossProfitUsd, unit: 'USD / 30 days' },
          { label: 'Minimum seat price for target margin', value: selectedEval.saas.recommendedSeatPriceUsd, unit: 'USD / user / month' },
          { label: 'Batch API supported', value: selectedEval.breakdown.batchSupported, unit: '' },
          { label: 'Cache write rate documented', value: selectedEval.breakdown.cacheWriteSupported, unit: '' },
          {
            label: 'Fits context window',
            value:
              selectedEval.contextFit.exceedsContextWindow === null
                ? null
                : !selectedEval.contextFit.exceedsContextWindow,
            unit: '',
            note: selectedEval.contextFit.maxContextTokens === null ? 'Context window unknown' : '',
          },
        ]
      : [],
  });

  return (
    <SiteShell currentPath="/tools/budget-margin-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        {/* Header */}
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            PromptBill · Tools · Unit Economics
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            AI Budget, Break-Even &amp; SaaS Margin Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Model 30-day API budget capacity, compare metered API spend against a fixed monthly seat subscription, and check per-seat SaaS gross margins using verified token rates.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {BUDGET_MARGIN_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setWorkloadNotice(null);
                  setInputs(preset.inputs);
                }}
                className="rounded-full border border-teal-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-900 shadow-xs transition-colors hover:border-teal-500 hover:bg-teal-50"
                title={preset.description}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </header>

        <CalculatorActionBar
          currentToolId="budget-margin"
          modelSlug={selectedModel?.slug ?? null}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        {/* Saved Workloads Loader */}
        {savedWorkloads.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Load from Saved Workloads
              </p>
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
                  onClick={() => applyWorkload(w)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-teal-500 hover:bg-teal-50"
                >
                  {w.name}
                </button>
              ))}
            </div>
            {workloadNotice && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {workloadNotice}
              </p>
            )}
          </section>
        )}

        {/* Controls Grid */}
        <section className="grid gap-4 lg:grid-cols-2">
          {/* Business & Budget Inputs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-950">Budget, Seats &amp; Pricing</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Selected Model</span>
                <select
                  value={selectedModel?.slug ?? ''}
                  onChange={(e) => {
                    setWorkloadNotice(null);
                    setSelectedSlug(e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                >
                  {pricedModels.map((m) => (
                    <option key={m.slug ?? m.id} value={m.slug ?? m.id}>
                      {m.name} ({m.provider})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Monthly AI Budget (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={inputs.monthlyBudgetUsd}
                  onChange={(e) => updateField('monthlyBudgetUsd', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Fixed Sub Benchmark (USD/seat/mo)</span>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={inputs.subscriptionMonthlyUsd}
                  onChange={(e) => updateField('subscriptionMonthlyUsd', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">SaaS Seat Price (USD/mo)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={inputs.seatPriceMonthlyUsd}
                  onChange={(e) => updateField('seatPriceMonthlyUsd', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Active Users (Seats)</span>
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={inputs.activeUsers}
                  onChange={(e) => updateField('activeUsers', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Calls / User / Day</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={inputs.callsPerUserPerDay}
                  onChange={(e) => updateField('callsPerUserPerDay', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Other COGS / User (USD/mo)</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={inputs.otherCogsPerUserUsd}
                  onChange={(e) => updateField('otherCogsPerUserUsd', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">
                  Target Gross Margin: {inputs.targetGrossMarginPercent}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={99}
                  step={1}
                  value={inputs.targetGrossMarginPercent}
                  onChange={(e) => updateField('targetGrossMarginPercent', e.target.value)}
                  className="mt-1.5 w-full accent-teal-600"
                />
              </label>
            </div>
          </div>

          {/* Token & Optimization Inputs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-950">Token &amp; API Assumptions</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Input Tokens / Call</span>
                <input
                  type="number"
                  min={0}
                  max={MAX_TOKENS_PER_CALL}
                  step={100}
                  value={inputs.inputTokensPerCall}
                  onChange={(e) => updateField('inputTokensPerCall', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Output Tokens / Call</span>
                <input
                  type="number"
                  min={0}
                  max={MAX_TOKENS_PER_CALL}
                  step={100}
                  value={inputs.outputTokensPerCall}
                  onChange={(e) => updateField('outputTokensPerCall', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Cache Hit (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={inputs.cacheHitPercent}
                  onChange={(e) => updateField('cacheHitPercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Cache Write Share (% of uncached)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={inputs.cacheWriteSharePercent}
                  onChange={(e) => updateField('cacheWriteSharePercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Batch API Share (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={inputs.batchPercent}
                  onChange={(e) => updateField('batchPercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Retries Overhead (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={inputs.retriesPercent}
                  onChange={(e) => updateField('retriesPercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none"
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Total workload: <strong>{fmtInt(inputs.activeUsers * inputs.callsPerUserPerDay)}</strong> calls/day (
              <strong>{fmtInt(inputs.activeUsers * inputs.callsPerUserPerDay * DAYS_PER_MONTH)}</strong> calls / 30-day month
              {inputs.retriesPercent > 0 && selectedEval
                ? `; ${fmtInt(selectedEval.breakdown.effectiveCallsWithRetries)} billed incl. ${inputs.retriesPercent}% retries`
                : ''}
              ).
            </p>
          </div>
        </section>

        {/* Context & Long-Context Notices */}
        {selectedEval?.contextFit.exceedsContextWindow === true && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <strong>Context window exceeded:</strong> {fmtInt(selectedEval.contextFit.requestTokens)} tokens/call exceeds{' '}
            {selectedEval.model.name}&apos;s {selectedEval.model.contextWindow ?? 'unknown'} context window.
          </div>
        )}
        {selectedEval?.contextFit.exceedsContextWindow === null && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            <strong>Context window unknown:</strong> {selectedEval.model.name} does not have a verified context window in the catalog; confirm request fit ({fmtInt(selectedEval.contextFit.requestTokens)} tokens/call) with the provider.
          </div>
        )}
        {selectedEval?.breakdown.triggersLongContextMultiplier && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
            <strong>Long-context tier active:</strong> {selectedEval.breakdown.activeContextTierLabel}.
          </div>
        )}

        {/* Summary Cards */}
        {selectedEval && (
          <section className="grid gap-4 md:grid-cols-3">
            {/* Budget Capacity */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Budget Capacity
                </h2>
                {selectedEval.budget.fitsBudget !== null && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      selectedEval.budget.fitsBudget
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {selectedEval.budget.fitsBudget ? 'Within Budget' : 'Over Budget'}
                  </span>
                )}
              </div>
              <p className="mt-3 text-2xl font-extrabold text-slate-950">
                {fmtUsd(selectedEval.budget.monthlyAiSpendUsd)}
                <span className="text-sm font-medium text-slate-500"> / mo AI spend</span>
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Budget utilization</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtPct(selectedEval.budget.budgetUtilizationPercent)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Max calls / month</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedEval.budget.costPerCallUsd === 0
                      ? 'Unlimited ($0 rate)'
                      : fmtInt(selectedEval.budget.maxCallsPerMonth)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Max calls / day</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedEval.budget.costPerCallUsd === 0
                      ? 'Unlimited ($0 rate)'
                      : fmtDecimal(selectedEval.budget.maxCallsPerDay, 1)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Max users in budget</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedEval.budget.costPerCallUsd === 0
                      ? 'Unlimited ($0 rate)'
                      : selectedEval.budget.maxUsersWithinBudget !== null
                      ? fmtInt(selectedEval.budget.maxUsersWithinBudget)
                      : 'N/A'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* API vs Subscription Break-Even */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  API vs. Subscription
                </h2>
                {selectedEval.breakEven.seatSavingsVsSubscriptionUsd !== null && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      selectedEval.breakEven.seatSavingsVsSubscriptionUsd > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : selectedEval.breakEven.seatSavingsVsSubscriptionUsd < 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selectedEval.breakEven.seatSavingsVsSubscriptionUsd > 0
                      ? 'API Cheaper'
                      : selectedEval.breakEven.seatSavingsVsSubscriptionUsd < 0
                      ? 'Sub Cheaper'
                      : 'Break-Even'}
                  </span>
                )}
              </div>
              <p className="mt-3 text-2xl font-extrabold text-slate-950">
                {fmtDecimal(selectedEval.breakEven.breakEvenCallsPerDay, 1)}
                <span className="text-sm font-medium text-slate-500"> calls/day break-even</span>
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Break-even calls / mo</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtInt(selectedEval.breakEven.breakEvenCallsPerMonth)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Metered API / seat / mo</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtUsd(selectedEval.breakEven.aiSpendPerSeatUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Fixed sub benchmark</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtUsd(selectedEval.breakEven.subscriptionMonthlyUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">API vs. sub / seat</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedEval.breakEven.seatSavingsVsSubscriptionUsd === null
                      ? 'N/A'
                      : selectedEval.breakEven.seatSavingsVsSubscriptionUsd > 0
                      ? `Saves ${fmtUsd(selectedEval.breakEven.seatSavingsVsSubscriptionUsd)}`
                      : selectedEval.breakEven.seatSavingsVsSubscriptionUsd < 0
                      ? `Costs ${fmtUsd(Math.abs(selectedEval.breakEven.seatSavingsVsSubscriptionUsd))} more`
                      : '$0.00 (even)'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* SaaS Unit Economics */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  SaaS Gross Margin
                </h2>
                {selectedEval.saas.meetsTargetMargin !== null && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      selectedEval.saas.meetsTargetMargin
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {selectedEval.saas.meetsTargetMargin ? 'Meets Target' : 'Below Target'}
                  </span>
                )}
              </div>
              <p className="mt-3 text-2xl font-extrabold text-slate-950">
                {fmtPct(selectedEval.saas.grossMarginPercent)}
                <span className="text-sm font-medium text-slate-500"> gross margin</span>
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Gross profit / user / mo</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtUsd(selectedEval.saas.grossProfitPerUserUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Total monthly gross profit</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtUsd(selectedEval.saas.totalMonthlyGrossProfitUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Price for {inputs.targetGrossMarginPercent}% margin</dt>
                  <dd className="font-semibold text-slate-900">
                    {fmtUsd(selectedEval.saas.recommendedSeatPriceUsd)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Max calls/user/day at target</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedEval.saas.maxCallsPerUserPerDayForTargetMargin !== null
                      ? fmtDecimal(selectedEval.saas.maxCallsPerUserPerDayForTargetMargin, 1)
                      : selectedEval.budget.hasPricingData &&
                        inputs.seatPriceMonthlyUsd > 0 &&
                        selectedEval.budget.costPerCallUsd === 0
                      ? 'Unlimited ($0 rate)'
                      : 'N/A'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>
        )}

        {/* Ranked Models Table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Compare Models by Margin &amp; Budget</h2>
              <p className="text-xs text-slate-600">
                Showing top {rankedModels.length} priced models matching your filters. Click any model to inspect it above.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-medium text-slate-700">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as BudgetMarginSortKey)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                >
                  <option value="margin">Highest Gross Margin</option>
                  <option value="spend">Lowest Monthly Spend</option>
                  <option value="capacity">Highest Budget Capacity</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyFitBudget}
                  onChange={(e) => setOnlyFitBudget(e.target.checked)}
                />
                Fits budget
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyMeetTargetMargin}
                  onChange={(e) => setOnlyMeetTargetMargin(e.target.checked)}
                />
                Meets target margin
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyFitContext}
                  onChange={(e) => setOnlyFitContext(e.target.checked)}
                />
                Verified fits context
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <input
                  type="checkbox"
                  checked={hideFree}
                  onChange={(e) => setHideFree(e.target.checked)}
                />
                Hide $0 models
              </label>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Model</th>
                  <th className="px-3 py-2.5 text-right">Monthly AI Spend</th>
                  <th className="px-3 py-2.5 text-right">AI COGS / Seat</th>
                  <th className="px-3 py-2.5 text-right">Gross Margin</th>
                  <th className="px-3 py-2.5 text-right">Max Calls / Mo</th>
                  <th className="px-3 py-2.5 text-right">Break-Even / Day</th>
                  <th className="py-2.5 pl-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedModels.map((item) => {
                  const isSelected = item.model.slug === selectedSlug;
                  return (
                    <tr
                      key={item.model.slug}
                      onClick={() => setSelectedSlug(item.model.slug ?? '')}
                      className={`cursor-pointer transition-colors hover:bg-teal-50/50 ${
                        isSelected ? 'bg-teal-50/80' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-950">{item.model.name}</div>
                        <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
                          <span>
                            {item.model.provider} · {item.model.contextWindow ?? 'Unknown'}
                          </span>
                          {item.contextFit.exceedsContextWindow === true && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                              Overflow
                            </span>
                          )}
                          {item.contextFit.exceedsContextWindow === null && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              Unknown ctx
                            </span>
                          )}
                          {item.breakdown.triggersLongContextMultiplier && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              Long-ctx
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                        {fmtUsd(item.budget.monthlyAiSpendUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {fmtUsd(item.saas.aiCogsPerUserUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold">
                        <span
                          className={
                            item.saas.meetsTargetMargin === null
                              ? 'text-slate-500'
                              : item.saas.meetsTargetMargin
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }
                        >
                          {fmtPct(item.saas.grossMarginPercent)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {item.budget.costPerCallUsd === 0
                          ? 'Unlimited'
                          : fmtInt(item.budget.maxCallsPerMonth)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {fmtDecimal(item.breakEven.breakEvenCallsPerDay, 1)}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <Link
                          href={`/models/${item.model.slug}`}
                          prefetch={false}
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-semibold text-teal-700 hover:underline"
                        >
                          Model →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {rankedModels.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-sm text-slate-500">
                      No models match the active filters. Try relaxing the budget, margin, or context filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Formulas & Disclosures */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-600">
          <h2 className="text-sm font-bold text-slate-900">Formulas, Units &amp; Disclosures</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <strong>Units, Rates &amp; Stacking:</strong> All estimates use USD per 30-day month via PromptBill&apos;s shared{' '}
              <code>pricingEngine.ts</code> (including cache read/write rates, Batch API discounts, retries overhead, and long-context pricing tiers where verified). Models without documented cache or batch rates receive $0 assumed discounts. When both cache and batch shares are non-zero, both factors multiply per the shared engine—verify your provider&apos;s stacking rules.
            </li>
            <li>
              <strong>Gross Margin Scope:</strong> Gross margin is calculated as <code>(Seat Price − (AI Token COGS + Other COGS/user)) / Seat Price</code> (not markup on cost). It includes only metered AI token costs plus the optional Other COGS/user you enter—not full business operating expenses (engineering, support, sales/marketing, non-token tool fees, taxes, or payment processing unless included in Other COGS).
            </li>
            <li>
              <strong>Subscription Benchmark &amp; Privacy:</strong> Metered API pricing is kept strictly separate from fixed subscription plans. Comparing metered API cost against a fixed monthly seat benchmark does not imply equivalent API access, features, privacy terms, rate limits, fair-use caps, or seat bundling. All calculator inputs stay local in your browser.
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-teal-800">
            <Link href="/tools/cache-batch-calculator" prefetch={false} className="hover:underline">
              Cache &amp; Batch Calculator →
            </Link>
            <Link href="/pricing/ai-subscriptions" prefetch={false} className="hover:underline">
              Compare AI Subscriptions →
            </Link>
            <Link href="/tools" prefetch={false} className="hover:underline">
              All Tools →
            </Link>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
