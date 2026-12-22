// P02-03: Structured multi-modality and fine-tuning pricing representations
// designed to support future P05-02 calculators (embeddings, image, video,
// audio/voice, and fine-tuning) without fabricating missing rates or altering
// existing verified token pricing math.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

export const STRUCTURED_PRICING_CATEGORIES = [
  'text_tokens',
  'embeddings',
  'image',
  'video',
  'audio_voice',
  'fine_tuning',
] as const;

export type StructuredPricingCategory = (typeof STRUCTURED_PRICING_CATEGORIES)[number];

export const STRUCTURED_BILLING_UNITS = [
  'per_1m_tokens',
  'per_1m_input_tokens',
  'per_1m_output_tokens',
  'per_1m_cached_input_tokens',
  'per_1m_cache_write_tokens',
  'per_1m_audio_input_tokens',
  'per_1m_audio_output_tokens',
  'per_1m_image_output_tokens',
  'per_image',
  'per_megapixel',
  'per_second',
  'per_minute',
  'per_video',
  'per_clip',
  'per_song',
  'per_1m_chars',
  'training_per_1m_tokens',
  'training_per_hour',
  'hosting_per_hour',
  'inference_input_per_1m_tokens',
  'inference_output_per_1m_tokens',
] as const;

export type StructuredBillingUnit = (typeof STRUCTURED_BILLING_UNITS)[number];

export type PricingConditionKind =
  | 'context_threshold'
  | 'resolution'
  | 'quality_tier'
  | 'duration'
  | 'batch_window'
  | 'free_tier_quota'
  | 'fine_tune_method'
  | 'provider_note';

export interface PricingCondition {
  kind: PricingConditionKind;
  label: string;
  thresholdValue?: number | null;
  thresholdUnit?: string | null;
}

export interface StructuredPriceRate {
  category: StructuredPricingCategory;
  metric: string;
  unit: StructuredBillingUnit;
  /** Strictly null when no verified rate is recorded — never fabricated. */
  amountUsd: number | null;
  currency: string;
  providerHost: string | null;
  providerType: 'Official API' | 'Router' | 'Inference Cloud' | null;
  status: 'verified' | 'estimated' | 'unavailable';
  conditions: PricingCondition[];
}

export type CalculatorReadinessStatus = 'ready' | 'missing_rates' | 'incompatible_unit';

export interface CalculatorCategoryReadiness {
  category: StructuredPricingCategory;
  status: CalculatorReadinessStatus;
  verifiedRateCount: number;
  estimatedRateCount: number;
  reason: string;
}

export interface StructuredPricingSchedule {
  /** Legacy catalog pricingUnit preserved verbatim for backward compatibility. */
  legacyPricingUnit: string;
  /** Normalized structured rates (populated strictly from verified/recorded fields, never guessed). */
  rates: StructuredPriceRate[];
  /** Provider-specific conditions attached to the pricing schedule. */
  conditions: PricingCondition[];
  /** Per-calculator-category readiness assessment for P05-02 calculators. */
  readiness: Record<StructuredPricingCategory, CalculatorCategoryReadiness>;
}

export interface StructuredPricingInput {
  slug?: string;
  modality?: string | null;
  modalities?: ReadonlyArray<string> | null;
  pricingUnit?: string | null;
  provider?: string | null;
  evidence?: string | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  longContextThresholdTokens?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  bestFor?: string | null;
  notes?: string | null;
  /** Optional explicit structured rates supplied by future verified modality/fine-tuning entries. */
  structuredRates?: ReadonlyArray<StructuredPriceRate> | null;
  hostingEndpoints?: ReadonlyArray<{
    host?: string | null;
    providerType?: string | null;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    cachedInputPer1M?: number | null;
    cacheWritePer1M?: number | null;
    batchDiscount?: number | null;
    pricingUnit?: string | null;
    currency?: string | null;
    evidenceStatus?: string | null;
  }> | null;
}

export interface StructuredPricingValidationIssue {
  code:
    | 'invalid_rate_amount'
    | 'unsupported_billing_unit'
    | 'incompatible_category_unit'
    | 'legacy_unit_modality_mismatch';
  severity: 'error' | 'warning';
  slug?: string;
  message: string;
}

const VALID_UNIT_SET = new Set<string>(STRUCTURED_BILLING_UNITS);

const COMPATIBLE_UNITS_BY_CATEGORY: Record<
  StructuredPricingCategory,
  ReadonlySet<StructuredBillingUnit>
> = {
  text_tokens: new Set([
    'per_1m_tokens',
    'per_1m_input_tokens',
    'per_1m_output_tokens',
    'per_1m_cached_input_tokens',
    'per_1m_cache_write_tokens',
  ]),
  embeddings: new Set(['per_1m_tokens', 'per_1m_input_tokens']),
  image: new Set([
    'per_image',
    'per_megapixel',
    'per_1m_tokens',
    'per_1m_input_tokens',
    'per_1m_image_output_tokens',
  ]),
  video: new Set(['per_second', 'per_minute', 'per_video', 'per_1m_tokens']),
  audio_voice: new Set([
    'per_second',
    'per_minute',
    'per_clip',
    'per_song',
    'per_1m_chars',
    'per_1m_tokens',
    'per_1m_audio_input_tokens',
    'per_1m_audio_output_tokens',
  ]),
  fine_tuning: new Set([
    'training_per_1m_tokens',
    'training_per_hour',
    'hosting_per_hour',
    'inference_input_per_1m_tokens',
    'inference_output_per_1m_tokens',
  ]),
};

export function isStructuredBillingUnit(value: unknown): value is StructuredBillingUnit {
  return typeof value === 'string' && VALID_UNIT_SET.has(value);
}

export function isUnitCompatibleWithCategory(
  unit: StructuredBillingUnit,
  category: StructuredPricingCategory
): boolean {
  return COMPATIBLE_UNITS_BY_CATEGORY[category].has(unit);
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function mapEvidenceStatus(raw: string | null | undefined): 'verified' | 'estimated' | 'unavailable' {
  const lower = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (lower === 'verified') return 'verified';
  if (lower === 'estimated') return 'estimated';
  return 'unavailable';
}

function normalizeEndpointType(
  raw: string | null | undefined
): 'Official API' | 'Router' | 'Inference Cloud' | null {
  if (raw === 'Official API' || raw === 'Router' || raw === 'Inference Cloud') return raw;
  return null;
}

function hasZeroPlaceholderForPerMediaProse(input: StructuredPricingInput): boolean {
  const prose = `${input.bestFor ?? ''} ${input.notes ?? ''}`;
  return (
    input.inputPer1M === 0 &&
    input.outputPer1M === 0 &&
    /\b(per[- ]song|per[- ]clip|per[- ]image|per[- ]second|per[- ]minute|\$\d+(?:\.\d+)?\s*per\s*(?:clip|song|image|second|minute))\b/i.test(
      prose
    )
  );
}

function hasUnstructuredImageOutputTokenNote(input: StructuredPricingInput): boolean {
  if ((input.modality ?? '').toLowerCase() !== 'image') return false;
  const prose = `${input.bestFor ?? ''} ${input.notes ?? ''}`;
  return /\$\d+(?:\.\d+)?\/M\s+image\s+output\s+tokens/i.test(prose);
}

/**
 * Builds a structured multi-modality & fine-tuning pricing schedule (P02-03).
 *
 * Strictly preserves recorded rates and units without inventing missing media
 * or fine-tuning prices, and computes honest per-category calculator readiness.
 */
export function buildStructuredPricingSchedule(
  input: StructuredPricingInput
): StructuredPricingSchedule {
  const modality = (input.modality ?? 'text').trim().toLowerCase();
  const legacyUnit = (input.pricingUnit ?? 'per_1m_tokens').trim() || 'per_1m_tokens';
  const rates: StructuredPriceRate[] = [];
  const conditions: PricingCondition[] = [];

  const status = mapEvidenceStatus(input.evidence);
  const officialEp = (input.hostingEndpoints ?? []).find(
    (ep) => ep && ep.providerType === 'Official API'
  );
  const host = officialEp?.host?.trim() || (input.provider ? `${input.provider} API` : null);
  const hostType = officialEp ? normalizeEndpointType(officialEp.providerType) : 'Official API';

  // Preserve provider-specific conditions
  if (
    isFiniteNonNeg(input.longContextThresholdTokens) &&
    input.longContextThresholdTokens > 0 &&
    (isFiniteNonNeg(input.longContextMultiplierInput) ||
      isFiniteNonNeg(input.longContextMultiplierOutput))
  ) {
    conditions.push({
      kind: 'context_threshold',
      label: `Long-context multiplier above ${input.longContextThresholdTokens.toLocaleString('en-US')} tokens (input ×${input.longContextMultiplierInput ?? 1}, output ×${input.longContextMultiplierOutput ?? 1})`,
      thresholdValue: input.longContextThresholdTokens,
      thresholdUnit: 'tokens',
    });
  }

  if (isFiniteNonNeg(input.batchDiscount) && input.batchDiscount > 0) {
    const pct = Math.round(input.batchDiscount * 100);
    conditions.push({
      kind: 'batch_window',
      label: `Async Batch API rate (${pct}% of standard rate)`,
      thresholdValue: input.batchDiscount,
      thresholdUnit: 'multiplier',
    });
  }

  const zeroMediaPlaceholder = hasZeroPlaceholderForPerMediaProse(input);
  if (zeroMediaPlaceholder) {
    conditions.push({
      kind: 'provider_note',
      label:
        'Catalog records $0/$0 under legacy per_1m_tokens while curated notes describe per-clip or per-song media billing; structured media rate pending verification.',
    });
  }
  if (hasUnstructuredImageOutputTokenNote(input)) {
    conditions.push({
      kind: 'provider_note',
      label:
        'Image output token pricing is noted in prose separately from text input/output token rates; structured image output rate pending explicit field migration.',
    });
  }

  // 1. Preserve any explicit structured rates supplied on the record verbatim
  if (Array.isArray(input.structuredRates)) {
    for (const rate of input.structuredRates) {
      if (rate && typeof rate === 'object') {
        rates.push({
          ...rate,
          conditions: Array.isArray(rate.conditions) ? [...rate.conditions] : [],
        });
      }
    }
  }

  // 2. Map legacy verified token rates cleanly without inventing missing media/fine-tuning rates
  if (legacyUnit === 'per_1m_tokens' && !zeroMediaPlaceholder) {
    if (modality === 'embedding') {
      if (isFiniteNonNeg(input.inputPer1M)) {
        rates.push({
          category: 'embeddings',
          metric: 'embedding_input',
          unit: 'per_1m_input_tokens',
          amountUsd: input.inputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
    } else if (modality === 'text') {
      if (isFiniteNonNeg(input.inputPer1M)) {
        rates.push({
          category: 'text_tokens',
          metric: 'input',
          unit: 'per_1m_input_tokens',
          amountUsd: input.inputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
      if (isFiniteNonNeg(input.outputPer1M)) {
        rates.push({
          category: 'text_tokens',
          metric: 'output',
          unit: 'per_1m_output_tokens',
          amountUsd: input.outputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
      if (isFiniteNonNeg(input.cachedInputPer1M)) {
        rates.push({
          category: 'text_tokens',
          metric: 'cached_input',
          unit: 'per_1m_cached_input_tokens',
          amountUsd: input.cachedInputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
      if (isFiniteNonNeg(input.cacheWritePer1M)) {
        rates.push({
          category: 'text_tokens',
          metric: 'cache_write',
          unit: 'per_1m_cache_write_tokens',
          amountUsd: input.cacheWritePer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
    } else if (modality === 'image') {
      // Image models currently carry legacy per_1m_tokens text/token rates; map conservatively as text-token rates
      // without fabricating per_image or per_1m_image_output_tokens values.
      if (isFiniteNonNeg(input.inputPer1M)) {
        rates.push({
          category: 'image',
          metric: 'input_tokens',
          unit: 'per_1m_input_tokens',
          amountUsd: input.inputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: hasUnstructuredImageOutputTokenNote(input)
            ? [{ kind: 'provider_note', label: 'Separate image output token rate not yet structured.' }]
            : [],
        });
      }
      if (isFiniteNonNeg(input.outputPer1M) && !hasUnstructuredImageOutputTokenNote(input)) {
        rates.push({
          category: 'image',
          metric: 'output_tokens',
          unit: 'per_1m_tokens',
          amountUsd: input.outputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
    } else if (modality === 'audio') {
      if (isFiniteNonNeg(input.inputPer1M)) {
        rates.push({
          category: 'audio_voice',
          metric: 'audio_input_tokens',
          unit: 'per_1m_audio_input_tokens',
          amountUsd: input.inputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
      if (isFiniteNonNeg(input.outputPer1M)) {
        rates.push({
          category: 'audio_voice',
          metric: 'audio_output_tokens',
          unit: 'per_1m_audio_output_tokens',
          amountUsd: input.outputPer1M,
          currency: 'USD',
          providerHost: host,
          providerType: hostType,
          status,
          conditions: [],
        });
      }
    }
  } else if (legacyUnit === 'per_image' && isFiniteNonNeg(input.outputPer1M ?? input.inputPer1M)) {
    rates.push({
      category: 'image',
      metric: 'image_generation',
      unit: 'per_image',
      amountUsd: input.outputPer1M ?? input.inputPer1M ?? null,
      currency: 'USD',
      providerHost: host,
      providerType: hostType,
      status,
      conditions: [],
    });
  } else if (
    (legacyUnit === 'per_second' || legacyUnit === 'per_minute') &&
    isFiniteNonNeg(input.outputPer1M ?? input.inputPer1M)
  ) {
    const targetCategory: StructuredPricingCategory =
      modality === 'video' ? 'video' : 'audio_voice';
    rates.push({
      category: targetCategory,
      metric: modality === 'video' ? 'video_generation' : 'audio_duration',
      unit: legacyUnit,
      amountUsd: input.outputPer1M ?? input.inputPer1M ?? null,
      currency: 'USD',
      providerHost: host,
      providerType: hostType,
      status,
      conditions: [],
    });
  } else if (legacyUnit === 'per_1m_chars' && isFiniteNonNeg(input.inputPer1M ?? input.outputPer1M)) {
    rates.push({
      category: 'audio_voice',
      metric: 'speech_characters',
      unit: 'per_1m_chars',
      amountUsd: input.inputPer1M ?? input.outputPer1M ?? null,
      currency: 'USD',
      providerHost: host,
      providerType: hostType,
      status,
      conditions: [],
    });
  }

  // 3. Build honest per-category calculator readiness map
  const readiness = {} as Record<StructuredPricingCategory, CalculatorCategoryReadiness>;
  for (const category of STRUCTURED_PRICING_CATEGORIES) {
    const matching = rates.filter((r) => r.category === category && r.amountUsd !== null);
    const verifiedCount = matching.filter((r) => r.status === 'verified').length;
    const estimatedCount = matching.filter((r) => r.status === 'estimated').length;
    const incompatible = matching.some((r) => !isUnitCompatibleWithCategory(r.unit, category));

    if (incompatible) {
      readiness[category] = {
        category,
        status: 'incompatible_unit',
        verifiedRateCount: verifiedCount,
        estimatedRateCount: estimatedCount,
        reason: `Contains rate(s) with billing unit incompatible with ${category}.`,
      };
    } else if (category === 'audio_voice' && zeroMediaPlaceholder) {
      readiness[category] = {
        category,
        status: 'incompatible_unit',
        verifiedRateCount: 0,
        estimatedRateCount: 0,
        reason: 'Legacy per_1m_tokens $0/$0 placeholder does not represent per-clip/per-song audio pricing.',
      };
    } else if (category === 'image' && hasUnstructuredImageOutputTokenNote(input) && !rates.some((r) => r.category === 'image' && (r.unit === 'per_image' || r.unit === 'per_1m_image_output_tokens'))) {
      readiness[category] = {
        category,
        status: 'missing_rates',
        verifiedRateCount: verifiedCount,
        estimatedRateCount: estimatedCount,
        reason: 'Separate image output token rate is noted in prose but not yet stored as a verified structured rate.',
      };
    } else if (verifiedCount > 0 || estimatedCount > 0) {
      readiness[category] = {
        category,
        status: 'ready',
        verifiedRateCount: verifiedCount,
        estimatedRateCount: estimatedCount,
        reason: `${verifiedCount} verified and ${estimatedCount} estimated structured rate(s) available.`,
      };
    } else {
      readiness[category] = {
        category,
        status: 'missing_rates',
        verifiedRateCount: 0,
        estimatedRateCount: 0,
        reason: `No verified ${category} rates recorded in catalog.`,
      };
    }
  }

  return {
    legacyPricingUnit: legacyUnit,
    rates,
    conditions,
    readiness,
  };
}

/**
 * Validates a structured pricing schedule for invalid numbers, unsupported
 * billing units, incompatible category-unit pairs, and legacy unit mismatches.
 */
export function validateStructuredPricingSchedule(
  input: StructuredPricingInput,
  schedule?: StructuredPricingSchedule
): StructuredPricingValidationIssue[] {
  const issues: StructuredPricingValidationIssue[] = [];
  const slug = input.slug;
  const resolved = schedule ?? buildStructuredPricingSchedule(input);

  for (const rate of resolved.rates) {
    if (
      rate.amountUsd !== null &&
      (typeof rate.amountUsd !== 'number' || !Number.isFinite(rate.amountUsd) || rate.amountUsd < 0)
    ) {
      issues.push({
        code: 'invalid_rate_amount',
        severity: 'error',
        slug,
        message: `Invalid negative or non-finite rate (${String(rate.amountUsd)}) on ${rate.category}/${rate.metric}.`,
      });
    }
    if (!isStructuredBillingUnit(rate.unit)) {
      issues.push({
        code: 'unsupported_billing_unit',
        severity: 'error',
        slug,
        message: `Unsupported structured billing unit "${String(rate.unit)}" on ${rate.category}/${rate.metric}.`,
      });
    } else if (!isUnitCompatibleWithCategory(rate.unit, rate.category)) {
      issues.push({
        code: 'incompatible_category_unit',
        severity: 'error',
        slug,
        message: `Billing unit "${rate.unit}" is incompatible with pricing category "${rate.category}".`,
      });
    }
  }

  if (hasZeroPlaceholderForPerMediaProse(input)) {
    issues.push({
      code: 'legacy_unit_modality_mismatch',
      severity: 'warning',
      slug,
      message: `Model "${slug ?? '(unnamed)'}" uses legacy pricingUnit="${resolved.legacyPricingUnit}" with $0/$0 while notes indicate per-clip/per-song pricing.`,
    });
  }

  if (hasUnstructuredImageOutputTokenNote(input)) {
    issues.push({
      code: 'legacy_unit_modality_mismatch',
      severity: 'warning',
      slug,
      message: `Image model "${slug ?? '(unnamed)'}" lists separate image output token pricing in prose not yet represented as a structured rate.`,
    });
  }

  return issues;
}
