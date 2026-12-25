'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Film, Layers, Sparkles, Volume2 } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import MultimodalModelSelector from '@/components/MultimodalModelSelector';
import MultimodalEvidencePanel from '@/components/MultimodalEvidencePanel';
import {
  DEFAULT_VIDEO_COST_INPUTS,
  MAX_VIDEOS_PER_DAY,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_PROMPT_TOKENS,
  VIDEO_COST_PRESETS,
  calculateVideoCost,
  compareVideoModels,
  inspectVideoModelRates,
  type VideoAudioPolicy,
  type VideoCostInputs,
} from '@/lib/videoCostCalculator';
import {
  formatMultimodalUsd,
  formatStructuredRatePrice,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';
import {
  VIDEO_COST_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';

interface VideoCostCalculatorClientProps {
  models: MultimodalToolModelData[];
  guideSlot?: React.ReactNode;
}

function audioPolicyLabel(policy: VideoAudioPolicy): string {
  switch (policy) {
    case 'included':
      return 'Synchronized audio included';
    case 'silent':
      return 'Silent output only';
    case 'selectable':
      return 'Audio & silent tiers';
    case 'unspecified':
      return 'Audio billing not split';
  }
}

export default function VideoCostCalculatorClient({ models, guideSlot }: VideoCostCalculatorClientProps) {
  const defaultModel = useMemo(
    () => models.find((m) => m.slug === 'flux-3-video') ?? models[0],
    [models]
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [inputs, setInputs] = useState<VideoCostInputs>(DEFAULT_VIDEO_COST_INPUTS);
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || typeof window === 'undefined' || !window.location.search) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        VIDEO_COST_PARAM_SCHEMA,
        DEFAULT_VIDEO_COST_INPUTS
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
              `Model "${parsed.modelSlug}" is not in the verified video generation catalog; using default model.`
            );
          }
        }
        if (parsed.hasInputParams) {
          const nextInputs = { ...parsed.inputs };
          if (resolvedModel) {
            const caps = inspectVideoModelRates(resolvedModel);
            if (
              nextInputs.rateOptionId &&
              !caps.options.some((o) => o.id === nextInputs.rateOptionId)
            ) {
              nextInputs.rateOptionId = '';
              notices.push('Requested video tier is not available on this model; using default tier.');
            }
            if (nextInputs.useBatch && !caps.supportsBatch) {
              nextInputs.useBatch = false;
            }
          }
          setInputs(nextInputs);
        }
        if (parsed.ignoredInvalidParams.length > 0) {
          notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
        }
      }
      if (notices.length > 0) setUrlNotice(notices.join(' '));
    });
    return () => {
      cancelled = true;
    };
  }, [models, defaultModel]);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? defaultModel ?? null,
    [models, selectedSlug, defaultModel]
  );

  const modelCaps = useMemo(
    () => (selectedModel ? inspectVideoModelRates(selectedModel) : null),
    [selectedModel]
  );

  const result = useMemo(
    () => (selectedModel ? calculateVideoCost(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const comparisonRows = useMemo(() => compareVideoModels(models, inputs), [models, inputs]);

  const handleModelChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      const nextModel = models.find((m) => m.slug === slug);
      const nextCaps = nextModel ? inspectVideoModelRates(nextModel) : null;
      setInputs((prev) => ({
        ...prev,
        rateOptionId: '',
        promptInputTokensPerVideo: 0,
        useBatch: nextCaps?.supportsBatch ? prev.useBatch : false,
      }));
    },
    [models]
  );

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/video-cost-calculator',
      selectedModel?.slug ?? null,
      { ...inputs, rateOptionId: result?.metrics.selectedOptionId ?? '' },
      VIDEO_COST_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
  }, [selectedModel, inputs, result]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const res = result;
    return {
      toolId: 'video-cost',
      toolTitle: 'Video Generation Cost Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      model: selectedModel
        ? {
            name: selectedModel.name,
            slug: selectedModel.slug,
            provider: selectedModel.provider,
            batchDiscount: selectedModel.batchDiscount,
          }
        : null,
      assumptions: [
        { label: 'Selected quality/resolution tier', value: res?.metrics.selectedOptionLabel ?? 'N/A' },
        { label: 'Billing unit', value: res?.metrics.billingUnit ?? 'N/A' },
        { label: 'Videos per day', value: inputs.videosPerDay, unit: 'videos / day' },
        { label: 'Requested duration per video', value: inputs.durationSeconds, unit: 'seconds' },
        { label: 'Billed duration per video', value: res?.metrics.billedDurationSecondsPerVideo ?? null, unit: 'seconds' },
        { label: 'Audio billing state', value: res?.metrics.audioState ?? 'unspecified' },
        { label: 'Batch discount applied', value: Boolean(res?.metrics.batchApplied), unit: 'boolean' },
      ],
      results: [
        { label: 'Videos per 30 days', value: res?.metrics.monthlyVideos ?? null, unit: 'videos' },
        { label: 'Total billed seconds per 30 days', value: res?.metrics.totalMonthlyBilledSeconds ?? null, unit: 'seconds' },
        { label: 'Estimated cost per video', value: res?.metrics.costPerVideoUsd ?? null, unit: 'USD' },
        { label: 'Daily estimated cost', value: res?.dailyCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly estimated cost (30 days)', value: res?.monthlyCostUsd ?? null, unit: 'USD / 30d' },
      ],
      sourceNote:
        'Verified catalog video schedules only. Minimum duration charges and rounding increments apply strictly when documented by the provider.',
    };
  }, [getShareUrl, selectedModel, inputs, result]);

  const updateNum = (field: keyof VideoCostInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    setInputs((prev) => ({ ...prev, [field]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  if (!selectedModel || !modelCaps || !result) {
    return (
      <SiteShell currentPath="/tools/video-cost-calculator">
        <div className="mx-auto max-w-4xl py-10 text-center text-sm text-slate-600">
          No verified video generation models are currently available in the catalog.
        </div>
      </SiteShell>
    );
  }

  const m = result.metrics;
  const activeOption =
    modelCaps.options.find((o) => o.id === m.selectedOptionId) ?? modelCaps.options[0];

  return (
    <SiteShell currentPath="/tools/video-cost-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-fuchsia-50/60 to-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-violet-800">
            <Film className="h-4 w-4" aria-hidden="true" />
            <span>PromptBill · Video Generation Calculator</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Video Generation Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
            Estimate per-second and per-video generation spend across {models.length} verified video
            models with model-specific resolution tiers, documented minimum duration rules, and
            audio disclosures.
          </p>
        </header>

        <CalculatorActionBar
          currentToolId="video-cost"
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
              label="Video generation model"
              getModelBadge={(mod) => {
                const c = inspectVideoModelRates(mod);
                const minSec = c.options.find((o) => o.minDurationSeconds !== null)?.minDurationSeconds;
                if (minSec) return `${minSec}s min charge`;
                if (c.supportsBatch) return 'Batch 50% off';
                if (c.audioPolicy === 'included') return 'Audio included';
                return null;
              }}
            />

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-violet-700" aria-hidden="true" />
                <span>Workflow presets</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {VIDEO_COST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setInputs((prev) => ({ ...prev, ...preset.inputs }))}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-violet-500 hover:bg-violet-50/50"
                  >
                    <div className="text-xs font-bold text-slate-900">{preset.label}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Layers className="h-4 w-4 text-violet-700" aria-hidden="true" />
                  <span>Video parameters</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  <Volume2 className="h-3 w-3 text-slate-500" aria-hidden="true" />
                  {audioPolicyLabel(modelCaps.audioPolicy)}
                </span>
              </div>

              {modelCaps.options.length > 1 && (
                <div>
                  <label htmlFor="vid-tier" className="block text-xs font-semibold text-slate-700">
                    Resolution / quality / workflow tier
                  </label>
                  <select
                    id="vid-tier"
                    value={activeOption.id}
                    onChange={(e) => setInputs((prev) => ({ ...prev, rateOptionId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {modelCaps.options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({formatStructuredRatePrice(opt.rate)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="vid-count" className="block text-xs font-semibold text-slate-700">
                    Videos / day
                  </label>
                  <input
                    id="vid-count"
                    type="number"
                    min={0}
                    max={MAX_VIDEOS_PER_DAY}
                    step={5}
                    value={inputs.videosPerDay}
                    onChange={(e) => updateNum('videosPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="vid-dur" className="block text-xs font-semibold text-slate-700">
                    Duration per video (seconds)
                  </label>
                  <input
                    id="vid-dur"
                    type="number"
                    min={0}
                    max={MAX_VIDEO_DURATION_SECONDS}
                    step={1}
                    value={inputs.durationSeconds}
                    onChange={(e) => updateNum('durationSeconds', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                  {activeOption.minDurationSeconds !== null && (
                    <p className="mt-0.5 text-[11px] text-violet-800">
                      Documented {activeOption.minDurationSeconds}-second minimum per generation.
                    </p>
                  )}
                </div>
              </div>

              {modelCaps.promptInputTokenRate && (
                <div>
                  <label htmlFor="vid-prompt" className="block text-xs font-semibold text-slate-700">
                    Prompt input tokens / video (optional)
                  </label>
                  <input
                    id="vid-prompt"
                    type="number"
                    min={0}
                    max={MAX_VIDEO_PROMPT_TOKENS}
                    step={50}
                    value={inputs.promptInputTokensPerVideo}
                    onChange={(e) => updateNum('promptInputTokensPerVideo', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              )}

              {modelCaps.supportsBatch && (
                <div className="border-t border-slate-100 pt-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inputs.useBatch}
                      onChange={(e) =>
                        setInputs((prev) => ({ ...prev, useBatch: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-700"
                    />
                    <span>
                      <span className="font-semibold">
                        Apply verified Batch API discount ({Math.round((selectedModel.batchDiscount ?? 0) * 100)}% off)
                      </span>
                    </span>
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-5 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-violet-800">
                  Monthly spend (30d)
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-violet-950">
                  {formatMultimodalUsd(m.monthlyCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-violet-800/80">
                  {m.monthlyVideos.toLocaleString('en-US')} videos / 30d
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily spend
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.dailyCostUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {m.totalDailyBilledSeconds.toLocaleString('en-US')} billed sec / day
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Cost / video
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.costPerVideoUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {m.billedDurationSecondsPerVideo !== null
                    ? `${m.billedDurationSecondsPerVideo}s billed${m.minDurationApplied ? ' (min applied)' : ''}`
                    : 'Per-video flat'}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Monthly video time
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {(m.totalMonthlyBilledSeconds / 60).toLocaleString('en-US', {
                    maximumFractionDigits: 1,
                  })}{' '}
                  <span className="text-sm font-semibold">min</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {m.totalMonthlyBilledSeconds.toLocaleString('en-US')} billed seconds
                </div>
              </div>
            </div>

            {m.batchApplied && m.batchSavingsMonthlyUsd !== null && m.batchSavingsMonthlyUsd > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                <span className="font-bold">Verified Batch savings:</span> Save{' '}
                <span className="font-mono font-bold">
                  {formatMultimodalUsd(m.batchSavingsMonthlyUsd, { compact: true })}
                </span>{' '}
                per 30 days versus standard pricing.
              </div>
            )}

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
              Compare verified video generation models
            </h2>
            <p className="text-xs text-slate-600">
              Evaluated at each model&apos;s entry verified tier for {inputs.videosPerDay.toLocaleString('en-US')}{' '}
              videos/day at {inputs.durationSeconds}s each (applying each provider&apos;s documented
              minimum duration where applicable).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-3">Provider</th>
                  <th className="py-2 px-3">Entry Tier</th>
                  <th className="py-2 px-3">Unit Rate</th>
                  <th className="py-2 px-3">Audio / Min Rule</th>
                  <th className="py-2 px-3 text-right">Per Video</th>
                  <th className="py-2 pl-3 text-right">Monthly (30d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => {
                  const isSelected = row.slug === selectedModel.slug;
                  return (
                    <tr
                      key={row.slug}
                      className={isSelected ? 'bg-violet-50/60 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleModelChange(row.slug)}
                          className="text-left font-semibold text-violet-900 hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.provider}</td>
                      <td className="py-2.5 px-3 text-slate-700">{row.defaultOptionLabel}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">{row.unitRateLabel}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {audioPolicyLabel(row.audioPolicy)}
                        {row.minDurationSeconds ? ` · ${row.minDurationSeconds}s min` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.costPerVideoUsd)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-950">
                        {formatMultimodalUsd(row.monthlyCostUsd, { compact: true })}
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
