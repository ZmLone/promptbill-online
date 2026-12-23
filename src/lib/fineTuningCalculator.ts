// Scoped Fine-Tuning Cost Calculator pure calculation engine (P05-02 Batch 4 — Task 6).
//
// Core guarantees:
// - Strictly scoped to models with verified fine-tuning eligibility (capabilities.fineTuning
//   === 'supported') and compatible structured fine-tuning pricing schedules.
// - Clearly distinguishes one-time training expenses from recurring hosting and
//   fine-tuned inference expenses, plus Total Estimated Project Cost over a configurable
//   horizon (months).
// - Strictly separates verified $0/hr hosting (e.g. Fireworks Serverless LoRA), documented
//   no-hourly-hosting-fee schedules (e.g. OpenAI SFT), and genuinely unknown/unavailable
//   hosting or inference pricing (strictly null / Unknown — NEVER coerced to $0).
// - Preserves deprecation and self-serve closure disclosures (e.g. OpenAI SFT models).
//
// Pure TypeScript (no fs/React), erasable types compatible with `node --experimental-strip-types`.

import type { StructuredPriceRate } from './structuredPricing.ts';
import {
  DAYS_PER_MONTH,
  buildMultimodalEvidence,
  computeRateLineItem,
  hasDocumentedNoHourlyHostingFee,
  makeMissingLineItem,
  validateBoundedNumber,
  validateNonNegativeNumber,
  validateRateCompatibility,
  type CostLineItem,
  type MultimodalCalculationResult,
  type MultimodalToolModelData,
} from './multimodalPricingEngine.ts';

export const MAX_TRAINING_DATASET_TOKENS = 10_000_000_000;
export const MAX_TRAINING_EPOCHS = 100;
export const MAX_TRAINING_HOURS = 10_000;
export const MAX_FT_REQUESTS_PER_DAY = 100_000_000;
export const MAX_FT_TOKENS_PER_REQUEST = 10_000_000;
export const MAX_PROJECT_HORIZON_MONTHS = 60;

export interface FineTuningInputs {
  trainingDatasetTokens: number;
  trainingEpochs: number;
  /** Used ONLY if a model bills training via training_per_hour instead of training_per_1m_tokens. */
  trainingHours: number;
  /** Daily active hosting hours (0-24) used when model has a hosting_per_hour rate. */
  hostingHoursPerDay: number;
  inferenceRequestsPerDay: number;
  avgInputTokensPerRequest: number;
  avgOutputTokensPerRequest: number;
  /** Cached input hit % (0-100), applied ONLY when model has verified per_1m_cached_input_tokens. */
  cacheHitPercent: number;
  /** Project evaluation window in months (e.g. 1, 3, 6, 12) for Total Estimated Project Cost. */
  projectHorizonMonths: number;
}

export const DEFAULT_FINE_TUNING_INPUTS: FineTuningInputs = {
  trainingDatasetTokens: 2_000_000,
  trainingEpochs: 3,
  trainingHours: 0,
  hostingHoursPerDay: 24,
  inferenceRequestsPerDay: 2_000,
  avgInputTokensPerRequest: 600,
  avgOutputTokensPerRequest: 250,
  cacheHitPercent: 0,
  projectHorizonMonths: 3,
};

export interface FineTuningPreset {
  id: string;
  label: string;
  description: string;
  inputs: Partial<FineTuningInputs>;
}

export const FINE_TUNING_PRESETS: readonly FineTuningPreset[] = [
  {
    id: 'lora-prototype',
    label: 'Domain Adapter Prototype',
    description: '2M dataset tokens × 3 epochs, 2K req/day, 3-month horizon',
    inputs: {
      trainingDatasetTokens: 2_000_000,
      trainingEpochs: 3,
      hostingHoursPerDay: 24,
      inferenceRequestsPerDay: 2_000,
      avgInputTokensPerRequest: 600,
      avgOutputTokensPerRequest: 250,
      cacheHitPercent: 0,
      projectHorizonMonths: 3,
    },
  },
  {
    id: 'prod-classifier',
    label: 'Production Classifier / Extractor',
    description: '10M dataset tokens × 2 epochs, 25K req/day, 30% cache, 6-month horizon',
    inputs: {
      trainingDatasetTokens: 10_000_000,
      trainingEpochs: 2,
      hostingHoursPerDay: 24,
      inferenceRequestsPerDay: 25_000,
      avgInputTokensPerRequest: 800,
      avgOutputTokensPerRequest: 120,
      cacheHitPercent: 30,
      projectHorizonMonths: 6,
    },
  },
  {
    id: 'training-only-experiment',
    label: 'Training Run Evaluation',
    description: '5M dataset tokens × 4 epochs, minimal inference (100 req/day), 1-month horizon',
    inputs: {
      trainingDatasetTokens: 5_000_000,
      trainingEpochs: 4,
      hostingHoursPerDay: 24,
      inferenceRequestsPerDay: 100,
      avgInputTokensPerRequest: 500,
      avgOutputTokensPerRequest: 200,
      cacheHitPercent: 0,
      projectHorizonMonths: 1,
    },
  },
];

export type FineTuningHostingStatus = 'priced' | 'free' | 'documented_no_fee' | 'unknown';
export type FineTuningInferenceStatus = 'priced' | 'free' | 'unknown';
export type FineTuningTrainingUnit = 'training_per_1m_tokens' | 'training_per_hour' | null;

export interface FineTuningScheduleInspection {
  trainingTokenRate: StructuredPriceRate | null;
  trainingHourRate: StructuredPriceRate | null;
  trainingUnit: FineTuningTrainingUnit;
  hostingHourRate: StructuredPriceRate | null;
  documentedNoHourlyHostingFee: boolean;
  hostingStatus: FineTuningHostingStatus;
  inferenceInputRate: StructuredPriceRate | null;
  inferenceOutputRate: StructuredPriceRate | null;
  cachedInferenceInputRate: StructuredPriceRate | null;
  inferenceStatus: FineTuningInferenceStatus;
  providerHost: string | null;
  methodLabel: string | null;
  isDeprecated: boolean;
}

export interface FineTuningMetrics {
  trainingUnit: FineTuningTrainingUnit;
  billableTrainingTokens: number;
  oneTimeTrainingCostUsd: number | null;
  hostingStatus: FineTuningHostingStatus;
  monthlyHostingHours: number;
  monthlyHostingCostUsd: number | null;
  inferenceStatus: FineTuningInferenceStatus;
  monthlyInferenceRequests: number;
  monthlyInferenceInputTokens: number;
  monthlyInferenceOutputTokens: number;
  monthlyInferenceInputCostUsd: number | null;
  monthlyInferenceOutputCostUsd: number | null;
  monthlyInferenceCostUsd: number | null;
  cacheSupported: boolean;
  cacheApplied: boolean;
  dailyRecurringCostUsd: number | null;
  monthlyRecurringCostUsd: number | null;
  projectHorizonMonths: number;
  totalEstimatedProjectCostUsd: number | null;
  isDeprecated: boolean;
  providerHost: string | null;
  methodLabel: string | null;
}

export type FineTuningCalculationResult = MultimodalCalculationResult<FineTuningMetrics>;

export interface FineTuningComparisonRow {
  slug: string;
  name: string;
  provider: string;
  providerHost: string | null;
  methodLabel: string | null;
  isDeprecated: boolean;
  trainingRatePer1M: number | null;
  hostingStatus: FineTuningHostingStatus;
  oneTimeTrainingCostUsd: number | null;
  monthlyRecurringCostUsd: number | null;
  totalEstimatedProjectCostUsd: number | null;
  status: FineTuningCalculationResult['status'];
}

export function inspectFineTuningSchedule(
  model: MultimodalToolModelData
): FineTuningScheduleInspection {
  const usable = model.rates.filter((r) => validateRateCompatibility(r, 'fine_tuning').ok);

  const trainingTokenRate = usable.find((r) => r.unit === 'training_per_1m_tokens') ?? null;
  const trainingHourRate = usable.find((r) => r.unit === 'training_per_hour') ?? null;
  const trainingUnit: FineTuningTrainingUnit = trainingTokenRate
    ? 'training_per_1m_tokens'
    : trainingHourRate
      ? 'training_per_hour'
      : null;

  const hostingHourRate = usable.find((r) => r.unit === 'hosting_per_hour') ?? null;
  const documentedNoHourlyHostingFee =
    !hostingHourRate && hasDocumentedNoHourlyHostingFee(usable);

  let hostingStatus: FineTuningHostingStatus = 'unknown';
  if (hostingHourRate && hostingHourRate.amountUsd !== null) {
    hostingStatus = hostingHourRate.amountUsd === 0 ? 'free' : 'priced';
  } else if (documentedNoHourlyHostingFee) {
    hostingStatus = 'documented_no_fee';
  }

  const inferenceInputRate = usable.find((r) => r.unit === 'inference_input_per_1m_tokens') ?? null;
  const inferenceOutputRate =
    usable.find((r) => r.unit === 'inference_output_per_1m_tokens') ?? null;
  const cachedInferenceInputRate =
    usable.find((r) => r.unit === 'per_1m_cached_input_tokens') ?? null;

  let inferenceStatus: FineTuningInferenceStatus = 'unknown';
  if (inferenceInputRate && inferenceOutputRate) {
    inferenceStatus =
      inferenceInputRate.amountUsd === 0 && inferenceOutputRate.amountUsd === 0
        ? 'free'
        : 'priced';
  }

  const firstRate = trainingTokenRate ?? trainingHourRate ?? inferenceInputRate ?? hostingHourRate;
  const statusStr = (model.lifecycleStatus ?? model.status ?? '').toLowerCase();
  const isDeprecated = ['deprecated', 'retired', 'superseded', 'legacy', 'archived'].includes(
    statusStr
  );

  return {
    trainingTokenRate,
    trainingHourRate,
    trainingUnit,
    hostingHourRate,
    documentedNoHourlyHostingFee,
    hostingStatus,
    inferenceInputRate,
    inferenceOutputRate,
    cachedInferenceInputRate,
    inferenceStatus,
    providerHost: firstRate?.providerHost ?? null,
    methodLabel: firstRate?.pricingTier ?? null,
    isDeprecated,
  };
}

export function isEligibleFineTuningModel(model: MultimodalToolModelData): boolean {
  if (model.category !== 'fine_tuning') return false;
  if (model.readiness.status !== 'ready') return false;
  if (model.capabilities.fineTuning !== 'supported') return false;
  const info = inspectFineTuningSchedule(model);
  return info.trainingUnit !== null && (info.hostingStatus !== 'unknown' || info.inferenceStatus !== 'unknown');
}

export function calculateFineTuningCost(
  model: MultimodalToolModelData,
  inputs: FineTuningInputs
): FineTuningCalculationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disclosures: string[] = [
    'Scoped strictly to catalog models with verified fine-tuning eligibility and compatible structured rates. Fine-tuning is not universally available across all models or providers.',
    'One-time training costs are reported separately from recurring monthly hosting and fine-tuned inference costs.',
    'If hosting or fine-tuned inference pricing is not verified in the catalog, that component is shown as Unknown rather than $0.',
    'Monthly recurring projections use a standard 30-day month.',
  ];

  const vDataset = validateNonNegativeNumber(
    inputs.trainingDatasetTokens,
    'Training dataset tokens',
    MAX_TRAINING_DATASET_TOKENS
  );
  const vEpochs = validateNonNegativeNumber(inputs.trainingEpochs, 'Training epochs', MAX_TRAINING_EPOCHS);
  const vTrainHrs = validateNonNegativeNumber(inputs.trainingHours, 'Training hours', MAX_TRAINING_HOURS);
  const vHostHrs = validateBoundedNumber(inputs.hostingHoursPerDay, 'Hosting hours per day', 0, 24);
  const vReq = validateNonNegativeNumber(
    inputs.inferenceRequestsPerDay,
    'Inference requests per day',
    MAX_FT_REQUESTS_PER_DAY
  );
  const vInTok = validateNonNegativeNumber(
    inputs.avgInputTokensPerRequest,
    'Average inference input tokens per request',
    MAX_FT_TOKENS_PER_REQUEST
  );
  const vOutTok = validateNonNegativeNumber(
    inputs.avgOutputTokensPerRequest,
    'Average inference output tokens per request',
    MAX_FT_TOKENS_PER_REQUEST
  );
  const vCachePct = validateBoundedNumber(inputs.cacheHitPercent, 'Cached input hit (%)', 0, 100);
  const vHorizon = validateBoundedNumber(
    inputs.projectHorizonMonths,
    'Project horizon (months)',
    1,
    MAX_PROJECT_HORIZON_MONTHS
  );

  for (const r of [vDataset, vEpochs, vTrainHrs, vHostHrs, vReq, vInTok, vOutTok, vCachePct, vHorizon]) {
    if (!r.ok && r.error) errors.push(r.error);
  }

  const info = inspectFineTuningSchedule(model);

  const emptyMetrics: FineTuningMetrics = {
    trainingUnit: info.trainingUnit,
    billableTrainingTokens: 0,
    oneTimeTrainingCostUsd: null,
    hostingStatus: info.hostingStatus,
    monthlyHostingHours: 0,
    monthlyHostingCostUsd: null,
    inferenceStatus: info.inferenceStatus,
    monthlyInferenceRequests: 0,
    monthlyInferenceInputTokens: 0,
    monthlyInferenceOutputTokens: 0,
    monthlyInferenceInputCostUsd: null,
    monthlyInferenceOutputCostUsd: null,
    monthlyInferenceCostUsd: null,
    cacheSupported: info.cachedInferenceInputRate !== null,
    cacheApplied: false,
    dailyRecurringCostUsd: null,
    monthlyRecurringCostUsd: null,
    projectHorizonMonths: Math.max(1, vHorizon.value),
    totalEstimatedProjectCostUsd: null,
    isDeprecated: info.isDeprecated,
    providerHost: info.providerHost,
    methodLabel: info.methodLabel,
  };

  if (errors.length > 0) {
    return {
      status: 'invalid_input',
      category: 'fine_tuning',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors,
      warnings,
      disclosures,
      lineItems: [],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  if (model.capabilities.fineTuning !== 'supported' || info.trainingUnit === null) {
    return {
      status: 'unavailable',
      category: 'fine_tuning',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [],
      warnings: [
        model.readiness.reason ||
          `${model.name} does not have verified fine-tuning eligibility and compatible training pricing.`,
      ],
      disclosures,
      lineItems: [
        makeMissingLineItem({
          id: 'ft-unavailable',
          label: 'Fine-tuning pricing',
          category: 'fine_tuning',
          quantity: null,
          quantityUnit: 'tokens',
          note: 'No verified fine-tuning schedule available for this model.',
          status: model.readiness.status === 'incompatible_unit' ? 'unsupported' : 'missing',
        }),
      ],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  const lineItems: CostLineItem[] = [];
  const usedRates: StructuredPriceRate[] = [];

  // 1. One-Time Training Cost
  const billableTrainingTokens = vDataset.value * vEpochs.value;
  let oneTimeTrainingCostUsd: number | null = null;

  if (info.trainingTokenRate) {
    const trainLine = computeRateLineItem({
      id: 'ft-training-tokens',
      label: `One-time training (${info.methodLabel ?? 'Fine-Tuning'})`,
      expectedCategory: 'fine_tuning',
      rate: info.trainingTokenRate,
      quantity: billableTrainingTokens,
      allowedUnits: ['training_per_1m_tokens'],
      note: `${vDataset.value.toLocaleString('en-US')} dataset tokens × ${vEpochs.value} epochs`,
    });
    lineItems.push(trainLine);
    usedRates.push(info.trainingTokenRate);
    oneTimeTrainingCostUsd = trainLine.costUsd;
  } else if (info.trainingHourRate) {
    const trainLine = computeRateLineItem({
      id: 'ft-training-hours',
      label: `One-time training (${info.methodLabel ?? 'Fine-Tuning'})`,
      expectedCategory: 'fine_tuning',
      rate: info.trainingHourRate,
      quantity: vTrainHrs.value,
      allowedUnits: ['training_per_hour'],
      note: `${vTrainHrs.value} training hours`,
    });
    lineItems.push(trainLine);
    usedRates.push(info.trainingHourRate);
    oneTimeTrainingCostUsd = trainLine.costUsd;
  }

  // 2. Recurring Monthly Hosting Cost (strictly distinguishes free vs documented_no_fee vs unknown!)
  const monthlyHostingHours = vHostHrs.value * DAYS_PER_MONTH;
  let monthlyHostingCostUsd: number | null = null;

  if (info.hostingHourRate) {
    const hostLine = computeRateLineItem({
      id: 'ft-hosting-monthly',
      label: 'Recurring adapter / model hosting (30 days)',
      expectedCategory: 'fine_tuning',
      rate: info.hostingHourRate,
      quantity: monthlyHostingHours,
      allowedUnits: ['hosting_per_hour'],
      note: `${vHostHrs.value} hrs/day × 30 days (${info.hostingHourRate.amountUsd === 0 ? 'verified $0/hr serverless adapter hosting' : 'hourly deployment charge'})`,
    });
    lineItems.push(hostLine);
    usedRates.push(info.hostingHourRate);
    monthlyHostingCostUsd = hostLine.costUsd;
  } else if (info.documentedNoHourlyHostingFee) {
    monthlyHostingCostUsd = 0;
    lineItems.push({
      id: 'ft-hosting-no-fee',
      label: 'Recurring adapter / model hosting (30 days)',
      category: 'fine_tuning',
      metric: 'Documented no hourly hosting fee',
      unit: 'hosting_per_hour',
      quantity: monthlyHostingHours,
      quantityUnit: 'hosting hours',
      rateAmountUsd: 0,
      rateStatus: 'free',
      costUsd: 0,
      pricingTier: info.methodLabel,
      effectiveDate: null,
      sourceUrl: info.inferenceInputRate?.sourceUrl ?? null,
      providerHost: info.providerHost,
      conditions: [],
      note: 'Provider explicitly documents no separate hourly hosting fee for fine-tuned inference.',
    });
  } else {
    monthlyHostingCostUsd = null;
    lineItems.push(
      makeMissingLineItem({
        id: 'ft-hosting-unknown',
        label: 'Recurring adapter / model hosting (30 days)',
        category: 'fine_tuning',
        quantity: monthlyHostingHours,
        quantityUnit: 'hosting hours',
        note: 'Hosting rate is not verified in the catalog; shown as Unknown rather than $0.',
        status: 'missing',
      })
    );
    warnings.push(
      `Hosting pricing for ${model.name} is unavailable in the catalog; recurring hosting and total project costs remain incomplete.`
    );
  }

  // 3. Recurring Monthly Inference Cost (strictly null if input or output inference rate is missing!)
  const monthlyInferenceRequests = vReq.value * DAYS_PER_MONTH;
  const monthlyInferenceInputTokens = monthlyInferenceRequests * vInTok.value;
  const monthlyInferenceOutputTokens = monthlyInferenceRequests * vOutTok.value;
  const cacheSupported = info.cachedInferenceInputRate !== null;
  const cacheShare = cacheSupported ? vCachePct.value / 100 : 0;
  const cacheApplied = cacheSupported && cacheShare > 0 && monthlyInferenceInputTokens > 0;

  let monthlyInferenceInputCostUsd: number | null = null;
  let monthlyInferenceOutputCostUsd: number | null = null;
  let monthlyInferenceCostUsd: number | null = null;

  if (info.inferenceInputRate && info.inferenceOutputRate) {
    if (cacheApplied && info.cachedInferenceInputRate) {
      const uncachedIn = monthlyInferenceInputTokens * (1 - cacheShare);
      const cachedIn = monthlyInferenceInputTokens * cacheShare;
      const uncachedLine = computeRateLineItem({
        id: 'ft-inference-input-uncached',
        label: 'Recurring fine-tuned inference input — uncached (30 days)',
        expectedCategory: 'fine_tuning',
        rate: info.inferenceInputRate,
        quantity: uncachedIn,
        allowedUnits: ['inference_input_per_1m_tokens'],
      });
      const cachedLine = computeRateLineItem({
        id: 'ft-inference-input-cached',
        label: 'Recurring fine-tuned inference input — cached (30 days)',
        expectedCategory: 'fine_tuning',
        rate: info.cachedInferenceInputRate,
        quantity: cachedIn,
        allowedUnits: ['per_1m_cached_input_tokens'],
      });
      lineItems.push(uncachedLine, cachedLine);
      usedRates.push(info.inferenceInputRate, info.cachedInferenceInputRate);
      if (uncachedLine.costUsd !== null && cachedLine.costUsd !== null) {
        monthlyInferenceInputCostUsd = uncachedLine.costUsd + cachedLine.costUsd;
      }
    } else {
      const inLine = computeRateLineItem({
        id: 'ft-inference-input',
        label: 'Recurring fine-tuned inference input (30 days)',
        expectedCategory: 'fine_tuning',
        rate: info.inferenceInputRate,
        quantity: monthlyInferenceInputTokens,
        allowedUnits: ['inference_input_per_1m_tokens'],
      });
      lineItems.push(inLine);
      usedRates.push(info.inferenceInputRate);
      monthlyInferenceInputCostUsd = inLine.costUsd;
    }

    const outLine = computeRateLineItem({
      id: 'ft-inference-output',
      label: 'Recurring fine-tuned inference output (30 days)',
      expectedCategory: 'fine_tuning',
      rate: info.inferenceOutputRate,
      quantity: monthlyInferenceOutputTokens,
      allowedUnits: ['inference_output_per_1m_tokens'],
    });
    lineItems.push(outLine);
    usedRates.push(info.inferenceOutputRate);
    monthlyInferenceOutputCostUsd = outLine.costUsd;

    if (monthlyInferenceInputCostUsd !== null && monthlyInferenceOutputCostUsd !== null) {
      monthlyInferenceCostUsd = monthlyInferenceInputCostUsd + monthlyInferenceOutputCostUsd;
    }
  } else {
    lineItems.push(
      makeMissingLineItem({
        id: 'ft-inference-unknown',
        label: 'Recurring fine-tuned inference (30 days)',
        category: 'fine_tuning',
        quantity: monthlyInferenceInputTokens + monthlyInferenceOutputTokens,
        quantityUnit: 'inference tokens',
        note: 'Fine-tuned inference input/output rates are not verified in the catalog; shown as Unknown rather than $0.',
        status: 'missing',
      })
    );
    warnings.push(
      `Fine-tuned inference pricing for ${model.name} is unavailable in the catalog; recurring inference and total project costs remain incomplete.`
    );
  }

  // Surface provider conditions & deprecation warnings
  if (info.isDeprecated) {
    warnings.push(
      `${model.name} has status "${model.status ?? model.lifecycleStatus}". Verify current provider enrollment and scheduled shutdown dates before planning new fine-tuning workloads.`
    );
  }
  for (const r of usedRates) {
    for (const c of r.conditions) {
      if (c.label && !warnings.includes(c.label)) warnings.push(c.label);
    }
  }

  const rawMonthlyRecurring =
    monthlyHostingCostUsd !== null && monthlyInferenceCostUsd !== null
      ? monthlyHostingCostUsd + monthlyInferenceCostUsd
      : null;
  const monthlyRecurringCostUsd =
    rawMonthlyRecurring !== null && Number.isFinite(rawMonthlyRecurring)
      ? rawMonthlyRecurring
      : null;
  const dailyRecurringCostUsd =
    monthlyRecurringCostUsd !== null ? monthlyRecurringCostUsd / DAYS_PER_MONTH : null;
  const rawTotalProject =
    oneTimeTrainingCostUsd !== null && monthlyRecurringCostUsd !== null
      ? oneTimeTrainingCostUsd + monthlyRecurringCostUsd * vHorizon.value
      : null;
  const totalEstimatedProjectCostUsd =
    rawTotalProject !== null && Number.isFinite(rawTotalProject) ? rawTotalProject : null;

  const hasUnknownComponents =
    oneTimeTrainingCostUsd === null ||
    monthlyHostingCostUsd === null ||
    monthlyInferenceCostUsd === null ||
    monthlyRecurringCostUsd === null ||
    totalEstimatedProjectCostUsd === null;

  return {
    status: hasUnknownComponents ? 'incomplete' : 'ok',
    category: 'fine_tuning',
    modelSlug: model.slug,
    modelName: model.name,
    provider: model.provider,
    errors,
    warnings,
    disclosures,
    lineItems,
    oneTimeCostUsd: oneTimeTrainingCostUsd,
    dailyCostUsd: dailyRecurringCostUsd,
    monthlyCostUsd: monthlyRecurringCostUsd,
    hasUnknownComponents,
    evidence: buildMultimodalEvidence(model, usedRates),
    metrics: {
      trainingUnit: info.trainingUnit,
      billableTrainingTokens,
      oneTimeTrainingCostUsd,
      hostingStatus: info.hostingStatus,
      monthlyHostingHours,
      monthlyHostingCostUsd,
      inferenceStatus: info.inferenceStatus,
      monthlyInferenceRequests,
      monthlyInferenceInputTokens,
      monthlyInferenceOutputTokens,
      monthlyInferenceInputCostUsd,
      monthlyInferenceOutputCostUsd,
      monthlyInferenceCostUsd,
      cacheSupported,
      cacheApplied,
      dailyRecurringCostUsd,
      monthlyRecurringCostUsd,
      projectHorizonMonths: vHorizon.value,
      totalEstimatedProjectCostUsd,
      isDeprecated: info.isDeprecated,
      providerHost: info.providerHost,
      methodLabel: info.methodLabel,
    },
  };
}

export function compareFineTuningModels(
  models: readonly MultimodalToolModelData[],
  inputs: FineTuningInputs
): FineTuningComparisonRow[] {
  const rows: FineTuningComparisonRow[] = [];
  for (const model of models) {
    if (!isEligibleFineTuningModel(model)) continue;
    const info = inspectFineTuningSchedule(model);
    const res = calculateFineTuningCost(model, inputs);
    rows.push({
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      providerHost: info.providerHost,
      methodLabel: info.methodLabel,
      isDeprecated: info.isDeprecated,
      trainingRatePer1M: info.trainingTokenRate?.amountUsd ?? null,
      hostingStatus: info.hostingStatus,
      oneTimeTrainingCostUsd: res.metrics.oneTimeTrainingCostUsd,
      monthlyRecurringCostUsd: res.metrics.monthlyRecurringCostUsd,
      totalEstimatedProjectCostUsd: res.metrics.totalEstimatedProjectCostUsd,
      status: res.status,
    });
  }
  return rows.sort((a, b) => {
    // Active models first, then lowest project cost
    if (a.isDeprecated !== b.isDeprecated) return a.isDeprecated ? 1 : -1;
    const aCost = a.totalEstimatedProjectCostUsd ?? Number.POSITIVE_INFINITY;
    const bCost = b.totalEstimatedProjectCostUsd ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.name.localeCompare(b.name);
  });
}
