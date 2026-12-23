// Shared multimodal & fine-tuning calculation engine (P05-02 Batch 4).
//
// Core guarantees:
// - Uses the canonical catalog StructuredPricingSchedule & CanonicalCapabilityProfile
//   as the single source of truth — zero hardcoded pricing tables.
// - Strictly distinguishes genuinely free ($0 verified), missing/unknown, unsupported,
//   and unavailable rates.
// - Validates billing-unit compatibility with the target category before any math.
// - Rejects negative, NaN, infinite, non-numeric, and out-of-range inputs explicitly.
// - Preserves full IEEE-754 double precision internally; rounds only at display time.
// - Never invents undocumented unit conversions (e.g. resolution -> tokens,
//   characters -> tokens, audio duration -> tokens) or undocumented provider conditions.
//
// Pure TypeScript only (no fs/React), erasable types compatible with
// `node --experimental-strip-types`.

import {
  isStructuredBillingUnit,
  isUnitCompatibleWithCategory,
  type CalculatorCategoryReadiness,
  type PricingCondition,
  type StructuredBillingUnit,
  type StructuredPriceRate,
  type StructuredPricingCategory,
} from './structuredPricing.ts';
import type { CanonicalCapabilityProfile } from './modelCapabilities.ts';
import type { EvidenceSourceTier } from './evidenceProvenance.ts';

export const DAYS_PER_MONTH = 30;
export const MAX_SAFE_QUANTITY = 1_000_000_000_000;

export type MultimodalRateStatus =
  | 'verified'
  | 'estimated'
  | 'free'
  | 'missing'
  | 'unsupported'
  | 'unavailable';

export type MultimodalResultStatus =
  | 'ok'
  | 'incomplete'
  | 'unavailable'
  | 'invalid_input';

export interface MultimodalModelEvidence {
  lastVerified: string | null;
  pricingVerifiedDate: string | null;
  pricingSourceUrl: string | null;
  pricingSourceTier: EvidenceSourceTier;
  effectiveDates: string[];
  rateSourceUrls: string[];
}

/**
 * Slim, category-scoped projection of a canonical catalog model for P05-02
 * multimodal & fine-tuning calculators. Contains only verified structured
 * pricing for the target category, tri-state capability facts, and evidence
 * metadata — avoiding eager serialization of full catalog records.
 */
export interface MultimodalToolModelData {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  modality: string;
  status: string | null;
  lifecycleStatus: string | null;
  successorSlug: string | null;
  contextWindow: string | null;
  batchDiscount: number | null;
  bestFor: string | null;
  notes: string | null;
  lastVerified: string | null;
  pricingVerifiedDate: string | null;
  pricingSourceUrl: string | null;
  pricingSourceTier: EvidenceSourceTier;
  category: StructuredPricingCategory;
  readiness: CalculatorCategoryReadiness;
  rates: StructuredPriceRate[];
  scheduleConditions: PricingCondition[];
  modalities: CanonicalCapabilityProfile['modalities'];
  capabilities: CanonicalCapabilityProfile['capabilities'];
}

export interface CostLineItem {
  id: string;
  label: string;
  category: StructuredPricingCategory;
  metric: string;
  unit: StructuredBillingUnit | null;
  quantity: number | null;
  quantityUnit: string;
  rateAmountUsd: number | null;
  rateStatus: MultimodalRateStatus;
  /** Full internal precision USD cost, or strictly null when unknown/unavailable. */
  costUsd: number | null;
  pricingTier: string | null;
  effectiveDate: string | null;
  sourceUrl: string | null;
  providerHost: string | null;
  conditions: PricingCondition[];
  note?: string;
}

export interface MultimodalCalculationResult<TMetrics extends object = Record<string, unknown>> {
  status: MultimodalResultStatus;
  category: StructuredPricingCategory;
  modelSlug: string;
  modelName: string;
  provider: string;
  errors: string[];
  warnings: string[];
  disclosures: string[];
  lineItems: CostLineItem[];
  /** One-time cost component (e.g. initial indexing or training), full precision or null. */
  oneTimeCostUsd: number | null;
  /** Daily recurring cost component, full precision or null. */
  dailyCostUsd: number | null;
  /** 30-day monthly recurring cost component, full precision or null. */
  monthlyCostUsd: number | null;
  hasUnknownComponents: boolean;
  evidence: MultimodalModelEvidence;
  metrics: TMetrics;
}

export interface BillingUnitMeta {
  unit: StructuredBillingUnit;
  divisor: number;
  rateSuffix: string;
  quantityUnit: string;
  shortLabel: string;
}

export const BILLING_UNIT_META: Record<StructuredBillingUnit, BillingUnitMeta> = {
  per_1m_tokens: {
    unit: 'per_1m_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M tokens',
    quantityUnit: 'tokens',
    shortLabel: 'per 1M tokens',
  },
  per_1m_input_tokens: {
    unit: 'per_1m_input_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M input tokens',
    quantityUnit: 'input tokens',
    shortLabel: 'per 1M input tokens',
  },
  per_1m_output_tokens: {
    unit: 'per_1m_output_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M output tokens',
    quantityUnit: 'output tokens',
    shortLabel: 'per 1M output tokens',
  },
  per_1m_cached_input_tokens: {
    unit: 'per_1m_cached_input_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M cached input tokens',
    quantityUnit: 'cached input tokens',
    shortLabel: 'per 1M cached tokens',
  },
  per_1m_cache_write_tokens: {
    unit: 'per_1m_cache_write_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M cache write tokens',
    quantityUnit: 'cache write tokens',
    shortLabel: 'per 1M cache write tokens',
  },
  per_1m_audio_input_tokens: {
    unit: 'per_1m_audio_input_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M audio input tokens',
    quantityUnit: 'audio input tokens',
    shortLabel: 'per 1M audio in tokens',
  },
  per_1m_audio_output_tokens: {
    unit: 'per_1m_audio_output_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M audio output tokens',
    quantityUnit: 'audio output tokens',
    shortLabel: 'per 1M audio out tokens',
  },
  per_1m_image_output_tokens: {
    unit: 'per_1m_image_output_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M image output tokens',
    quantityUnit: 'image output tokens',
    shortLabel: 'per 1M image out tokens',
  },
  per_image: {
    unit: 'per_image',
    divisor: 1,
    rateSuffix: '/ image',
    quantityUnit: 'images',
    shortLabel: 'per image',
  },
  per_megapixel: {
    unit: 'per_megapixel',
    divisor: 1,
    rateSuffix: '/ megapixel',
    quantityUnit: 'billed megapixels',
    shortLabel: 'per megapixel',
  },
  per_second: {
    unit: 'per_second',
    divisor: 1,
    rateSuffix: '/ sec',
    quantityUnit: 'seconds',
    shortLabel: 'per second',
  },
  per_minute: {
    unit: 'per_minute',
    divisor: 1,
    rateSuffix: '/ min',
    quantityUnit: 'minutes',
    shortLabel: 'per minute',
  },
  per_video: {
    unit: 'per_video',
    divisor: 1,
    rateSuffix: '/ video',
    quantityUnit: 'videos',
    shortLabel: 'per video',
  },
  per_clip: {
    unit: 'per_clip',
    divisor: 1,
    rateSuffix: '/ clip',
    quantityUnit: 'clips',
    shortLabel: 'per clip',
  },
  per_song: {
    unit: 'per_song',
    divisor: 1,
    rateSuffix: '/ song',
    quantityUnit: 'songs',
    shortLabel: 'per song',
  },
  per_1m_chars: {
    unit: 'per_1m_chars',
    divisor: 1_000_000,
    rateSuffix: '/ 1M chars',
    quantityUnit: 'characters',
    shortLabel: 'per 1M chars',
  },
  training_per_1m_tokens: {
    unit: 'training_per_1m_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M training tokens',
    quantityUnit: 'billable training tokens',
    shortLabel: 'per 1M training tokens',
  },
  training_per_hour: {
    unit: 'training_per_hour',
    divisor: 1,
    rateSuffix: '/ training hour',
    quantityUnit: 'training hours',
    shortLabel: 'per training hour',
  },
  hosting_per_hour: {
    unit: 'hosting_per_hour',
    divisor: 1,
    rateSuffix: '/ hosting hour',
    quantityUnit: 'hosting hours',
    shortLabel: 'per hosting hour',
  },
  inference_input_per_1m_tokens: {
    unit: 'inference_input_per_1m_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M inference input tokens',
    quantityUnit: 'inference input tokens',
    shortLabel: 'per 1M FT input tokens',
  },
  inference_output_per_1m_tokens: {
    unit: 'inference_output_per_1m_tokens',
    divisor: 1_000_000,
    rateSuffix: '/ 1M inference output tokens',
    quantityUnit: 'inference output tokens',
    shortLabel: 'per 1M FT output tokens',
  },
};

export interface NumericValidationResult {
  ok: boolean;
  value: number;
  error?: string;
}

export function validateNonNegativeNumber(
  value: unknown,
  fieldLabel: string,
  max = MAX_SAFE_QUANTITY
): NumericValidationResult {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { ok: false, value: 0, error: `${fieldLabel} must be a finite number.` };
  }
  if (value < 0) {
    return { ok: false, value: 0, error: `${fieldLabel} cannot be negative.` };
  }
  if (value > max) {
    return {
      ok: false,
      value: 0,
      error: `${fieldLabel} exceeds maximum supported bound (${max.toLocaleString('en-US')}).`,
    };
  }
  return { ok: true, value: Object.is(value, -0) ? 0 : value };
}

export function validateBoundedNumber(
  value: unknown,
  fieldLabel: string,
  min: number,
  max: number
): NumericValidationResult {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { ok: false, value: min, error: `${fieldLabel} must be a finite number.` };
  }
  if (value < min || value > max) {
    return {
      ok: false,
      value: min,
      error: `${fieldLabel} must be between ${min.toLocaleString('en-US')} and ${max.toLocaleString('en-US')}.`,
    };
  }
  return { ok: true, value: Object.is(value, -0) ? 0 : value };
}

export function validateRateCompatibility(
  rate: StructuredPriceRate | null | undefined,
  expectedCategory: StructuredPricingCategory,
  allowedUnits?: readonly StructuredBillingUnit[]
): { ok: boolean; status: MultimodalRateStatus; reason?: string } {
  if (!rate) {
    return { ok: false, status: 'missing', reason: 'Required pricing rate is missing from catalog.' };
  }
  if (!isStructuredBillingUnit(rate.unit)) {
    return {
      ok: false,
      status: 'unsupported',
      reason: `Unsupported billing unit "${String(rate.unit)}".`,
    };
  }
  if (rate.category !== expectedCategory || !isUnitCompatibleWithCategory(rate.unit, expectedCategory)) {
    return {
      ok: false,
      status: 'unsupported',
      reason: `Billing unit "${rate.unit}" is incompatible with ${expectedCategory}.`,
    };
  }
  if (allowedUnits && !allowedUnits.includes(rate.unit)) {
    return {
      ok: false,
      status: 'unsupported',
      reason: `Billing unit "${rate.unit}" is not supported by this calculation mode.`,
    };
  }
  if (rate.status === 'unavailable') {
    return {
      ok: false,
      status: 'unavailable',
      reason: `Rate "${rate.metric}" is marked unavailable.`,
    };
  }
  if (
    rate.amountUsd === null ||
    typeof rate.amountUsd !== 'number' ||
    !Number.isFinite(rate.amountUsd) ||
    rate.amountUsd < 0
  ) {
    return {
      ok: false,
      status: 'missing',
      reason: `Rate "${rate.metric}" has no valid numeric USD amount.`,
    };
  }
  if (rate.amountUsd === 0) {
    return { ok: true, status: 'free' };
  }
  return { ok: true, status: rate.status === 'estimated' ? 'estimated' : 'verified' };
}

/**
 * Computes a single full-precision CostLineItem for a validated quantity and
 * category-compatible StructuredPriceRate.
 */
export function computeRateLineItem(params: {
  id: string;
  label: string;
  expectedCategory: StructuredPricingCategory;
  rate: StructuredPriceRate | null | undefined;
  quantity: number;
  allowedUnits?: readonly StructuredBillingUnit[];
  rateMultiplier?: number;
  note?: string;
}): CostLineItem {
  const { id, label, expectedCategory, rate, quantity, allowedUnits, rateMultiplier = 1, note } = params;
  const check = validateRateCompatibility(rate, expectedCategory, allowedUnits);

  if (!check.ok || !rate) {
    return {
      id,
      label,
      category: expectedCategory,
      metric: rate?.metric ?? label,
      unit: rate && isStructuredBillingUnit(rate.unit) ? rate.unit : null,
      quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : null,
      quantityUnit: rate && isStructuredBillingUnit(rate.unit) ? BILLING_UNIT_META[rate.unit].quantityUnit : 'units',
      rateAmountUsd: null,
      rateStatus: check.status,
      costUsd: null,
      pricingTier: rate?.pricingTier ?? null,
      effectiveDate: rate?.effectiveDate ?? null,
      sourceUrl: rate?.sourceUrl ?? null,
      providerHost: rate?.providerHost ?? null,
      conditions: rate?.conditions ? [...rate.conditions] : [],
      note: note ?? check.reason,
    };
  }

  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 0) {
    return {
      id,
      label,
      category: expectedCategory,
      metric: rate.metric,
      unit: rate.unit,
      quantity: null,
      quantityUnit: BILLING_UNIT_META[rate.unit].quantityUnit,
      rateAmountUsd: null,
      rateStatus: 'unavailable',
      costUsd: null,
      pricingTier: rate.pricingTier ?? null,
      effectiveDate: rate.effectiveDate ?? null,
      sourceUrl: rate.sourceUrl ?? null,
      providerHost: rate.providerHost ?? null,
      conditions: Array.isArray(rate.conditions) ? [...rate.conditions] : [],
      note: 'Quantity is invalid or overflows finite numeric bounds.',
    };
  }

  if (typeof rateMultiplier !== 'number' || !Number.isFinite(rateMultiplier) || rateMultiplier < 0) {
    return {
      id,
      label,
      category: expectedCategory,
      metric: rate.metric,
      unit: rate.unit,
      quantity: Object.is(quantity, -0) ? 0 : quantity,
      quantityUnit: BILLING_UNIT_META[rate.unit].quantityUnit,
      rateAmountUsd: null,
      rateStatus: 'unavailable',
      costUsd: null,
      pricingTier: rate.pricingTier ?? null,
      effectiveDate: rate.effectiveDate ?? null,
      sourceUrl: rate.sourceUrl ?? null,
      providerHost: rate.providerHost ?? null,
      conditions: Array.isArray(rate.conditions) ? [...rate.conditions] : [],
      note: 'Rate multiplier is invalid or non-finite.',
    };
  }

  const meta = BILLING_UNIT_META[rate.unit];
  const effectiveUnitRate = rate.amountUsd! * rateMultiplier;
  const rawCost = quantity === 0 ? 0 : (quantity / meta.divisor) * effectiveUnitRate;
  const normalizedCost = Object.is(rawCost, -0) ? 0 : rawCost;
  const overflowed = !Number.isFinite(effectiveUnitRate) || !Number.isFinite(normalizedCost);

  return {
    id,
    label,
    category: expectedCategory,
    metric: rate.metric,
    unit: rate.unit,
    quantity: Object.is(quantity, -0) ? 0 : quantity,
    quantityUnit: meta.quantityUnit,
    rateAmountUsd: overflowed ? null : effectiveUnitRate,
    rateStatus: overflowed ? 'unavailable' : effectiveUnitRate === 0 ? 'free' : check.status,
    costUsd: overflowed ? null : normalizedCost,
    pricingTier: rate.pricingTier ?? null,
    effectiveDate: rate.effectiveDate ?? null,
    sourceUrl: rate.sourceUrl ?? null,
    providerHost: rate.providerHost ?? null,
    conditions: Array.isArray(rate.conditions) ? [...rate.conditions] : [],
    ...(overflowed ? { note: 'Calculated cost exceeded finite numeric precision.' } : note ? { note } : {}),
  };
}

export function makeMissingLineItem(params: {
  id: string;
  label: string;
  category: StructuredPricingCategory;
  quantity: number | null;
  quantityUnit: string;
  note: string;
  status?: 'missing' | 'unsupported' | 'unavailable';
}): CostLineItem {
  return {
    id: params.id,
    label: params.label,
    category: params.category,
    metric: params.label,
    unit: null,
    quantity: params.quantity,
    quantityUnit: params.quantityUnit,
    rateAmountUsd: null,
    rateStatus: params.status ?? 'missing',
    costUsd: null,
    pricingTier: null,
    effectiveDate: null,
    sourceUrl: null,
    providerHost: null,
    conditions: [],
    note: params.note,
  };
}

/**
 * Generates a stable, deterministic, URL-safe option ID for a StructuredPriceRate.
 */
export function makeRateOptionId(rate: StructuredPriceRate, index: number): string {
  const base = [rate.pricingTier || '', rate.metric || '', rate.unit || '']
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'rate'}-${index}`;
}

export function collectConditionText(
  rate: StructuredPriceRate | null | undefined,
  scheduleConditions?: readonly PricingCondition[]
): string {
  const parts: string[] = [];
  if (rate?.metric) parts.push(rate.metric);
  if (rate?.pricingTier) parts.push(rate.pricingTier);
  for (const c of rate?.conditions ?? []) {
    if (c?.label) parts.push(c.label);
  }
  for (const c of scheduleConditions ?? []) {
    if (c?.label) parts.push(c.label);
  }
  return parts.join(' | ');
}

/**
 * Detects a documented Regional EU percentage surcharge ONLY when explicitly recorded
 * in the rate's or schedule's verified conditions (e.g. Mistral "+10% surcharge for Regional EU endpoint").
 */
export function extractDocumentedRegionalEuSurcharge(
  rate: StructuredPriceRate | null | undefined,
  scheduleConditions?: readonly PricingCondition[]
): number | null {
  const text = collectConditionText(rate, scheduleConditions);
  const match = text.match(/\+(\d+(?:\.\d+)?)%\s*(?:surcharge\s*)?for\s*regional\s*eu/i);
  if (!match) return null;
  const pct = Number(match[1]);
  return Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct / 100 : null;
}

/**
 * Detects a documented minimum billable duration in seconds ONLY when explicitly recorded
 * in rate conditions (e.g. Runway Gen-4.5 "2-second minimum per generation").
 */
export function extractDocumentedMinDurationSeconds(
  rate: StructuredPriceRate | null | undefined
): number | null {
  const text = collectConditionText(rate);
  const match = text.match(/\b(\d+(?:\.\d+)?)[- ]second\s+minimum\b/i);
  if (!match) return null;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/**
 * Detects documented ceiling rounding to whole megapixels ONLY when explicitly recorded
 * in rate conditions (e.g. FLUX.2 Pro "rounded up to the next whole megapixel").
 */
export function hasDocumentedCeilMegapixelRounding(
  rate: StructuredPriceRate | null | undefined
): boolean {
  const text = collectConditionText(rate);
  return /rounded\s+up\s+to\s+(?:the\s+)?next\s+whole\s+megapixel/i.test(text);
}

/**
 * Extracts documented audio tokens per second ONLY when explicitly recorded in rate conditions
 * (e.g. Google Gemini audio models "25 audio tokens/sec").
 */
export function extractDocumentedAudioTokensPerSecond(
  rate: StructuredPriceRate | null | undefined
): number | null {
  const text = collectConditionText(rate);
  const match = text.match(/\b(\d+(?:\.\d+)?)\s+audio\s+tokens?\s*\/\s*sec/i);
  if (!match) return null;
  const tps = Number(match[1]);
  return Number.isFinite(tps) && tps > 0 ? tps : null;
}

/**
 * Detects an explicit documented "no hourly hosting fee" note on verified fine-tuning rates.
 */
export function hasDocumentedNoHourlyHostingFee(
  rates: readonly StructuredPriceRate[]
): boolean {
  return rates.some(
    (r) =>
      r.status !== 'unavailable' &&
      (r.conditions ?? []).some((c) => /\bno\s+hourly\s+hosting\s+fee\b/i.test(c.label))
  );
}

/**
 * Parses catalog context window strings including comma-separated integers
 * (e.g. "8,191", "32,000", "2,048", "128K", "1.0M", "1048576").
 */
export function parseCatalogContextLimit(contextWindow: string | null | undefined): number | null {
  if (!contextWindow || typeof contextWindow !== 'string') return null;
  const cleaned = contextWindow.trim().replace(/,/g, '').toUpperCase();
  if (!cleaned) return null;
  if (cleaned.endsWith('M')) {
    const val = Number(cleaned.slice(0, -1));
    return Number.isFinite(val) && val > 0 ? val * 1_000_000 : null;
  }
  if (cleaned.endsWith('K')) {
    const val = Number(cleaned.slice(0, -1));
    return Number.isFinite(val) && val > 0 ? val * 1_000 : null;
  }
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Aggregates evidence metadata from a model and the specific structured rates used.
 */
export function buildMultimodalEvidence(
  model: Pick<
    MultimodalToolModelData,
    'lastVerified' | 'pricingVerifiedDate' | 'pricingSourceUrl' | 'pricingSourceTier'
  >,
  usedRates: ReadonlyArray<StructuredPriceRate | null | undefined>
): MultimodalModelEvidence {
  const effectiveDates = Array.from(
    new Set(
      usedRates
        .map((r) => r?.effectiveDate?.trim() || null)
        .filter((d): d is string => Boolean(d))
    )
  );
  const rateSourceUrls = Array.from(
    new Set(
      usedRates
        .map((r) => r?.sourceUrl?.trim() || null)
        .filter((u): u is string => Boolean(u))
    )
  );

  return {
    lastVerified: model.lastVerified ?? null,
    pricingVerifiedDate: model.pricingVerifiedDate ?? model.lastVerified ?? null,
    pricingSourceUrl: model.pricingSourceUrl ?? rateSourceUrls[0] ?? null,
    pricingSourceTier: model.pricingSourceTier ?? 'unknown',
    effectiveDates,
    rateSourceUrls,
  };
}

/**
 * Presentation-only USD formatter preserving sub-cent precision for small unit costs
 * while keeping larger totals readable. Never used for intermediate math.
 */
export function formatMultimodalUsd(
  value: number | null | undefined,
  opts?: { compact?: boolean; unknownLabel?: string }
): string {
  const unknownLabel = opts?.unknownLabel ?? 'Unknown';
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return unknownLabel;
  }
  if (value === 0) return '$0.00';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs < 0.0001) {
    return `${sign}$${abs.toFixed(6).replace(/(\.\d{4,}?)0+$/, '$1')}`;
  }
  if (abs < 0.01) {
    return `${sign}$${abs.toFixed(4).replace(/(\.\d{2,}?)0+$/, '$1')}`;
  }
  if (opts?.compact && abs >= 1000) {
    return `${sign}$${abs.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (abs >= 1) {
    return `${sign}$${abs.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  // Between $0.01 and $1.00: keep up to 4 decimals when sub-cent precision is meaningful
  const twoDec = Number(abs.toFixed(2));
  if (Math.abs(abs - twoDec) > 1e-6) {
    return `${sign}$${abs.toFixed(4).replace(/(\.\d{2,}?)0+$/, '$1')}`;
  }
  return `${sign}$${abs.toFixed(2)}`;
}

/**
 * Presentation-only formatter for a unit price with its canonical billing unit suffix.
 */
export function formatStructuredRatePrice(rate: Pick<StructuredPriceRate, 'amountUsd' | 'unit'>): string {
  if (rate.amountUsd === null || !Number.isFinite(rate.amountUsd)) {
    return 'Unavailable';
  }
  const suffix = isStructuredBillingUnit(rate.unit) ? ` ${BILLING_UNIT_META[rate.unit].rateSuffix}` : '';
  return `${formatMultimodalUsd(rate.amountUsd)}${suffix}`;
}
