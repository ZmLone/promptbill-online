// P02-05: Safe, offline, deterministic source-change detection & suspicious
// update screening foundation.
//
// Zero network calls, zero paid APIs, zero external side effects. Compares
// baseline vs. incoming catalog snapshots (e.g. models.json vs staged sync
// payloads), computes deterministic fingerprints, distinguishes provider
// price changes from catalog corrections, and flags suspicious updates for
// human review before publication.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import type { RevisionEventKind } from './evidenceProvenance.ts';
import { isValidHttpsUrl } from './evidenceProvenance.ts';
import { resolveCatalogDailyLimits } from './rateLimitCalculator.ts';

export interface SnapshotModelRecord {
  slug: string;
  name?: string | null;
  provider?: string | null;
  modality?: string | null;
  modalities?: ReadonlyArray<string> | null;
  pricingUnit?: string | null;
  lifecycleStatus?: string | null;
  successorSlug?: string | null;
  archived?: boolean | null;
  isNonGenerative?: boolean | null;
  license?: string | null;
  openWeight?: boolean | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  longContextThresholdTokens?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  contextWindow?: string | null;
  maxOutputTokens?: string | number | null;
  rpmLimit?: string | null;
  tpmLimit?: string | null;
  rpdLimit?: string | null;
  tpdLimit?: string | null;
  score?: number | null;
  lastVerified?: string | null;
  capabilities?: Record<string, unknown> | null;
  modalityStates?: Record<string, unknown> | null;
  capabilityStates?: Record<string, unknown> | null;
  structuredRates?: ReadonlyArray<{
    category?: string | null;
    metric?: string | null;
    unit?: string | null;
    amountUsd?: number | null;
    currency?: string | null;
    providerHost?: string | null;
    pricingTier?: string | null;
    effectiveDate?: string | null;
    sourceUrl?: string | null;
  }> | null;
  pricingProvenance?: {
    status?: string | null;
    sourceUrl?: string | null;
    lastVerified?: string | null;
    notes?: string | null;
  } | null;
  hostingEndpoints?: ReadonlyArray<{
    host?: string | null;
    modelId?: string | null;
    providerType?: string | null;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    cachedInputPer1M?: number | null;
    cacheWritePer1M?: number | null;
    batchDiscount?: number | null;
    pricingUnit?: string | null;
  }> | null;
}

export type SuspiciousUpdateCode =
  | 'extreme_price_increase'
  | 'extreme_price_drop'
  | 'unexpected_rate_zeroing'
  | 'negative_or_nan_rate'
  | 'pricing_unit_changed'
  | 'missing_source_url_on_price_change'
  | 'stale_verification_date_on_price_change'
  | 'ambiguous_unitless_tpd_limit';

export type ChangeSeverity = 'info' | 'warning' | 'blocking';

export interface CatalogChangeCandidate {
  slug: string;
  changeType:
    | 'added'
    | 'removed'
    | 'price_updated'
    | 'lifecycle_updated'
    | 'capability_updated'
    | 'limits_updated'
    | 'endpoint_updated'
    | 'spec_updated';
  eventKind: RevisionEventKind;
  severity: ChangeSeverity;
  requiresHumanReview: boolean;
  suspiciousCodes: SuspiciousUpdateCode[];
  summary: string;
  beforeDigest: string | null;
  afterDigest: string | null;
  details: Record<string, unknown>;
}

export interface SourceChangeDetectionOptions {
  /** Multiplier threshold above which a price hike is flagged suspicious (default 5x). */
  maxPriceIncreaseFactor?: number;
  /** Drop ratio threshold above which a price cut is flagged suspicious (default 0.90 = 90% drop). */
  maxPriceDropFraction?: number;
  /** Optional explicit note/context classifying an incoming update as a catalog correction. */
  correctionSlugs?: ReadonlySet<string>;
}

export interface SourceChangeDetectionReport {
  baselineCount: number;
  incomingCount: number;
  unchangedCount: number;
  candidates: CatalogChangeCandidate[];
  blockingCount: number;
  warningCount: number;
  requiresReviewCount: number;
}

/**
 * Deterministic 64-bit FNV-1a hex digest (runtime-agnostic: works in Node and
 * Cloudflare Workers without crypto module overhead).
 */
export function computeDeterministicDigest(payload: unknown): string {
  const text = JSON.stringify(payload) ?? '';
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function sortedRecord(obj: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    out[key] = obj[key] ?? null;
  }
  return out;
}

function normalizedEndpointsForDigest(endpoints: SnapshotModelRecord['hostingEndpoints']) {
  return (endpoints ?? [])
    .map((ep) => ({
      host: ep.host ?? null,
      modelId: ep.modelId ?? null,
      providerType: ep.providerType ?? null,
      inputPer1M: ep.inputPer1M ?? null,
      outputPer1M: ep.outputPer1M ?? null,
      cachedInputPer1M: ep.cachedInputPer1M ?? null,
      cacheWritePer1M: ep.cacheWritePer1M ?? null,
      batchDiscount: ep.batchDiscount ?? null,
      pricingUnit: ep.pricingUnit ?? null,
    }))
    .sort((a, b) =>
      `${a.host ?? ''}::${a.providerType ?? ''}::${a.modelId ?? ''}`.localeCompare(
        `${b.host ?? ''}::${b.providerType ?? ''}::${b.modelId ?? ''}`
      )
    );
}

function normalizedStructuredRatesForDigest(rates: SnapshotModelRecord['structuredRates']) {
  return (rates ?? [])
    .map((r) => ({
      category: r.category ?? null,
      metric: r.metric ?? null,
      unit: r.unit ?? null,
      amountUsd: r.amountUsd ?? null,
      currency: r.currency ?? 'USD',
      providerHost: r.providerHost ?? null,
      pricingTier: r.pricingTier ?? null,
      effectiveDate: r.effectiveDate ?? null,
      sourceUrl: r.sourceUrl ?? null,
    }))
    .sort((a, b) =>
      `${a.category ?? ''}::${a.metric ?? ''}::${a.unit ?? ''}::${a.providerHost ?? ''}::${a.pricingTier ?? ''}::${a.effectiveDate ?? ''}`.localeCompare(
        `${b.category ?? ''}::${b.metric ?? ''}::${b.unit ?? ''}::${b.providerHost ?? ''}::${b.pricingTier ?? ''}::${b.effectiveDate ?? ''}`
      )
    );
}

/**
 * Produces a canonical fingerprint over a model's tracked pricing, long-context
 * multipliers, structured rates, capabilities, modalities, license, limits,
 * lifecycle, and endpoint schedule for safe source-change detection.
 */
export function computeModelSourceFingerprint(model: SnapshotModelRecord): string {
  const canonicalProjection = {
    slug: model.slug,
    modality: model.modality ?? 'text',
    modalities: Array.isArray(model.modalities)
      ? Array.from(new Set(model.modalities.map(String))).sort()
      : null,
    pricingUnit: model.pricingUnit ?? 'per_1m_tokens',
    lifecycleStatus: model.lifecycleStatus ?? null,
    successorSlug: model.successorSlug ?? null,
    archived: model.archived === true,
    isNonGenerative: model.isNonGenerative === true,
    license: model.license ?? null,
    openWeight: model.openWeight ?? null,
    inputPer1M: model.inputPer1M ?? null,
    outputPer1M: model.outputPer1M ?? null,
    cachedInputPer1M: model.cachedInputPer1M ?? null,
    cacheWritePer1M: model.cacheWritePer1M ?? null,
    batchDiscount: model.batchDiscount ?? null,
    longContextThresholdTokens: model.longContextThresholdTokens ?? null,
    longContextMultiplierInput: model.longContextMultiplierInput ?? null,
    longContextMultiplierOutput: model.longContextMultiplierOutput ?? null,
    contextWindow: model.contextWindow ?? null,
    maxOutputTokens: model.maxOutputTokens ?? null,
    rpmLimit: model.rpmLimit ?? null,
    tpmLimit: model.tpmLimit ?? null,
    rpdLimit: model.rpdLimit ?? null,
    tpdLimit: model.tpdLimit ?? null,
    score: model.score ?? null,
    capabilities: sortedRecord(model.capabilities),
    modalityStates: sortedRecord(model.modalityStates),
    capabilityStates: sortedRecord(model.capabilityStates),
    structuredRates: normalizedStructuredRatesForDigest(model.structuredRates),
    endpoints: normalizedEndpointsForDigest(model.hostingEndpoints),
  };
  return computeDeterministicDigest(canonicalProjection);
}

function isValidNonNegRate(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function inspectRateDelta(
  before: number | null | undefined,
  after: number | null | undefined,
  maxIncreaseFactor: number,
  maxDropFraction: number,
  codes: Set<SuspiciousUpdateCode>
): void {
  if (after !== null && after !== undefined && !isValidNonNegRate(after)) {
    codes.add('negative_or_nan_rate');
    return;
  }
  if (!isValidNonNegRate(before) || !isValidNonNegRate(after)) return;
  if (before === after) return;

  if (before > 0 && after === 0) {
    codes.add('unexpected_rate_zeroing');
    return;
  }
  if (before > 0 && after / before > maxIncreaseFactor) {
    codes.add('extreme_price_increase');
  }
  if (before > 0 && (before - after) / before > maxDropFraction) {
    codes.add('extreme_price_drop');
  }
}

/**
 * Diffs a baseline catalog snapshot against an incoming candidate snapshot,
 * screening suspicious price deltas, unit shifts, capability/endpoint updates,
 * missing provenance, and ambiguous unitless tpdLimit fields before publication.
 */
export function detectCatalogSourceChanges(
  baselineModels: ReadonlyArray<SnapshotModelRecord>,
  incomingModels: ReadonlyArray<SnapshotModelRecord>,
  options: SourceChangeDetectionOptions = {}
): SourceChangeDetectionReport {
  const maxIncreaseFactor = options.maxPriceIncreaseFactor ?? 5;
  const maxDropFraction = options.maxPriceDropFraction ?? 0.9;
  const correctionSlugs = options.correctionSlugs ?? new Set<string>();

  const baselineBySlug = new Map<string, SnapshotModelRecord>();
  for (const m of baselineModels) {
    if (m.slug) baselineBySlug.set(m.slug, m);
  }
  const incomingBySlug = new Map<string, SnapshotModelRecord>();
  for (const m of incomingModels) {
    if (m.slug) incomingBySlug.set(m.slug, m);
  }

  const candidates: CatalogChangeCandidate[] = [];
  let unchangedCount = 0;

  for (const [slug, incoming] of incomingBySlug) {
    const before = baselineBySlug.get(slug);
    const afterDigest = computeModelSourceFingerprint(incoming);

    if (!before) {
      const codes = new Set<SuspiciousUpdateCode>();
      if (
        (incoming.inputPer1M != null && !isValidNonNegRate(incoming.inputPer1M)) ||
        (incoming.outputPer1M != null && !isValidNonNegRate(incoming.outputPer1M))
      ) {
        codes.add('negative_or_nan_rate');
      }
      const daily = resolveCatalogDailyLimits({
        id: slug,
        name: slug,
        provider: incoming.provider ?? '',
        inputPer1M: incoming.inputPer1M ?? null,
        outputPer1M: incoming.outputPer1M ?? null,
        cachedInputPer1M: null,
        rpdLimit: incoming.rpdLimit ?? null,
        tpdLimit: incoming.tpdLimit ?? null,
      });
      if (daily.ambiguousCatalogDailyLimitRaw) {
        codes.add('ambiguous_unitless_tpd_limit');
      }
      const suspiciousCodes = Array.from(codes);
      const severity: ChangeSeverity = codes.has('negative_or_nan_rate')
        ? 'blocking'
        : suspiciousCodes.length > 0
          ? 'warning'
          : 'info';
      candidates.push({
        slug,
        changeType: 'added',
        eventKind: 'launch_snapshot',
        severity,
        requiresHumanReview: severity !== 'info',
        suspiciousCodes,
        summary: `New model "${slug}" staged for catalog addition.`,
        beforeDigest: null,
        afterDigest,
        details: {
          inputPer1M: incoming.inputPer1M ?? null,
          outputPer1M: incoming.outputPer1M ?? null,
          pricingUnit: incoming.pricingUnit ?? 'per_1m_tokens',
        },
      });
      continue;
    }

    const beforeDigest = computeModelSourceFingerprint(before);
    if (beforeDigest === afterDigest) {
      unchangedCount += 1;
      continue;
    }

    const beforeStructured = JSON.stringify(normalizedStructuredRatesForDigest(before.structuredRates));
    const afterStructured = JSON.stringify(normalizedStructuredRatesForDigest(incoming.structuredRates));
    const priceChanged =
      before.inputPer1M !== incoming.inputPer1M ||
      before.outputPer1M !== incoming.outputPer1M ||
      before.cachedInputPer1M !== incoming.cachedInputPer1M ||
      before.cacheWritePer1M !== incoming.cacheWritePer1M ||
      before.batchDiscount !== incoming.batchDiscount ||
      before.longContextThresholdTokens !== incoming.longContextThresholdTokens ||
      before.longContextMultiplierInput !== incoming.longContextMultiplierInput ||
      before.longContextMultiplierOutput !== incoming.longContextMultiplierOutput ||
      before.pricingUnit !== incoming.pricingUnit ||
      beforeStructured !== afterStructured;
    const lifecycleChanged =
      before.lifecycleStatus !== incoming.lifecycleStatus ||
      before.successorSlug !== incoming.successorSlug ||
      Boolean(before.archived) !== Boolean(incoming.archived);
    const capabilityChanged =
      before.modality !== incoming.modality ||
      JSON.stringify(Array.isArray(before.modalities) ? [...before.modalities].sort() : null) !==
        JSON.stringify(Array.isArray(incoming.modalities) ? [...incoming.modalities].sort() : null) ||
      JSON.stringify(sortedRecord(before.capabilities)) !==
        JSON.stringify(sortedRecord(incoming.capabilities)) ||
      JSON.stringify(sortedRecord(before.modalityStates)) !==
        JSON.stringify(sortedRecord(incoming.modalityStates)) ||
      JSON.stringify(sortedRecord(before.capabilityStates)) !==
        JSON.stringify(sortedRecord(incoming.capabilityStates));
    const limitsChanged =
      before.rpmLimit !== incoming.rpmLimit ||
      before.tpmLimit !== incoming.tpmLimit ||
      before.rpdLimit !== incoming.rpdLimit ||
      before.tpdLimit !== incoming.tpdLimit;
    const endpointsChanged =
      JSON.stringify(normalizedEndpointsForDigest(before.hostingEndpoints)) !==
      JSON.stringify(normalizedEndpointsForDigest(incoming.hostingEndpoints));

    const codes = new Set<SuspiciousUpdateCode>();
    if (priceChanged) {
      inspectRateDelta(before.inputPer1M, incoming.inputPer1M, maxIncreaseFactor, maxDropFraction, codes);
      inspectRateDelta(before.outputPer1M, incoming.outputPer1M, maxIncreaseFactor, maxDropFraction, codes);
      if ((before.pricingUnit ?? 'per_1m_tokens') !== (incoming.pricingUnit ?? 'per_1m_tokens')) {
        codes.add('pricing_unit_changed');
      }
      if (!isValidHttpsUrl(incoming.pricingProvenance?.sourceUrl)) {
        codes.add('missing_source_url_on_price_change');
      }
      const prevVer = before.pricingProvenance?.lastVerified ?? before.lastVerified ?? null;
      const nextVer = incoming.pricingProvenance?.lastVerified ?? incoming.lastVerified ?? null;
      if (prevVer && nextVer && prevVer === nextVer) {
        codes.add('stale_verification_date_on_price_change');
      }
    }

    if (limitsChanged) {
      const daily = resolveCatalogDailyLimits({
        id: slug,
        name: slug,
        provider: incoming.provider ?? '',
        inputPer1M: incoming.inputPer1M ?? null,
        outputPer1M: incoming.outputPer1M ?? null,
        cachedInputPer1M: null,
        rpdLimit: incoming.rpdLimit ?? null,
        tpdLimit: incoming.tpdLimit ?? null,
      });
      if (daily.ambiguousCatalogDailyLimitRaw) {
        codes.add('ambiguous_unitless_tpd_limit');
      }
    }

    const isCorrection =
      correctionSlugs.has(slug) ||
      /\b(correct(?:ed|ion)|typo|fix(?:ed)?)\b/i.test(incoming.pricingProvenance?.notes ?? '');

    const changeType: CatalogChangeCandidate['changeType'] = priceChanged
      ? 'price_updated'
      : lifecycleChanged
        ? 'lifecycle_updated'
        : capabilityChanged
          ? 'capability_updated'
          : limitsChanged
            ? 'limits_updated'
            : endpointsChanged
              ? 'endpoint_updated'
              : 'spec_updated';

    const eventKind: RevisionEventKind = isCorrection
      ? 'catalog_correction'
      : priceChanged
        ? 'provider_price_change'
        : lifecycleChanged
          ? 'lifecycle_change'
          : 'spec_revision';

    const suspiciousCodes = Array.from(codes);
    const hasBlocking =
      codes.has('negative_or_nan_rate') ||
      codes.has('unexpected_rate_zeroing') ||
      codes.has('pricing_unit_changed') ||
      codes.has('extreme_price_increase') ||
      codes.has('extreme_price_drop');
    const severity: ChangeSeverity = hasBlocking
      ? 'blocking'
      : suspiciousCodes.length > 0
        ? 'warning'
        : 'info';

    candidates.push({
      slug,
      changeType,
      eventKind,
      severity,
      requiresHumanReview: severity !== 'info',
      suspiciousCodes,
      summary: priceChanged
        ? `${isCorrection ? 'Catalog price correction' : 'Price change'} on "${slug}": input ${before.inputPer1M ?? 'n/a'} -> ${incoming.inputPer1M ?? 'n/a'}, output ${before.outputPer1M ?? 'n/a'} -> ${incoming.outputPer1M ?? 'n/a'}.`
        : lifecycleChanged
          ? `Lifecycle change on "${slug}": ${before.lifecycleStatus ?? 'unknown'} -> ${incoming.lifecycleStatus ?? 'unknown'}.`
          : capabilityChanged
            ? `Modality or capability profile updated on "${slug}".`
            : limitsChanged
              ? `Rate limits updated on "${slug}".`
              : endpointsChanged
                ? `Hosting endpoint schedule updated on "${slug}".`
                : `Specification or license metadata updated on "${slug}".`,
      beforeDigest,
      afterDigest,
      details: {
        beforeInputPer1M: before.inputPer1M ?? null,
        afterInputPer1M: incoming.inputPer1M ?? null,
        beforeOutputPer1M: before.outputPer1M ?? null,
        afterOutputPer1M: incoming.outputPer1M ?? null,
        beforeUnit: before.pricingUnit ?? 'per_1m_tokens',
        afterUnit: incoming.pricingUnit ?? 'per_1m_tokens',
      },
    });
  }

  for (const [slug, before] of baselineBySlug) {
    if (incomingBySlug.has(slug)) continue;
    candidates.push({
      slug,
      changeType: 'removed',
      eventKind: 'lifecycle_change',
      severity: 'blocking',
      requiresHumanReview: true,
      suspiciousCodes: [],
      summary: `Model "${slug}" is missing from incoming snapshot; preserve route or mark retired instead of deleting.`,
      beforeDigest: computeModelSourceFingerprint(before),
      afterDigest: null,
      details: {},
    });
  }

  candidates.sort((a, b) => a.slug.localeCompare(b.slug));

  return {
    baselineCount: baselineBySlug.size,
    incomingCount: incomingBySlug.size,
    unchangedCount,
    candidates,
    blockingCount: candidates.filter((c) => c.severity === 'blocking').length,
    warningCount: candidates.filter((c) => c.severity === 'warning').length,
    requiresReviewCount: candidates.filter((c) => c.requiresHumanReview).length,
  };
}
