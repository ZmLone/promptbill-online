import {
  calculateModelCost,
  parseContextTokens,
  type LLMModel,
} from './pricingEngine.ts';

export type LimitSourceMode = 'catalog_or_custom' | 'custom_only';
export type LimitSource = 'catalog' | 'custom' | 'none';
export type RateLimitStatus = 'ok' | 'tight' | 'blocked' | 'unverified_limits';
export type BottleneckKind =
  | 'context_window'
  | 'max_output'
  | 'rpm'
  | 'tpm'
  | 'rpd'
  | 'latency_sla'
  | 'none';

export interface RateLimitModel extends LLMModel {
  maxOutputTokens?: string | null;
  rpmLimit?: string | number | null;
  tpmLimit?: string | number | null;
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
  maxSustainablePeakRpm: number | null;
  headroomMultiplier: number | null;
  tightestUtilizationPercent: number | null;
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
      targetLatencySeconds: 15,
    },
  },
  {
    id: 'batch-extraction',
    label: 'Bulk document pipeline',
    description: '500K long-context extraction calls/day over 8-hour ETL windows; checks sync limits vs. Batch API offload.',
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

/**
 * Parse a positive rate-limit value from catalog strings/numbers (e.g. "30000", "30,000", "500K", "5M").
 */
export function parseRateLimitNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const cleaned = String(raw).trim().replace(/,/g, '').toUpperCase();
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*([KMB])?(?:\s*(?:RPM|TPM|RPD|TPD))?$/);
  if (!match) return null;
  const base = Number(match[1]);
  if (!Number.isFinite(base) || base <= 0) return null;
  const suffix = match[2];
  const multiplier = suffix === 'B' ? 1e9 : suffix === 'M' ? 1e6 : suffix === 'K' ? 1e3 : 1;
  const total = base * multiplier;
  return Number.isFinite(total) && total > 0 ? total : null;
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
  const totalTokensPerRequest = inputs.inputTokensPerRequest + inputs.outputTokensPerRequest;

  return {
    requestsPerDay: inputs.requestsPerDay,
    effectiveRequestsPerDay,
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

function resolveLimit(
  catalogRaw: string | number | null | undefined,
  customLimit: number | null,
  mode: LimitSourceMode,
): { limit: number | null; source: LimitSource } {
  if (mode === 'custom_only') {
    return customLimit !== null
      ? { limit: customLimit, source: 'custom' }
      : { limit: null, source: 'none' };
  }
  const catalogVal = parseRateLimitNumber(catalogRaw);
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
  catalogRaw: string | number | null | undefined,
  customLimit: number | null,
  mode: LimitSourceMode,
): LimitCheck {
  const { limit, source } = resolveLimit(catalogRaw, customLimit, mode);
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
    exceeds: required > limit,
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
      ? estimatedLatencySeconds > inputs.targetLatencySeconds
      : null;

  // Little's Law: L = lambda * W
  const averageConcurrency = (traffic.averageRpm / 60) * estimatedLatencySeconds;
  const peakConcurrency = (traffic.peakRpm / 60) * estimatedLatencySeconds;
  const recommendedWorkerSlots =
    peakConcurrency > 0 ? Math.ceil(peakConcurrency * WORKER_HEADROOM_FACTOR) : 0;

  const contextWindowTokens = parseContextTokens(model.contextWindow);
  const maxOutputTokens = parseContextTokens(model.maxOutputTokens);
  const exceedsContextWindow =
    contextWindowTokens !== null ? traffic.totalTokensPerRequest > contextWindowTokens : null;
  const exceedsMaxOutput =
    maxOutputTokens !== null ? inputs.outputTokensPerRequest > maxOutputTokens : null;

  const rpmCheck = buildLimitCheck(
    traffic.peakRpm,
    model.rpmLimit,
    inputs.customRpmLimit,
    inputs.limitSourceMode,
  );
  const tpmCheck = buildLimitCheck(
    traffic.peakTpm,
    model.tpmLimit,
    inputs.customTpmLimit,
    inputs.limitSourceMode,
  );
  // Note: Catalog `tpdLimit` stores daily request caps (RPD), e.g. 14,400 RPD on Google AI Studio or 50 RPD on OpenRouter Free.
  const rpdCheck = buildLimitCheck(
    traffic.effectiveRequestsPerDay,
    model.tpdLimit,
    inputs.customRpdLimit,
    inputs.limitSourceMode,
  );

  // Max sustainable peak RPM across configured RPM & TPM caps
  const rpmCapCandidates: number[] = [];
  if (rpmCheck.limit !== null) {
    rpmCapCandidates.push(rpmCheck.limit);
  }
  if (tpmCheck.limit !== null && traffic.tokensPerRequestForTpm > 0) {
    rpmCapCandidates.push(tpmCheck.limit / traffic.tokensPerRequestForTpm);
  }
  const maxSustainablePeakRpm =
    rpmCapCandidates.length > 0 ? Math.min(...rpmCapCandidates) : null;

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
  const headroomMultiplier =
    headroomCandidates.length > 0 ? Math.min(...headroomCandidates) : null;

  // Determine tightest utilization and primary bottleneck
  const limitChecks: Array<{ kind: 'rpm' | 'tpm' | 'rpd'; check: LimitCheck }> = [
    { kind: 'rpm', check: rpmCheck },
    { kind: 'tpm', check: tpmCheck },
    { kind: 'rpd', check: rpdCheck },
  ];
  const configuredLimits = limitChecks.filter((entry) => entry.check.utilizationPercent !== null);
  configuredLimits.sort(
    (a, b) => (b.check.utilizationPercent ?? -1) - (a.check.utilizationPercent ?? -1),
  );
  const tightestLimit = configuredLimits[0] ?? null;
  const tightestUtilizationPercent = tightestLimit?.check.utilizationPercent ?? null;

  const anyRateLimitExceeded = configuredLimits.some((entry) => entry.check.exceeds === true);
  const anyRateLimitTight = configuredLimits.some(
    (entry) => (entry.check.utilizationPercent ?? 0) >= TIGHT_UTILIZATION_THRESHOLD,
  );

  let primaryBottleneck: BottleneckKind = 'none';
  if (exceedsContextWindow === true) {
    primaryBottleneck = 'context_window';
  } else if (exceedsMaxOutput === true) {
    primaryBottleneck = 'max_output';
  } else if (anyRateLimitExceeded && tightestLimit) {
    primaryBottleneck = tightestLimit.kind;
  } else if (exceedsLatencySla === true) {
    primaryBottleneck = 'latency_sla';
  } else if (tightestLimit && (tightestLimit.check.utilizationPercent ?? 0) > 0) {
    primaryBottleneck = tightestLimit.kind;
  }

  let status: RateLimitStatus;
  if (exceedsContextWindow === true || exceedsMaxOutput === true || anyRateLimitExceeded) {
    status = 'blocked';
  } else if (anyRateLimitTight || exceedsLatencySla === true) {
    status = 'tight';
  } else if (configuredLimits.length === 0) {
    status = 'unverified_limits';
  } else {
    status = 'ok';
  }

  // Monthly API cost via shared pricingEngine
  const hasPricingData =
    model.inputPer1M !== null &&
    model.inputPer1M !== undefined &&
    model.outputPer1M !== null &&
    model.outputPer1M !== undefined;

  let monthlyCost: number | null = null;
  let monthlyBatchCost: number | null = null;
  let supportsBatch = false;

  if (hasPricingData) {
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
    monthlyCost = syncEst.monthlyTotalCost;
    supportsBatch = syncEst.batchSupported;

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
    maxSustainablePeakRpm,
    headroomMultiplier,
    tightestUtilizationPercent,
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
    // Default 'status': fits/healthy first, then lower latency, then lower cost
    const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    const aCost = a.monthlyCost ?? Number.POSITIVE_INFINITY;
    const bCost = b.monthlyCost ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.estimatedLatencySeconds - b.estimatedLatencySeconds;
  });
}
