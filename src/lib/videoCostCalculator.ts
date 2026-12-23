// Video Generation Cost Calculator pure calculation engine (P05-02 Batch 4 — Task 4).
//
// Supports verified catalog video schedules:
// - Per-second, per-minute, and per-video billing units
// - Model-specific resolution, workflow (T2V/I2V vs V2V), and quality tiers
// - Audio-enabled vs silent options strictly when documented in the model's schedule
// - Documented minimum billable durations (e.g. Runway Gen-4.5 2-second minimum),
//   billing increments, and max duration bounds only when recorded in verified conditions
// - Optional prompt input token charges when documented (e.g. Genie 4)
// - Verified Batch discounts when documented (e.g. Gemini Omni 1.2 Flash)
//
// Pure TypeScript (no fs/React), erasable types compatible with `node --experimental-strip-types`.

import type { StructuredPriceRate } from './structuredPricing.ts';
import {
  DAYS_PER_MONTH,
  buildMultimodalEvidence,
  collectConditionText,
  computeRateLineItem,
  extractDocumentedMinDurationSeconds,
  makeMissingLineItem,
  makeRateOptionId,
  validateNonNegativeNumber,
  validateRateCompatibility,
  type CostLineItem,
  type MultimodalCalculationResult,
  type MultimodalToolModelData,
} from './multimodalPricingEngine.ts';

export const MAX_VIDEOS_PER_DAY = 1_000_000;
export const MAX_VIDEO_DURATION_SECONDS = 3600;
export const MAX_VIDEO_PROMPT_TOKENS = 1_000_000;

export interface VideoCostInputs {
  videosPerDay: number;
  durationSeconds: number;
  /** Selected verified video rate option ID (resolution / quality / workflow / audio tier). */
  rateOptionId: string;
  /** Optional prompt input tokens per video (applied ONLY when model has verified per_1m_input_tokens). */
  promptInputTokensPerVideo: number;
  /** Apply verified Batch discount ONLY when model documents batch support. */
  useBatch: boolean;
}

export const DEFAULT_VIDEO_COST_INPUTS: VideoCostInputs = {
  videosPerDay: 20,
  durationSeconds: 5,
  rateOptionId: '',
  promptInputTokensPerVideo: 0,
  useBatch: false,
};

export interface VideoCostPreset {
  id: string;
  label: string;
  description: string;
  inputs: Partial<VideoCostInputs>;
}

export const VIDEO_COST_PRESETS: readonly VideoCostPreset[] = [
  {
    id: 'social-clips',
    label: 'Short Social Clips',
    description: '20 videos/day × 5 seconds',
    inputs: {
      videosPerDay: 20,
      durationSeconds: 5,
      promptInputTokensPerVideo: 80,
      useBatch: false,
    },
  },
  {
    id: 'ad-variants',
    label: 'Marketing Ad Variants',
    description: '100 videos/day × 10 seconds',
    inputs: {
      videosPerDay: 100,
      durationSeconds: 10,
      promptInputTokensPerVideo: 150,
      useBatch: false,
    },
  },
  {
    id: 'batch-render',
    label: 'Async Studio Batch',
    description: '250 videos/day × 8 seconds (Batch where supported)',
    inputs: {
      videosPerDay: 250,
      durationSeconds: 8,
      promptInputTokensPerVideo: 100,
      useBatch: true,
    },
  },
];

export type VideoBillingUnit = 'per_second' | 'per_minute' | 'per_video';
export type VideoAudioPolicy = 'included' | 'silent' | 'selectable' | 'unspecified';

export interface VideoRateOption {
  id: string;
  label: string;
  unit: VideoBillingUnit;
  rate: StructuredPriceRate;
  minDurationSeconds: number | null;
  maxDurationSeconds: number | null;
  billingIncrementSeconds: number | null;
  audioState: 'included' | 'silent' | 'unspecified';
}

export interface VideoModelCapabilities {
  options: VideoRateOption[];
  promptInputTokenRate: StructuredPriceRate | null;
  supportsBatch: boolean;
  audioPolicy: VideoAudioPolicy;
}

export interface VideoCostMetrics {
  selectedOptionId: string | null;
  selectedOptionLabel: string | null;
  billingUnit: VideoBillingUnit | null;
  videosPerDay: number;
  monthlyVideos: number;
  requestedDurationSeconds: number;
  billedDurationSecondsPerVideo: number | null;
  minDurationApplied: boolean;
  incrementRoundingApplied: boolean;
  documentedMinDurationSeconds: number | null;
  documentedMaxDurationSeconds: number | null;
  exceedsMaxDuration: boolean;
  totalDailyBilledSeconds: number;
  totalMonthlyBilledSeconds: number;
  audioState: 'included' | 'silent' | 'unspecified';
  costPerVideoUsd: number | null;
  costPerBilledSecondUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  batchSupported: boolean;
  batchApplied: boolean;
  batchSavingsMonthlyUsd: number | null;
}

export type VideoCostCalculationResult = MultimodalCalculationResult<VideoCostMetrics>;

export interface VideoComparisonRow {
  slug: string;
  name: string;
  provider: string;
  defaultOptionLabel: string;
  unitRateLabel: string;
  audioPolicy: VideoAudioPolicy;
  minDurationSeconds: number | null;
  costPerVideoUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  status: VideoCostCalculationResult['status'];
}

function extractDocumentedMaxDurationSeconds(rate: StructuredPriceRate): number | null {
  const text = collectConditionText(rate);
  const match = text.match(/\b(?:max(?:imum)?|up to)\s+(\d+(?:\.\d+)?)[- ]?seconds?\b/i);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractDocumentedIncrementSeconds(rate: StructuredPriceRate): number | null {
  const text = collectConditionText(rate);
  const match = text.match(/\b(\d+(?:\.\d+)?)[- ]second\s+increments?\b/i);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function detectAudioState(rate: StructuredPriceRate): 'included' | 'silent' | 'unspecified' {
  const text = collectConditionText(rate);
  if (/\b(without audio|no audio|silent|muted)\b/i.test(text)) return 'silent';
  if (/\b(with\s+(?:synchronized\s+)?audio|w\/\s*\d+\s*khz|stereo audio|audio included|with audio)\b/i.test(text)) {
    return 'included';
  }
  return 'unspecified';
}

export function inspectVideoModelRates(model: MultimodalToolModelData): VideoModelCapabilities {
  const usable = model.rates.filter((r) => validateRateCompatibility(r, 'video').ok);

  const primaryRates = usable.filter(
    (r) => r.unit === 'per_second' || r.unit === 'per_minute' || r.unit === 'per_video'
  );

  const options: VideoRateOption[] = primaryRates.map((rate, idx) => ({
    id: makeRateOptionId(rate, idx),
    label:
      rate.pricingTier && !rate.metric.toLowerCase().includes(rate.pricingTier.toLowerCase())
        ? `${rate.metric} — ${rate.pricingTier}`
        : rate.metric,
    unit: rate.unit as VideoBillingUnit,
    rate,
    minDurationSeconds: extractDocumentedMinDurationSeconds(rate),
    maxDurationSeconds: extractDocumentedMaxDurationSeconds(rate),
    billingIncrementSeconds: extractDocumentedIncrementSeconds(rate),
    audioState: detectAudioState(rate),
  }));

  const promptInputTokenRate = usable.find((r) => r.unit === 'per_1m_input_tokens') ?? null;

  const supportsBatch =
    typeof model.batchDiscount === 'number' &&
    Number.isFinite(model.batchDiscount) &&
    model.batchDiscount > 0 &&
    model.batchDiscount <= 1;

  const audioStates = new Set(options.map((o) => o.audioState));
  let audioPolicy: VideoAudioPolicy = 'unspecified';
  if (audioStates.has('included') && audioStates.has('silent')) {
    audioPolicy = 'selectable';
  } else if (audioStates.has('included') && audioStates.size === 1) {
    audioPolicy = 'included';
  } else if (audioStates.has('silent') && audioStates.size === 1) {
    audioPolicy = 'silent';
  }

  return {
    options,
    promptInputTokenRate,
    supportsBatch,
    audioPolicy,
  };
}

export function isEligibleVideoModel(model: MultimodalToolModelData): boolean {
  if (model.category !== 'video') return false;
  if (model.readiness.status !== 'ready') return false;
  return inspectVideoModelRates(model).options.length > 0;
}

export function calculateVideoCost(
  model: MultimodalToolModelData,
  inputs: VideoCostInputs
): VideoCostCalculationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disclosures: string[] = [
    'Video generation estimates use only verified per-second, per-minute, or per-video catalog schedules.',
    'Minimum charges, billing increments, duration caps, and silent vs. audio options are applied strictly when documented by the provider.',
    'Monthly projections use a standard 30-day month.',
  ];

  const vVideos = validateNonNegativeNumber(inputs.videosPerDay, 'Videos per day', MAX_VIDEOS_PER_DAY);
  const vDur = validateNonNegativeNumber(
    inputs.durationSeconds,
    'Video duration (seconds)',
    MAX_VIDEO_DURATION_SECONDS
  );
  const vPrompt = validateNonNegativeNumber(
    inputs.promptInputTokensPerVideo,
    'Prompt input tokens per video',
    MAX_VIDEO_PROMPT_TOKENS
  );

  for (const r of [vVideos, vDur, vPrompt]) {
    if (!r.ok && r.error) errors.push(r.error);
  }

  const caps = inspectVideoModelRates(model);
  const emptyMetrics: VideoCostMetrics = {
    selectedOptionId: null,
    selectedOptionLabel: null,
    billingUnit: null,
    videosPerDay: 0,
    monthlyVideos: 0,
    requestedDurationSeconds: 0,
    billedDurationSecondsPerVideo: null,
    minDurationApplied: false,
    incrementRoundingApplied: false,
    documentedMinDurationSeconds: null,
    documentedMaxDurationSeconds: null,
    exceedsMaxDuration: false,
    totalDailyBilledSeconds: 0,
    totalMonthlyBilledSeconds: 0,
    audioState: 'unspecified',
    costPerVideoUsd: null,
    costPerBilledSecondUsd: null,
    dailyCostUsd: null,
    monthlyCostUsd: null,
    batchSupported: caps.supportsBatch,
    batchApplied: false,
    batchSavingsMonthlyUsd: null,
  };

  if (errors.length > 0) {
    return {
      status: 'invalid_input',
      category: 'video',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors,
      warnings,
      disclosures,
      lineItems: [],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  if (!isEligibleVideoModel(model) || caps.options.length === 0) {
    return {
      status: 'unavailable',
      category: 'video',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [],
      warnings: [
        model.readiness.reason ||
          'No verified per-second, per-minute, or per-video pricing schedule is available for this model.',
      ],
      disclosures,
      lineItems: [
        makeMissingLineItem({
          id: 'video-unavailable',
          label: 'Video generation pricing',
          category: 'video',
          quantity: vVideos.value * vDur.value,
          quantityUnit: 'seconds',
          note: 'Model lacks verified video generation billing rates.',
          status: model.readiness.status === 'incompatible_unit' ? 'unsupported' : 'missing',
        }),
      ],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  const selectedOpt = caps.options.find((o) => o.id === inputs.rateOptionId) ?? caps.options[0];
  const videosPerDay = vVideos.value;
  const monthlyVideos = videosPerDay * DAYS_PER_MONTH;

  // Apply ONLY documented minimum duration & billing increment rules when duration > 0
  let billedDurationSeconds = vDur.value;
  let minDurationApplied = false;
  let incrementRoundingApplied = false;

  if (vDur.value > 0 && selectedOpt.unit !== 'per_video') {
    if (selectedOpt.minDurationSeconds !== null && billedDurationSeconds < selectedOpt.minDurationSeconds) {
      billedDurationSeconds = selectedOpt.minDurationSeconds;
      minDurationApplied = true;
    }
    if (selectedOpt.billingIncrementSeconds !== null && selectedOpt.billingIncrementSeconds > 0) {
      const rounded =
        Math.ceil(billedDurationSeconds / selectedOpt.billingIncrementSeconds) *
        selectedOpt.billingIncrementSeconds;
      if (Math.abs(rounded - billedDurationSeconds) > 1e-12) {
        billedDurationSeconds = rounded;
        incrementRoundingApplied = true;
      }
    }
  }

  const exceedsMaxDuration =
    selectedOpt.maxDurationSeconds !== null && vDur.value > selectedOpt.maxDurationSeconds;
  if (exceedsMaxDuration) {
    const errMsg = `Requested duration (${vDur.value}s) exceeds documented maximum duration (${selectedOpt.maxDurationSeconds}s) for ${selectedOpt.label}.`;
    return {
      status: 'invalid_input',
      category: 'video',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [errMsg],
      warnings: [errMsg],
      disclosures,
      lineItems: [],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, [selectedOpt.rate]),
      metrics: {
        ...emptyMetrics,
        selectedOptionId: selectedOpt.id,
        selectedOptionLabel: selectedOpt.label,
        billingUnit: selectedOpt.unit,
        videosPerDay,
        monthlyVideos,
        requestedDurationSeconds: vDur.value,
        documentedMinDurationSeconds: selectedOpt.minDurationSeconds,
        documentedMaxDurationSeconds: selectedOpt.maxDurationSeconds,
        exceedsMaxDuration: true,
        audioState: selectedOpt.audioState,
      },
    };
  }
  if (minDurationApplied) {
    warnings.push(
      `Documented minimum billing charge applied: ${vDur.value}s is billed as ${billedDurationSeconds}s per video.`
    );
  }
  if (incrementRoundingApplied) {
    warnings.push(
      `Documented billing increment (${selectedOpt.billingIncrementSeconds}s) rounded duration up to ${billedDurationSeconds}s per video.`
    );
  }

  const batchApplied = Boolean(inputs.useBatch && caps.supportsBatch);
  if (inputs.useBatch && !caps.supportsBatch) {
    warnings.push(
      `${model.name} has no verified Batch API discount in the catalog; standard pricing is applied.`
    );
  }
  const rateMultiplier = batchApplied && model.batchDiscount ? 1 - model.batchDiscount : 1;

  const totalDailyBilledSeconds =
    selectedOpt.unit === 'per_video' ? videosPerDay * vDur.value : videosPerDay * billedDurationSeconds;
  const totalMonthlyBilledSeconds = totalDailyBilledSeconds * DAYS_PER_MONTH;

  const lineItems: CostLineItem[] = [];
  const usedRates: StructuredPriceRate[] = [selectedOpt.rate];

  let videoLine: CostLineItem;
  if (selectedOpt.unit === 'per_second') {
    videoLine = computeRateLineItem({
      id: 'video-output-monthly',
      label: batchApplied ? `${selectedOpt.label} (Batch, 30 days)` : `${selectedOpt.label} (30 days)`,
      expectedCategory: 'video',
      rate: selectedOpt.rate,
      quantity: totalMonthlyBilledSeconds,
      allowedUnits: ['per_second'],
      rateMultiplier,
      note: `${monthlyVideos.toLocaleString('en-US')} videos × ${billedDurationSeconds} billed sec/video`,
    });
  } else if (selectedOpt.unit === 'per_minute') {
    const monthlyMinutes = totalMonthlyBilledSeconds / 60;
    videoLine = computeRateLineItem({
      id: 'video-output-monthly',
      label: batchApplied ? `${selectedOpt.label} (Batch, 30 days)` : `${selectedOpt.label} (30 days)`,
      expectedCategory: 'video',
      rate: selectedOpt.rate,
      quantity: monthlyMinutes,
      allowedUnits: ['per_minute'],
      rateMultiplier,
      note: `${monthlyVideos.toLocaleString('en-US')} videos × ${(billedDurationSeconds / 60).toFixed(4)} billed min/video`,
    });
  } else {
    videoLine = computeRateLineItem({
      id: 'video-output-monthly',
      label: batchApplied ? `${selectedOpt.label} (Batch, 30 days)` : `${selectedOpt.label} (30 days)`,
      expectedCategory: 'video',
      rate: selectedOpt.rate,
      quantity: monthlyVideos,
      allowedUnits: ['per_video'],
      rateMultiplier,
      note: `${videosPerDay.toLocaleString('en-US')} videos/day × 30 days (flat per-video rate)`,
    });
  }
  lineItems.push(videoLine);

  let promptMonthlyCost = 0;
  if (caps.promptInputTokenRate && vPrompt.value > 0) {
    const promptLine = computeRateLineItem({
      id: 'video-prompt-tokens-monthly',
      label: 'Prompt input tokens (30 days)',
      expectedCategory: 'video',
      rate: caps.promptInputTokenRate,
      quantity: monthlyVideos * vPrompt.value,
      allowedUnits: ['per_1m_input_tokens'],
      rateMultiplier,
    });
    lineItems.push(promptLine);
    usedRates.push(caps.promptInputTokenRate);
    if (promptLine.costUsd !== null) promptMonthlyCost += promptLine.costUsd;
  }

  for (const cond of selectedOpt.rate.conditions) {
    if (cond.label) warnings.push(cond.label);
  }

  const hasUnknownLineItem = lineItems.some((l) => l.costUsd === null);
  const rawMonthly = !hasUnknownLineItem && videoLine.costUsd !== null ? videoLine.costUsd + promptMonthlyCost : null;
  const monthlyCostUsd = rawMonthly !== null && Number.isFinite(rawMonthly) ? rawMonthly : null;
  const dailyCostUsd = monthlyCostUsd !== null ? monthlyCostUsd / DAYS_PER_MONTH : null;
  const costPerVideoUsd =
    monthlyCostUsd !== null && monthlyVideos > 0
      ? monthlyCostUsd / monthlyVideos
      : monthlyCostUsd === 0
        ? 0
        : null;
  const costPerBilledSecondUsd =
    monthlyCostUsd !== null && totalMonthlyBilledSeconds > 0
      ? monthlyCostUsd / totalMonthlyBilledSeconds
      : monthlyCostUsd === 0
        ? 0
        : null;

  let batchSavingsMonthlyUsd: number | null = null;
  if (batchApplied && monthlyCostUsd !== null) {
    const stdRes = calculateVideoCost(model, { ...inputs, useBatch: false });
    if (stdRes.monthlyCostUsd !== null) {
      batchSavingsMonthlyUsd = Math.max(0, stdRes.monthlyCostUsd - monthlyCostUsd);
    }
  }

  return {
    status: monthlyCostUsd === null ? 'incomplete' : 'ok',
    category: 'video',
    modelSlug: model.slug,
    modelName: model.name,
    provider: model.provider,
    errors,
    warnings,
    disclosures,
    lineItems,
    oneTimeCostUsd: null,
    dailyCostUsd,
    monthlyCostUsd,
    hasUnknownComponents: monthlyCostUsd === null,
    evidence: buildMultimodalEvidence(model, usedRates),
    metrics: {
      selectedOptionId: selectedOpt.id,
      selectedOptionLabel: selectedOpt.label,
      billingUnit: selectedOpt.unit,
      videosPerDay,
      monthlyVideos,
      requestedDurationSeconds: vDur.value,
      billedDurationSecondsPerVideo:
        selectedOpt.unit === 'per_video' ? null : billedDurationSeconds,
      minDurationApplied,
      incrementRoundingApplied,
      documentedMinDurationSeconds: selectedOpt.minDurationSeconds,
      documentedMaxDurationSeconds: selectedOpt.maxDurationSeconds,
      exceedsMaxDuration,
      totalDailyBilledSeconds,
      totalMonthlyBilledSeconds,
      audioState: selectedOpt.audioState,
      costPerVideoUsd,
      costPerBilledSecondUsd,
      dailyCostUsd,
      monthlyCostUsd,
      batchSupported: caps.supportsBatch,
      batchApplied,
      batchSavingsMonthlyUsd,
    },
  };
}

export function compareVideoModels(
  models: readonly MultimodalToolModelData[],
  inputs: VideoCostInputs
): VideoComparisonRow[] {
  const rows: VideoComparisonRow[] = [];
  for (const model of models) {
    if (!isEligibleVideoModel(model)) continue;
    const caps = inspectVideoModelRates(model);
    const defaultOpt = caps.options[0];
    const res = calculateVideoCost(model, { ...inputs, rateOptionId: defaultOpt.id });
    const unitRateLabel =
      defaultOpt.unit === 'per_second'
        ? `$${defaultOpt.rate.amountUsd}/sec`
        : defaultOpt.unit === 'per_minute'
          ? `$${defaultOpt.rate.amountUsd}/min`
          : `$${defaultOpt.rate.amountUsd}/video`;
    rows.push({
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      defaultOptionLabel: defaultOpt.label,
      unitRateLabel,
      audioPolicy: caps.audioPolicy,
      minDurationSeconds: defaultOpt.minDurationSeconds,
      costPerVideoUsd: res.metrics.costPerVideoUsd,
      dailyCostUsd: res.dailyCostUsd,
      monthlyCostUsd: res.monthlyCostUsd,
      status: res.status,
    });
  }
  return rows.sort((a, b) => {
    const aCost = a.monthlyCostUsd ?? Number.POSITIVE_INFINITY;
    const bCost = b.monthlyCostUsd ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.name.localeCompare(b.name);
  });
}
