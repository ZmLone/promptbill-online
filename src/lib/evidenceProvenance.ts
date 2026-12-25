// P02-05: Structured evidence, provenance, revision classification, and
// catalog integrity validation.
//
// Core guarantees:
// - Structured sourceUrl, sourceKind, effectiveDate, verificationDate,
//   verificationStatus, confidence, and historical revisions per field.
// - Never fabricates effective dates, source URLs, or high confidence without
//   verifiable source evidence.
// - Explicitly distinguishes real provider price changes from catalog corrections.
// - Preserves ambiguity on unitless `tpdLimit` entries and confirms exclusion
//   from incompatible RPD/TPD calculations via rateLimitCalculator.ts.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

import { classifyCanonicalLicense } from './modelLicense.ts';
import { resolveCatalogDailyLimits } from './rateLimitCalculator.ts';

export const EVIDENCE_FIELD_KEYS = [
  'pricing',
  'benchmarks',
  'speed',
  'capabilities',
  'rateLimits',
  'lifecycle',
  'license',
] as const;

export type EvidenceFieldKey = (typeof EVIDENCE_FIELD_KEYS)[number];

export type EvidenceSourceKind =
  | 'official_docs'
  | 'official_api'
  | 'router_feed'
  | 'benchmark_suite'
  | 'catalog_commit'
  | 'manual_import'
  | 'unknown';

export type EvidenceVerificationStatus =
  | 'verified'
  | 'estimated'
  | 'unverified'
  | 'contradicted'
  | 'unavailable';

export type EvidenceConfidence = 'high' | 'medium' | 'low' | 'unknown';

export type RevisionEventKind =
  | 'provider_price_change'
  | 'catalog_correction'
  | 'launch_snapshot'
  | 'verification_audit'
  | 'lifecycle_change'
  | 'spec_revision';

export interface CanonicalFieldRevision {
  /** Calendar date (YYYY-MM-DD) the revision or observation was recorded. */
  date: string;
  /** Provider effective date (YYYY-MM-DD) when explicitly known; null otherwise (never fabricated). */
  effectiveDate: string | null;
  eventKind: RevisionEventKind;
  summary: string;
  sourceUrl: string | null;
  commitRevision: string | null;
  host: string | null;
}

export type EvidenceSourceTier = 'primary' | 'secondary' | 'unknown';

export interface FieldProvenanceInput {
  status?: string | null;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  effectiveDate?: string | null;
  notes?: string | null;
}

export interface CanonicalFieldEvidence {
  field: EvidenceFieldKey;
  sourceUrl: string | null;
  sourceKind: EvidenceSourceKind;
  /** Distinguishes authoritative primary provider sources from secondary router/benchmark/import evidence. */
  sourceTier: EvidenceSourceTier;
  /** Provider effective date (YYYY-MM-DD), strictly null when not explicitly documented. */
  effectiveDate: string | null;
  /** ISO date or timestamp when PromptBill verified the field, or null. */
  verificationDate: string | null;
  verificationStatus: EvidenceVerificationStatus;
  confidence: EvidenceConfidence;
  notes: string | null;
  revisions: CanonicalFieldRevision[];
}

export interface CanonicalEvidenceProfile {
  overallStatus: EvidenceVerificationStatus;
  overallConfidence: EvidenceConfidence;
  fields: Record<EvidenceFieldKey, CanonicalFieldEvidence>;
  /** Non-null when catalog carries a unitless `tpdLimit` whose RPD vs TPD unit is unverified. */
  ambiguousDailyLimitRaw: string | null;
}

export interface EvidenceNormalizationInput {
  slug: string;
  evidence?: string | null;
  lastVerified?: string | null;
  releaseDate?: string | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  pricingUnit?: string | null;
  structuredRates?: ReadonlyArray<{
    amountUsd?: number | null;
    status?: string | null;
    effectiveDate?: string | null;
    sourceUrl?: string | null;
  }> | null;
  score?: number | null;
  tokPerSec?: number | null;
  isNonGenerative?: boolean | null;
  rpmLimit?: string | null;
  tpmLimit?: string | null;
  rpdLimit?: string | null;
  tpdLimit?: string | null;
  license?: string | null;
  licenseLabel?: string | null;
  openWeight?: boolean | null;
  lifecycleStatus?: string | null;
  archived?: boolean | null;
  pricingProvenance?: FieldProvenanceInput | null;
  benchmarkProvenance?: FieldProvenanceInput | null;
  speedProvenance?: FieldProvenanceInput | null;
  capabilityProvenance?: FieldProvenanceInput | null;
  rateLimitProvenance?: FieldProvenanceInput | null;
  lifecycleProvenance?: FieldProvenanceInput | null;
  licenseProvenance?: FieldProvenanceInput | null;
  priceHistory?: ReadonlyArray<{
    date?: string | null;
    effectiveDate?: string | null;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    note?: string | null;
    eventKind?: RevisionEventKind | string | null;
    sourceUrl?: string | null;
    host?: string | null;
    source?: string | null;
    observation?: { host?: string | null; source?: string | null } | null;
  }> | null;
  hostingEndpoints?: ReadonlyArray<{
    host?: string | null;
    providerType?: string | null;
    inputPer1M?: number | null;
    outputPer1M?: number | null;
    pricingUnit?: string | null;
    sourceUrl?: string | null;
    lastVerified?: string | null;
    evidenceStatus?: string | null;
  }> | null;
}

export type EvidenceValidationCode =
  | 'invalid_source_url'
  | 'invalid_date_format'
  | 'effective_after_verification'
  | 'missing_verified_source_url'
  | 'contradictory_pricing_evidence'
  | 'contradictory_license_evidence'
  | 'contradictory_lifecycle_evidence'
  | 'incompatible_endpoint_unit'
  | 'ambiguous_unitless_tpd_limit';

export interface EvidenceValidationIssue {
  code: EvidenceValidationCode;
  severity: 'error' | 'warning';
  slug: string;
  field?: EvidenceFieldKey;
  message: string;
}

const ROUTER_FEED_HOSTS = new Set([
  'openrouter.ai',
  'models.dev',
  'models.litellm.ai',
  'api.together.xyz',
]);

const BENCHMARK_HOSTS = new Set([
  'lmarena.ai',
  'artificialanalysis.ai',
  'livebench.ai',
  'swe-bench.com',
  'huggingface.co',
]);

const CORRECTION_NOTE_PATTERN =
  /\b(correct(?:ed|ion)|typo|fix(?:ed)?|backfill|catalog\s+(?:score|output|limit|entry)\s+revised|erratum|data\s+fix|reconcil(?:ed|iation))\b/i;

function nonEmpty(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isValidHttpsUrl(raw: string | null | undefined): boolean {
  const value = nonEmpty(raw);
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidIsoDateOrTimestamp(raw: string | null | undefined): boolean {
  const value = nonEmpty(raw);
  if (!value) return false;
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return false;
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function classifySourceKind(
  sourceUrl: string | null | undefined,
  notes: string | null | undefined
): EvidenceSourceKind {
  const url = nonEmpty(sourceUrl);
  const noteText = nonEmpty(notes) ?? '';
  if (url && isValidHttpsUrl(url)) {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'github.com' && /\/commit\/[0-9a-f]{7,40}\b/i.test(parsed.pathname)) {
      return 'catalog_commit';
    }
    if (ROUTER_FEED_HOSTS.has(host)) return 'router_feed';
    if (BENCHMARK_HOSTS.has(host)) return 'benchmark_suite';
    if (/\/api\/v\d+\/|api\./i.test(url)) return 'official_api';
    return 'official_docs';
  }
  if (/admin bulk importer|added manually|promptbill admin/i.test(noteText)) {
    return 'manual_import';
  }
  return 'unknown';
}

export function classifySourceTier(sourceKind: EvidenceSourceKind): EvidenceSourceTier {
  if (sourceKind === 'official_docs' || sourceKind === 'official_api') return 'primary';
  if (
    sourceKind === 'router_feed' ||
    sourceKind === 'benchmark_suite' ||
    sourceKind === 'catalog_commit' ||
    sourceKind === 'manual_import'
  ) {
    return 'secondary';
  }
  return 'unknown';
}

function mapVerificationStatus(raw: string | null | undefined): EvidenceVerificationStatus {
  const lower = nonEmpty(raw)?.toLowerCase() ?? '';
  if (lower === 'verified') return 'verified';
  if (lower === 'estimated') return 'estimated';
  if (lower === 'contradicted') return 'contradicted';
  if (lower === 'unverified') return 'unverified';
  return 'unavailable';
}

export function computeEvidenceConfidence(
  status: EvidenceVerificationStatus,
  sourceKind: EvidenceSourceKind,
  hasValidSourceUrl: boolean,
  hasValidVerificationDate: boolean
): EvidenceConfidence {
  if (status === 'unavailable' || status === 'contradicted') return 'unknown';
  // Missing citation URL can NEVER imply high or medium authoritative confidence.
  if (!hasValidSourceUrl) return 'low';
  if (status === 'verified') {
    if (
      hasValidVerificationDate &&
      sourceKind !== 'manual_import' &&
      sourceKind !== 'unknown'
    ) {
      return 'high';
    }
    return 'medium';
  }
  if (status === 'estimated') {
    return hasValidVerificationDate ? 'medium' : 'low';
  }
  return 'low';
}

/**
 * Classifies a historical price observation or revision entry to distinguish
 * real provider price changes from catalog corrections or launch snapshots.
 */
export function classifyPriceRevisionKind(entry: {
  explicitEventKind?: string | null;
  note?: string | null;
  hasPriorSameHostObservation: boolean;
  ratesChangedFromPriorSameHost: boolean;
  priorHostDiffers?: boolean;
}): RevisionEventKind {
  const explicit = nonEmpty(entry.explicitEventKind);
  if (
    explicit === 'provider_price_change' ||
    explicit === 'catalog_correction' ||
    explicit === 'launch_snapshot' ||
    explicit === 'verification_audit' ||
    explicit === 'lifecycle_change' ||
    explicit === 'spec_revision'
  ) {
    return explicit;
  }

  const note = nonEmpty(entry.note) ?? '';
  if (CORRECTION_NOTE_PATTERN.test(note)) {
    return 'catalog_correction';
  }
  if (entry.priorHostDiffers) {
    return 'verification_audit';
  }
  if (!entry.hasPriorSameHostObservation) {
    return 'launch_snapshot';
  }
  if (entry.ratesChangedFromPriorSameHost) {
    return 'provider_price_change';
  }
  return 'verification_audit';
}

function buildPriceRevisions(
  history: EvidenceNormalizationInput['priceHistory']
): CanonicalFieldRevision[] {
  if (!Array.isArray(history) || history.length === 0) return [];
  const sorted = [...history]
    .filter((h) => Boolean(h && nonEmpty(h.date)))
    .sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));

  const lastByHost = new Map<string, { input: number | null; output: number | null }>();
  const revisions: CanonicalFieldRevision[] = [];

  for (const point of sorted) {
    const date = String(point.date).slice(0, 10);
    if (!isValidIsoDateOrTimestamp(date)) continue;
    const host = nonEmpty(point.observation?.host) ?? nonEmpty(point.host);
    const source = nonEmpty(point.observation?.source) ?? nonEmpty(point.source);
    const hostKey = `${(host ?? '').toLowerCase()}::${(source ?? '').toLowerCase()}`;
    const prior = host ? lastByHost.get(hostKey) : undefined;
    const priorHostDiffers = Boolean(!prior && host && lastByHost.size > 0);
    const currIn = typeof point.inputPer1M === 'number' && Number.isFinite(point.inputPer1M) ? point.inputPer1M : null;
    const currOut = typeof point.outputPer1M === 'number' && Number.isFinite(point.outputPer1M) ? point.outputPer1M : null;

    const ratesChanged =
      Boolean(prior) && (prior!.input !== currIn || prior!.output !== currOut);
    const eventKind = classifyPriceRevisionKind({
      explicitEventKind: nonEmpty(point.eventKind),
      note: nonEmpty(point.note),
      hasPriorSameHostObservation: Boolean(prior),
      ratesChangedFromPriorSameHost: ratesChanged,
      priorHostDiffers,
    });

    if (host) {
      lastByHost.set(hostKey, { input: currIn, output: currOut });
    }

    revisions.push({
      date,
      effectiveDate: isValidIsoDateOrTimestamp(point.effectiveDate)
        ? String(point.effectiveDate).slice(0, 10)
        : null,
      eventKind,
      summary:
        nonEmpty(point.note) ??
        (eventKind === 'provider_price_change'
          ? `Observed rate change on ${host ?? 'provider'} (${currIn ?? 'n/a'}/${currOut ?? 'n/a'})`
          : `Observed rate snapshot (${currIn ?? 'n/a'}/${currOut ?? 'n/a'})`),
      sourceUrl: isValidHttpsUrl(point.sourceUrl) ? point.sourceUrl!.trim() : null,
      commitRevision: null,
      host,
    });
  }
  return revisions;
}

function buildFieldEvidence(
  field: EvidenceFieldKey,
  raw: FieldProvenanceInput | null | undefined,
  revisions: CanonicalFieldRevision[] = []
): CanonicalFieldEvidence {
  const rawUrl = nonEmpty(raw?.sourceUrl);
  const validUrl = rawUrl && isValidHttpsUrl(rawUrl) ? rawUrl : null;
  const rawVerDate = nonEmpty(raw?.lastVerified);
  const validVerDate = rawVerDate && isValidIsoDateOrTimestamp(rawVerDate) ? rawVerDate : null;
  const rawEffDate = nonEmpty(raw?.effectiveDate);
  const validEffDate = rawEffDate && isValidIsoDateOrTimestamp(rawEffDate) ? rawEffDate.slice(0, 10) : null;
  const rawStatus = mapVerificationStatus(raw?.status);
  // Enforce invariant: a field without a valid HTTPS sourceUrl cannot resolve to 'verified'.
  const status: EvidenceVerificationStatus =
    rawStatus === 'verified' && !validUrl ? 'estimated' : rawStatus;
  const notes = nonEmpty(raw?.notes);
  const sourceKind = classifySourceKind(validUrl, notes);
  const sourceTier = classifySourceTier(sourceKind);
  const confidence = computeEvidenceConfidence(
    status,
    sourceKind,
    Boolean(validUrl),
    Boolean(validVerDate)
  );
  return {
    field,
    sourceUrl: validUrl,
    sourceKind,
    sourceTier,
    effectiveDate: validEffDate,
    verificationDate: validVerDate,
    verificationStatus: status,
    confidence,
    notes,
    revisions,
  };
}

/**
 * Builds a structured per-field provenance and confidence profile (P02-05).
 * Preserves unknowns explicitly, caps confidence at `low` whenever a citation
 * URL is missing, and never fabricates effective dates or URLs.
 */
export function buildCanonicalEvidenceProfile(
  input: EvidenceNormalizationInput
): CanonicalEvidenceProfile {
  const officialEp = (input.hostingEndpoints ?? []).find(
    (ep) => ep && ep.providerType === 'Official API'
  );
  const priceRevisions = buildPriceRevisions(input.priceHistory);

  const pricing = buildFieldEvidence(
    'pricing',
    {
      status: input.pricingProvenance?.status ?? input.evidence,
      sourceUrl: input.pricingProvenance?.sourceUrl ?? officialEp?.sourceUrl ?? null,
      lastVerified: input.pricingProvenance?.lastVerified ?? officialEp?.lastVerified ?? input.lastVerified,
      effectiveDate: input.pricingProvenance?.effectiveDate ?? null,
      notes: input.pricingProvenance?.notes ?? null,
    },
    priceRevisions
  );

  const benchmarks = buildFieldEvidence('benchmarks', {
    status: input.benchmarkProvenance?.status ?? (input.score != null ? 'Estimated' : 'Unavailable'),
    sourceUrl: input.benchmarkProvenance?.sourceUrl ?? null,
    lastVerified: input.benchmarkProvenance?.lastVerified ?? null,
    effectiveDate: input.benchmarkProvenance?.effectiveDate ?? null,
    notes: input.benchmarkProvenance?.notes ?? null,
  });

  const speed = buildFieldEvidence('speed', {
    status:
      input.isNonGenerative === true
        ? 'Unavailable'
        : input.speedProvenance?.status ?? (input.tokPerSec != null ? 'Estimated' : 'Unavailable'),
    sourceUrl: input.speedProvenance?.sourceUrl ?? null,
    lastVerified: input.speedProvenance?.lastVerified ?? null,
    effectiveDate: input.speedProvenance?.effectiveDate ?? null,
    notes: input.speedProvenance?.notes ?? null,
  });

  const dailyLimits = resolveCatalogDailyLimits({
    id: input.slug,
    name: input.slug,
    provider: '',
    inputPer1M: input.inputPer1M ?? null,
    outputPer1M: input.outputPer1M ?? null,
    cachedInputPer1M: null,
    rpdLimit: input.rpdLimit ?? null,
    tpdLimit: input.tpdLimit ?? null,
  });
  const hasAnyLimit = Boolean(
    nonEmpty(input.rpmLimit) ||
      nonEmpty(input.tpmLimit) ||
      nonEmpty(input.rpdLimit) ||
      nonEmpty(input.tpdLimit)
  );
  const rateLimitProv = input.rateLimitProvenance ?? null;
  const rateLimits = buildFieldEvidence('rateLimits', {
    status: dailyLimits.ambiguousCatalogDailyLimitRaw
      ? 'Estimated'
      : rateLimitProv?.status ?? (hasAnyLimit ? 'Estimated' : 'Unavailable'),
    sourceUrl: rateLimitProv?.sourceUrl ?? null,
    lastVerified: rateLimitProv?.lastVerified ?? (hasAnyLimit ? input.lastVerified ?? null : null),
    effectiveDate: rateLimitProv?.effectiveDate ?? null,
    notes: dailyLimits.ambiguousCatalogDailyLimitRaw
      ? nonEmpty(rateLimitProv?.notes) ??
        `Unitless tpdLimit="${dailyLimits.ambiguousCatalogDailyLimitRaw}" is ambiguous (RPD vs TPD) without an authoritative provider rate-limit source URL; excluded from daily quota calculations.`
      : nonEmpty(rateLimitProv?.notes) ??
        (hasAnyLimit
          ? 'Rate limits recorded without dedicated provider rate-limit citation URL.'
          : 'No provider rate limits recorded.'),
  });

  const capabilityProv = input.capabilityProvenance ?? null;
  const capabilities = buildFieldEvidence('capabilities', {
    status: capabilityProv?.status ?? (input.lastVerified ? 'Estimated' : 'Unverified'),
    sourceUrl: capabilityProv?.sourceUrl ?? null,
    lastVerified: capabilityProv?.lastVerified ?? input.lastVerified ?? null,
    effectiveDate: capabilityProv?.effectiveDate ?? null,
    notes:
      nonEmpty(capabilityProv?.notes) ??
      'Capabilities normalized conservatively; missing legacy booleans remain unknown.',
  });

  // Never mark lifecycle as Verified without a citation URL; keep as Estimated/Unverified.
  const lifecycleProv = input.lifecycleProvenance ?? null;
  const lifecycle = buildFieldEvidence('lifecycle', {
    status:
      lifecycleProv?.status ??
      (nonEmpty(input.lifecycleStatus)
        ? input.lastVerified
          ? 'Estimated'
          : 'Unverified'
        : 'Unavailable'),
    sourceUrl: lifecycleProv?.sourceUrl ?? null,
    lastVerified:
      lifecycleProv?.lastVerified ?? (nonEmpty(input.lifecycleStatus) ? input.lastVerified ?? null : null),
    effectiveDate: lifecycleProv?.effectiveDate ?? null,
    notes:
      nonEmpty(lifecycleProv?.notes) ??
      (nonEmpty(input.lifecycleStatus)
        ? `Recorded lifecycle status (${input.lifecycleStatus}) without dedicated lifecycle announcement citation URL.`
        : 'No lifecycle status recorded.'),
  });

  const licenseInfo = classifyCanonicalLicense(input.licenseLabel ?? input.license);
  const licenseProv = input.licenseProvenance ?? null;
  const license = buildFieldEvidence('license', {
    status: licenseProv?.status ?? (licenseInfo.category === 'unknown' ? 'Unavailable' : 'Estimated'),
    sourceUrl: licenseProv?.sourceUrl ?? null,
    lastVerified: licenseProv?.lastVerified ?? (licenseInfo.rawLicense ? input.lastVerified ?? null : null),
    effectiveDate: licenseProv?.effectiveDate ?? null,
    notes: nonEmpty(licenseProv?.notes) ?? licenseInfo.note,
  });

  const overallStatus = mapVerificationStatus(input.evidence ?? pricing.verificationStatus);
  // Overall confidence cannot exceed pricing confidence (missing pricing sourceUrl caps at 'low').
  const overallConfidence: EvidenceConfidence =
    pricing.confidence === 'high' &&
    (benchmarks.confidence === 'high' || benchmarks.verificationStatus === 'unavailable')
      ? 'high'
      : pricing.confidence === 'high' || pricing.confidence === 'medium'
        ? 'medium'
        : pricing.confidence;

  return {
    overallStatus,
    overallConfidence,
    fields: {
      pricing,
      benchmarks,
      speed,
      capabilities,
      rateLimits,
      lifecycle,
      license,
    },
    ambiguousDailyLimitRaw: dailyLimits.ambiguousCatalogDailyLimitRaw,
  };
}

const KNOWN_ENDPOINT_UNITS = new Set([
  'per 1m tokens',
  'per_1m_tokens',
  'per image',
  'per_image',
  'per megapixel',
  'per_megapixel',
  'per second',
  'per_second',
  'per minute',
  'per_minute',
  'per clip',
  'per_clip',
  'per song',
  'per_song',
  'per 1m chars',
  'per_1m_chars',
  'per 1k chars',
  'per_1k_chars',
]);

/**
 * Validates evidence consistency, date integrity, URL validity, contradictory
 * metadata, endpoint unit compatibility, and ambiguous unitless tpdLimit fields.
 */
export function validateModelEvidence(
  input: EvidenceNormalizationInput,
  profile?: CanonicalEvidenceProfile
): EvidenceValidationIssue[] {
  const issues: EvidenceValidationIssue[] = [];
  const slug = input.slug;
  const resolved = profile ?? buildCanonicalEvidenceProfile(input);

  // 1. Validate raw source URLs and dates on all provenance records
  const provenanceEntries: Array<[EvidenceFieldKey, FieldProvenanceInput | null | undefined]> = [
    ['pricing', input.pricingProvenance],
    ['benchmarks', input.benchmarkProvenance],
    ['speed', input.speedProvenance],
    ['capabilities', input.capabilityProvenance],
    ['rateLimits', input.rateLimitProvenance],
    ['lifecycle', input.lifecycleProvenance],
    ['license', input.licenseProvenance],
  ];

  for (const [field, prov] of provenanceEntries) {
    if (!prov) continue;
    const rawUrl = nonEmpty(prov.sourceUrl);
    if (rawUrl && !isValidHttpsUrl(rawUrl)) {
      issues.push({
        code: 'invalid_source_url',
        severity: 'error',
        slug,
        field,
        message: `Invalid non-HTTPS sourceUrl "${rawUrl}" on ${field} provenance.`,
      });
    }
    const rawVer = nonEmpty(prov.lastVerified);
    if (rawVer && !isValidIsoDateOrTimestamp(rawVer)) {
      issues.push({
        code: 'invalid_date_format',
        severity: 'error',
        slug,
        field,
        message: `Invalid lastVerified date "${rawVer}" on ${field} provenance.`,
      });
    }
    const rawEff = nonEmpty(prov.effectiveDate);
    if (rawEff && !isValidIsoDateOrTimestamp(rawEff)) {
      issues.push({
        code: 'invalid_date_format',
        severity: 'error',
        slug,
        field,
        message: `Invalid effectiveDate "${rawEff}" on ${field} provenance.`,
      });
    }
    if (rawEff && rawVer && isValidIsoDateOrTimestamp(rawEff) && isValidIsoDateOrTimestamp(rawVer)) {
      if (rawEff.slice(0, 10) > rawVer.slice(0, 10)) {
        issues.push({
          code: 'effective_after_verification',
          severity: 'warning',
          slug,
          field,
          message: `effectiveDate (${rawEff.slice(0, 10)}) is after verificationDate (${rawVer.slice(0, 10)}) on ${field}.`,
        });
      }
    }
    if (mapVerificationStatus(prov.status) === 'verified' && !rawUrl && !resolved.fields[field].sourceUrl) {
      issues.push({
        code: 'missing_verified_source_url',
        severity: 'warning',
        slug,
        field,
        message: `${field} provenance is marked Verified without a citation sourceUrl.`,
      });
    }
  }

  // Validate structuredRates dates and URLs (scheduled future effectiveDate is allowed on rate tiers)
  for (const rate of input.structuredRates ?? []) {
    if (!rate) continue;
    const rEff = nonEmpty(rate.effectiveDate);
    if (rEff && !isValidIsoDateOrTimestamp(rEff)) {
      issues.push({
        code: 'invalid_date_format',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Invalid structuredRates effectiveDate "${rEff}".`,
      });
    }
    const rUrl = nonEmpty(rate.sourceUrl);
    if (rUrl && !isValidHttpsUrl(rUrl)) {
      issues.push({
        code: 'invalid_source_url',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Invalid non-HTTPS structuredRates sourceUrl "${rUrl}".`,
      });
    }
  }

  // Validate top-level releaseDate and priceHistory dates/URLs
  const rawRelease = nonEmpty(input.releaseDate);
  if (rawRelease && !isValidIsoDateOrTimestamp(rawRelease)) {
    issues.push({
      code: 'invalid_date_format',
      severity: 'error',
      slug,
      field: 'lifecycle',
      message: `Invalid releaseDate "${rawRelease}".`,
    });
  }
  for (const h of input.priceHistory ?? []) {
    if (!h) continue;
    const hDate = nonEmpty(h.date);
    if (hDate && !isValidIsoDateOrTimestamp(hDate)) {
      issues.push({
        code: 'invalid_date_format',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Invalid priceHistory date "${hDate}".`,
      });
    }
    const hEff = nonEmpty(h.effectiveDate);
    if (hEff && !isValidIsoDateOrTimestamp(hEff)) {
      issues.push({
        code: 'invalid_date_format',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Invalid priceHistory effectiveDate "${hEff}".`,
      });
    }
    const hUrl = nonEmpty(h.sourceUrl);
    if (hUrl && !isValidHttpsUrl(hUrl)) {
      issues.push({
        code: 'invalid_source_url',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Invalid non-HTTPS priceHistory sourceUrl "${hUrl}".`,
      });
    }
  }

  // 2. Contradictory pricing evidence
  const hasExplicitStructuredAmount = (input.structuredRates ?? []).some(
    (r) => r && typeof r.amountUsd === 'number' && Number.isFinite(r.amountUsd) && r.amountUsd >= 0
  );
  if (
    mapVerificationStatus(input.pricingProvenance?.status) === 'verified' &&
    input.inputPer1M == null &&
    input.outputPer1M == null &&
    !hasExplicitStructuredAmount
  ) {
    issues.push({
      code: 'contradictory_pricing_evidence',
      severity: 'error',
      slug,
      field: 'pricing',
      message:
        'pricingProvenance is Verified but inputPer1M, outputPer1M, and structuredRates amounts are all null.',
    });
  }

  if (
    (typeof input.inputPer1M === 'number' && (!Number.isFinite(input.inputPer1M) || input.inputPer1M < 0)) ||
    (typeof input.outputPer1M === 'number' && (!Number.isFinite(input.outputPer1M) || input.outputPer1M < 0))
  ) {
    issues.push({
      code: 'contradictory_pricing_evidence',
      severity: 'error',
      slug,
      field: 'pricing',
      message: 'Negative or non-finite pricing rate detected.',
    });
  }

  // 3. Contradictory license evidence (openWeight=true alongside closed/proprietary license)
  const licenseInfo = classifyCanonicalLicense(input.licenseLabel ?? input.license);
  if (input.openWeight === true && licenseInfo.weightAccess === 'closed') {
    issues.push({
      code: 'contradictory_license_evidence',
      severity: 'error',
      slug,
      field: 'license',
      message: `openWeight is true while license "${licenseInfo.rawLicense}" classifies as closed-weight.`,
    });
  }

  // 4. Contradictory lifecycle evidence (archived=true while lifecycleStatus=Active)
  if (
    input.archived === true &&
    nonEmpty(input.lifecycleStatus)?.toLowerCase() === 'active'
  ) {
    issues.push({
      code: 'contradictory_lifecycle_evidence',
      severity: 'error',
      slug,
      field: 'lifecycle',
      message: 'Model is marked archived=true while lifecycleStatus is Active.',
    });
  }

  // 5. Endpoint pricing unit compatibility & URL check
  for (const ep of input.hostingEndpoints ?? []) {
    if (!ep) continue;
    const epUnit = nonEmpty(ep.pricingUnit)?.toLowerCase();
    if (epUnit && !KNOWN_ENDPOINT_UNITS.has(epUnit)) {
      issues.push({
        code: 'incompatible_endpoint_unit',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Endpoint "${ep.host ?? 'unknown'}" has unrecognized pricingUnit "${ep.pricingUnit}".`,
      });
    }
    const epUrl = nonEmpty(ep.sourceUrl);
    if (epUrl && !isValidHttpsUrl(epUrl)) {
      issues.push({
        code: 'invalid_source_url',
        severity: 'error',
        slug,
        field: 'pricing',
        message: `Endpoint "${ep.host ?? 'unknown'}" has invalid non-HTTPS sourceUrl "${epUrl}".`,
      });
    }
  }

  // 6. Ambiguous unitless tpdLimit (must stay flagged and excluded from RPD/TPD calculations)
  if (resolved.ambiguousDailyLimitRaw) {
    issues.push({
      code: 'ambiguous_unitless_tpd_limit',
      severity: 'warning',
      slug,
      field: 'rateLimits',
      message: `Unitless tpdLimit="${resolved.ambiguousDailyLimitRaw}" lacks authoritative provider unit verification (RPD vs TPD) and is excluded from quota calculations.`,
    });
  }

  return issues;
}
