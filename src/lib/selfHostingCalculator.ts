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

export type SelfHostingLicenseCategory = 'permissive' | 'restricted' | 'proprietary';

export interface LicenseAssessment {
  category: SelfHostingLicenseCategory;
  rawLicense: string | null;
  label: string;
  note: string;
}

export interface SelfHostingInputs {
  requestsPerDay: number;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  cacheHitPercent: number;
  useBatchApi: boolean;
  gpuCount: number;
  gpuHourlyRateUsd: number;
  hoursPerDay: number;
  monthlyOpsOverheadUsd: number;
  selfHostedTokPerSec: number;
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
  useBatchApi: false,
  gpuCount: 2,
  gpuHourlyRateUsd: 2.5,
  hoursPerDay: 24,
  monthlyOpsOverheadUsd: 300,
  selfHostedTokPerSec: 180,
  peakToAverageMultiplier: 2.5,
};

export const SELF_HOSTING_PRESETS: readonly SelfHostingPreset[] = [
  {
    id: 'single-gpu-dev',
    label: '1× GPU Always-On',
    description: '1× GPU @ $2.50/hr, 24h/day, $200 ops, 2,500 req/day',
    inputs: {
      requestsPerDay: 2_500,
      inputTokensPerRequest: 1_500,
      outputTokensPerRequest: 500,
      cacheHitPercent: 0,
      useBatchApi: false,
      gpuCount: 1,
      gpuHourlyRateUsd: 2.5,
      hoursPerDay: 24,
      monthlyOpsOverheadUsd: 200,
      selfHostedTokPerSec: 100,
      peakToAverageMultiplier: 2.5,
    },
  },
  {
    id: 'prod-2gpu',
    label: '2× GPU Production',
    description: '2× GPU @ $3.00/hr, 24h/day, $500 ops, 15,000 req/day',
    inputs: {
      requestsPerDay: 15_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 600,
      cacheHitPercent: 20,
      useBatchApi: false,
      gpuCount: 2,
      gpuHourlyRateUsd: 3.0,
      hoursPerDay: 24,
      monthlyOpsOverheadUsd: 500,
      selfHostedTokPerSec: 260,
      peakToAverageMultiplier: 3,
    },
  },
  {
    id: 'high-vol-8gpu',
    label: '8× GPU High-Volume',
    description: '8× GPU @ $3.00/hr, 24h/day, $1,500 ops, 80,000 req/day',
    inputs: {
      requestsPerDay: 80_000,
      inputTokensPerRequest: 2_000,
      outputTokensPerRequest: 500,
      cacheHitPercent: 30,
      useBatchApi: false,
      gpuCount: 8,
      gpuHourlyRateUsd: 3.0,
      hoursPerDay: 24,
      monthlyOpsOverheadUsd: 1_500,
      selfHostedTokPerSec: 950,
      peakToAverageMultiplier: 2.5,
    },
  },
  {
    id: 'scheduled-batch',
    label: 'Scheduled 8h/day Node',
    description: '2× GPU @ $2.20/hr, 8h/day scheduled window, $250 ops',
    inputs: {
      requestsPerDay: 10_000,
      inputTokensPerRequest: 2_500,
      outputTokensPerRequest: 500,
      cacheHitPercent: 0,
      useBatchApi: true,
      gpuCount: 2,
      gpuHourlyRateUsd: 2.2,
      hoursPerDay: 8,
      monthlyOpsOverheadUsd: 250,
      selfHostedTokPerSec: 220,
      peakToAverageMultiplier: 1.5,
    },
  },
] as const;

export type CapacityStatus = 'ok' | 'tight' | 'exceeded';

export interface SelfHostingResult {
  inputs: SelfHostingInputs;
  license: LicenseAssessment;
  monthlyRequests: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  totalMonthlyTokens: number;
  apiMonthlyCostUsd: number;
  apiBaseMonthlyCostUsd: number;
  apiCostPer1MBlendedTokens: number | null;
  apiCostPerRequestUsd: number | null;
  batchApplied: boolean;
  cacheApplied: boolean;
  monthlyComputeCostUsd: number;
  monthlyOpsOverheadUsd: number;
  selfHostedMonthlyCostUsd: number;
  selfHostedCostPer1MBlendedTokens: number | null;
  selfHostedCostPerRequestUsd: number | null;
  monthlySavingsWithSelfHostingUsd: number;
  cheaperOption: 'self-hosted' | 'api' | 'tie';
  breakEvenRequestsPerDay: number | null;
  breakEvenMonthlyRequests: number | null;
  breakEvenMonthlyTokens: number | null;
  avgTokensPerSecRequired: number;
  peakTokensPerSecRequired: number;
  peakUtilizationPercent: number;
  capacityStatus: CapacityStatus;
  estimatedReplicasNeeded: number;
  scaledSelfHostedMonthlyCostUsd: number;
  scaledMonthlySavingsWithSelfHostingUsd: number;
  warnings: string[];
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSelfHostingInputs(raw: Partial<SelfHostingInputs>): SelfHostingInputs {
  return {
    requestsPerDay: Math.round(
      clamp(raw.requestsPerDay ?? DEFAULT_SELF_HOSTING_INPUTS.requestsPerDay, 0, MAX_REQUESTS_PER_DAY, DEFAULT_SELF_HOSTING_INPUTS.requestsPerDay)
    ),
    inputTokensPerRequest: Math.round(
      clamp(raw.inputTokensPerRequest ?? DEFAULT_SELF_HOSTING_INPUTS.inputTokensPerRequest, 0, MAX_TOKENS_PER_REQUEST, DEFAULT_SELF_HOSTING_INPUTS.inputTokensPerRequest)
    ),
    outputTokensPerRequest: Math.round(
      clamp(raw.outputTokensPerRequest ?? DEFAULT_SELF_HOSTING_INPUTS.outputTokensPerRequest, 0, MAX_TOKENS_PER_REQUEST, DEFAULT_SELF_HOSTING_INPUTS.outputTokensPerRequest)
    ),
    cacheHitPercent: clamp(
      raw.cacheHitPercent ?? DEFAULT_SELF_HOSTING_INPUTS.cacheHitPercent,
      0,
      100,
      DEFAULT_SELF_HOSTING_INPUTS.cacheHitPercent
    ),
    useBatchApi: Boolean(raw.useBatchApi ?? DEFAULT_SELF_HOSTING_INPUTS.useBatchApi),
    gpuCount: Math.round(
      clamp(raw.gpuCount ?? DEFAULT_SELF_HOSTING_INPUTS.gpuCount, 1, MAX_GPU_COUNT, DEFAULT_SELF_HOSTING_INPUTS.gpuCount)
    ),
    gpuHourlyRateUsd: clamp(
      raw.gpuHourlyRateUsd ?? DEFAULT_SELF_HOSTING_INPUTS.gpuHourlyRateUsd,
      0,
      MAX_GPU_HOURLY_RATE_USD,
      DEFAULT_SELF_HOSTING_INPUTS.gpuHourlyRateUsd
    ),
    hoursPerDay: clamp(
      raw.hoursPerDay ?? DEFAULT_SELF_HOSTING_INPUTS.hoursPerDay,
      MIN_HOURS_PER_DAY,
      MAX_HOURS_PER_DAY,
      DEFAULT_SELF_HOSTING_INPUTS.hoursPerDay
    ),
    monthlyOpsOverheadUsd: clamp(
      raw.monthlyOpsOverheadUsd ?? DEFAULT_SELF_HOSTING_INPUTS.monthlyOpsOverheadUsd,
      0,
      MAX_OPS_OVERHEAD_USD,
      DEFAULT_SELF_HOSTING_INPUTS.monthlyOpsOverheadUsd
    ),
    selfHostedTokPerSec: clamp(
      raw.selfHostedTokPerSec ?? DEFAULT_SELF_HOSTING_INPUTS.selfHostedTokPerSec,
      1,
      MAX_SELF_HOSTED_TOK_PER_SEC,
      DEFAULT_SELF_HOSTING_INPUTS.selfHostedTokPerSec
    ),
    peakToAverageMultiplier: clamp(
      raw.peakToAverageMultiplier ?? DEFAULT_SELF_HOSTING_INPUTS.peakToAverageMultiplier,
      1,
      MAX_PEAK_MULTIPLIER,
      DEFAULT_SELF_HOSTING_INPUTS.peakToAverageMultiplier
    ),
  };
}

export function classifySelfHostingLicense(license: string | null | undefined): LicenseAssessment {
  const trimmed = typeof license === 'string' ? license.trim() : '';
  if (!trimmed || /^(proprietary|closed|closed[- ]?source|commercial|api[- ]?only|unknown|n\/a)$/i.test(trimmed)) {
    return {
      category: 'proprietary',
      rawLicense: trimmed || null,
      label: trimmed ? `${trimmed} (API-only)` : 'License unknown (API-only)',
      note: 'Proprietary or closed-weight models cannot be self-hosted. Use this view to compare this model’s API bill against your own open-weight self-hosted infrastructure.',
    };
  }

  if (/(non-commercial|cc[- ]?by[- ]?nc|research|non-production)/i.test(trimmed)) {
    return {
      category: 'restricted',
      rawLicense: trimmed,
      label: `${trimmed} (Restricted)`,
      note: `This model’s catalog license (${trimmed}) indicates non-commercial, research, or non-production restrictions. Verify commercial rights before self-hosting in production.`,
    };
  }

  return {
    category: 'permissive',
    rawLicense: trimmed,
    label: `${trimmed} (Open weights)`,
    note: `Catalog lists open weights under ${trimmed}. Verify exact redistribution, MAU, or attribution terms in the upstream license before deploying.`,
  };
}

export function calculateSelfHostingComparison(
  model: SelfHostingToolModelData | LLMModel,
  rawInputs: Partial<SelfHostingInputs>
): SelfHostingResult {
  const inputs = sanitizeSelfHostingInputs(rawInputs);
  const license = classifySelfHostingLicense('license' in model ? model.license : null);

  const monthlyRequests = inputs.requestsPerDay * DAYS_PER_MONTH;
  const monthlyInputTokens = monthlyRequests * inputs.inputTokensPerRequest;
  const monthlyOutputTokens = monthlyRequests * inputs.outputTokensPerRequest;
  const totalMonthlyTokens = monthlyInputTokens + monthlyOutputTokens;

  const apiEstimate = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerRequest,
    outputTokensPerCall: inputs.outputTokensPerRequest,
    callsPerDay: inputs.requestsPerDay,
    cacheHitPercent: inputs.cacheHitPercent,
    batchPercent: inputs.useBatchApi ? 100 : 0,
  });

  const apiBaseEstimate = calculateModelCost(model, {
    inputTokensPerCall: inputs.inputTokensPerRequest,
    outputTokensPerCall: inputs.outputTokensPerRequest,
    callsPerDay: inputs.requestsPerDay,
    cacheHitPercent: 0,
    batchPercent: 0,
  });

  const apiMonthlyCostUsd = apiEstimate.monthlyTotalCost ?? 0;
  const apiBaseMonthlyCostUsd = apiBaseEstimate.monthlyTotalCost ?? 0;
  const batchApplied = inputs.useBatchApi && apiEstimate.batchSupported;
  const cacheApplied = inputs.cacheHitPercent > 0 && apiEstimate.cacheReadRatePer1M !== null;

  const apiCostPer1MBlendedTokens =
    totalMonthlyTokens > 0 ? (apiMonthlyCostUsd / totalMonthlyTokens) * 1_000_000 : null;
  const apiCostPerRequestUsd = monthlyRequests > 0 ? apiMonthlyCostUsd / monthlyRequests : null;

  // Unit API cost per request (computed even when requestsPerDay === 0 so break-even volume is still meaningful)
  let unitApiCostPerRequestUsd: number | null = apiCostPerRequestUsd;
  if (unitApiCostPerRequestUsd === null && (inputs.inputTokensPerRequest > 0 || inputs.outputTokensPerRequest > 0)) {
    const probe = calculateModelCost(model, {
      inputTokensPerCall: inputs.inputTokensPerRequest,
      outputTokensPerCall: inputs.outputTokensPerRequest,
      callsPerDay: 1,
      cacheHitPercent: inputs.cacheHitPercent,
      batchPercent: inputs.useBatchApi ? 100 : 0,
    });
    unitApiCostPerRequestUsd = probe.costPerRequest && probe.costPerRequest > 0 ? probe.costPerRequest : null;
  }

  const monthlyComputeCostUsd = inputs.gpuCount * inputs.gpuHourlyRateUsd * inputs.hoursPerDay * DAYS_PER_MONTH;
  const selfHostedMonthlyCostUsd = monthlyComputeCostUsd + inputs.monthlyOpsOverheadUsd;

  const selfHostedCostPer1MBlendedTokens =
    totalMonthlyTokens > 0 ? (selfHostedMonthlyCostUsd / totalMonthlyTokens) * 1_000_000 : null;
  const selfHostedCostPerRequestUsd =
    monthlyRequests > 0 ? selfHostedMonthlyCostUsd / monthlyRequests : null;

  const monthlySavingsWithSelfHostingUsd = apiMonthlyCostUsd - selfHostedMonthlyCostUsd;
  const cheaperOption: 'self-hosted' | 'api' | 'tie' =
    Math.abs(monthlySavingsWithSelfHostingUsd) < 0.005
      ? 'tie'
      : monthlySavingsWithSelfHostingUsd > 0
      ? 'self-hosted'
      : 'api';

  let breakEvenMonthlyRequests: number | null = null;
  let breakEvenRequestsPerDay: number | null = null;
  let breakEvenMonthlyTokens: number | null = null;
  if (unitApiCostPerRequestUsd !== null && unitApiCostPerRequestUsd > 0 && selfHostedMonthlyCostUsd > 0) {
    breakEvenMonthlyRequests = selfHostedMonthlyCostUsd / unitApiCostPerRequestUsd;
    breakEvenRequestsPerDay = breakEvenMonthlyRequests / DAYS_PER_MONTH;
    breakEvenMonthlyTokens =
      breakEvenMonthlyRequests * (inputs.inputTokensPerRequest + inputs.outputTokensPerRequest);
  }

  const activeSecondsPerDay = inputs.hoursPerDay * 3600;
  const dailyTotalTokens = inputs.requestsPerDay * (inputs.inputTokensPerRequest + inputs.outputTokensPerRequest);
  const avgTokensPerSecRequired = activeSecondsPerDay > 0 ? dailyTotalTokens / activeSecondsPerDay : 0;
  const peakTokensPerSecRequired = avgTokensPerSecRequired * inputs.peakToAverageMultiplier;
  const peakUtilizationPercent =
    inputs.selfHostedTokPerSec > 0 ? (peakTokensPerSecRequired / inputs.selfHostedTokPerSec) * 100 : 0;

  const capacityStatus: CapacityStatus =
    peakUtilizationPercent > 100 ? 'exceeded' : peakUtilizationPercent > 80 ? 'tight' : 'ok';

  const estimatedReplicasNeeded =
    peakTokensPerSecRequired > 0
      ? Math.max(1, Math.ceil(peakTokensPerSecRequired / inputs.selfHostedTokPerSec))
      : 1;
  const scaledSelfHostedMonthlyCostUsd =
    monthlyComputeCostUsd * estimatedReplicasNeeded + inputs.monthlyOpsOverheadUsd;
  const scaledMonthlySavingsWithSelfHostingUsd = apiMonthlyCostUsd - scaledSelfHostedMonthlyCostUsd;

  const warnings: string[] = [];
  if (license.category === 'proprietary') {
    warnings.push(
      `${model.name} is listed as ${license.label}. You cannot self-host its weights; this compares its API spend against your self-hosted infrastructure budget.`
    );
  } else if (license.category === 'restricted') {
    warnings.push(
      `${model.name} has a restricted license (${license.rawLicense}). Confirm commercial/production eligibility before self-hosting.`
    );
  }
  if (inputs.useBatchApi && !batchApplied) {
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
      `Peak demand (${peakTokensPerSecRequired.toFixed(1)} tok/s) exceeds 1× cluster capacity (${inputs.selfHostedTokPerSec} tok/s). You would need ~${estimatedReplicasNeeded}× replicas (est. $${scaledSelfHostedMonthlyCostUsd.toFixed(2)}/mo compute + ops).`
    );
  } else if (capacityStatus === 'tight') {
    warnings.push(
      `Peak utilization is ${peakUtilizationPercent.toFixed(1)}% (>80%). Consider extra headroom for queuing latency and failover.`
    );
  }

  return {
    inputs,
    license,
    monthlyRequests,
    monthlyInputTokens,
    monthlyOutputTokens,
    totalMonthlyTokens,
    apiMonthlyCostUsd,
    apiBaseMonthlyCostUsd,
    apiCostPer1MBlendedTokens,
    apiCostPerRequestUsd,
    batchApplied,
    cacheApplied,
    monthlyComputeCostUsd,
    monthlyOpsOverheadUsd: inputs.monthlyOpsOverheadUsd,
    selfHostedMonthlyCostUsd,
    selfHostedCostPer1MBlendedTokens,
    selfHostedCostPerRequestUsd,
    monthlySavingsWithSelfHostingUsd,
    cheaperOption,
    breakEvenRequestsPerDay,
    breakEvenMonthlyRequests,
    breakEvenMonthlyTokens,
    avgTokensPerSecRequired,
    peakTokensPerSecRequired,
    peakUtilizationPercent,
    capacityStatus,
    estimatedReplicasNeeded,
    scaledSelfHostedMonthlyCostUsd,
    scaledMonthlySavingsWithSelfHostingUsd,
    warnings,
  };
}
