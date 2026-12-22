import { calculateModelCost, type LLMModel } from './pricingEngine.ts';
import type { SelfHostingToolModelData } from './toolModelData.ts';

export const DAYS_PER_MONTH = 30;
export const MAX_REQUESTS_PER_DAY = 100_000_000;
export const MAX_TOKENS_PER_REQUEST = 10_000_000;
export const MAX_GPU_COUNT = 1_024;
export const MAX_GPU_HOURLY_RATE_USD = 1_000;
export const MAX_HOURS_PER_DAY = 24;
export const MIN_HOURS_PER_DAY = 0.1;
export const MAX_OPS_OVERHEAD_USD = 1_000_000;
export const MAX_SELF_HOSTED_TOK_PER_SEC = 100_000;
export const MAX_PEAK_MULTIPLIER = 20;
export const HEADROOM_TARGET_UTILIZATION = 0.8;

const UNIT_COST_PROBE_CALLS_PER_DAY = 1_000_000;

export type SelfHostingLicenseCategory =
  | 'open_permissive'
  | 'open_restricted'
  | 'closed'
  | 'unknown';

export interface LicenseAssessment {
  category: SelfHostingLicenseCategory;
  rawLicense: string | null;
  isOpenWeightFilterEligible: boolean;
  nonCommercialOrResearch: boolean;
  label: string;
  note: string;
}

export interface SelfHostingInputs {
  requestsPerDay: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  cacheHitPercent: number;
  batchPercent: number;
  retriesPercent: number;
  gpusPerReplica: number;
  gpuHourlyRateUsd: number;
  gpuBilledHoursPerDay: number;
  trafficActiveHoursPerDay: number;
  monthlyOpsOverheadUsd: number;
  replicaTokPerSec: number;
  peakToAverageMultiplier: number;
}

export interface SelfHostingPreset {
  id: string;
  label: string;
  description: string;
  inputs: SelfHostingInputs;
}

export const DEFAULT_SELF_HOSTING_INPUTS: SelfHostingInputs = {
  requestsPerDay: 5_000,
  inputTokensPerRequest: 1_500,
  outputTokensPerRequest: 500,
  cacheHitPercent: 0,
  batchPercent: 0,
  retriesPercent: 0,
  gpusPerReplica: 2,
  gpuHourlyRateUsd: 2.5,
  gpuBilledHoursPerDay: 24,
  trafficActiveHoursPerDay: 24,
  monthlyOpsOverheadUsd: 300,
  replicaTokPerSec: 360,
  peakToAverageMultiplier: 2.5,
};

export const SELF_HOSTING_PRESETS: readonly SelfHostingPreset[] = [
  {
    id: 'single-gpu-dev',
    label: '1× GPU Replica (24h)',
    description: '1 GPU/replica @ $2.50/GPU-hr, 24h billed, 24h traffic, $200 ops, 2,500 req/day',
    inputs: {
      requestsPerDay: 2_500,
      inputTokensPerRequest: 1_500,
      outputTokensPerRequest: 500,
      cacheHitPercent: 0,
      batchPercent: 0,
      retriesPercent: 0,
      gpusPerReplica: 1,
      gpuHourlyRateUsd: 2.5,
      gpuBilledHoursPerDay: 24,
      trafficActiveHoursPerDay: 24,
      monthlyOpsOverheadUsd: 200,
      replicaTokPerSec: 200,
      peakToAverageMultiplier: 2.5,
    },
  },
  {
    id: 'prod-2gpu',
    label: '2× GPU Replica (Business Hours)',
    description: '2 GPUs/replica @ $3.00/GPU-hr, 24h billed, 12h business traffic, $500 ops, 15,000 req/day',
    inputs: {
      requestsPerDay: 15_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 600,
      cacheHitPercent: 20,
      batchPercent: 0,
      retriesPercent: 5,
      gpusPerReplica: 2,
      gpuHourlyRateUsd: 3.0,
      gpuBilledHoursPerDay: 24,
      trafficActiveHoursPerDay: 12,
      monthlyOpsOverheadUsd: 500,
      replicaTokPerSec: 500,
      peakToAverageMultiplier: 3,
    },
  },
  {
    id: 'high-vol-8gpu',
    label: '8× GPU Replica (High-Volume)',
    description: '8 GPUs/replica @ $3.00/GPU-hr, 24h billed, 24h traffic, $1,500 ops, 80,000 req/day',
    inputs: {
      requestsPerDay: 80_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 500,
      cacheHitPercent: 30,
      batchPercent: 0,
      retriesPercent: 5,
      gpusPerReplica: 8,
      gpuHourlyRateUsd: 3.0,
      gpuBilledHoursPerDay: 24,
      trafficActiveHoursPerDay: 24,
      monthlyOpsOverheadUsd: 1_500,
      replicaTokPerSec: 2_400,
      peakToAverageMultiplier: 2.5,
    },
  },
  {
    id: 'scheduled-batch',
    label: 'Scheduled 8h/day Node',
    description: '2 GPUs/replica @ $2.20/GPU-hr, 8h billed & 8h scheduled batch window, $250 ops',
    inputs: {
      requestsPerDay: 10_000,
      inputTokensPerRequest: 2_500,
      outputTokensPerRequest: 500,
      cacheHitPercent: 0,
      batchPercent: 100,
      retriesPercent: 0,
      gpusPerReplica: 2,
      gpuHourlyRateUsd: 2.2,
      gpuBilledHoursPerDay: 8,
      trafficActiveHoursPerDay: 8,
      monthlyOpsOverheadUsd: 250,
      replicaTokPerSec: 1_600,
      peakToAverageMultiplier: 1.5,
    },
  },
] as const;

export type CapacityStatus = 'ok' | 'tight' | 'exceeded';
export type CheaperOption = 'self-hosted' | 'api' | 'tie' | 'unavailable';
export type BreakEvenStatus = 'feasible' | 'immediate' | 'no_feasible_breakeven' | 'unavailable';

export interface SelfHostingResult {
  inputs: SelfHostingInputs;
  license: LicenseAssessment;
  hasApiPricing: boolean;
  exceedsContextWindow: boolean | null;
  triggersLongContextMultiplier: boolean;
  activeContextTierLabel: string;
  monthlyRequests: number;
  effectiveMonthlyRequests: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  totalMonthlyTokens: number;
  apiMonthlyCostUsd: number | null;
  apiBaseMonthlyCostUsd: number | null;
  apiCostPer1MBlendedTokens: number | null;
  apiCostPerRequestUsd: number | null;
  unitApiCostPerLogicalRequestUsd: number | null;
  batchApplied: boolean;
  cacheApplied: boolean;
  // Single-replica (1x) infrastructure & cost
  singleReplicaMonthlyComputeCostUsd: number;
  monthlyOpsOverheadUsd: number;
  singleReplicaMonthlyTotalCostUsd: number;
  singleReplicaCostPer1MBlendedTokens: number | null;
  singleReplicaCostPerRequestUsd: number | null;
  singleReplicaSavingsUsd: number | null;
  singleReplicaCheaperOption: CheaperOption;
  // Throughput & utilization separation
  replicaTokPerSec: number;
  impliedTokPerSecPerGpu: number;
  avgTokensPerSecRequired: number;
  peakTokensPerSecRequired: number;
  singleReplicaPeakUtilizationPercent: number;
  capacityStatus: CapacityStatus;
  maxLogicalRequestsPerDayPerReplica: number | null;
  maxMonthlyApiValuePerReplicaUsd: number | null;
  // Replica-scaled (capacity-adjusted) cluster
  requiredReplicas: number;
  recommendedReplicasWithHeadroom: number;
  totalGpusRequired: number;
  totalClusterTokPerSec: number;
  clusterPeakUtilizationPercent: number;
  clusterPeakHeadroomPercent: number;
  scaledHeadroomTight: boolean;
  gpuRentalUptimePercent: number;
  averageInferenceUtilizationOverBilledHoursPercent: number;
  scaledMonthlyComputeCostUsd: number;
  scaledSelfHostedMonthlyCostUsd: number;
  scaledCostPer1MBlendedTokens: number | null;
  scaledCostPerRequestUsd: number | null;
  scaledMonthlySavingsWithSelfHostingUsd: number | null;
  scaledCheaperOption: CheaperOption;
  // Break-even: fixed 1-replica theoretical vs capacity-adjusted replica-scaled
  fixedBreakEvenStatus: BreakEvenStatus;
  fixedBreakEvenRequestsPerDay: number | null;
  fixedBreakEvenMonthlyRequests: number | null;
  fixedBreakEvenMonthlyTokens: number | null;
  fixedBreakEvenFitsSingleReplica: boolean | null;
  capacityAdjustedBreakEvenStatus: BreakEvenStatus;
  capacityAdjustedBreakEvenReason: string | null;
  capacityAdjustedBreakEvenReplicas: number | null;
  capacityAdjustedBreakEvenRequestsPerDay: number | null;
  capacityAdjustedBreakEvenMonthlyRequests: number | null;
  capacityAdjustedBreakEvenMonthlyTokens: number | null;
  warnings: string[];
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSelfHostingInputs(raw: Partial<SelfHostingInputs>): SelfHostingInputs {
  return {
    requestsPerDay: Math.round(
      clamp(
        raw.requestsPerDay ?? DEFAULT_SELF_HOSTING_INPUTS.requestsPerDay,
        0,
        MAX_REQUESTS_PER_DAY,
        DEFAULT_SELF_HOSTING_INPUTS.requestsPerDay
      )
    ),
    inputTokensPerRequest: Math.round(
      clamp(
        raw.inputTokensPerRequest ?? DEFAULT_SELF_HOSTING_INPUTS.inputTokensPerRequest,
        0,
        MAX_TOKENS_PER_REQUEST,
        DEFAULT_SELF_HOSTING_INPUTS.inputTokensPerRequest
      )
    ),
    outputTokensPerRequest: Math.round(
      clamp(
        raw.outputTokensPerRequest ?? DEFAULT_SELF_HOSTING_INPUTS.outputTokensPerRequest,
        0,
        MAX_TOKENS_PER_REQUEST,
        DEFAULT_SELF_HOSTING_INPUTS.outputTokensPerRequest
      )
    ),
    cacheHitPercent: clamp(
      raw.cacheHitPercent ?? DEFAULT_SELF_HOSTING_INPUTS.cacheHitPercent,
      0,
      100,
      DEFAULT_SELF_HOSTING_INPUTS.cacheHitPercent
    ),
    batchPercent: clamp(
      raw.batchPercent ?? DEFAULT_SELF_HOSTING_INPUTS.batchPercent,
      0,
      100,
      DEFAULT_SELF_HOSTING_INPUTS.batchPercent
    ),
    retriesPercent: clamp(
      raw.retriesPercent ?? DEFAULT_SELF_HOSTING_INPUTS.retriesPercent,
      0,
      100,
      DEFAULT_SELF_HOSTING_INPUTS.retriesPercent
    ),
    gpusPerReplica: Math.round(
      clamp(
        raw.gpusPerReplica ?? DEFAULT_SELF_HOSTING_INPUTS.gpusPerReplica,
        1,
        MAX_GPU_COUNT,
        DEFAULT_SELF_HOSTING_INPUTS.gpusPerReplica
      )
    ),
    gpuHourlyRateUsd: clamp(
      raw.gpuHourlyRateUsd ?? DEFAULT_SELF_HOSTING_INPUTS.gpuHourlyRateUsd,
      0,
      MAX_GPU_HOURLY_RATE_USD,
      DEFAULT_SELF_HOSTING_INPUTS.gpuHourlyRateUsd
    ),
    gpuBilledHoursPerDay: clamp(
      raw.gpuBilledHoursPerDay ?? DEFAULT_SELF_HOSTING_INPUTS.gpuBilledHoursPerDay,
      MIN_HOURS_PER_DAY,
      MAX_HOURS_PER_DAY,
      DEFAULT_SELF_HOSTING_INPUTS.gpuBilledHoursPerDay
    ),
    trafficActiveHoursPerDay: clamp(
      raw.trafficActiveHoursPerDay ?? DEFAULT_SELF_HOSTING_INPUTS.trafficActiveHoursPerDay,
      MIN_HOURS_PER_DAY,
      MAX_HOURS_PER_DAY,
      DEFAULT_SELF_HOSTING_INPUTS.trafficActiveHoursPerDay
    ),
    monthlyOpsOverheadUsd: clamp(
      raw.monthlyOpsOverheadUsd ?? DEFAULT_SELF_HOSTING_INPUTS.monthlyOpsOverheadUsd,
      0,
      MAX_OPS_OVERHEAD_USD,
      DEFAULT_SELF_HOSTING_INPUTS.monthlyOpsOverheadUsd
    ),
    replicaTokPerSec: clamp(
      raw.replicaTokPerSec ?? DEFAULT_SELF_HOSTING_INPUTS.replicaTokPerSec,
      1,
      MAX_SELF_HOSTED_TOK_PER_SEC,
      DEFAULT_SELF_HOSTING_INPUTS.replicaTokPerSec
    ),
    peakToAverageMultiplier: clamp(
      raw.peakToAverageMultiplier ?? DEFAULT_SELF_HOSTING_INPUTS.peakToAverageMultiplier,
      1,
      MAX_PEAK_MULTIPLIER,
      DEFAULT_SELF_HOSTING_INPUTS.peakToAverageMultiplier
    ),
  };
}

const STRICT_PERMISSIVE_LICENSE_PATTERN =
  /^(?:open[- ]?weights\s*\(\s*)?(?:apache[- ]?2(?:\.0)?|mit(?:\s+license)?|bsd[- ]?[23][- ]?clause|isc)(?:\s*\))?$/i;

const NON_COMMERCIAL_OR_RESEARCH_PATTERN =
  /(non[- ]?commercial|cc[- ]?by[- ]?nc|research|non[- ]?production)/i;

const CLOSED_LICENSE_PATTERN =
  /^(?:proprietary|closed|closed[- ]?source|commercial|api[- ]?only)$/i;

const UNKNOWN_LICENSE_PATTERN = /^(?:unknown|unspecified|n\/a|none|tbd)$/i;

const KNOWN_OPEN_CUSTOM_PATTERN =
  /(?:modified\s+mit|community\s+license|gemma\s+terms\s+of\s+use|open[- ]?weights|openmdw|qwen\s+license\s+agreement|deepseek\s+model\s+license)/i;

export function classifySelfHostingLicense(
  licenseLabel: string | null | undefined,
  weightAccessFlag?: 'Open' | 'Closed' | null
): LicenseAssessment {
  const trimmed = typeof licenseLabel === 'string' ? licenseLabel.trim() : '';

  // 1. Missing or explicitly unknown license label -> conservative unknown
  if (!trimmed || UNKNOWN_LICENSE_PATTERN.test(trimmed)) {
    return {
      category: 'unknown',
      rawLicense: trimmed || null,
      isOpenWeightFilterEligible: false,
      nonCommercialOrResearch: false,
      label: 'License unknown (Unverified)',
      note: 'Catalog does not list a verified license for this model. Treated conservatively: do not assume weights are downloadable or commercially self-hostable.',
    };
  }

  // 2. Explicit closed / proprietary / API-only labels
  if (CLOSED_LICENSE_PATTERN.test(trimmed)) {
    return {
      category: 'closed',
      rawLicense: trimmed,
      isOpenWeightFilterEligible: false,
      nonCommercialOrResearch: false,
      label: `${trimmed} (API-only)`,
      note: 'Proprietary or closed-weight models cannot be self-hosted. Use this view only to compare this model’s API spend against your own open-weight infrastructure budget.',
    };
  }

  // 3. Explicit non-commercial / research / non-production restrictions (check before permissive)
  if (NON_COMMERCIAL_OR_RESEARCH_PATTERN.test(trimmed)) {
    return {
      category: 'open_restricted',
      rawLicense: trimmed,
      isOpenWeightFilterEligible: true,
      nonCommercialOrResearch: true,
      label: `${trimmed} (Restricted — Non-Commercial / Research)`,
      note: `Catalog license (${trimmed}) indicates non-commercial, research, or non-production restrictions. Confirm commercial rights before self-hosting in production.`,
    };
  }

  // 4. Unmodified OSI permissive open-weight licenses (Apache-2.0, MIT, BSD, ISC)
  // Guard: if catalog explicitly flags weightAccess as Closed, do not claim open weights.
  if (STRICT_PERMISSIVE_LICENSE_PATTERN.test(trimmed) && weightAccessFlag !== 'Closed') {
    return {
      category: 'open_permissive',
      rawLicense: trimmed,
      isOpenWeightFilterEligible: true,
      nonCommercialOrResearch: false,
      label: `${trimmed} (Open weights — Permissive)`,
      note: `Catalog lists ${trimmed}. Permissive open weights still require verifying upstream notice/attribution terms and actual hardware/VRAM compatibility before deployment.`,
    };
  }

  // 5. Known custom / community / modified open-weight licenses (e.g., Modified MIT, Llama Community, Gemma Terms, generic Open Weights)
  if (KNOWN_OPEN_CUSTOM_PATTERN.test(trimmed) || weightAccessFlag === 'Open') {
    return {
      category: 'open_restricted',
      rawLicense: trimmed,
      isOpenWeightFilterEligible: true,
      nonCommercialOrResearch: false,
      label: `${trimmed} (Open weights — Custom / Restricted Terms)`,
      note: `Catalog lists ${trimmed}, which carries custom, community, attribution, acceptable-use, or unspecified terms rather than a standard permissive OSI license. Verify commercial self-hosting rights and hardware compatibility before deploying.`,
    };
  }

  // 6. Fallback for unrecognized custom license strings without open-weight verification -> conservative unknown
  return {
    category: 'unknown',
    rawLicense: trimmed,
    isOpenWeightFilterEligible: false,
    nonCommercialOrResearch: false,
    label: `${trimmed} (Unverified for self-hosting)`,
    note: `Catalog lists "${trimmed}" without verified open-weight access. Treated conservatively: verify whether weights are publicly downloadable and licensed for commercial self-hosting.`,
  };
}

function resolveCheaperOption(savingsWithSelfHosting: number | null): CheaperOption {
  if (savingsWithSelfHosting === null || !Number.isFinite(savingsWithSelfHosting)) {
    return 'unavailable';
  }
  if (Math.abs(savingsWithSelfHosting) < 0.005) return 'tie';
  return savingsWithSelfHosting > 0 ? 'self-hosted' : 'api';
}

export function calculateSelfHostingComparison(
  model: SelfHostingToolModelData | LLMModel,
  rawInputs: Partial<SelfHostingInputs>
): SelfHostingResult {
  const inputs = sanitizeSelfHostingInputs(rawInputs);

  const licenseLabel = 'licenseLabel' in model ? model.licenseLabel : null;
  const weightAccessFlag =
    'license' in model && (model.license === 'Open' || model.license === 'Closed')
      ? model.license
      : null;
  const license = classifySelfHostingLicense(licenseLabel, weightAccessFlag);

  const retryFactor = 1 + inputs.retriesPercent / 100;
  const monthlyRequests = inputs.requestsPerDay * DAYS_PER_MONTH;
  const effectiveMonthlyRequests = monthlyRequests * retryFactor;
  const tokensPerEffectiveRequest = inputs.inputTokensPerRequest + inputs.outputTokensPerRequest;
  const monthlyInputTokens = effectiveMonthlyRequests * inputs.inputTokensPerRequest;
  const monthlyOutputTokens = effectiveMonthlyRequests * inputs.outputTokensPerRequest;
  const totalMonthlyTokens = monthlyInputTokens + monthlyOutputTokens;

  const apiEstimate = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerRequest,
    outputTokensPerCall: inputs.outputTokensPerRequest,
    callsPerDay: inputs.requestsPerDay,
    cacheHitPercent: inputs.cacheHitPercent,
    batchPercent: inputs.batchPercent,
    retriesPercent: inputs.retriesPercent,
  });

  const apiBaseEstimate = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerRequest,
    outputTokensPerCall: inputs.outputTokensPerRequest,
    callsPerDay: inputs.requestsPerDay,
    cacheHitPercent: 0,
    batchPercent: 0,
    retriesPercent: inputs.retriesPercent,
  });

  const hasApiPricing = apiEstimate.hasPricingData && apiEstimate.monthlyTotalCost !== null;
  const apiMonthlyCostUsd = hasApiPricing ? apiEstimate.monthlyTotalCost : null;
  const apiBaseMonthlyCostUsd =
    apiBaseEstimate.hasPricingData && apiBaseEstimate.monthlyTotalCost !== null
      ? apiBaseEstimate.monthlyTotalCost
      : null;

  const batchApplied = inputs.batchPercent > 0 && apiEstimate.batchSupported;
  const cacheApplied = inputs.cacheHitPercent > 0 && apiEstimate.cacheReadRatePer1M !== null;

  const apiCostPer1MBlendedTokens =
    hasApiPricing && apiMonthlyCostUsd !== null && totalMonthlyTokens > 0
      ? (apiMonthlyCostUsd / totalMonthlyTokens) * 1_000_000
      : null;
  const apiCostPerRequestUsd =
    hasApiPricing && apiMonthlyCostUsd !== null && monthlyRequests > 0
      ? apiMonthlyCostUsd / monthlyRequests
      : null;

  // High-precision API cost per logical request (including retries, cache, batch, and long-context tier)
  // Probing at 1M calls/day (30M monthly calls) avoids 6-decimal roundMoney truncation on low-cost models.
  let unitApiCostPerLogicalRequestUsd: number | null = null;
  if (hasApiPricing) {
    if (tokensPerEffectiveRequest === 0) {
      unitApiCostPerLogicalRequestUsd = 0;
    } else {
      const probe = calculateModelCost(model, {
        inputTokensPerCall: inputs.inputTokensPerRequest,
        outputTokensPerCall: inputs.outputTokensPerRequest,
        callsPerDay: UNIT_COST_PROBE_CALLS_PER_DAY,
        cacheHitPercent: inputs.cacheHitPercent,
        batchPercent: inputs.batchPercent,
        retriesPercent: inputs.retriesPercent,
      });
      if (probe.hasPricingData && probe.monthlyTotalCost !== null && probe.monthlyCalls > 0) {
        unitApiCostPerLogicalRequestUsd = probe.monthlyTotalCost / probe.monthlyCalls;
      }
    }
  }

  // Single-replica (1x) GPU compute & total cost
  const singleReplicaMonthlyComputeCostUsd =
    inputs.gpusPerReplica * inputs.gpuHourlyRateUsd * inputs.gpuBilledHoursPerDay * DAYS_PER_MONTH;
  const singleReplicaMonthlyTotalCostUsd =
    singleReplicaMonthlyComputeCostUsd + inputs.monthlyOpsOverheadUsd;

  const singleReplicaCostPer1MBlendedTokens =
    totalMonthlyTokens > 0 ? (singleReplicaMonthlyTotalCostUsd / totalMonthlyTokens) * 1_000_000 : null;
  const singleReplicaCostPerRequestUsd =
    monthlyRequests > 0 ? singleReplicaMonthlyTotalCostUsd / monthlyRequests : null;

  const singleReplicaSavingsUsd =
    apiMonthlyCostUsd !== null ? apiMonthlyCostUsd - singleReplicaMonthlyTotalCostUsd : null;
  const singleReplicaCheaperOption = resolveCheaperOption(singleReplicaSavingsUsd);

  // Throughput, traffic demand, and replica scaling
  const replicaTokPerSec = inputs.replicaTokPerSec;
  const impliedTokPerSecPerGpu = replicaTokPerSec / inputs.gpusPerReplica;
  const trafficActiveSecondsPerDay = inputs.trafficActiveHoursPerDay * 3600;
  const gpuBilledSecondsPerDay = inputs.gpuBilledHoursPerDay * 3600;

  const dailyEffectiveTokens = inputs.requestsPerDay * retryFactor * tokensPerEffectiveRequest;
  const avgTokensPerSecRequired =
    trafficActiveSecondsPerDay > 0 ? dailyEffectiveTokens / trafficActiveSecondsPerDay : 0;
  const peakTokensPerSecRequired = avgTokensPerSecRequired * inputs.peakToAverageMultiplier;
  const singleReplicaPeakUtilizationPercent =
    replicaTokPerSec > 0 ? (peakTokensPerSecRequired / replicaTokPerSec) * 100 : 0;

  const capacityStatus: CapacityStatus =
    singleReplicaPeakUtilizationPercent > 100
      ? 'exceeded'
      : singleReplicaPeakUtilizationPercent > HEADROOM_TARGET_UTILIZATION * 100
      ? 'tight'
      : 'ok';

  const requiredReplicas =
    peakTokensPerSecRequired > 0
      ? Math.max(1, Math.ceil(peakTokensPerSecRequired / replicaTokPerSec))
      : 1;
  const recommendedReplicasWithHeadroom =
    peakTokensPerSecRequired > 0
      ? Math.max(
          1,
          Math.ceil(peakTokensPerSecRequired / (replicaTokPerSec * HEADROOM_TARGET_UTILIZATION))
        )
      : 1;

  const totalGpusRequired = inputs.gpusPerReplica * requiredReplicas;
  const totalClusterTokPerSec = replicaTokPerSec * requiredReplicas;
  const clusterPeakUtilizationPercent =
    totalClusterTokPerSec > 0 ? (peakTokensPerSecRequired / totalClusterTokPerSec) * 100 : 0;
  const clusterPeakHeadroomPercent = Math.max(0, 100 - clusterPeakUtilizationPercent);
  const scaledHeadroomTight = clusterPeakUtilizationPercent > HEADROOM_TARGET_UTILIZATION * 100;

  const gpuRentalUptimePercent = (inputs.gpuBilledHoursPerDay / MAX_HOURS_PER_DAY) * 100;
  const totalClusterDailyBilledTokenCapacity = totalClusterTokPerSec * gpuBilledSecondsPerDay;
  const averageInferenceUtilizationOverBilledHoursPercent =
    totalClusterDailyBilledTokenCapacity > 0
      ? (dailyEffectiveTokens / totalClusterDailyBilledTokenCapacity) * 100
      : 0;

  // Scaled cluster cost: totalGpusRequired * rate * billedHours * 30 + fixed monthly ops overhead
  const scaledMonthlyComputeCostUsd =
    totalGpusRequired * inputs.gpuHourlyRateUsd * inputs.gpuBilledHoursPerDay * DAYS_PER_MONTH;
  const scaledSelfHostedMonthlyCostUsd = scaledMonthlyComputeCostUsd + inputs.monthlyOpsOverheadUsd;
  const scaledCostPer1MBlendedTokens =
    totalMonthlyTokens > 0 ? (scaledSelfHostedMonthlyCostUsd / totalMonthlyTokens) * 1_000_000 : null;
  const scaledCostPerRequestUsd =
    monthlyRequests > 0 ? scaledSelfHostedMonthlyCostUsd / monthlyRequests : null;

  const scaledMonthlySavingsWithSelfHostingUsd =
    apiMonthlyCostUsd !== null ? apiMonthlyCostUsd - scaledSelfHostedMonthlyCostUsd : null;
  const scaledCheaperOption = resolveCheaperOption(scaledMonthlySavingsWithSelfHostingUsd);

  // Per-replica sustainable logical request capacity (at 100% peak throughput)
  const effectiveTokensPerLogicalRequest = retryFactor * tokensPerEffectiveRequest;
  const maxLogicalRequestsPerDayPerReplica =
    effectiveTokensPerLogicalRequest > 0
      ? (replicaTokPerSec * trafficActiveSecondsPerDay) /
        (inputs.peakToAverageMultiplier * effectiveTokensPerLogicalRequest)
      : null;

  const maxMonthlyApiValuePerReplicaUsd =
    maxLogicalRequestsPerDayPerReplica !== null && unitApiCostPerLogicalRequestUsd !== null
      ? DAYS_PER_MONTH * unitApiCostPerLogicalRequestUsd * maxLogicalRequestsPerDayPerReplica
      : null;

  // 1. Fixed-capacity (1-replica) theoretical break-even
  let fixedBreakEvenStatus: BreakEvenStatus = 'unavailable';
  let fixedBreakEvenMonthlyRequests: number | null = null;
  let fixedBreakEvenRequestsPerDay: number | null = null;
  let fixedBreakEvenMonthlyTokens: number | null = null;
  let fixedBreakEvenFitsSingleReplica: boolean | null = null;

  // 2. Capacity-adjusted (replica-scaled) break-even
  let capacityAdjustedBreakEvenStatus: BreakEvenStatus = 'unavailable';
  let capacityAdjustedBreakEvenReason: string | null = null;
  let capacityAdjustedBreakEvenReplicas: number | null = null;
  let capacityAdjustedBreakEvenMonthlyRequests: number | null = null;
  let capacityAdjustedBreakEvenRequestsPerDay: number | null = null;
  let capacityAdjustedBreakEvenMonthlyTokens: number | null = null;

  if (!hasApiPricing || unitApiCostPerLogicalRequestUsd === null) {
    fixedBreakEvenStatus = 'unavailable';
    capacityAdjustedBreakEvenStatus = 'unavailable';
    capacityAdjustedBreakEvenReason = 'Catalog API pricing is missing or unavailable for this model.';
  } else if (singleReplicaMonthlyTotalCostUsd === 0) {
    if (unitApiCostPerLogicalRequestUsd > 0) {
      fixedBreakEvenStatus = 'immediate';
      fixedBreakEvenMonthlyRequests = 0;
      fixedBreakEvenRequestsPerDay = 0;
      fixedBreakEvenMonthlyTokens = 0;
      fixedBreakEvenFitsSingleReplica = true;

      capacityAdjustedBreakEvenStatus = 'immediate';
      capacityAdjustedBreakEvenReplicas = 1;
      capacityAdjustedBreakEvenMonthlyRequests = 0;
      capacityAdjustedBreakEvenRequestsPerDay = 0;
      capacityAdjustedBreakEvenMonthlyTokens = 0;
      capacityAdjustedBreakEvenReason =
        'Self-hosted cost is $0/mo while API cost is positive, so self-hosting is cheaper at any positive volume.';
    } else {
      fixedBreakEvenStatus = 'no_feasible_breakeven';
      capacityAdjustedBreakEvenStatus = 'no_feasible_breakeven';
      capacityAdjustedBreakEvenReason =
        'Both API unit cost and self-hosted cost are $0/mo (tied at all volumes).';
    }
  } else if (unitApiCostPerLogicalRequestUsd <= 0) {
    fixedBreakEvenStatus = 'no_feasible_breakeven';
    capacityAdjustedBreakEvenStatus = 'no_feasible_breakeven';
    capacityAdjustedBreakEvenReason =
      tokensPerEffectiveRequest === 0
        ? 'Tokens per request is 0, so API spend is $0 and cannot recover fixed self-hosting costs.'
        : 'API unit cost is $0/request for this model, so positive self-hosting costs have no break-even point.';
  } else {
    const rawFixedMonthlyReq = singleReplicaMonthlyTotalCostUsd / unitApiCostPerLogicalRequestUsd;
    const rawFixedReqPerDay = rawFixedMonthlyReq / DAYS_PER_MONTH;
    if (!Number.isFinite(rawFixedMonthlyReq) || !Number.isFinite(rawFixedReqPerDay)) {
      fixedBreakEvenStatus = 'no_feasible_breakeven';
      capacityAdjustedBreakEvenStatus = 'no_feasible_breakeven';
      capacityAdjustedBreakEvenReason =
        'API unit cost is too small to reach a finite break-even volume.';
    } else {
      fixedBreakEvenStatus = 'feasible';
      fixedBreakEvenMonthlyRequests = rawFixedMonthlyReq;
      fixedBreakEvenRequestsPerDay = rawFixedReqPerDay;
      fixedBreakEvenMonthlyTokens = rawFixedMonthlyReq * effectiveTokensPerLogicalRequest;

      const fitsSingle =
        maxLogicalRequestsPerDayPerReplica === null ||
        rawFixedReqPerDay <= maxLogicalRequestsPerDayPerReplica * (1 + 1e-9);
      fixedBreakEvenFitsSingleReplica = fitsSingle;

      if (fitsSingle) {
        capacityAdjustedBreakEvenStatus = 'feasible';
        capacityAdjustedBreakEvenReplicas = 1;
        capacityAdjustedBreakEvenMonthlyRequests = fixedBreakEvenMonthlyRequests;
        capacityAdjustedBreakEvenRequestsPerDay = fixedBreakEvenRequestsPerDay;
        capacityAdjustedBreakEvenMonthlyTokens = fixedBreakEvenMonthlyTokens;
      } else if (maxMonthlyApiValuePerReplicaUsd !== null) {
        const netMonthlySurplusPerReplica =
          maxMonthlyApiValuePerReplicaUsd - singleReplicaMonthlyComputeCostUsd;
        if (netMonthlySurplusPerReplica <= 0) {
          capacityAdjustedBreakEvenStatus = 'no_feasible_breakeven';
          capacityAdjustedBreakEvenReason = `No feasible replica-scaled break-even: at 100% peak throughput, each replica's GPU compute ($${singleReplicaMonthlyComputeCostUsd.toFixed(2)}/mo) equals or exceeds the max API spend it can displace ($${maxMonthlyApiValuePerReplicaUsd.toFixed(2)}/mo).`;
        } else {
          const kStar = Math.max(1, Math.ceil(inputs.monthlyOpsOverheadUsd / netMonthlySurplusPerReplica));
          const capMonthlyReq =
            (kStar * singleReplicaMonthlyComputeCostUsd + inputs.monthlyOpsOverheadUsd) /
            unitApiCostPerLogicalRequestUsd;
          const capReqPerDay = capMonthlyReq / DAYS_PER_MONTH;
          if (!Number.isFinite(kStar) || !Number.isFinite(capReqPerDay) || kStar > 1_000_000) {
            capacityAdjustedBreakEvenStatus = 'no_feasible_breakeven';
            capacityAdjustedBreakEvenReason =
              'Marginal surplus per replica is too small to amortize fixed monthly ops overhead within a practical cluster size.';
          } else {
            capacityAdjustedBreakEvenStatus = 'feasible';
            capacityAdjustedBreakEvenReplicas = kStar;
            capacityAdjustedBreakEvenMonthlyRequests = capMonthlyReq;
            capacityAdjustedBreakEvenRequestsPerDay = capReqPerDay;
            capacityAdjustedBreakEvenMonthlyTokens = capMonthlyReq * effectiveTokensPerLogicalRequest;
          }
        }
      }
    }
  }

  // Warnings & disclosures
  const warnings: string[] = [];
  if (!hasApiPricing) {
    warnings.push(
      `${model.name} does not have complete catalog API pricing; API spend and break-even comparisons are unavailable.`
    );
  }
  if (license.category === 'closed') {
    warnings.push(
      `${model.name} is listed as ${license.label}. You cannot self-host its weights; this compares its API spend against your own open-weight infrastructure budget.`
    );
  } else if (license.category === 'unknown') {
    warnings.push(
      `${model.name} has an unverified or unknown license (${license.rawLicense ?? 'missing'}). Do not assume weights are downloadable or licensed for self-hosting.`
    );
  } else if (license.category === 'open_restricted') {
    warnings.push(
      license.nonCommercialOrResearch
        ? `${model.name} has a non-commercial/research license (${license.rawLicense}). Confirm commercial/production eligibility before self-hosting.`
        : `${model.name} uses custom/community terms (${license.rawLicense}). Verify MAU caps, attribution, and commercial self-hosting clauses before deploying.`
    );
  }
  if (inputs.gpuBilledHoursPerDay < inputs.trafficActiveHoursPerDay) {
    warnings.push(
      `GPU billed uptime (${inputs.gpuBilledHoursPerDay} h/day) is shorter than your active traffic window (${inputs.trafficActiveHoursPerDay} h/day). Live traffic requires GPU uptime ≥ traffic window unless requests are queued offline.`
    );
  }
  if (apiEstimate.exceedsContextWindow === true) {
    warnings.push(
      `Combined input + output (${tokensPerEffectiveRequest.toLocaleString('en-US')} tokens) exceeds ${model.name}'s documented context window (${model.contextWindow ?? 'unknown'}).`
    );
  }
  if (apiEstimate.triggersLongContextMultiplier) {
    warnings.push(
      `Input length triggers ${model.name}'s ${apiEstimate.activeContextTierLabel} pricing tier.`
    );
  }
  if (inputs.batchPercent > 0 && !batchApplied) {
    warnings.push(
      `${model.name} does not list a verified Batch API discount in the catalog; standard API pricing is used.`
    );
  }
  if (inputs.cacheHitPercent > 0 && !cacheApplied) {
    warnings.push(
      `${model.name} does not list a verified cached-input rate in the catalog; uncached input pricing is used.`
    );
  }
  if (capacityStatus === 'exceeded') {
    warnings.push(
      `Peak demand (${peakTokensPerSecRequired.toFixed(1)} tok/s) exceeds 1× replica capacity (${replicaTokPerSec} tok/s). Requires at least ${requiredReplicas}× replicas (${totalGpusRequired} total GPUs, est. $${scaledSelfHostedMonthlyCostUsd.toFixed(2)}/mo compute + fixed ops).`
    );
  } else if (capacityStatus === 'tight') {
    warnings.push(
      `1× replica peak utilization is ${singleReplicaPeakUtilizationPercent.toFixed(1)}% (>80%). Consider ${recommendedReplicasWithHeadroom}× replicas for ≥20% queuing/failover headroom.`
    );
  }
  if (requiredReplicas > 1 && scaledHeadroomTight) {
    warnings.push(
      `Even at ${requiredReplicas}× replicas, scaled cluster peak utilization is ${clusterPeakUtilizationPercent.toFixed(1)}% (>80%). Consider ${recommendedReplicasWithHeadroom}× replicas for ≥20% headroom.`
    );
  }
  if (
    capacityAdjustedBreakEvenStatus === 'no_feasible_breakeven' &&
    capacityAdjustedBreakEvenReason &&
    fixedBreakEvenStatus === 'feasible'
  ) {
    warnings.push(capacityAdjustedBreakEvenReason);
  }

  return {
    inputs,
    license,
    hasApiPricing,
    exceedsContextWindow: apiEstimate.exceedsContextWindow,
    triggersLongContextMultiplier: apiEstimate.triggersLongContextMultiplier,
    activeContextTierLabel: apiEstimate.activeContextTierLabel,
    monthlyRequests,
    effectiveMonthlyRequests,
    monthlyInputTokens,
    monthlyOutputTokens,
    totalMonthlyTokens,
    apiMonthlyCostUsd,
    apiBaseMonthlyCostUsd,
    apiCostPer1MBlendedTokens,
    apiCostPerRequestUsd,
    unitApiCostPerLogicalRequestUsd,
    batchApplied,
    cacheApplied,
    singleReplicaMonthlyComputeCostUsd,
    monthlyOpsOverheadUsd: inputs.monthlyOpsOverheadUsd,
    singleReplicaMonthlyTotalCostUsd,
    singleReplicaCostPer1MBlendedTokens,
    singleReplicaCostPerRequestUsd,
    singleReplicaSavingsUsd,
    singleReplicaCheaperOption,
    replicaTokPerSec,
    impliedTokPerSecPerGpu,
    avgTokensPerSecRequired,
    peakTokensPerSecRequired,
    singleReplicaPeakUtilizationPercent,
    capacityStatus,
    maxLogicalRequestsPerDayPerReplica,
    maxMonthlyApiValuePerReplicaUsd,
    requiredReplicas,
    recommendedReplicasWithHeadroom,
    totalGpusRequired,
    totalClusterTokPerSec,
    clusterPeakUtilizationPercent,
    clusterPeakHeadroomPercent,
    scaledHeadroomTight,
    gpuRentalUptimePercent,
    averageInferenceUtilizationOverBilledHoursPercent,
    scaledMonthlyComputeCostUsd,
    scaledSelfHostedMonthlyCostUsd,
    scaledCostPer1MBlendedTokens,
    scaledCostPerRequestUsd,
    scaledMonthlySavingsWithSelfHostingUsd,
    scaledCheaperOption,
    fixedBreakEvenStatus,
    fixedBreakEvenRequestsPerDay,
    fixedBreakEvenMonthlyRequests,
    fixedBreakEvenMonthlyTokens,
    fixedBreakEvenFitsSingleReplica,
    capacityAdjustedBreakEvenStatus,
    capacityAdjustedBreakEvenReason,
    capacityAdjustedBreakEvenReplicas,
    capacityAdjustedBreakEvenRequestsPerDay,
    capacityAdjustedBreakEvenMonthlyRequests,
    capacityAdjustedBreakEvenMonthlyTokens,
    warnings,
  };
}
