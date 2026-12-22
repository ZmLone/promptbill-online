import {
  calculateModelCost,
  parseContextTokens,
  type LLMModel,
} from './pricingEngine.ts';

export type LimitSourceMode = 'catalog_or_custom' | 'custom_only';
export type LimitSource = 'catalog' | 'custom' | 'none';
export type RateLimitUnit = 'RPM' | 'TPM' | 'RPD' | 'TPD';
export type RateLimitStatus = 'ok' | 'tight' | 'blocked' | 'unverified_limits';
export type BottleneckKind =
  | 'context_window'
  | 'max_output'
  | 'rpm'
  | 'tpm'
  | 'rpd'
  | 'tpd'
  | 'latency_sla'
  | 'none';

export interface RateLimitModel extends LLMModel {
  maxOutputTokens?: string | number | null;
  rpmLimit?: string | number | null;
  tpmLimit?: string | number | null;
  rpdLimit?: string | number | null;
  tpdLimit?: string | number | null;
  speedProvenanceStatus?: string | null;
  lastVerified?: string | null;
}

export interface RateLimitInputs {
  requestsPerDay: number;
  activeHoursPerDay: number;
  peakBurstMultiplier: number;
  retriesPercent: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  ttftSeconds: number;
  fallbackTokPerSec: number;
  tpmCountsOutputTokens: boolean;
  cacheHitPercent: number;
  limitSourceMode: LimitSourceMode;
  customRpmLimit: number | null;
  customTpmLimit: number | null;
  customRpdLimit: number | null;
  customTpdLimit?: number | null;
  targetLatencySeconds: number | null;
}

export interface RateLimitPreset {
  id: string;
  label: string;
  description: string;
  inputs: RateLimitInputs;
}

export interface TrafficSummary {
  requestsPerDay: number;
  effectiveRequestsPerDay: number;
  effectiveTokensPerDay: number;
  monthlyRequests: number;
  effectiveMonthlyRequests: number;
  activeHoursPerDay: number;
  peakBurstMultiplier: number;
  averageRpm: number;
  peakRpm: number;
  tokensPerRequestForTpm: number;
  averageTpm: number;
  peakTpm: number;
  totalTokensPerRequest: number;
}

export interface LimitCheck {
  required: number;
  limit: number | null;
  source: LimitSource;
  utilizationPercent: number | null;
  exceeds: boolean | null;
}

export interface RateLimitModelEvaluation {
  model: RateLimitModel;
  traffic: TrafficSummary;
  documentedTokPerSec: number | null;
  effectiveTokPerSec: number;
  usesEstimatedSpeed: boolean;
  generationSeconds: number;
  estimatedLatencySeconds: number;
  exceedsLatencySla: boolean | null;
  averageConcurrency: number;
  peakConcurrency: number;
  recommendedWorkerSlots: number;
  contextWindowTokens: number | null;
  maxOutputTokens: number | null;
  exceedsContextWindow: boolean | null;
  exceedsMaxOutput: boolean | null;
  rpmCheck: LimitCheck;
  tpmCheck: LimitCheck;
  rpdCheck: LimitCheck;
  tpdCheck: LimitCheck;
  /** Raw catalog `tpdLimit` string when unitless (RPD vs. TPD ambiguous in schema) and ignored by quota checks. */
  ambiguousCatalogDailyLimitRaw: string | null;
  hasDocumentedCatalogLimit: boolean;
  hasCompleteCoreLimits: boolean;
  missingCoreLimits: Array<'rpm' | 'tpm'>;
  maxSustainablePeakRpm: number | null;
  headroomMultiplier: number | null;
  tightestUtilizationPercent: number | null;
  activeBreaches: BottleneckKind[];
  primaryBottleneck: BottleneckKind;
  status: RateLimitStatus;
  hasPricingData: boolean;
  monthlyCost: number | null;
  monthlyBatchCost: number | null;
  supportsBatch: boolean;
}

export const DAYS_PER_MONTH = 30;
export const MAX_REQUESTS_PER_DAY = 1_000_000_000;
export const MAX_TOKENS_PER_REQUEST = 10_000_000;
export const MAX_PEAK_BURST = 50;
export const MAX_TTFT_SECONDS = 120;
export const MAX_TOK_PER_SEC = 10_000;
export const MAX_LIMIT_VALUE = 1_000_000_000_000;
export const WORKER_HEADROOM_FACTOR = 1.25;
export const TIGHT_UTILIZATION_THRESHOLD = 75;

const RELATIVE_EPSILON = 1e-12;

export const RATE_LIMIT_PRESETS: RateLimitPreset[] = [
  {
    id: 'realtime-saas',
    label: 'Realtime SaaS app',
    description: 'Interactive copilot with 25K requests/day concentrated in 12 business hours and 3× lunch-hour bursts.',
    inputs: {
      requestsPerDay: 25_000,
      activeHoursPerDay: 12,
      peakBurstMultiplier: 3,
      retriesPercent: 3,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 450,
      ttftSeconds: 0.7,
      fallbackTokPerSec: 60,
      tpmCountsOutputTokens: true,
      cacheHitPercent: 20,
      limitSourceMode: 'catalog_or_custom',
      customRpmLimit: 500,
      customTpmLimit: 400_000,
      customRpdLimit: null,
      customTpdLimit: null,
      targetLatencySeconds: 10,
    },
  },
  {
    id: 'high-concurrency-agent',
    label: 'High-concurrency agent',
    description: '120K agent tool-calls/day with 6K input context, 5× traffic spikes, and strict 12s latency target.',
    inputs: {
      requestsPerDay: 120_000,
      activeHoursPerDay: 16,
      peakBurstMultiplier: 5,
      retriesPercent: 5,
      inputTokensPerRequest: 6_000,
      outputTokensPerRequest: 600,
      ttftSeconds: 0.9,
      fallbackTokPerSec: 65,
      tpmCountsOutputTokens: true,
      cacheHitPercent: 50,
      limitSourceMode: 'catalog_or_custom',
      customRpmLimit: 2_000,
      customTpmLimit: 2_000_000,
      customRpdLimit: null,
      customTpdLimit: null,
      targetLatencySeconds: 12,
    },
  },
  {
    id: 'free-tier-prototype',
    label: 'Free / Tier-1 prototype',
    description: 'Small 1,500 req/day app testing whether low-tier RPM, TPM, and daily RPD caps will throttle bursts.',
    inputs: {
      requestsPerDay: 1_500,
      activeHoursPerDay: 10,
      peakBurstMultiplier: 4,
      retriesPercent: 2,
      inputTokensPerRequest: 1_200,
      outputTokensPerRequest: 350,
      ttftSeconds: 0.8,
      fallbackTokPerSec: 50,
      tpmCountsOutputTokens: true,
      cacheHitPercent: 0,
      limitSourceMode: 'catalog_or_custom',
      customRpmLimit: 30,
      customTpmLimit: 40_000,
      customRpdLimit: 2_000,
      customTpdLimit: null,
      targetLatencySeconds: 15,
    },
  },
  {
    id: 'batch-extraction',
    label: 'Bulk document pipeline',
    description: '500K long-context calls/day over 8h sync windows; compares sync quotas/workers vs. async Batch API cost.',
    inputs: {
      requestsPerDay: 500_000,
      activeHoursPerDay: 8,
      peakBurstMultiplier: 2,
      retriesPercent: 4,
      inputTokensPerRequest: 12_000,
      outputTokensPerRequest: 500,
      ttftSeconds: 1.2,
      fallbackTokPerSec: 70,
      tpmCountsOutputTokens: true,
      cacheHitPercent: 0,
      limitSourceMode: 'catalog_or_custom',
      customRpmLimit: 5_000,
      customTpmLimit: 5_000_000,
      customRpdLimit: null,
      customTpdLimit: null,
      targetLatencySeconds: null,
    },
  },
];

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function clampOptionalPositive(value: number | null | undefined, max: number): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.min(max, value);
}

export interface ParsedRateLimit {
  value: number;
  explicitUnit: RateLimitUnit | null;
}

/**
 * Parse a positive rate-limit value and optional explicit unit suffix (RPM, TPM, RPD, TPD).
 * Rejects malformed strings and non-positive numbers.
 */
export function parseRateLimitValue(raw: string | number | null | undefined): ParsedRateLimit | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? { value: raw, explicitUnit: null } : null;
  }
  const cleaned = String(raw).trim().replace(/,/g, '').toUpperCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([KMB])?(?:\s*(RPM|TPM|RPD|TPD))?$/);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base) || base <= 0) return null;
  const suffix = match[2];
  const multiplier = suffix === 'B' ? 1e9 : suffix === 'M' ? 1e6 : suffix === 'K' ? 1e3 : 1;
  const total = base * multiplier;
  if (!Number.isFinite(total) || total <= 0) return null;
  const explicitUnit = (match[3] as RateLimitUnit | undefined) ?? null;
  return { value: total, explicitUnit };
}

/**
 * Parse a positive rate-limit number with strict unit validation.
 * - If `expectedUnit` is provided and the string carries a different explicit unit (e.g. "500K TPD" when expecting "RPD"), returns `null`.
 * - If `requireExplicitUnit` is true, unitless values return `null` (used to avoid conflating ambiguous `tpdLimit` fields).
 */
export function parseRateLimitNumber(
  raw: string | number | null | undefined,
  expectedUnit?: RateLimitUnit,
  requireExplicitUnit = false,
): number | null {
  const parsed = parseRateLimitValue(raw);
  if (!parsed) return null;
  if (requireExplicitUnit && parsed.explicitUnit === null) {
    return null;
  }
  if (expectedUnit && parsed.explicitUnit !== null && parsed.explicitUnit !== expectedUnit) {
    return null;
  }
  return parsed.value;
}

/**
 * Safely parse context window or max-output token limits from strings (including comma-formatted) or numbers.
 */
export function parseTokenLimit(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const normalized = String(raw).trim().replace(/,/g, '');
  if (!normalized) return null;
  return parseContextTokens(normalized);
}

/**
 * Resolve catalog daily limits without ever conflating requests-per-day (RPD) and tokens-per-day (TPD):
 * - Explicit `model.rpdLimit` (unitless or `RPD` suffix) -> RPD
 * - `model.tpdLimit` with explicit `RPD` suffix -> RPD
 * - `model.tpdLimit` with explicit `TPD` suffix -> TPD
 * - Unitless `model.tpdLimit` (e.g. legacy catalog rows storing 14400 or 50 in `tpdLimit`) -> flagged as ambiguous, never silently applied to either RPD or TPD.
 */
export function resolveCatalogDailyLimits(model: RateLimitModel): {
  catalogRpd: number | null;
  catalogTpd: number | null;
  ambiguousCatalogDailyLimitRaw: string | null;
} {
  let catalogRpd = parseRateLimitNumber(model.rpdLimit, 'RPD', false);
  let catalogTpd: number | null = null;
  let ambiguousCatalogDailyLimitRaw: string | null = null;

  const parsedTpdField = parseRateLimitValue(model.tpdLimit);
  if (parsedTpdField) {
    if (parsedTpdField.explicitUnit === 'TPD') {
      catalogTpd = parsedTpdField.value;
    } else if (parsedTpdField.explicitUnit === 'RPD') {
      if (catalogRpd === null) {
        catalogRpd = parsedTpdField.value;
      }
    } else if (parsedTpdField.explicitUnit === null) {
      ambiguousCatalogDailyLimitRaw = String(model.tpdLimit).trim();
    }
  }

  return { catalogRpd, catalogTpd, ambiguousCatalogDailyLimitRaw };
}

export function hasVerifiedCatalogRateLimit(model: RateLimitModel): boolean {
  if (parseRateLimitNumber(model.rpmLimit, 'RPM') !== null) return true;
  if (parseRateLimitNumber(model.tpmLimit, 'TPM') !== null) return true;
  const daily = resolveCatalogDailyLimits(model);
  return daily.catalogRpd !== null || daily.catalogTpd !== null;
}

export function sanitizeRateLimitInputs(inputs: RateLimitInputs): RateLimitInputs {
  return {
    requestsPerDay: clampNumber(inputs.requestsPerDay, 0, MAX_REQUESTS_PER_DAY, 25_000),
    activeHoursPerDay: clampNumber(inputs.activeHoursPerDay, 1, 24, 12),
    peakBurstMultiplier: clampNumber(inputs.peakBurstMultiplier, 1, MAX_PEAK_BURST, 3),
    retriesPercent: clampNumber(inputs.retriesPercent, 0, 100, 0),
    inputTokensPerRequest: clampNumber(inputs.inputTokensPerRequest, 0, MAX_TOKENS_PER_REQUEST, 2_000),
    outputTokensPerRequest: clampNumber(inputs.outputTokensPerRequest, 0, MAX_TOKENS_PER_REQUEST, 450),
    ttftSeconds: clampNumber(inputs.ttftSeconds, 0, MAX_TTFT_SECONDS, 0.7),
    fallbackTokPerSec: clampNumber(inputs.fallbackTokPerSec, 1, MAX_TOK_PER_SEC, 60),
    tpmCountsOutputTokens: Boolean(inputs.tpmCountsOutputTokens),
    cacheHitPercent: clampNumber(inputs.cacheHitPercent, 0, 100, 0),
    limitSourceMode: inputs.limitSourceMode === 'custom_only' ? 'custom_only' : 'catalog_or_custom',
    customRpmLimit: clampOptionalPositive(inputs.customRpmLimit, MAX_LIMIT_VALUE),
    customTpmLimit: clampOptionalPositive(inputs.customTpmLimit, MAX_LIMIT_VALUE),
    customRpdLimit: clampOptionalPositive(inputs.customRpdLimit, MAX_LIMIT_VALUE),
    customTpdLimit: clampOptionalPositive(inputs.customTpdLimit, MAX_LIMIT_VALUE),
    targetLatencySeconds: clampOptionalPositive(inputs.targetLatencySeconds, 3_600),
  };
}

export function computeTrafficSummary(rawInputs: RateLimitInputs): TrafficSummary {
  const inputs = sanitizeRateLimitInputs(rawInputs);
  const effectiveRequestsPerDay = inputs.requestsPerDay * (1 + inputs.retriesPercent / 100);
  const monthlyRequests = inputs.requestsPerDay * DAYS_PER_MONTH;
  const effectiveMonthlyRequests = effectiveRequestsPerDay * DAYS_PER_MONTH;
  const activeMinutesPerDay = inputs.activeHoursPerDay * 60;
  const averageRpm = effectiveRequestsPerDay / activeMinutesPerDay;
  const peakRpm = averageRpm * inputs.peakBurstMultiplier;
  const tokensPerRequestForTpm = inputs.tpmCountsOutputTokens
    ? inputs.inputTokensPerRequest + inputs.outputTokensPerRequest
    : inputs.inputTokensPerRequest;
  const averageTpm = averageRpm * tokensPerRequestForTpm;
  const peakTpm = peakRpm * tokensPerRequestForTpm;
  const effectiveTokensPerDay = effectiveRequestsPerDay * tokensPerRequestForTpm;
  const totalTokensPerRequest = inputs.inputTokensPerRequest + inputs.outputTokensPerRequest;

  return {
    requestsPerDay: inputs.requestsPerDay,
    effectiveRequestsPerDay,
    effectiveTokensPerDay,
    monthlyRequests,
    effectiveMonthlyRequests,
    activeHoursPerDay: inputs.activeHoursPerDay,
    peakBurstMultiplier: inputs.peakBurstMultiplier,
    averageRpm,
    peakRpm,
    tokensPerRequestForTpm,
    averageTpm,
    peakTpm,
    totalTokensPerRequest,
  };
}

function exceedsWithTolerance(actual: number, limit: number): boolean {
  return actual > limit * (1 + RELATIVE_EPSILON);
}

function resolveLimit(
  catalogVal: number | null,
  customLimit: number | null,
  mode: LimitSourceMode,
): { limit: number | null; source: LimitSource } {
  if (mode === 'custom_only') {
    return customLimit !== null
      ? { limit: customLimit, source: 'custom' }
      : { limit: null, source: 'none' };
  }
  if (catalogVal !== null) {
    return { limit: catalogVal, source: 'catalog' };
  }
  if (customLimit !== null) {
    return { limit: customLimit, source: 'custom' };
  }
  return { limit: null, source: 'none' };
}

function buildLimitCheck(
  required: number,
  catalogVal: number | null,
  customLimit: number | null,
  mode: LimitSourceMode,
): LimitCheck {
  const { limit, source } = resolveLimit(catalogVal, customLimit, mode);
  if (limit === null) {
    return {
      required,
      limit: null,
      source: 'none',
      utilizationPercent: null,
      exceeds: null,
    };
  }
  const utilizationPercent = (required / limit) * 100;
  return {
    required,
    limit,
    source,
    utilizationPercent,
    exceeds: exceedsWithTolerance(required, limit),
  };
}

function getDocumentedTokPerSec(model: RateLimitModel): number | null {
  const raw = model.tokPerSec ?? model.speedTokensPerSec;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : null;
}

export function evaluateRateLimitModel(
  model: RateLimitModel,
  rawInputs: RateLimitInputs,
): RateLimitModelEvaluation {
  const inputs = sanitizeRateLimitInputs(rawInputs);
  const traffic = computeTrafficSummary(inputs);

  const documentedTokPerSec = getDocumentedTokPerSec(model);
  const effectiveTokPerSec = documentedTokPerSec ?? inputs.fallbackTokPerSec;
  const usesEstimatedSpeed = documentedTokPerSec === null;

  const generationSeconds = inputs.outputTokensPerRequest / effectiveTokPerSec;
  const estimatedLatencySeconds = inputs.ttftSeconds + generationSeconds;
  const exceedsLatencySla =
    inputs.targetLatencySeconds !== null
      ? exceedsWithTolerance(estimatedLatencySeconds, inputs.targetLatencySeconds)
      : null;

  // Little's Law: L = lambda * W (peakRpm / 60 converts req/min -> req/sec)
  const averageConcurrency = (traffic.averageRpm / 60) * estimatedLatencySeconds;
  const peakConcurrency = (traffic.peakRpm / 60) * estimatedLatencySeconds;
  const rawWorkerSlots = peakConcurrency * WORKER_HEADROOM_FACTOR;
  const recommendedWorkerSlots =
    rawWorkerSlots > 0 ? Math.max(1, Math.ceil(rawWorkerSlots - RELATIVE_EPSILON)) : 0;

  // Context window and max output limits evaluated independently
  const contextWindowTokens = parseTokenLimit(model.contextWindow);
  const maxOutputTokens = parseTokenLimit(model.maxOutputTokens);
  const exceedsContextWindow =
    contextWindowTokens !== null ? traffic.totalTokensPerRequest > contextWindowTokens : null;
  const exceedsMaxOutput =
    maxOutputTokens !== null ? inputs.outputTokensPerRequest > maxOutputTokens : null;

  const catalogRpm = parseRateLimitNumber(model.rpmLimit, 'RPM');
  const catalogTpm = parseRateLimitNumber(model.tpmLimit, 'TPM');
  const { catalogRpd, catalogTpd, ambiguousCatalogDailyLimitRaw } =
    resolveCatalogDailyLimits(model);
  const hasDocumentedCatalogLimit =
    catalogRpm !== null || catalogTpm !== null || catalogRpd !== null || catalogTpd !== null;

  const rpmCheck = buildLimitCheck(
    traffic.peakRpm,
    catalogRpm,
    inputs.customRpmLimit,
    inputs.limitSourceMode,
  );
  const tpmCheck = buildLimitCheck(
    traffic.peakTpm,
    catalogTpm,
    inputs.customTpmLimit,
    inputs.limitSourceMode,
  );
  const rpdCheck = buildLimitCheck(
    traffic.effectiveRequestsPerDay,
    catalogRpd,
    inputs.customRpdLimit,
    inputs.limitSourceMode,
  );
  const tpdCheck = buildLimitCheck(
    traffic.effectiveTokensPerDay,
    catalogTpd,
    inputs.customTpdLimit ?? null,
    inputs.limitSourceMode,
  );

  // Unknown core minute limits (RPM or TPM) must never be treated as unlimited capacity
  const missingCoreLimits: Array<'rpm' | 'tpm'> = [];
  if (rpmCheck.limit === null) missingCoreLimits.push('rpm');
  if (tpmCheck.limit === null) missingCoreLimits.push('tpm');
  const hasCompleteCoreLimits = missingCoreLimits.length === 0;

  let maxSustainablePeakRpm: number | null = null;
  if (hasCompleteCoreLimits && rpmCheck.limit !== null && tpmCheck.limit !== null) {
    maxSustainablePeakRpm =
      traffic.tokensPerRequestForTpm > 0
        ? Math.min(rpmCheck.limit, tpmCheck.limit / traffic.tokensPerRequestForTpm)
        : rpmCheck.limit;
  }

  let headroomMultiplier: number | null = null;
  if (hasCompleteCoreLimits) {
    const headroomCandidates: number[] = [];
    if (rpmCheck.limit !== null && traffic.peakRpm > 0) {
      headroomCandidates.push(rpmCheck.limit / traffic.peakRpm);
    }
    if (tpmCheck.limit !== null && traffic.peakTpm > 0) {
      headroomCandidates.push(tpmCheck.limit / traffic.peakTpm);
    }
    if (rpdCheck.limit !== null && traffic.effectiveRequestsPerDay > 0) {
      headroomCandidates.push(rpdCheck.limit / traffic.effectiveRequestsPerDay);
    }
    if (tpdCheck.limit !== null && traffic.effectiveTokensPerDay > 0) {
      headroomCandidates.push(tpdCheck.limit / traffic.effectiveTokensPerDay);
    }
    if (headroomCandidates.length > 0) {
      headroomMultiplier = Math.min(...headroomCandidates);
    }
  }

  // Determine tightest utilization and active breaches across all configured quotas
  const limitChecks: Array<{ kind: 'rpm' | 'tpm' | 'rpd' | 'tpd'; check: LimitCheck }> = [
    { kind: 'rpm', check: rpmCheck },
    { kind: 'tpm', check: tpmCheck },
    { kind: 'rpd', check: rpdCheck },
    { kind: 'tpd', check: tpdCheck },
  ];
  const configuredLimits = limitChecks.filter((entry) => entry.check.utilizationPercent !== null);
  configuredLimits.sort(
    (a, b) => (b.check.utilizationPercent ?? -1) - (a.check.utilizationPercent ?? -1),
  );
  const tightestLimit = configuredLimits[0] ?? null;
  const tightestUtilizationPercent = tightestLimit?.check.utilizationPercent ?? null;

  const activeBreaches: BottleneckKind[] = [];
  if (exceedsContextWindow === true) activeBreaches.push('context_window');
  if (exceedsMaxOutput === true) activeBreaches.push('max_output');
  for (const entry of configuredLimits) {
    if (entry.check.exceeds === true) {
      activeBreaches.push(entry.kind);
    }
  }

  const anyRateLimitTight = configuredLimits.some(
    (entry) => (entry.check.utilizationPercent ?? 0) >= TIGHT_UTILIZATION_THRESHOLD,
  );

  let primaryBottleneck: BottleneckKind = 'none';
  if (activeBreaches.length > 0) {
    primaryBottleneck = activeBreaches[0];
  } else if (exceedsLatencySla === true) {
    primaryBottleneck = 'latency_sla';
  } else if (tightestLimit && (tightestLimit.check.utilizationPercent ?? 0) > 0) {
    primaryBottleneck = tightestLimit.kind;
  }

  let status: RateLimitStatus;
  if (activeBreaches.length > 0) {
    status = 'blocked';
  } else if (anyRateLimitTight || exceedsLatencySla === true) {
    status = 'tight';
  } else if (!hasCompleteCoreLimits) {
    status = 'unverified_limits';
  } else {
    status = 'ok';
  }

  // Monthly synchronous API cost + separate async Batch API reference via shared pricingEngine
  const syncEst = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerRequest,
    outputTokensPerCall: inputs.outputTokensPerRequest,
    reasoningTokensPerCall: 0,
    callsPerDay: inputs.requestsPerDay,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: inputs.retriesPercent,
  });

  const hasPricingData = syncEst.hasPricingData;
  const monthlyCost = hasPricingData ? syncEst.monthlyTotalCost : null;
  const supportsBatch = hasPricingData && syncEst.batchSupported;
  let monthlyBatchCost: number | null = null;

  if (supportsBatch) {
    const batchEst = calculateModelCost(model, {
      inputTokensPerCall: inputs.inputTokensPerRequest,
      outputTokensPerCall: inputs.outputTokensPerRequest,
      reasoningTokensPerCall: 0,
      callsPerDay: inputs.requestsPerDay,
      cacheHitPercent: inputs.cacheHitPercent,
      cacheWriteSharePercent: 0,
      batchPercent: 100,
      retriesPercent: inputs.retriesPercent,
    });
    monthlyBatchCost = batchEst.monthlyTotalCost;
  }

  return {
    model,
    traffic,
    documentedTokPerSec,
    effectiveTokPerSec,
    usesEstimatedSpeed,
    generationSeconds,
    estimatedLatencySeconds,
    exceedsLatencySla,
    averageConcurrency,
    peakConcurrency,
    recommendedWorkerSlots,
    contextWindowTokens,
    maxOutputTokens,
    exceedsContextWindow,
    exceedsMaxOutput,
    rpmCheck,
    tpmCheck,
    rpdCheck,
    tpdCheck,
    ambiguousCatalogDailyLimitRaw:
      inputs.limitSourceMode === 'custom_only' ? null : ambiguousCatalogDailyLimitRaw,
    hasDocumentedCatalogLimit,
    hasCompleteCoreLimits,
    missingCoreLimits,
    maxSustainablePeakRpm,
    headroomMultiplier,
    tightestUtilizationPercent,
    activeBreaches,
    primaryBottleneck,
    status,
    hasPricingData,
    monthlyCost,
    monthlyBatchCost,
    supportsBatch,
  };
}

export type RateLimitSortKey = 'status' | 'latency' | 'headroom' | 'cost' | 'speed';

const STATUS_RANK: Record<RateLimitStatus, number> = {
  ok: 0,
  tight: 1,
  unverified_limits: 2,
  blocked: 3,
};

export function rankRateLimitEvaluations(
  evaluations: RateLimitModelEvaluation[],
  sortBy: RateLimitSortKey = 'status',
): RateLimitModelEvaluation[] {
  return [...evaluations].sort((a, b) => {
    if (sortBy === 'latency') {
      if (a.estimatedLatencySeconds !== b.estimatedLatencySeconds) {
        return a.estimatedLatencySeconds - b.estimatedLatencySeconds;
      }
      return STATUS_RANK[a.status] - STATUS_RANK[b.status];
    }
    if (sortBy === 'speed') {
      const aSpeed = a.documentedTokPerSec ?? -1;
      const bSpeed = b.documentedTokPerSec ?? -1;
      if (aSpeed !== bSpeed) return bSpeed - aSpeed;
      return a.estimatedLatencySeconds - b.estimatedLatencySeconds;
    }
    if (sortBy === 'headroom') {
      const aHead = a.headroomMultiplier ?? -1;
      const bHead = b.headroomMultiplier ?? -1;
      if (aHead !== bHead) return bHead - aHead;
      return STATUS_RANK[a.status] - STATUS_RANK[b.status];
    }
    if (sortBy === 'cost') {
      const aCost = a.monthlyCost ?? Number.POSITIVE_INFINITY;
      const bCost = b.monthlyCost ?? Number.POSITIVE_INFINITY;
      if (aCost !== bCost) return aCost - bCost;
      return STATUS_RANK[a.status] - STATUS_RANK[b.status];
    }
    // Default 'status': fits/healthy first, then lower cost, then lower latency
    const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    const aCost = a.monthlyCost ?? Number.POSITIVE_INFINITY;
    const bCost = b.monthlyCost ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.estimatedLatencySeconds - b.estimatedLatencySeconds;
  });
}
