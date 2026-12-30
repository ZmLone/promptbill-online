import modelsJson from '../data/models.json';
import type {
  ModelBlogPost,
  ModelCapabilities,
  ModelIconKey,
  ModelModalities,
  ModelModality,
  ModelPricingUnit,
} from './modelTypes';

export type ProvenanceStatus = 'Verified' | 'Estimated' | 'Unavailable';

export interface FieldProvenance {
  status: ProvenanceStatus;
  sourceUrl: string | null;
  lastVerified: string | null;
  currency?: string | null;
  pricingUnit?: string | null;
  hardwareOrProvider?: string | null;
  conditions?: string | null;
  notes?: string | null;
}

export interface LivePriceHistoryEntry {
  date: string;
  inputPer1M: number;
  outputPer1M: number;
  note?: string;
  sourceUrl?: string | null;
  host?: string | null;
  source?: string | null;
}

export function priceObservation(entry: { host?: unknown; source?: unknown }) {
  const host = typeof entry.host === 'string' ? entry.host.trim() : '';
  const source = typeof entry.source === 'string' ? entry.source.trim() : '';
  return host && source ? { observation: { host, source } } : {};
}

export interface LiveHostingEndpoint {
  host: string;
  modelId?: string | null;
  providerType?: 'Official API' | 'Router' | 'Inference Cloud' | string;
  inputPer1M: number;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  outputPer1M: number;
  batchDiscount?: number | null;
  tokPerSec?: number | null;
  speedTokensPerSec?: number | null;
  latencyMs?: number | null;
  notes?: string | null;
  currency?: string;
  pricingUnit?: string;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  evidenceStatus?: ProvenanceStatus | string;
  contextWindow?: string | null;
  maxOutputTokens?: string | number | null;
  reasoning?: boolean | null;
  toolCall?: boolean | null;
  tool_call?: boolean | null;
  structuredOutput?: boolean | null;
  structured_output?: boolean | null;
  temperature?: boolean | null;
}

export interface LiveModelRecord {
  id: string;
  modelId?: string | null;
  canonicalModelId?: string | null;
  canonical_model_id?: string | null;
  slug?: string;
  rank?: number | null;
  name: string;
  modality?: ModelModality;
  modalities?: ModelModalities;
  pricingUnit?: ModelPricingUnit;
  logoUrl?: string | null;
  iconKey?: ModelIconKey | null;
  featured?: boolean;
  provider?: string;
  providerSlug?: string;
  family?: string | null;
  releaseDate?: string | null;
  lastVerified?: string | null;
  blogPost?: ModelBlogPost | null;
  capabilities?: ModelCapabilities | null;
  updatedAt?: string | null;
  license?: 'Open' | 'Closed' | string | null;
  openWeight?: boolean | null;
  lifecycleStatus?: string | null;
  lifecycle?: string | null;
  status?: string | null;
  modelStatus?: string | null;
  availability?: string | null;
  evidence?: ProvenanceStatus | string | null;
  score?: number | null;
  qualityScore?: number | null;
  interval?: string | null;
  elo?: number | null;
  inputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  outputPer1M?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  longContextThresholdTokens?: number | null;
  longContextThresholdInclusive?: boolean | null;
  contextWindow?: string | null;
  maxOutputTokens?: string | number | null;
  tokPerSec?: number | null;
  tokensPerSecond?: number | null;
  speedTokensPerSec?: number | null;
  isNonGenerative?: boolean | null;
  ag?: number | null;
  co?: number | null;
  re?: number | null;
  mm?: number | null;
  kn?: number | null;
  ml?: number | null;
  if?: number | null;
  ma?: number | null;
  subBenchmarks?: Record<string, number | null> | null;
  rpmLimit?: string | null;
  tpmLimit?: string | null;
  rpdLimit?: string | null;
  tpdLimit?: string | null;
  batchDiscount?: number | null;
  tier?: string | null;
  bestFor?: string | null;
  notes?: string | null;
  pricingProvenance?: FieldProvenance;
  benchmarkProvenance?: FieldProvenance;
  speedProvenance?: FieldProvenance;
  priceHistory?: LivePriceHistoryEntry[];
  hostingEndpoints?: LiveHostingEndpoint[];
  endpoints?: LiveHostingEndpoint[];
  reasoning?: boolean | null;
  supportsReasoning?: boolean | null;
  toolCall?: boolean | null;
  supportsTools?: boolean | null;
  tool_call?: boolean | null;
  structuredOutput?: boolean | null;
  structured_output?: boolean | null;
  supportsStructuredOutput?: boolean | null;
  temperature?: boolean | null;
  supportsTemperature?: boolean | null;
}

export interface PriceableModelShape {
  id?: string;
  slug?: string;
  name?: string;
  modality?: ModelModality;
  pricingUnit?: ModelPricingUnit;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  rank?: number | null;
  score?: number | null;
  elo?: number | null;
  tokPerSec?: number | null;
  isNonGenerative?: boolean;
  contextWindow?: string | null;
  evidence?: ProvenanceStatus | string | null;
  priceHistory?: Array<{
    date: string;
    inputPer1M: number;
    outputPer1M: number;
    note: string;
    sourceUrl?: string | null;
    observation?: { host: string; source: string } | null;
  }>;
  hostingEndpoints?: Array<{
    host: string;
    providerType: 'Official API' | 'Router' | 'Inference Cloud';
    inputPer1M: number | null;
    cachedInputPer1M: number | null;
    cacheWritePer1M: number | null;
    outputPer1M: number | null;
    batchDiscount: number | null;
    tokPerSec?: number | null;
    latencyMs?: number | null;
    notes?: string | null;
    currency?: string;
    pricingUnit?: string;
    sourceUrl?: string | null;
    lastVerified?: string | null;
    evidenceStatus?: 'Verified' | 'Estimated' | 'Unavailable';
  }>;
}

const LIVE_RECORDS = Array.isArray(modelsJson)
  ? (modelsJson as unknown as LiveModelRecord[])
  : [];

function normalizeSlugLike(val: string | undefined | null): string {
  return String(val || '')
    .toLowerCase()
    .replace(/^[^/]+\//, '')
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const LIVE_BY_KEY = new Map<string, LiveModelRecord>();
for (const rec of LIVE_RECORDS) {
  for (const key of [
    rec.id,
    rec.slug,
    rec.name,
    normalizeSlugLike(rec.id),
    normalizeSlugLike(rec.slug),
    normalizeSlugLike(rec.name),
  ]) {
    const k = String(key || '').toLowerCase().trim();
    if (k && !LIVE_BY_KEY.has(k)) {
      LIVE_BY_KEY.set(k, rec);
    }
  }
}

export function findLiveRecord(model: { id?: string; slug?: string; name?: string }): LiveModelRecord | undefined {
  const candidates = [
    model.id,
    model.slug,
    model.name,
    normalizeSlugLike(model.id),
    normalizeSlugLike(model.slug),
    normalizeSlugLike(model.name),
  ];
  for (const c of candidates) {
    const k = String(c || '').toLowerCase().trim();
    if (k && LIVE_BY_KEY.has(k)) {
      return LIVE_BY_KEY.get(k);
    }
  }
  return undefined;
}

function validNumberOrUndefined(val: unknown): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  return undefined;
}

function positiveSpeedOrUndefined(val: unknown): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  return null;
}

/**
 * Applies registry data while keeping Official API pricing separate from Router endpoints:
 * Official API endpoint rates (or top-level model rates) take precedence over router/cloud endpoints.
 */
export function applyLiveRegistryPricing<T extends PriceableModelShape>(model: T): T {
  const live = findLiveRecord(model);
  if (!live) return model;

  const officialEp = Array.isArray(live.hostingEndpoints)
    ? live.hostingEndpoints.find((ep) => ep && ep.providerType === 'Official API')
    : undefined;

  const resolvedIn =
    validNumberOrUndefined(officialEp?.inputPer1M) ??
    validNumberOrUndefined(live.inputPer1M) ??
    model.inputPer1M;
  const resolvedOut =
    validNumberOrUndefined(officialEp?.outputPer1M) ??
    validNumberOrUndefined(live.outputPer1M) ??
    model.outputPer1M;
  const resolvedCached =
    validNumberOrUndefined(officialEp?.cachedInputPer1M) ??
    validNumberOrUndefined(live.cachedInputPer1M) ??
    model.cachedInputPer1M ??
    null;
  const resolvedCacheWrite =
    validNumberOrUndefined(officialEp?.cacheWritePer1M) ??
    validNumberOrUndefined(live.cacheWritePer1M) ??
    model.cacheWritePer1M ??
    null;
  const resolvedBatch =
    validNumberOrUndefined(officialEp?.batchDiscount) ??
    validNumberOrUndefined(live.batchDiscount) ??
    model.batchDiscount ??
    null;

  const resolvedScore =
    validNumberOrUndefined(live.score) ??
    validNumberOrUndefined(live.qualityScore) ??
    model.score ??
    null;

  const isNonGen =
    model.isNonGenerative === true ||
    live.isNonGenerative === true ||
    /\b(d1\.3|decision|classifier|rerank|embedding|moderation|single[- ]?pass)\b/i.test(
      `${live.slug ?? ''} ${live.name ?? ''} ${live.bestFor ?? ''} ${live.notes ?? ''}`
    );

  const resolvedSpeed = isNonGen
    ? null
    : positiveSpeedOrUndefined(officialEp?.tokPerSec) ??
      positiveSpeedOrUndefined(live.tokPerSec) ??
      positiveSpeedOrUndefined(live.speedTokensPerSec) ??
      (typeof model.tokPerSec === 'number' && model.tokPerSec > 0 ? model.tokPerSec : null);

  return {
    ...model,
    inputPer1M: resolvedIn,
    outputPer1M: resolvedOut,
    cachedInputPer1M: resolvedCached,
    cacheWritePer1M: resolvedCacheWrite,
    batchDiscount: resolvedBatch,
    ...(live.rank !== undefined ? { rank: validNumberOrUndefined(live.rank) ?? null } : {}),
    score: resolvedScore,
    ...(live.modality ? { modality: live.modality } : {}),
    ...(live.modalities ? { modalities: live.modalities } : {}),
    ...(live.pricingUnit ? { pricingUnit: live.pricingUnit } : {}),
    ...(live.elo !== undefined ? { elo: validNumberOrUndefined(live.elo) ?? null } : {}),
    tokPerSec: resolvedSpeed,
    ...(live.tokensPerSecond !== undefined
      ? { tokensPerSecond: positiveSpeedOrUndefined(live.tokensPerSecond) ?? null }
      : {}),
    ...(live.contextWindow !== undefined ? { contextWindow: live.contextWindow } : {}),
    ...(live.evidence ? { evidence: live.evidence } : {}),
    ...(Array.isArray(live.priceHistory)
      ? {
          priceHistory: live.priceHistory
            .filter((h) => h && typeof h.date === 'string' && typeof h.inputPer1M === 'number' && typeof h.outputPer1M === 'number')
            .map((h) => ({
              date: h.date,
              inputPer1M: h.inputPer1M,
              outputPer1M: h.outputPer1M,
              note: h.note || 'Recorded price entry',
              ...priceObservation(h),
              sourceUrl: h.sourceUrl ?? null,
            })),
        }
      : {}),
  };
}

export function getAllLiveRegistryRecords(): LiveModelRecord[] {
  return LIVE_RECORDS;
}
