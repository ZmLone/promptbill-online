'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, Layers, Sparkles } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import MultimodalModelSelector from '@/components/MultimodalModelSelector';
import MultimodalEvidencePanel from '@/components/MultimodalEvidencePanel';
import {
  DEFAULT_IMAGE_COST_INPUTS,
  IMAGE_COST_PRESETS,
  MAX_IMAGES_PER_REQUEST,
  MAX_IMAGE_OUTPUT_TOKENS,
  MAX_IMAGE_REQUESTS_PER_DAY,
  MAX_MEGAPIXELS,
  MAX_PROMPT_TOKENS_PER_REQUEST,
  MAX_REFERENCE_IMAGES_PER_REQUEST,
  calculateImageCost,
  compareImageModels,
  inspectImageModelRates,
  type ImageCostInputs,
} from '@/lib/imageCostCalculator';
import {
  formatMultimodalUsd,
  formatStructuredRatePrice,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';
import {
  IMAGE_COST_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';

interface ImageCostCalculatorClientProps {
  models: MultimodalToolModelData[];
  guideSlot?: React.ReactNode;
}

export default function ImageCostCalculatorClient({ models, guideSlot }: ImageCostCalculatorClientProps) {
  const defaultModel = useMemo(
    () => models.find((m) => m.slug === 'gemini-3-1-flash-image') ?? models[0],
    [models]
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [inputs, setInputs] = useState<ImageCostInputs>(DEFAULT_IMAGE_COST_INPUTS);
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || typeof window === 'undefined' || !window.location.search) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        IMAGE_COST_PARAM_SCHEMA,
        DEFAULT_IMAGE_COST_INPUTS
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
              `Model "${parsed.modelSlug}" is not in the verified image generation catalog; using default model.`
            );
          }
        }
        if (parsed.hasInputParams) {
          const nextInputs = { ...parsed.inputs };
          if (resolvedModel) {
            const caps = inspectImageModelRates(resolvedModel);
            if (
              nextInputs.rateOptionId &&
              !caps.outputOptions.some((o) => o.id === nextInputs.rateOptionId)
            ) {
              nextInputs.rateOptionId = '';
              notices.push('Requested output tier is not available on this model; using default tier.');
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
    () => (selectedModel ? inspectImageModelRates(selectedModel) : null),
    [selectedModel]
  );

  const result = useMemo(
    () => (selectedModel ? calculateImageCost(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const comparisonRows = useMemo(() => compareImageModels(models, inputs), [models, inputs]);

  const handleModelChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      const nextModel = models.find((m) => m.slug === slug);
      const nextCaps = nextModel ? inspectImageModelRates(nextModel) : null;
      setInputs((prev) => ({
        ...prev,
        rateOptionId: '',
        referenceImagesPerRequest: 0,
        imageInputTokensPerRequest: 0,
        textInputTokensPerRequest: 0,
        textOutputTokensPerRequest: 0,
        cachedInputPercent: 0,
        useBatch: nextCaps?.supportsBatch ? prev.useBatch : false,
      }));
    },
    [models]
  );

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/image-cost-calculator',
      selectedModel?.slug ?? null,
      { ...inputs, rateOptionId: result?.metrics.selectedOptionId ?? '' },
      IMAGE_COST_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
  }, [selectedModel, inputs, result]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const res = result;
    return {
      toolId: 'image-cost',
      toolTitle: 'Image Generation Cost Calculator',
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
        { label: 'Selected output tier', value: res?.metrics.selectedOptionLabel ?? 'N/A' },
        { label: 'Billing method', value: res?.metrics.billingMethod ?? 'N/A' },
        { label: 'Generation requests per day', value: inputs.requestsPerDay, unit: 'requests / day' },
        { label: 'Generated images per request', value: inputs.imagesPerRequest, unit: 'images / request' },
        ...(res?.metrics.billingMethod === 'per_megapixel'
          ? [
              { label: 'Requested megapixels per image', value: inputs.megapixelsPerImage, unit: 'MP' },
              { label: 'Billed megapixels per image', value: res.metrics.billedMegapixelsPerImage, unit: 'MP' },
            ]
          : []),
        ...(res?.metrics.billingMethod === 'per_1m_image_output_tokens'
          ? [{ label: 'Explicit image output tokens per image', value: inputs.imageOutputTokensPerImage, unit: 'tokens' }]
          : []),
        { label: 'Batch API enabled', value: Boolean(res?.metrics.batchApplied), unit: 'boolean' },
      ],
      results: [
        { label: 'Generated images per day', value: res?.metrics.imagesPerDay ?? null, unit: 'images' },
        { label: 'Generated images per 30 days', value: res?.metrics.monthlyImages ?? null, unit: 'images' },
        { label: 'Estimated cost per image', value: res?.metrics.costPerImageUsd ?? null, unit: 'USD' },
        { label: 'Estimated cost per request', value: res?.metrics.costPerRequestUsd ?? null, unit: 'USD' },
        { label: 'Daily estimated cost', value: res?.dailyCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly estimated cost (30 days)', value: res?.monthlyCostUsd ?? null, unit: 'USD / 30d' },
      ],
      sourceNote:
        'Verified catalog image pricing schedules only. Controls reflect only the selected model’s verified billing units; token-billed models never infer token counts from resolution.',
    };
  }, [getShareUrl, selectedModel, inputs, result]);

  const updateNum = (field: keyof ImageCostInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    setInputs((prev) => ({ ...prev, [field]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  if (!selectedModel || !modelCaps || !result) {
    return (
      <SiteShell currentPath="/tools/image-cost-calculator">
        <div className="mx-auto max-w-4xl py-10 text-center text-sm text-slate-600">
          No verified image generation models are currently available in the catalog.
        </div>
      </SiteShell>
    );
  }

  const m = result.metrics;
  const activeOption =
    modelCaps.outputOptions.find((o) => o.id === m.selectedOptionId) ?? modelCaps.outputOptions[0];

  return (
    <SiteShell currentPath="/tools/image-cost-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-sky-50/70 to-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-800">
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            <span>PromptBill · Image Generation Calculator</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Image Generation Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
            Model per-image resolution and quality tiers, per-megapixel billing (including
            documented whole-megapixel rounding), image token billing, editing inputs, and Batch
            discounts across {models.length} verified image models.
          </p>
        </header>

        <CalculatorActionBar
          currentToolId="image-cost"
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
              label="Image generation model"
              getModelBadge={(mod) => {
                const c = inspectImageModelRates(mod);
                const first = c.outputOptions[0];
                if (!first) return null;
                if (first.billingMethod === 'per_megapixel') return 'Per-megapixel';
                if (first.billingMethod === 'per_1m_image_output_tokens') return 'Token-billed';
                return c.supportsBatch ? 'Per-image · Batch' : 'Per-image';
              }}
            />

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
                <span>Workflow presets</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {IMAGE_COST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setInputs((prev) => ({ ...prev, ...preset.inputs }))}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-indigo-500 hover:bg-indigo-50/50"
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
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Layers className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                <span>Model-specific billing controls</span>
              </div>

              <div>
                <label htmlFor="img-tier" className="block text-xs font-semibold text-slate-700">
                  Verified output tier / billing method
                </label>
                <select
                  id="img-tier"
                  value={activeOption.id}
                  onChange={(e) => setInputs((prev) => ({ ...prev, rateOptionId: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {modelCaps.outputOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({formatStructuredRatePrice(opt.rate)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="img-req" className="block text-xs font-semibold text-slate-700">
                    Requests / day
                  </label>
                  <input
                    id="img-req"
                    type="number"
                    min={0}
                    max={MAX_IMAGE_REQUESTS_PER_DAY}
                    step={50}
                    value={inputs.requestsPerDay}
                    onChange={(e) => updateNum('requestsPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="img-per-req" className="block text-xs font-semibold text-slate-700">
                    Generated images / request
                  </label>
                  <input
                    id="img-per-req"
                    type="number"
                    min={0}
                    max={MAX_IMAGES_PER_REQUEST}
                    step={1}
                    value={inputs.imagesPerRequest}
                    onChange={(e) => updateNum('imagesPerRequest', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* Conditional megapixel control ONLY for per_megapixel models */}
              {activeOption.billingMethod === 'per_megapixel' && (
                <div>
                  <label htmlFor="img-mp" className="block text-xs font-semibold text-slate-700">
                    Output resolution (megapixels per image)
                  </label>
                  <input
                    id="img-mp"
                    type="number"
                    min={0}
                    max={MAX_MEGAPIXELS}
                    step={0.1}
                    value={inputs.megapixelsPerImage}
                    onChange={(e) => updateNum('megapixelsPerImage', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                  {activeOption.ceilMegapixels && (
                    <p className="mt-1 text-[11px] text-indigo-800">
                      Documented provider rule: fractional megapixels round up to the next whole
                      megapixel ({m.billedMegapixelsPerImage ?? 0} billed MP).
                    </p>
                  )}
                </div>
              )}

              {/* Conditional explicit image output tokens control ONLY for per_1m_image_output_tokens */}
              {activeOption.billingMethod === 'per_1m_image_output_tokens' && (
                <div>
                  <label htmlFor="img-out-tok" className="block text-xs font-semibold text-slate-700">
                    Image output tokens / generated image
                  </label>
                  <input
                    id="img-out-tok"
                    type="number"
                    min={0}
                    max={MAX_IMAGE_OUTPUT_TOKENS}
                    step={100}
                    value={inputs.imageOutputTokensPerImage}
                    onChange={(e) => updateNum('imageOutputTokensPerImage', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                  <p className="mt-1 text-[11px] text-slate-600">
                    Enter your expected image output tokens directly — token counts are never
                    guessed from pixel dimensions.
                  </p>
                </div>
              )}

              {/* Conditional editing / reference image controls */}
              {(modelCaps.supportsReferenceImageInput ||
                modelCaps.supportsImageInputTokens ||
                modelCaps.supportsTextInputTokens ||
                modelCaps.supportsTextOutputTokens) && (
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="text-xs font-bold text-slate-800">
                    Optional prompt &amp; image-editing inputs (verified on {selectedModel.name})
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {modelCaps.supportsReferenceImageInput && (
                      <div>
                        <label htmlFor="img-ref" className="block text-xs font-semibold text-slate-700">
                          Reference input images / req
                        </label>
                        <input
                          id="img-ref"
                          type="number"
                          min={0}
                          max={MAX_REFERENCE_IMAGES_PER_REQUEST}
                          step={1}
                          value={inputs.referenceImagesPerRequest}
                          onChange={(e) => updateNum('referenceImagesPerRequest', e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                        />
                      </div>
                    )}

                    {modelCaps.supportsImageInputTokens && (
                      <div>
                        <label htmlFor="img-in-tok" className="block text-xs font-semibold text-slate-700">
                          Input image tokens / req (editing)
                        </label>
                        <input
                          id="img-in-tok"
                          type="number"
                          min={0}
                          max={MAX_PROMPT_TOKENS_PER_REQUEST}
                          step={100}
                          value={inputs.imageInputTokensPerRequest}
                          onChange={(e) => updateNum('imageInputTokensPerRequest', e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                        />
                      </div>
                    )}

                    {modelCaps.supportsTextInputTokens && (
                      <div>
                        <label htmlFor="img-txt-in" className="block text-xs font-semibold text-slate-700">
                          Text prompt input tokens / req
                        </label>
                        <input
                          id="img-txt-in"
                          type="number"
                          min={0}
                          max={MAX_PROMPT_TOKENS_PER_REQUEST}
                          step={50}
                          value={inputs.textInputTokensPerRequest}
                          onChange={(e) => updateNum('textInputTokensPerRequest', e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                        />
                      </div>
                    )}

                    {modelCaps.supportsTextOutputTokens && (
                      <div>
                        <label htmlFor="img-txt-out" className="block text-xs font-semibold text-slate-700">
                          Text output tokens / req
                        </label>
                        <input
                          id="img-txt-out"
                          type="number"
                          min={0}
                          max={MAX_PROMPT_TOKENS_PER_REQUEST}
                          step={50}
                          value={inputs.textOutputTokensPerRequest}
                          onChange={(e) => updateNum('textOutputTokensPerRequest', e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                        />
                      </div>
                    )}

                    {modelCaps.supportsCaching && (
                      <div className="sm:col-span-2">
                        <label htmlFor="img-cache" className="block text-xs font-semibold text-slate-700">
                          Cached input token share (%)
                        </label>
                        <input
                          id="img-cache"
                          type="number"
                          min={0}
                          max={100}
                          step={5}
                          value={inputs.cachedInputPercent}
                          onChange={(e) => updateNum('cachedInputPercent', e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {modelCaps.supportsBatch && !activeOption.isPriorityTier && (
                <div className="border-t border-slate-100 pt-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inputs.useBatch}
                      onChange={(e) =>
                        setInputs((prev) => ({ ...prev, useBatch: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-700"
                    />
                    <span>
                      <span className="font-semibold">Apply verified Batch / Flex API discount</span>
                      <span className="block text-[11px] text-slate-500">
                        Uses the provider&apos;s verified Batch rate or documented batch discount for asynchronous jobs.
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
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-800">
                  Monthly spend (30d)
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-indigo-950">
                  {formatMultimodalUsd(m.monthlyCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-indigo-800/80">
                  {m.monthlyImages.toLocaleString('en-US')} images / 30d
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
                  {m.imagesPerDay.toLocaleString('en-US')} images / day
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Effective / image
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.costPerImageUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Includes prompt/edit inputs</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Effective / request
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.costPerRequestUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {inputs.imagesPerRequest} {inputs.imagesPerRequest === 1 ? 'image' : 'images'}/req
                </div>
              </div>
            </div>

            {m.batchApplied && m.batchSavingsMonthlyUsd !== null && m.batchSavingsMonthlyUsd > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                <span className="font-bold">Verified Batch savings:</span> Save{' '}
                <span className="font-mono font-bold">
                  {formatMultimodalUsd(m.batchSavingsMonthlyUsd, { compact: true })}
                </span>{' '}
                per 30 days versus standard synchronous generation.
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
              Compare verified image generation models
            </h2>
            <p className="text-xs text-slate-600">
              Evaluated at each model&apos;s default verified tier for {m.imagesPerDay.toLocaleString('en-US')}{' '}
              images/day. Token-billed models use your explicit image output token count (
              {inputs.imageOutputTokensPerImage.toLocaleString('en-US')} tokens/image).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-3">Provider</th>
                  <th className="py-2 px-3">Default Tier</th>
                  <th className="py-2 px-3">Unit Rate</th>
                  <th className="py-2 px-3">Batch</th>
                  <th className="py-2 px-3 text-right">Per Image</th>
                  <th className="py-2 pl-3 text-right">Monthly (30d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => {
                  const isSelected = row.slug === selectedModel.slug;
                  return (
                    <tr
                      key={row.slug}
                      className={isSelected ? 'bg-indigo-50/60 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleModelChange(row.slug)}
                          className="text-left font-semibold text-indigo-900 hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.provider}</td>
                      <td className="py-2.5 px-3 text-slate-700">{row.defaultOptionLabel}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">{row.unitRateLabel}</td>
                      <td className="py-2.5 px-3">
                        {row.batchSupported ? (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Verified
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.costPerImageUsd)}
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
