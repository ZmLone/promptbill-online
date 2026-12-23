// Image Generation Cost Calculator pure calculation engine (P05-02 Batch 4 — Task 3).
//
// Strictly follows verified catalog pricing schedules:
// - Per-image resolution/quality tiers (Gemini Image, FLUX.3.1, FLUX 1.1 Pro)
// - Per-megapixel billing with documented ceil-to-whole-MP rounding (FLUX.2 Pro)
// - Image input/output token billing (GPT Image 2.6 Sunburst, Gemini Image token mode)
// - Reference/editing input image charges (per-image on Gemini 3 Pro Image, per-1M image
//   input tokens + cached rates on GPT Image 2.6 Sunburst, editing tier on FLUX.2 Pro)
// - Never invents token counts from image resolution.
//
// Pure TypeScript (no fs/React), erasable types compatible with `node --experimental-strip-types`.

import type { StructuredPriceRate } from './structuredPricing.ts';
import {
  DAYS_PER_MONTH,
  buildMultimodalEvidence,
  computeRateLineItem,
  hasDocumentedCeilMegapixelRounding,
  makeMissingLineItem,
  makeRateOptionId,
  validateBoundedNumber,
  validateNonNegativeNumber,
  validateRateCompatibility,
  type CostLineItem,
  type MultimodalCalculationResult,
  type MultimodalToolModelData,
} from './multimodalPricingEngine.ts';

export const MAX_IMAGE_REQUESTS_PER_DAY = 10_000_000;
export const MAX_IMAGES_PER_REQUEST = 100;
export const MAX_MEGAPIXELS = 100;
export const MAX_IMAGE_OUTPUT_TOKENS = 1_000_000;
export const MAX_PROMPT_TOKENS_PER_REQUEST = 1_000_000;
export const MAX_REFERENCE_IMAGES_PER_REQUEST = 50;

export interface ImageCostInputs {
  requestsPerDay: number;
  imagesPerRequest: number;
  /** Selected output tier/method rate option ID from the model's verified schedule. */
  rateOptionId: string;
  /** Megapixels per generated image (used ONLY when selected rate unit is per_megapixel). */
  megapixelsPerImage: number;
  /** Explicit image output tokens per image (used ONLY when selected rate unit is per_1m_image_output_tokens). */
  imageOutputTokensPerImage: number;
  /** Optional text prompt input tokens per request (used ONLY when model has a verified text input token rate). */
  textInputTokensPerRequest: number;
  /** Optional text output tokens per request (used ONLY when model has a verified text output token rate). */
  textOutputTokensPerRequest: number;
  /** Optional reference/editing input images per request (used ONLY when model has a per_image input rate). */
  referenceImagesPerRequest: number;
  /** Optional input image tokens per request for editing (used ONLY when model has an image-specific per_1m_input_tokens rate). */
  imageInputTokensPerRequest: number;
  /** Optional cached input token share % (0-100, used ONLY when model has verified cached input rates). */
  cachedInputPercent: number;
  /** Apply verified Batch discount when supported by selected model/tier. */
  useBatch: boolean;
}

export const DEFAULT_IMAGE_COST_INPUTS: ImageCostInputs = {
  requestsPerDay: 500,
  imagesPerRequest: 1,
  rateOptionId: '',
  megapixelsPerImage: 1,
  imageOutputTokensPerImage: 1000,
  textInputTokensPerRequest: 0,
  textOutputTokensPerRequest: 0,
  referenceImagesPerRequest: 0,
  imageInputTokensPerRequest: 0,
  cachedInputPercent: 0,
  useBatch: false,
};

export interface ImageCostPreset {
  id: string;
  label: string;
  description: string;
  inputs: Partial<ImageCostInputs>;
}

export const IMAGE_COST_PRESETS: readonly ImageCostPreset[] = [
  {
    id: 'product-catalog',
    label: 'E-Commerce Catalog',
    description: '200 req/day × 2 images, 1 MP / standard tier',
    inputs: {
      requestsPerDay: 200,
      imagesPerRequest: 2,
      megapixelsPerImage: 1,
      imageOutputTokensPerImage: 1120,
      textInputTokensPerRequest: 80,
      referenceImagesPerRequest: 0,
      imageInputTokensPerRequest: 0,
      useBatch: false,
    },
  },
  {
    id: 'creative-editing',
    label: 'Image Editing Workflow',
    description: '500 req/day × 1 image, 1 reference image / editing input',
    inputs: {
      requestsPerDay: 500,
      imagesPerRequest: 1,
      megapixelsPerImage: 1.5,
      imageOutputTokensPerImage: 1500,
      textInputTokensPerRequest: 120,
      referenceImagesPerRequest: 1,
      imageInputTokensPerRequest: 560,
      cachedInputPercent: 0,
      useBatch: false,
    },
  },
  {
    id: 'high-volume-batch',
    label: 'High-Volume Asset Batch',
    description: '5,000 req/day × 1 image, async Batch enabled where supported',
    inputs: {
      requestsPerDay: 5_000,
      imagesPerRequest: 1,
      megapixelsPerImage: 1,
      imageOutputTokensPerImage: 1120,
      textInputTokensPerRequest: 60,
      referenceImagesPerRequest: 0,
      imageInputTokensPerRequest: 0,
      useBatch: true,
    },
  },
];

export type ImageBillingMethod = 'per_image' | 'per_megapixel' | 'per_1m_image_output_tokens';

export interface ImageOutputRateOption {
  id: string;
  label: string;
  billingMethod: ImageBillingMethod;
  rate: StructuredPriceRate;
  isBatchTier: boolean;
  isPriorityTier: boolean;
  ceilMegapixels: boolean;
}

export interface ImageModelCapabilities {
  outputOptions: ImageOutputRateOption[];
  explicitBatchPerImageRate: StructuredPriceRate | null;
  explicitBatchImageTokenRate: StructuredPriceRate | null;
  textInputRate: StructuredPriceRate | null;
  cachedTextInputRate: StructuredPriceRate | null;
  imageInputTokenRate: StructuredPriceRate | null;
  cachedImageInputTokenRate: StructuredPriceRate | null;
  referenceImagePerImageRate: StructuredPriceRate | null;
  textOutputRate: StructuredPriceRate | null;
  supportsBatch: boolean;
  supportsCaching: boolean;
  supportsReferenceImageInput: boolean;
  supportsImageInputTokens: boolean;
  supportsTextInputTokens: boolean;
  supportsTextOutputTokens: boolean;
}

export interface ImageCostMetrics {
  billingMethod: ImageBillingMethod | null;
  selectedOptionId: string | null;
  selectedOptionLabel: string | null;
  requestsPerDay: number;
  monthlyRequests: number;
  imagesPerDay: number;
  monthlyImages: number;
  billedMegapixelsPerImage: number | null;
  megapixelRoundingApplied: boolean;
  outputImageCostDailyUsd: number | null;
  inputAndAuxCostDailyUsd: number | null;
  costPerImageUsd: number | null;
  costPerRequestUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  batchSupported: boolean;
  batchApplied: boolean;
  batchSavingsMonthlyUsd: number | null;
}

export type ImageCostCalculationResult = MultimodalCalculationResult<ImageCostMetrics>;

export interface ImageComparisonRow {
  slug: string;
  name: string;
  provider: string;
  defaultOptionLabel: string;
  billingMethod: ImageBillingMethod | null;
  unitRateLabel: string;
  batchSupported: boolean;
  costPerImageUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  requiresExplicitTokenInput: boolean;
  status: ImageCostCalculationResult['status'];
}

function isInputImagePerImageRate(rate: StructuredPriceRate): boolean {
  if (rate.unit !== 'per_image') return false;
  const blob = `${rate.metric} ${rate.pricingTier ?? ''}`.toLowerCase();
  return /\binput\b/.test(blob) && !/\boutput\b/.test(blob);
}

function isBatchTierRate(rate: StructuredPriceRate): boolean {
  const blob = `${rate.metric} ${rate.pricingTier ?? ''}`.toLowerCase();
  return /\bbatch\b/.test(blob);
}

function isPriorityTierRate(rate: StructuredPriceRate): boolean {
  const blob = `${rate.metric} ${rate.pricingTier ?? ''}`.toLowerCase();
  return /\bpriority\b/.test(blob);
}

function isImageSpecificInputTokenRate(rate: StructuredPriceRate): boolean {
  const blob = rate.metric.toLowerCase();
  return /\bimage\s+input\b/.test(blob) && !/\btext\b/.test(blob);
}

function isTextPromptInputTokenRate(rate: StructuredPriceRate): boolean {
  const blob = rate.metric.toLowerCase();
  return /\btext\b/.test(blob) || !isImageSpecificInputTokenRate(rate);
}

/**
 * Inspects a model's verified image schedule to expose ONLY the billing methods,
 * resolution/quality tiers, editing inputs, caching, and batch controls supported
 * by that specific model.
 */
export function inspectImageModelRates(model: MultimodalToolModelData): ImageModelCapabilities {
  const usable = model.rates.filter((r) => validateRateCompatibility(r, 'image').ok);

  const referenceImagePerImageRate = usable.find(isInputImagePerImageRate) ?? null;

  const outputRatesRaw = usable.filter(
    (r) =>
      (r.unit === 'per_image' && !isInputImagePerImageRate(r)) ||
      r.unit === 'per_megapixel' ||
      r.unit === 'per_1m_image_output_tokens'
  );

  // Order per_image and per_megapixel tiers before raw image-output-token rate so models
  // with verified resolution tiers (e.g. Gemini Image 1K/2K/4K) default to those tiers,
  // while token-only models (e.g. GPT Image 2.6 Sunburst) default to per_1m_image_output_tokens.
  const orderedOutputRates = [...outputRatesRaw].sort((a, b) => {
    const rank = (u: string) =>
      u === 'per_image' ? 0 : u === 'per_megapixel' ? 1 : 2;
    return rank(a.unit) - rank(b.unit);
  });

  const explicitBatchPerImageRate =
    orderedOutputRates.find((r) => r.unit === 'per_image' && isBatchTierRate(r)) ?? null;
  const explicitBatchImageTokenRate =
    orderedOutputRates.find((r) => r.unit === 'per_1m_image_output_tokens' && isBatchTierRate(r)) ??
    null;

  // Keep non-batch tiers in the primary selector (batch is controlled cleanly via the Batch toggle,
  // unless a model ONLY has batch tiers).
  const nonBatchOutputs = orderedOutputRates.filter((r) => !isBatchTierRate(r));
  const selectableOutputs = nonBatchOutputs.length > 0 ? nonBatchOutputs : orderedOutputRates;

  const outputOptions: ImageOutputRateOption[] = selectableOutputs.map((rate, idx) => ({
    id: makeRateOptionId(rate, idx),
    label: rate.pricingTier && !rate.metric.toLowerCase().includes(rate.pricingTier.toLowerCase())
      ? `${rate.metric} — ${rate.pricingTier}`
      : rate.metric,
    billingMethod: rate.unit as ImageBillingMethod,
    rate,
    isBatchTier: isBatchTierRate(rate),
    isPriorityTier: isPriorityTierRate(rate),
    ceilMegapixels: rate.unit === 'per_megapixel' && hasDocumentedCeilMegapixelRounding(rate),
  }));

  const inputTokenRates = usable.filter((r) => r.unit === 'per_1m_input_tokens');
  const cachedInputTokenRates = usable.filter((r) => r.unit === 'per_1m_cached_input_tokens');

  const imageInputTokenRate = inputTokenRates.find(isImageSpecificInputTokenRate) ?? null;
  const textInputRate = inputTokenRates.find(isTextPromptInputTokenRate) ?? null;

  const cachedImageInputTokenRate =
    cachedInputTokenRates.find((r) => /\bimage\b/i.test(r.metric)) ?? null;
  const cachedTextInputRate =
    cachedInputTokenRates.find((r) => /\btext\b/i.test(r.metric)) ??
    (cachedImageInputTokenRate ? null : cachedInputTokenRates[0] ?? null);

  const textOutputRate = usable.find((r) => r.unit === 'per_1m_output_tokens') ?? null;

  const hasVerifiedBatchDiscount =
    typeof model.batchDiscount === 'number' &&
    Number.isFinite(model.batchDiscount) &&
    model.batchDiscount > 0 &&
    model.batchDiscount <= 1;

  const supportsBatch =
    hasVerifiedBatchDiscount ||
    explicitBatchPerImageRate !== null ||
    explicitBatchImageTokenRate !== null;

  const supportsCaching = cachedTextInputRate !== null || cachedImageInputTokenRate !== null;

  return {
    outputOptions,
    explicitBatchPerImageRate,
    explicitBatchImageTokenRate,
    textInputRate,
    cachedTextInputRate,
    imageInputTokenRate,
    cachedImageInputTokenRate,
    referenceImagePerImageRate,
    textOutputRate,
    supportsBatch,
    supportsCaching,
    supportsReferenceImageInput: referenceImagePerImageRate !== null,
    supportsImageInputTokens: imageInputTokenRate !== null,
    supportsTextInputTokens: textInputRate !== null,
    supportsTextOutputTokens: textOutputRate !== null,
  };
}

export function isEligibleImageModel(model: MultimodalToolModelData): boolean {
  if (model.category !== 'image') return false;
  if (model.readiness.status !== 'ready') return false;
  return inspectImageModelRates(model).outputOptions.length > 0;
}

export function calculateImageCost(
  model: MultimodalToolModelData,
  inputs: ImageCostInputs
): ImageCostCalculationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disclosures: string[] = [
    'Calculations use only verified per-image, per-megapixel, or image-token rates from the selected model schedule.',
    'Token-billed image models never infer token counts from resolution — supply expected image output tokens directly when using token-based billing.',
    'Monthly projections use a standard 30-day month.',
  ];

  const vReq = validateNonNegativeNumber(inputs.requestsPerDay, 'Requests per day', MAX_IMAGE_REQUESTS_PER_DAY);
  const vImgPerReq = validateNonNegativeNumber(inputs.imagesPerRequest, 'Images per request', MAX_IMAGES_PER_REQUEST);
  const vMp = validateNonNegativeNumber(inputs.megapixelsPerImage, 'Megapixels per image', MAX_MEGAPIXELS);
  const vImgOutTok = validateNonNegativeNumber(
    inputs.imageOutputTokensPerImage,
    'Image output tokens per image',
    MAX_IMAGE_OUTPUT_TOKENS
  );
  const vTextInTok = validateNonNegativeNumber(
    inputs.textInputTokensPerRequest,
    'Text prompt input tokens per request',
    MAX_PROMPT_TOKENS_PER_REQUEST
  );
  const vTextOutTok = validateNonNegativeNumber(
    inputs.textOutputTokensPerRequest,
    'Text output tokens per request',
    MAX_PROMPT_TOKENS_PER_REQUEST
  );
  const vRefImg = validateNonNegativeNumber(
    inputs.referenceImagesPerRequest,
    'Reference input images per request',
    MAX_REFERENCE_IMAGES_PER_REQUEST
  );
  const vImgInTok = validateNonNegativeNumber(
    inputs.imageInputTokensPerRequest,
    'Input image tokens per request',
    MAX_PROMPT_TOKENS_PER_REQUEST
  );
  const vCachePct = validateBoundedNumber(inputs.cachedInputPercent, 'Cached input share (%)', 0, 100);

  for (const r of [vReq, vImgPerReq, vMp, vImgOutTok, vTextInTok, vTextOutTok, vRefImg, vImgInTok, vCachePct]) {
    if (!r.ok && r.error) errors.push(r.error);
  }

  const caps = inspectImageModelRates(model);
  const emptyMetrics: ImageCostMetrics = {
    billingMethod: null,
    selectedOptionId: null,
    selectedOptionLabel: null,
    requestsPerDay: 0,
    monthlyRequests: 0,
    imagesPerDay: 0,
    monthlyImages: 0,
    billedMegapixelsPerImage: null,
    megapixelRoundingApplied: false,
    outputImageCostDailyUsd: null,
    inputAndAuxCostDailyUsd: null,
    costPerImageUsd: null,
    costPerRequestUsd: null,
    dailyCostUsd: null,
    monthlyCostUsd: null,
    batchSupported: caps.supportsBatch,
    batchApplied: false,
    batchSavingsMonthlyUsd: null,
  };

  if (errors.length > 0) {
    return {
      status: 'invalid_input',
      category: 'image',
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

  if (!isEligibleImageModel(model) || caps.outputOptions.length === 0) {
    return {
      status: 'unavailable',
      category: 'image',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [],
      warnings: [
        model.readiness.reason ||
          'No verified per-image, per-megapixel, or image-output-token rate is available for this model.',
      ],
      disclosures,
      lineItems: [
        makeMissingLineItem({
          id: 'image-unavailable',
          label: 'Image generation pricing',
          category: 'image',
          quantity: vReq.value * vImgPerReq.value,
          quantityUnit: 'images',
          note: 'Model lacks verified image generation output pricing.',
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

  const selectedOpt =
    caps.outputOptions.find((o) => o.id === inputs.rateOptionId) ?? caps.outputOptions[0];

  const requestsPerDay = vReq.value;
  const monthlyRequests = requestsPerDay * DAYS_PER_MONTH;
  const imagesPerDay = requestsPerDay * vImgPerReq.value;
  const monthlyImages = imagesPerDay * DAYS_PER_MONTH;

  // Determine verified batch behavior for the selected output tier
  const hasBatchDiscountFraction =
    typeof model.batchDiscount === 'number' &&
    Number.isFinite(model.batchDiscount) &&
    model.batchDiscount > 0 &&
    model.batchDiscount <= 1;

  const canUseExplicitBatchPerImage =
    selectedOpt.billingMethod === 'per_image' &&
    caps.explicitBatchPerImageRate !== null &&
    selectedOpt === caps.outputOptions[0];
  const canUseExplicitBatchToken =
    selectedOpt.billingMethod === 'per_1m_image_output_tokens' &&
    caps.explicitBatchImageTokenRate !== null;

  const canApplyBatchToSelected =
    !selectedOpt.isPriorityTier &&
    (canUseExplicitBatchPerImage || canUseExplicitBatchToken || hasBatchDiscountFraction);

  const batchApplied = Boolean(inputs.useBatch && canApplyBatchToSelected);
  if (inputs.useBatch && selectedOpt.isPriorityTier) {
    warnings.push('Batch discounts do not apply to Priority tier rates; standard Priority pricing is used.');
  } else if (inputs.useBatch && !canApplyBatchToSelected) {
    warnings.push(`${model.name} has no verified Batch API discount for the selected tier; standard pricing is applied.`);
  }

  let effectiveOutputRate = selectedOpt.rate;
  let outputRateMultiplier = 1;
  if (batchApplied) {
    if (canUseExplicitBatchPerImage) {
      effectiveOutputRate = caps.explicitBatchPerImageRate!;
    } else if (canUseExplicitBatchToken) {
      effectiveOutputRate = caps.explicitBatchImageTokenRate!;
    } else if (hasBatchDiscountFraction) {
      outputRateMultiplier = 1 - model.batchDiscount!;
    }
  }

  const lineItems: CostLineItem[] = [];
  const usedRates: StructuredPriceRate[] = [effectiveOutputRate];

  // 1. Primary image output line item (monthly quantity for clean 30-day breakdown)
  let billedMegapixelsPerImage: number | null = null;
  let megapixelRoundingApplied = false;
  let outputMonthlyLine: CostLineItem;

  if (selectedOpt.billingMethod === 'per_image') {
    outputMonthlyLine = computeRateLineItem({
      id: 'image-output-monthly',
      label: batchApplied ? `${selectedOpt.label} (Batch, 30 days)` : `${selectedOpt.label} (30 days)`,
      expectedCategory: 'image',
      rate: effectiveOutputRate,
      quantity: monthlyImages,
      allowedUnits: ['per_image'],
      rateMultiplier: outputRateMultiplier,
      note: `${imagesPerDay.toLocaleString('en-US', { maximumFractionDigits: 2 })} images/day × 30 days`,
    });
  } else if (selectedOpt.billingMethod === 'per_megapixel') {
    billedMegapixelsPerImage =
      vMp.value === 0 ? 0 : selectedOpt.ceilMegapixels ? Math.ceil(vMp.value) : vMp.value;
    megapixelRoundingApplied =
      selectedOpt.ceilMegapixels && vMp.value > 0 && billedMegapixelsPerImage !== vMp.value;
    const monthlyBilledMegapixels = monthlyImages * billedMegapixelsPerImage;
    outputMonthlyLine = computeRateLineItem({
      id: 'image-output-monthly',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'image',
      rate: effectiveOutputRate,
      quantity: monthlyBilledMegapixels,
      allowedUnits: ['per_megapixel'],
      rateMultiplier: outputRateMultiplier,
      note: megapixelRoundingApplied
        ? `Requested ${vMp.value} MP/image rounded up to ${billedMegapixelsPerImage} billed MP per provider billing rule`
        : `${billedMegapixelsPerImage} MP/image × ${monthlyImages.toLocaleString('en-US', { maximumFractionDigits: 2 })} images`,
    });
  } else {
    const monthlyImageOutputTokens = monthlyImages * vImgOutTok.value;
    outputMonthlyLine = computeRateLineItem({
      id: 'image-output-monthly',
      label: batchApplied ? `${selectedOpt.label} (Batch, 30 days)` : `${selectedOpt.label} (30 days)`,
      expectedCategory: 'image',
      rate: effectiveOutputRate,
      quantity: monthlyImageOutputTokens,
      allowedUnits: ['per_1m_image_output_tokens'],
      rateMultiplier: outputRateMultiplier,
      note: `${vImgOutTok.value.toLocaleString('en-US')} explicit image output tokens/image × ${monthlyImages.toLocaleString('en-US', { maximumFractionDigits: 2 })} images`,
    });
  }
  lineItems.push(outputMonthlyLine);

  // Batch multiplier for auxiliary token/image inputs (only when model has verified batchDiscount and batchApplied)
  const auxBatchMultiplier = batchApplied && hasBatchDiscountFraction ? 1 - model.batchDiscount! : 1;
  const cacheShare = vCachePct.value / 100;

  let auxMonthlyCost = 0;

  // 2. Reference / editing input images (per_image) — e.g. Gemini 3 Pro Image
  if (caps.referenceImagePerImageRate && vRefImg.value > 0) {
    const refLine = computeRateLineItem({
      id: 'reference-images-monthly',
      label: 'Input / reference images (30 days)',
      expectedCategory: 'image',
      rate: caps.referenceImagePerImageRate,
      quantity: monthlyRequests * vRefImg.value,
      allowedUnits: ['per_image'],
      rateMultiplier: auxBatchMultiplier,
      note: `${vRefImg.value} reference image(s)/request × ${monthlyRequests.toLocaleString('en-US')} requests`,
    });
    lineItems.push(refLine);
    usedRates.push(caps.referenceImagePerImageRate);
    if (refLine.costUsd !== null) auxMonthlyCost += refLine.costUsd;
  }

  // 3. Input image tokens (editing/reference) — e.g. GPT Image 2.6 Sunburst
  if (caps.imageInputTokenRate && vImgInTok.value > 0) {
    const totalImgInTokens = monthlyRequests * vImgInTok.value;
    if (caps.cachedImageInputTokenRate && cacheShare > 0) {
      const uncachedTokens = totalImgInTokens * (1 - cacheShare);
      const cachedTokens = totalImgInTokens * cacheShare;
      const uncachedLine = computeRateLineItem({
        id: 'image-input-tokens-uncached',
        label: 'Uncached input image tokens (30 days)',
        expectedCategory: 'image',
        rate: caps.imageInputTokenRate,
        quantity: uncachedTokens,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      const cachedLine = computeRateLineItem({
        id: 'image-input-tokens-cached',
        label: 'Cached input image tokens (30 days)',
        expectedCategory: 'image',
        rate: caps.cachedImageInputTokenRate,
        quantity: cachedTokens,
        allowedUnits: ['per_1m_cached_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      lineItems.push(uncachedLine, cachedLine);
      usedRates.push(caps.imageInputTokenRate, caps.cachedImageInputTokenRate);
      if (uncachedLine.costUsd !== null) auxMonthlyCost += uncachedLine.costUsd;
      if (cachedLine.costUsd !== null) auxMonthlyCost += cachedLine.costUsd;
    } else {
      const imgInLine = computeRateLineItem({
        id: 'image-input-tokens-monthly',
        label: 'Input image tokens for editing/reference (30 days)',
        expectedCategory: 'image',
        rate: caps.imageInputTokenRate,
        quantity: totalImgInTokens,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      lineItems.push(imgInLine);
      usedRates.push(caps.imageInputTokenRate);
      if (imgInLine.costUsd !== null) auxMonthlyCost += imgInLine.costUsd;
    }
  }

  // 4. Text prompt input tokens (optional, only when model documents a text input token rate)
  if (caps.textInputRate && vTextInTok.value > 0) {
    const totalTextInTokens = monthlyRequests * vTextInTok.value;
    if (caps.cachedTextInputRate && cacheShare > 0) {
      const uncachedTokens = totalTextInTokens * (1 - cacheShare);
      const cachedTokens = totalTextInTokens * cacheShare;
      const uncachedLine = computeRateLineItem({
        id: 'text-prompt-tokens-uncached',
        label: 'Uncached text prompt input tokens (30 days)',
        expectedCategory: 'image',
        rate: caps.textInputRate,
        quantity: uncachedTokens,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      const cachedLine = computeRateLineItem({
        id: 'text-prompt-tokens-cached',
        label: 'Cached text prompt input tokens (30 days)',
        expectedCategory: 'image',
        rate: caps.cachedTextInputRate,
        quantity: cachedTokens,
        allowedUnits: ['per_1m_cached_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      lineItems.push(uncachedLine, cachedLine);
      usedRates.push(caps.textInputRate, caps.cachedTextInputRate);
      if (uncachedLine.costUsd !== null) auxMonthlyCost += uncachedLine.costUsd;
      if (cachedLine.costUsd !== null) auxMonthlyCost += cachedLine.costUsd;
    } else {
      const textInLine = computeRateLineItem({
        id: 'text-prompt-tokens-monthly',
        label: 'Text prompt input tokens (30 days)',
        expectedCategory: 'image',
        rate: caps.textInputRate,
        quantity: totalTextInTokens,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: auxBatchMultiplier,
      });
      lineItems.push(textInLine);
      usedRates.push(caps.textInputRate);
      if (textInLine.costUsd !== null) auxMonthlyCost += textInLine.costUsd;
    }
  }

  // 5. Text output tokens (optional, e.g. Gemini image models returning text captions alongside images)
  if (caps.textOutputRate && vTextOutTok.value > 0) {
    const textOutLine = computeRateLineItem({
      id: 'text-output-tokens-monthly',
      label: 'Text output tokens (30 days)',
      expectedCategory: 'image',
      rate: caps.textOutputRate,
      quantity: monthlyRequests * vTextOutTok.value,
      allowedUnits: ['per_1m_output_tokens'],
      rateMultiplier: auxBatchMultiplier,
    });
    lineItems.push(textOutLine);
    usedRates.push(caps.textOutputRate);
    if (textOutLine.costUsd !== null) auxMonthlyCost += textOutLine.costUsd;
  }

  for (const cond of effectiveOutputRate.conditions) {
    if (cond.label) warnings.push(cond.label);
  }
  if (megapixelRoundingApplied) {
    warnings.push(
      `Documented megapixel ceiling rule applied: ${vMp.value} MP rounds up to ${billedMegapixelsPerImage} billed MP per image.`
    );
  }

  const outputMonthlyCostUsd = outputMonthlyLine.costUsd;
  const hasUnknownLineItem = lineItems.some((l) => l.costUsd === null);
  const rawMonthly =
    !hasUnknownLineItem && outputMonthlyCostUsd !== null
      ? outputMonthlyCostUsd + auxMonthlyCost
      : null;
  const monthlyCostUsd = rawMonthly !== null && Number.isFinite(rawMonthly) ? rawMonthly : null;
  const dailyCostUsd = monthlyCostUsd !== null ? monthlyCostUsd / DAYS_PER_MONTH : null;
  const outputImageCostDailyUsd =
    outputMonthlyCostUsd !== null ? outputMonthlyCostUsd / DAYS_PER_MONTH : null;
  const inputAndAuxCostDailyUsd = hasUnknownLineItem ? null : auxMonthlyCost / DAYS_PER_MONTH;

  const costPerImageUsd =
    monthlyCostUsd !== null && monthlyImages > 0
      ? monthlyCostUsd / monthlyImages
      : monthlyCostUsd === 0
        ? 0
        : null;
  const costPerRequestUsd =
    monthlyCostUsd !== null && monthlyRequests > 0
      ? monthlyCostUsd / monthlyRequests
      : monthlyCostUsd === 0
        ? 0
        : null;

  // Compute batch savings compared to same inputs with useBatch = false
  let batchSavingsMonthlyUsd: number | null = null;
  if (batchApplied && monthlyCostUsd !== null) {
    const stdRes = calculateImageCost(model, { ...inputs, useBatch: false });
    if (stdRes.monthlyCostUsd !== null) {
      batchSavingsMonthlyUsd = Math.max(0, stdRes.monthlyCostUsd - monthlyCostUsd);
    }
  }

  return {
    status: monthlyCostUsd === null ? 'incomplete' : 'ok',
    category: 'image',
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
      billingMethod: selectedOpt.billingMethod,
      selectedOptionId: selectedOpt.id,
      selectedOptionLabel: selectedOpt.label,
      requestsPerDay,
      monthlyRequests,
      imagesPerDay,
      monthlyImages,
      billedMegapixelsPerImage,
      megapixelRoundingApplied,
      outputImageCostDailyUsd,
      inputAndAuxCostDailyUsd,
      costPerImageUsd,
      costPerRequestUsd,
      dailyCostUsd,
      monthlyCostUsd,
      batchSupported: caps.supportsBatch,
      batchApplied,
      batchSavingsMonthlyUsd,
    },
  };
}

export function compareImageModels(
  models: readonly MultimodalToolModelData[],
  inputs: ImageCostInputs
): ImageComparisonRow[] {
  const rows: ImageComparisonRow[] = [];
  for (const model of models) {
    if (!isEligibleImageModel(model)) continue;
    const caps = inspectImageModelRates(model);
    const defaultOpt = caps.outputOptions[0];
    const res = calculateImageCost(model, { ...inputs, rateOptionId: defaultOpt.id });
    const unitRateLabel =
      defaultOpt.billingMethod === 'per_image'
        ? `$${defaultOpt.rate.amountUsd}/img`
        : defaultOpt.billingMethod === 'per_megapixel'
          ? `$${defaultOpt.rate.amountUsd}/MP`
          : `$${defaultOpt.rate.amountUsd}/1M img out tok`;

    rows.push({
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      defaultOptionLabel: defaultOpt.label,
      billingMethod: defaultOpt.billingMethod,
      unitRateLabel,
      batchSupported: res.metrics.batchSupported,
      costPerImageUsd: res.metrics.costPerImageUsd,
      dailyCostUsd: res.dailyCostUsd,
      monthlyCostUsd: res.monthlyCostUsd,
      requiresExplicitTokenInput: defaultOpt.billingMethod === 'per_1m_image_output_tokens',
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
