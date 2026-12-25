'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookmarkCheck, Info, SlidersHorizontal, Sparkles } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import MultimodalModelSelector from '@/components/MultimodalModelSelector';
import MultimodalEvidencePanel from '@/components/MultimodalEvidencePanel';
import {
  DEFAULT_FINE_TUNING_INPUTS,
  FINE_TUNING_PRESETS,
  MAX_FT_REQUESTS_PER_DAY,
  MAX_FT_TOKENS_PER_REQUEST,
  MAX_PROJECT_HORIZON_MONTHS,
  MAX_TRAINING_DATASET_TOKENS,
  MAX_TRAINING_EPOCHS,
  MAX_TRAINING_HOURS,
  calculateFineTuningCost,
  compareFineTuningModels,
  inspectFineTuningSchedule,
  type FineTuningHostingStatus,
  type FineTuningInputs,
} from '@/lib/fineTuningCalculator';
import {
  formatMultimodalUsd,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';
import {
  FINE_TUNING_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';
import { readWorkspace } from '@/lib/workspaceStorage';

type SavedWorkload = ReturnType<typeof readWorkspace<'workloads'>>[number];

interface FineTuningCalculatorClientProps {
  models: MultimodalToolModelData[];
  guideSlot?: React.ReactNode;
}

function hostingStatusText(status: FineTuningHostingStatus): string {
  switch (status) {
    case 'free':
      return 'Verified $0/hr (serverless)';
    case 'documented_no_fee':
      return 'No hourly hosting fee';
    case 'priced':
      return 'Hourly hosting rate';
    case 'unknown':
      return 'Unknown (unverified)';
  }
}

export default function FineTuningCalculatorClient({ models, guideSlot }: FineTuningCalculatorClientProps) {
  const defaultModel = useMemo(
    () =>
      models.find((m) => m.slug === 'glm-5-3-flash') ??
      models.find((m) => !inspectFineTuningSchedule(m).isDeprecated) ??
      models[0],
    [models]
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [inputs, setInputs] = useState<FineTuningInputs>(DEFAULT_FINE_TUNING_INPUTS);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [activeWorkloadId, setActiveWorkloadId] = useState<string>('');
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadWorkloads = () => {
      if (typeof window === 'undefined') return;
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (!cancelled && Array.isArray(list)) setSavedWorkloads(list);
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
        FINE_TUNING_PARAM_SCHEMA,
        DEFAULT_FINE_TUNING_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL query exceeded maximum length and was ignored.');
      } else {
        let resolvedModel = defaultModel ?? null;
        if (parsed.modelParamInvalid) {
          notices.push('Ignored invalid model parameter in URL.');
        } else if (parsed.modelSlug) {
          const matched = models.find((m) => m.slug === parsed.modelSlug);
          if (matched) {
            setSelectedSlug(matched.slug);
            resolvedModel = matched;
          } else {
            notices.push(
              `Model "${parsed.modelSlug}" does not have verified end-to-end fine-tuning pricing; using default model.`
            );
          }
        }
        if (parsed.hasInputParams) {
          const nextInputs = { ...parsed.inputs };
          if (resolvedModel) {
            const info = inspectFineTuningSchedule(resolvedModel);
            if (!info.cachedInferenceInputRate) nextInputs.cacheHitPercent = 0;
            if (info.trainingUnit !== 'training_per_hour') nextInputs.trainingHours = 0;
          }
          setInputs(nextInputs);
        }
        if (parsed.ignoredInvalidParams.length > 0) {
          notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
        }
      }
      if (notices.length > 0) setUrlNotice(notices.join(' '));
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
  }, [models, defaultModel]);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? defaultModel ?? null,
    [models, selectedSlug, defaultModel]
  );

  const scheduleInfo = useMemo(
    () => (selectedModel ? inspectFineTuningSchedule(selectedModel) : null),
    [selectedModel]
  );

  const result = useMemo(
    () => (selectedModel ? calculateFineTuningCost(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const comparisonRows = useMemo(() => compareFineTuningModels(models, inputs), [models, inputs]);

  const handleModelChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      const nextModel = models.find((m) => m.slug === slug);
      const nextInfo = nextModel ? inspectFineTuningSchedule(nextModel) : null;
      setInputs((prev) => ({
        ...prev,
        cacheHitPercent: nextInfo?.cachedInferenceInputRate ? prev.cacheHitPercent : 0,
        trainingHours: nextInfo?.trainingUnit === 'training_per_hour' ? prev.trainingHours : 0,
      }));
    },
    [models]
  );

  const handleWorkloadImport = useCallback(
    (workloadId: string) => {
      setActiveWorkloadId(workloadId);
      const found = savedWorkloads.find((w) => w.id === workloadId);
      if (!found) return;
      setInputs((prev) => ({
        ...prev,
        inferenceRequestsPerDay: Math.min(MAX_FT_REQUESTS_PER_DAY, Math.max(0, Math.round(found.calls))),
        avgInputTokensPerRequest: Math.min(MAX_FT_TOKENS_PER_REQUEST, Math.max(0, Math.round(found.input))),
        avgOutputTokensPerRequest: Math.min(MAX_FT_TOKENS_PER_REQUEST, Math.max(0, Math.round(found.output))),
        cacheHitPercent: scheduleInfo?.cachedInferenceInputRate
          ? Math.min(100, Math.max(0, found.cacheHitPercent ?? 0))
          : 0,
      }));
    },
    [savedWorkloads, scheduleInfo]
  );

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/fine-tuning-calculator',
      selectedModel?.slug ?? null,
      inputs,
      FINE_TUNING_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
  }, [selectedModel, inputs]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const res = result;
    return {
      toolId: 'fine-tuning',
      toolTitle: 'Fine-Tuning Cost Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      model: selectedModel
        ? {
            name: selectedModel.name,
            slug: selectedModel.slug,
            provider: selectedModel.provider,
            contextWindow: selectedModel.contextWindow,
          }
        : null,
      assumptions: [
        { label: 'Fine-tuning host', value: res?.metrics.providerHost ?? 'N/A' },
        { label: 'Fine-tuning method', value: res?.metrics.methodLabel ?? 'N/A' },
        { label: 'Training dataset tokens', value: inputs.trainingDatasetTokens, unit: 'tokens' },
        { label: 'Training epochs', value: inputs.trainingEpochs, unit: 'epochs' },
        { label: 'Billable training tokens', value: res?.metrics.billableTrainingTokens ?? null, unit: 'tokens' },
        { label: 'Hosting hours per day', value: inputs.hostingHoursPerDay, unit: 'hours / day' },
        { label: 'Inference requests per day', value: inputs.inferenceRequestsPerDay, unit: 'requests / day' },
        { label: 'Avg input tokens per request', value: inputs.avgInputTokensPerRequest, unit: 'tokens' },
        { label: 'Avg output tokens per request', value: inputs.avgOutputTokensPerRequest, unit: 'tokens' },
        { label: 'Cached input hit share', value: inputs.cacheHitPercent, unit: '%' },
        { label: 'Project horizon', value: inputs.projectHorizonMonths, unit: 'months' },
      ],
      results: [
        { label: 'One-time training cost', value: res?.metrics.oneTimeTrainingCostUsd ?? null, unit: 'USD' },
        { label: 'Monthly hosting cost (30d)', value: res?.metrics.monthlyHostingCostUsd ?? null, unit: 'USD / 30d', note: res ? hostingStatusText(res.metrics.hostingStatus) : '' },
        { label: 'Monthly fine-tuned inference cost (30d)', value: res?.metrics.monthlyInferenceCostUsd ?? null, unit: 'USD / 30d' },
        { label: 'Daily recurring cost', value: res?.metrics.dailyRecurringCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly recurring cost (30d)', value: res?.metrics.monthlyRecurringCostUsd ?? null, unit: 'USD / 30d' },
        { label: `Total estimated project cost (${inputs.projectHorizonMonths} mo)`, value: res?.metrics.totalEstimatedProjectCostUsd ?? null, unit: 'USD' },
      ],
      sourceNote:
        'Scoped strictly to verified fine-tuning catalog entries. One-time training costs are kept separate from recurring hosting and fine-tuned inference costs; unverified components remain Unknown rather than $0.',
    };
  }, [getShareUrl, selectedModel, inputs, result]);

  const updateNum = (field: keyof FineTuningInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    setInputs((prev) => ({ ...prev, [field]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  if (!selectedModel || !scheduleInfo || !result) {
    return (
      <SiteShell currentPath="/tools/fine-tuning-calculator">
        <div className="mx-auto max-w-4xl py-10 text-center text-sm text-slate-600">
          No models with verified fine-tuning schedules are currently available in the catalog.
        </div>
      </SiteShell>
    );
  }

  const m = result.metrics;
  const activeCount = models.filter((mod) => !inspectFineTuningSchedule(mod).isDeprecated).length;
  const deprecatedCount = models.length - activeCount;

  return (
    <SiteShell currentPath="/tools/fine-tuning-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-800">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>PromptBill · Scoped Fine-Tuning Calculator</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Fine-Tuning Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
            Separate one-time training expenses from recurring adapter hosting and fine-tuned
            inference costs across {models.length} catalog models with verified end-to-end
            fine-tuning schedules ({activeCount} active Serverless LoRA, {deprecatedCount}{' '}
            deprecated OpenAI SFT).
          </p>
        </header>

        {/* Narrow catalog scope disclosure */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <div>
            <span className="font-bold text-slate-900">Verified coverage scope:</span> Fine-tuning
            is not universally available across catalog models. Only models with verified
            fine-tuning eligibility and end-to-end training + hosting/inference pricing are included
            here; 3 additional Fireworks LoRA models with training-only rates remain excluded until
            hosting/inference rates are verified.
          </div>
        </div>

        <CalculatorActionBar
          currentToolId="fine-tuning"
          modelSlug={selectedModel.slug}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            <MultimodalModelSelector
              models={models}
              selectedSlug={selectedModel.slug}
              onSelect={handleModelChange}
              label="Verified fine-tuning model"
              getModelBadge={(mod) => {
                const s = inspectFineTuningSchedule(mod);
                const hostMethod = s.providerHost
                  ? `${s.providerHost} · ${s.methodLabel ?? 'FT'}`
                  : s.methodLabel;
                return s.isDeprecated
                  ? `${hostMethod ? `${hostMethod} · ` : ''}Deprecated`
                  : hostMethod;
              }}
            />

            {scheduleInfo.isDeprecated && (
              <div
                role="status"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <div>
                  <span className="font-bold">Deprecated / restricted fine-tuning model:</span>{' '}
                  {selectedModel.name} is marked{' '}
                  <span className="font-semibold">{selectedModel.status ?? selectedModel.lifecycleStatus}</span>.
                  OpenAI self-serve SFT is closed to new users with a scheduled base model shutdown;
                  for active self-serve fine-tuning, compare the active Fireworks AI Serverless LoRA
                  models.
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Fine-tuning presets</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {FINE_TUNING_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setInputs((prev) => ({ ...prev, ...preset.inputs }))}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-emerald-500 hover:bg-emerald-50/50"
                  >
                    <div className="text-xs font-bold text-slate-900">{preset.label}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>

              {savedWorkloads.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <label
                    htmlFor="ft-saved-workload"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Import inference traffic from Saved Workload</span>
                  </label>
                  <select
                    id="ft-saved-workload"
                    value={activeWorkloadId}
                    onChange={(e) => handleWorkloadImport(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">Choose a saved workload…</option>
                    {savedWorkloads.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.calls.toLocaleString('en-US')} calls/day · {w.input}/{w.output} tok)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* One-time Training Inputs */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="text-sm font-bold text-slate-900">1. One-time training run</div>
              {scheduleInfo.trainingUnit === 'training_per_hour' ? (
                <div>
                  <label htmlFor="ft-train-hrs" className="block text-xs font-semibold text-slate-700">
                    Training job duration (hours)
                  </label>
                  <input
                    id="ft-train-hrs"
                    type="number"
                    min={0}
                    max={MAX_TRAINING_HOURS}
                    step={0.5}
                    value={inputs.trainingHours}
                    onChange={(e) => updateNum('trainingHours', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ft-dataset" className="block text-xs font-semibold text-slate-700">
                      Training dataset tokens
                    </label>
                    <input
                      id="ft-dataset"
                      type="number"
                      min={0}
                      max={MAX_TRAINING_DATASET_TOKENS}
                      step={500_000}
                      value={inputs.trainingDatasetTokens}
                      onChange={(e) => updateNum('trainingDatasetTokens', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="ft-epochs" className="block text-xs font-semibold text-slate-700">
                      Training epochs
                    </label>
                    <input
                      id="ft-epochs"
                      type="number"
                      min={0}
                      max={MAX_TRAINING_EPOCHS}
                      step={1}
                      value={inputs.trainingEpochs}
                      onChange={(e) => updateNum('trainingEpochs', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    Billable training tokens:{' '}
                    <span className="font-mono font-bold text-slate-950">
                      {m.billableTrainingTokens.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>
              )}

              {/* Recurring Hosting & Inference */}
              <div className="border-t border-slate-100 pt-3 space-y-3">
                <div className="text-sm font-bold text-slate-900">
                  2. Recurring hosting &amp; fine-tuned inference
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ft-req" className="block text-xs font-semibold text-slate-700">
                      Inference requests / day
                    </label>
                    <input
                      id="ft-req"
                      type="number"
                      min={0}
                      max={MAX_FT_REQUESTS_PER_DAY}
                      step={100}
                      value={inputs.inferenceRequestsPerDay}
                      onChange={(e) => updateNum('inferenceRequestsPerDay', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="ft-horizon" className="block text-xs font-semibold text-slate-700">
                      Project horizon (months)
                    </label>
                    <input
                      id="ft-horizon"
                      type="number"
                      min={1}
                      max={MAX_PROJECT_HORIZON_MONTHS}
                      step={1}
                      value={inputs.projectHorizonMonths}
                      onChange={(e) => updateNum('projectHorizonMonths', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="ft-in-tok" className="block text-xs font-semibold text-slate-700">
                      Avg input tokens / req
                    </label>
                    <input
                      id="ft-in-tok"
                      type="number"
                      min={0}
                      max={MAX_FT_TOKENS_PER_REQUEST}
                      step={50}
                      value={inputs.avgInputTokensPerRequest}
                      onChange={(e) => updateNum('avgInputTokensPerRequest', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="ft-out-tok" className="block text-xs font-semibold text-slate-700">
                      Avg output tokens / req
                    </label>
                    <input
                      id="ft-out-tok"
                      type="number"
                      min={0}
                      max={MAX_FT_TOKENS_PER_REQUEST}
                      step={50}
                      value={inputs.avgOutputTokensPerRequest}
                      onChange={(e) => updateNum('avgOutputTokensPerRequest', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>

                  {scheduleInfo.hostingHourRate && (
                    <div>
                      <label htmlFor="ft-host-hrs" className="block text-xs font-semibold text-slate-700">
                        Hosting hours / day
                      </label>
                      <input
                        id="ft-host-hrs"
                        type="number"
                        min={0}
                        max={24}
                        step={1}
                        value={inputs.hostingHoursPerDay}
                        onChange={(e) => updateNum('hostingHoursPerDay', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {m.cacheSupported && (
                    <div>
                      <label htmlFor="ft-cache" className="block text-xs font-semibold text-slate-700">
                        Cached input hit (%)
                      </label>
                      <input
                        id="ft-cache"
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={inputs.cacheHitPercent}
                        onChange={(e) => updateNum('cacheHitPercent', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="space-y-5 lg:col-span-7">
            {m.isDeprecated && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
              >
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>Deprecated — closed to new self-serve fine-tuning customers</span>
                </div>
                <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                  Reference schedule only
                </span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  One-time training
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.oneTimeTrainingCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {(m.billableTrainingTokens / 1_000_000).toLocaleString('en-US', {
                    maximumFractionDigits: 2,
                  })}
                  M training tok
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Monthly hosting
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.monthlyHostingCostUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {hostingStatusText(m.hostingStatus)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Monthly inference
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.monthlyInferenceCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Daily: {formatMultimodalUsd(m.dailyRecurringCostUsd)}
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                  Est. {m.projectHorizonMonths}-mo project
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-950">
                  {formatMultimodalUsd(m.totalEstimatedProjectCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-emerald-800/80">
                  Training + {m.projectHorizonMonths}× recurring
                </div>
              </div>
            </div>

            <MultimodalEvidencePanel
              model={selectedModel}
              lineItems={result.lineItems}
              evidence={result.evidence}
              warnings={result.warnings}
              disclosures={result.disclosures}
              errors={result.errors}
            />
          </div>
        </div>

        {/* Comparison table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Compare verified fine-tuning models
            </h2>
            <p className="text-xs text-slate-600">
              Active Serverless LoRA models are listed first, followed by deprecated OpenAI SFT
              reference schedules.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-3">Host &amp; Method</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Hosting</th>
                  <th className="py-2 px-3 text-right">One-Time Training</th>
                  <th className="py-2 px-3 text-right">Monthly Recurring</th>
                  <th className="py-2 pl-3 text-right">{inputs.projectHorizonMonths}-Mo Project</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => {
                  const isSelected = row.slug === selectedModel.slug;
                  return (
                    <tr
                      key={row.slug}
                      className={isSelected ? 'bg-emerald-50/60 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleModelChange(row.slug)}
                          className="text-left font-semibold text-emerald-950 hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {row.providerHost ?? row.provider} · {row.methodLabel ?? 'FT'}
                      </td>
                      <td className="py-2.5 px-3">
                        {row.isDeprecated ? (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            Deprecated
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {hostingStatusText(row.hostingStatus)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.oneTimeTrainingCostUsd, { compact: true })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.monthlyRecurringCostUsd, { compact: true })}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-950">
                        {formatMultimodalUsd(row.totalEstimatedProjectCostUsd, { compact: true })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
