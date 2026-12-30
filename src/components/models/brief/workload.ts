import { formatTokenPrice } from '@/lib/formatPrice';
import { BILLING_UNIT_META, computeRateLineItem } from '@/lib/multimodalPricingEngine';
import { calculateModelCost } from '@/lib/pricingEngine';
import type { QuoteBand } from '@/lib/modelProfileServer';
import type { StructuredPriceRate } from '@/lib/structuredPricing';

export type TokenOffer = {
  label: string;
  source: string;
  checked: string | null;
  standard: QuoteBand[];
  batch?: QuoteBand[];
  context: number | null;
  outputLimit: number | null;
  maxInput?: number | null;
  validThrough?: string;
};

export type UnitOffer = {
  label: string;
  rate: StructuredPriceRate;
  source: string;
  checked: string | null;
  sizeLabel?: string;
  sizeDefault?: number;
  min?: number | null;
  max?: number | null;
  increment?: number | null;
};

export type Workload =
  | { kind: 'text'; offers: TokenOffer[] }
  | { kind: 'image' | 'video' | 'audio' | 'embedding'; offers: UnitOffer[] };

export type Estimate = { error: string } | {
  total: number | null;
  lines: Array<{ label: string; value: number | null }>;
  basis: string;
};

export const TEXT_PRESETS = [
  { label: 'Chat', input: 1000, output: 300, requests: 10000 },
  { label: 'Extraction', input: 2500, output: 150, requests: 50000 },
  { label: 'Long documents', input: 120000, output: 2000, requests: 1000 },
] as const;

export function quoteBand(offer: TokenOffer, input: number, batch: boolean) {
  const bands = batch ? offer.batch : offer.standard;
  return bands?.filter((item) => item.above === 0 || (
    item.inclusive ? input >= item.above : input > item.above
  )).at(-1);
}

export function textEstimate(
  offer: TokenOffer,
  requests: number,
  input: number,
  output: number,
  cacheShare: number,
  batch: boolean,
): Estimate {
  const band = quoteBand(offer, input, batch);
  if (!band) return { error: 'A rate for this workload is unavailable.' } as const;

  if (
    (offer.context !== null && input + output > offer.context) ||
    (offer.maxInput != null && input > offer.maxInput) ||
    (offer.outputLimit !== null && output > offer.outputLimit)
  ) return { error: 'This request exceeds a documented token limit.' } as const;

  const result = calculateModelCost({
    id: 'model-workload',
    name: offer.label,
    provider: offer.label,
    inputPer1M: band.input,
    cachedInputPer1M: band.read ?? null,
    outputPer1M: band.output,
  }, {
    inputTokensPerCall: input,
    outputTokensPerCall: output,
    callsPerDay: requests / 30,
    cacheHitPercent: cacheShare,
    batchPercent: 0,
  });

  return {
    total: result.monthlyTotalCost,
    lines: [
      { label: 'Input', value: result.monthlyInputCost },
      { label: 'Output', value: result.monthlyOutputCost },
    ],
    basis: [
      `${formatTokenPrice(band.input)} input`,
      `${formatTokenPrice(band.output)} output / 1M text tokens`,
      ...(band.above > 0 ? ['long-context tier'] : []),
    ].join(' · '),
  };
}

export function unitEstimate(offer: UnitOffer, count: number, size: number): Estimate {
  const unit = offer.rate.unit;
  if (offer.max != null && size > offer.max) {
    return { error: `The documented limit is ${offer.max} ${BILLING_UNIT_META[unit].quantityUnit} per item.` } as const;
  }
  const boundedSize = Math.max(size, offer.min ?? size);
  const billedSize = offer.increment ? Math.ceil(boundedSize / offer.increment) * offer.increment : boundedSize;
  const needsDuration = offer.rate.category === 'video' && unit === 'per_minute';
  const quantityUnit = needsDuration ? 'seconds' : BILLING_UNIT_META[unit].quantityUnit.replace(/^billed /, '');
  const result = computeRateLineItem({
    id: 'output',
    label: offer.label,
    expectedCategory: offer.rate.category,
    rate: offer.rate,
    quantity: count * (needsDuration ? billedSize / 60 : billedSize),
  });
  return {
    total: result.costUsd,
    lines: [],
    basis: [
      `${formatTokenPrice(offer.rate.amountUsd)} ${BILLING_UNIT_META[unit].rateSuffix}`,
      ...(billedSize !== size
        ? [`billed at ${billedSize} ${quantityUnit} per item`]
        : []),
    ].join(' · '),
  };
}
