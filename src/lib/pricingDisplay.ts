// Shared, zero-dependency pricing presentation helpers for Stage 8F.2+ routes.
//
// Strictly presentation-only: never modifies canonical pricing math, sorting keys,
// or underlying catalog data. Safe for both Server Components and lean client islands.

import { formatTokenPrice } from './formatPrice.ts';
import type { ModelPricingUnit } from './modelTypes.ts';
import type { StructuredBillingUnit } from './structuredPricing.ts';

export type PriceChangeKind = 'decrease' | 'increase' | 'flat' | 'from-zero' | 'unavailable';

export interface PriceChangeSummary {
  kind: PriceChangeKind;
  rawPct: number | null;
  displayPct: number | null;
  clamped: boolean;
  label: string;
}

export interface HistorySourceSummary {
  sources: Array<'archive' | 'openrouter-live' | 'catalog'>;
  labels: string[];
  hasMixedSources: boolean;
}

const PRICING_UNIT_LABELS: Record<ModelPricingUnit | StructuredBillingUnit, string> = {
  per_1m_tokens: 'USD / 1M tokens',
  per_1m_input_tokens: 'USD / 1M input tokens',
  per_1m_output_tokens: 'USD / 1M output tokens',
  per_1m_cached_input_tokens: 'USD / 1M cached input tokens',
  per_1m_cache_write_tokens: 'USD / 1M cache write tokens',
  per_1m_audio_input_tokens: 'USD / 1M audio input tokens',
  per_1m_audio_output_tokens: 'USD / 1M audio output tokens',
  per_1m_image_output_tokens: 'USD / 1M image output tokens',
  per_image: 'USD / image',
  per_megapixel: 'USD / megapixel',
  per_second: 'USD / sec',
  per_minute: 'USD / min',
  per_video: 'USD / video',
  per_clip: 'USD / clip',
  per_song: 'USD / song',
  per_1m_chars: 'USD / 1M chars',
  training_per_1m_tokens: 'USD / 1M training tokens',
  training_per_hour: 'USD / training hour',
  hosting_per_hour: 'USD / hosting hour',
  inference_input_per_1m_tokens: 'USD / 1M FT input tokens',
  inference_output_per_1m_tokens: 'USD / 1M FT output tokens',
};

const PRICING_UNIT_SUFFIXES: Record<ModelPricingUnit | StructuredBillingUnit, string> = {
  per_1m_tokens: '/ 1M tokens',
  per_1m_input_tokens: '/ 1M input tokens',
  per_1m_output_tokens: '/ 1M output tokens',
  per_1m_cached_input_tokens: '/ 1M cached input tokens',
  per_1m_cache_write_tokens: '/ 1M cache write tokens',
  per_1m_audio_input_tokens: '/ 1M audio input tokens',
  per_1m_audio_output_tokens: '/ 1M audio output tokens',
  per_1m_image_output_tokens: '/ 1M image output tokens',
  per_image: '/ image',
  per_megapixel: '/ megapixel',
  per_second: '/ sec',
  per_minute: '/ min',
  per_video: '/ video',
  per_clip: '/ clip',
  per_song: '/ song',
  per_1m_chars: '/ 1M chars',
  training_per_1m_tokens: '/ 1M training tokens',
  training_per_hour: '/ training hour',
  hosting_per_hour: '/ hosting hour',
  inference_input_per_1m_tokens: '/ 1M FT input tokens',
  inference_output_per_1m_tokens: '/ 1M FT output tokens',
};

const HISTORY_SOURCE_LABELS: Record<'archive' | 'openrouter-live' | 'catalog', string> = {
  archive: 'Archive milestone',
  'openrouter-live': 'OpenRouter snapshot',
  catalog: 'Catalog snapshot',
};

/**
 * Formats a USD rate without truncating sub-cent precision or masking tiny
 * positive values as $0.00. Missing/non-finite values always return an explicit
 * unavailable label rather than $0.
 */
export function formatPricingRate(
  val: number | null | undefined,
  opts?: {
    suffix?: string;
    compactLarge?: boolean;
    zeroLabel?: string;
    missingLabel?: string;
  },
): string {
  const suffix = opts?.suffix ?? '';
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return opts?.missingLabel ?? 'Unavailable';
  }
  if (val === 0) {
    return opts?.zeroLabel ? `${opts.zeroLabel}${suffix}` : `$0.00${suffix}`;
  }
  if (val > 0 && val < 0.00005) {
    return `<$0.0001${suffix}`;
  }
  return formatTokenPrice(val, {
    suffix: opts?.suffix,
    compactLarge: opts?.compactLarge,
  });
}

export function formatPricingUnitLabel(
  unit: ModelPricingUnit | StructuredBillingUnit | string | null | undefined,
): string {
  if (!unit) return 'Unit unavailable';
  return (
    PRICING_UNIT_LABELS[unit as ModelPricingUnit | StructuredBillingUnit] ??
    unit.replace(/_/g, ' ')
  );
}

export function formatStructuredUnitSuffix(
  unit: ModelPricingUnit | StructuredBillingUnit | string | null | undefined,
): string {
  if (!unit) return '';
  return (
    PRICING_UNIT_SUFFIXES[unit as ModelPricingUnit | StructuredBillingUnit] ?? ''
  );
}

/**
 * Formats a percentage shift between two historical rate observations without
 * conflating zero-to-positive transitions with 0.0% or missing data.
 */
export function formatPriceChangePct(
  start: number | null | undefined,
  current: number | null | undefined,
  opts?: { clampMin?: number; clampMax?: number },
): PriceChangeSummary {
  if (
    start === null ||
    start === undefined ||
    !Number.isFinite(start) ||
    current === null ||
    current === undefined ||
    !Number.isFinite(current)
  ) {
    return {
      kind: 'unavailable',
      rawPct: null,
      displayPct: null,
      clamped: false,
      label: 'Unavailable',
    };
  }

  if (start === 0) {
    if (current > 0) {
      return {
        kind: 'from-zero',
        rawPct: null,
        displayPct: null,
        clamped: false,
        label: 'From $0 (N/A %)',
      };
    }
    if (current === 0) {
      return {
        kind: 'flat',
        rawPct: 0,
        displayPct: 0,
        clamped: false,
        label: '0.0%',
      };
    }
    return {
      kind: 'unavailable',
      rawPct: null,
      displayPct: null,
      clamped: false,
      label: 'Unavailable',
    };
  }

  if (start < 0) {
    return {
      kind: 'unavailable',
      rawPct: null,
      displayPct: null,
      clamped: false,
      label: 'Unavailable',
    };
  }

  const rawPct = ((current - start) / start) * 100;
  const minBound = opts?.clampMin ?? Number.NEGATIVE_INFINITY;
  const maxBound = opts?.clampMax ?? Number.POSITIVE_INFINITY;
  const clamped = rawPct < minBound || rawPct > maxBound;
  const displayPct = Math.max(minBound, Math.min(maxBound, rawPct));
  const rounded = Math.round(displayPct * 10) / 10;

  if (Math.abs(rawPct) < 0.05) {
    return {
      kind: 'flat',
      rawPct,
      displayPct: 0,
      clamped: false,
      label: '0.0%',
    };
  }

  const sign = displayPct > 0 ? '+' : '';
  const prefix = clamped && rawPct > maxBound ? '>' : clamped && rawPct < minBound ? '<' : '';
  const label = `${prefix}${sign}${rounded.toFixed(1)}%`;

  return {
    kind: rawPct < 0 ? 'decrease' : 'increase',
    rawPct,
    displayPct,
    clamped,
    label,
  };
}

export function historySourceLabel(
  source: 'archive' | 'openrouter-live' | 'catalog',
): string {
  return HISTORY_SOURCE_LABELS[source];
}

export function classifyHistorySources(
  points: ReadonlyArray<{ source: 'archive' | 'openrouter-live' | 'catalog' }>,
): HistorySourceSummary {
  const seen = new Set<'archive' | 'openrouter-live' | 'catalog'>();
  for (const pt of points) {
    if (pt && (pt.source === 'archive' || pt.source === 'openrouter-live' || pt.source === 'catalog')) {
      seen.add(pt.source);
    }
  }
  const sources = Array.from(seen);
  return {
    sources,
    labels: sources.map((s) => HISTORY_SOURCE_LABELS[s]),
    hasMixedSources: sources.length > 1,
  };
}

export function extractHostname(url: string | null | undefined): string | null {
  if (!url || !/^https?:\/\//i.test(url.trim())) return null;
  try {
    return new URL(url.trim()).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function formatVerificationDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  return trimmed || null;
}
