// Embeddings Cost Calculator pure calculation engine (P05-02 Batch 4 — Task 2).
//
// Pure TypeScript (no fs/React), erasable types compatible with
// `node --experimental-strip-types`.

import type { StructuredPriceRate } from './structuredPricing.ts';
import {
  DAYS_PER_MONTH,
  buildMultimodalEvidence,
  computeRateLineItem,
  extractDocumentedRegionalEuSurcharge,
  makeMissingLineItem,
  makeRateOptionId,
  parseCatalogContextLimit,
  validateNonNegativeNumber,
  validateRateCompatibility,
  type CostLineItem,
  type MultimodalCalculationResult,
  type MultimodalToolModelData,
} from './multimodalPricingEngine.ts';

export const MAX_EMBEDDING_DOCUMENTS = 1_000_000_000;
export const MAX_TOKENS_PER_DOCUMENT = 10_000_000;
export const MAX_REINDEXES_PER_MONTH = 365;
export const MAX_QUERIES_PER_DAY = 1_000_000_000;
export const MAX_TOKENS_PER_QUERY = 1_000_000;

export interface EmbeddingsInputs {
  tokensPerDocument: number;
  documentCount: number;
  reindexesPerMonth: number;
  queriesPerDay: number;
  tokensPerQuery: number;
  useBatchForIndexing: boolean;
  /** Optional explicit rate option ID (e.g. selecting Text vs Image/Audio/Video on Gemini Embedding 2). */
  rateOptionId: string;
  /** Applies documented +10% Regional EU surcharge ONLY when explicitly recorded in model conditions. */
  applyRegionalEuSurcharge: boolean;
}

export const DEFAULT_EMBEDDINGS_INPUTS: EmbeddingsInputs = {
  tokensPerDocument: 500,
  documentCount: 100_000,
  reindexesPerMonth: 1,
  queriesPerDay: 10_000,
  tokensPerQuery: 64,
  useBatchForIndexing: false,
  rateOptionId: '',
  applyRegionalEuSurcharge: false,
};

export interface EmbeddingsPreset {
  id: string;
  label: string;
  description: string;
  inputs: Partial<EmbeddingsInputs>;
}

export const EMBEDDINGS_PRESETS: readonly EmbeddingsPreset[] = [
  {
    id: 'docs-rag',
    label: 'Knowledge Base RAG',
    description: '100K docs (500 tok), monthly re-index, 10K queries/day',
    inputs: {
      tokensPerDocument: 500,
      documentCount: 100_000,
      reindexesPerMonth: 1,
      queriesPerDay: 10_000,
      tokensPerQuery: 64,
      useBatchForIndexing: false,
    },
  },
  {
    id: 'code-search',
    label: 'Codebase Semantic Search',
    description: '250K code chunks (800 tok), weekly re-index (4×/mo), 25K queries/day',
    inputs: {
      tokensPerDocument: 800,
      documentCount: 250_000,
      reindexesPerMonth: 4,
      queriesPerDay: 25_000,
      tokensPerQuery: 96,
      useBatchForIndexing: true,
    },
  },
  {
    id: 'enterprise-corpus',
    label: 'Large Corpus + Batch Backfill',
    description: '5M docs (600 tok), quarterly re-index (0.33×/mo), 100K queries/day',
    inputs: {
      tokensPerDocument: 600,
      documentCount: 5_000_000,
      reindexesPerMonth: 0.33,
      queriesPerDay: 100_000,
      tokensPerQuery: 80,
      useBatchForIndexing: true,
    },
  },
];

export interface EmbeddingRateOption {
  id: string;
  label: string;
  rate: StructuredPriceRate;
  isBatchTier: boolean;
}

export interface EmbeddingsMetrics {
  initialIndexingTokens: number;
  monthlyReindexTokens: number;
  dailyQueryTokens: number;
  monthlyQueryTokens: number;
  totalMonthlyRecurringTokens: number;
  firstMonthTotalTokens: number;
  standardRatePer1M: number | null;
  effectiveIndexingRatePer1M: number | null;
  effectiveQueryRatePer1M: number | null;
  initialIndexingCostUsd: number | null;
  monthlyReindexCostUsd: number | null;
  dailyQueryCostUsd: number | null;
  monthlyQueryCostUsd: number | null;
  dailyRecurringCostUsd: number | null;
  monthlyRecurringCostUsd: number | null;
  firstMonthTotalCostUsd: number | null;
  batchSupported: boolean;
  batchApplied: boolean;
  batchSavingsOnInitialUsd: number | null;
  regionalEuSurchargeRate: number | null;
  regionalEuApplied: boolean;
  maxContextTokens: number | null;
  documentExceedsContext: boolean | null;
  queryExceedsContext: boolean | null;
  selectedOptionId: string | null;
  selectedOptionLabel: string | null;
}

export type EmbeddingsCalculationResult = MultimodalCalculationResult<EmbeddingsMetrics>;

export interface EmbeddingsComparisonRow {
  slug: string;
  name: string;
  provider: string;
  standardRatePer1M: number | null;
  indexingRatePer1M: number | null;
  batchSupported: boolean;
  initialIndexingCostUsd: number | null;
  monthlyRecurringCostUsd: number | null;
  firstMonthTotalCostUsd: number | null;
  maxContextTokens: number | null;
  documentExceedsContext: boolean | null;
  status: EmbeddingsCalculationResult['status'];
}

function isBatchRate(rate: StructuredPriceRate): boolean {
  const tier = (rate.pricingTier ?? '').toLowerCase();
  const metric = (rate.metric ?? '').toLowerCase();
  return /\bbatch\b/.test(tier) || /\bbatch\b/.test(metric);
}

/**
 * Extracts selectable non-batch embedding rate options (e.g., Text / Image / Audio / Video
 * on multimodal embedding models) plus the corresponding batch rate when documented.
 */
export function getEmbeddingRateOptions(model: MultimodalToolModelData): {
  standardOptions: EmbeddingRateOption[];
  batchRate: StructuredPriceRate | null;
  regionalEuSurcharge: number | null;
} {
  const compatibleRates = model.rates.filter(
    (r) =>
      validateRateCompatibility(r, 'embeddings', ['per_1m_input_tokens', 'per_1m_tokens']).ok
  );

  const batchRate = compatibleRates.find(isBatchRate) ?? null;
  const nonBatch = compatibleRates.filter((r) => !isBatchRate(r));
  const pool = nonBatch.length > 0 ? nonBatch : compatibleRates;

  const standardOptions: EmbeddingRateOption[] = pool.map((rate, idx) => ({
    id: makeRateOptionId(rate, idx),
    label: rate.pricingTier ? `${rate.metric} — ${rate.pricingTier}` : rate.metric,
    rate,
    isBatchTier: isBatchRate(rate),
  }));

  const regionalEuSurcharge =
    pool.map((r) => extractDocumentedRegionalEuSurcharge(r, model.scheduleConditions)).find((v) => v !== null) ??
    null;

  return { standardOptions, batchRate, regionalEuSurcharge };
}

export function isEligibleEmbeddingModel(model: MultimodalToolModelData): boolean {
  if (model.category !== 'embeddings') return false;
  if (model.readiness.status !== 'ready') return false;
  if (model.modalities.embeddings !== 'supported') return false;
  return getEmbeddingRateOptions(model).standardOptions.length > 0;
}

export function calculateEmbeddingsCost(
  model: MultimodalToolModelData,
  inputs: EmbeddingsInputs
): EmbeddingsCalculationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disclosures: string[] = [
    'Covers embedding API token charges only. External vector database storage, RAM/index memory, metadata storage, network egress, and retrieval/reranking compute costs are excluded.',
    'Output vector dimensions (for example 256 to 3,072 dimensions) do not directly determine API token pricing unless explicitly documented by the provider; higher dimensions primarily affect external vector storage and search costs.',
    'Monthly projections use a standard 30-day month.',
  ];

  const vTokDoc = validateNonNegativeNumber(inputs.tokensPerDocument, 'Input tokens per document', MAX_TOKENS_PER_DOCUMENT);
  const vDocs = validateNonNegativeNumber(inputs.documentCount, 'Number of documents', MAX_EMBEDDING_DOCUMENTS);
  const vReindex = validateNonNegativeNumber(inputs.reindexesPerMonth, 'Re-indexing frequency per month', MAX_REINDEXES_PER_MONTH);
  const vQpd = validateNonNegativeNumber(inputs.queriesPerDay, 'Queries per day', MAX_QUERIES_PER_DAY);
  const vTokQ = validateNonNegativeNumber(inputs.tokensPerQuery, 'Tokens per query', MAX_TOKENS_PER_QUERY);

  for (const res of [vTokDoc, vDocs, vReindex, vQpd, vTokQ]) {
    if (!res.ok && res.error) errors.push(res.error);
  }

  const { standardOptions, batchRate, regionalEuSurcharge } = getEmbeddingRateOptions(model);
  const maxContextTokens = parseCatalogContextLimit(model.contextWindow);

  const emptyMetrics: EmbeddingsMetrics = {
    initialIndexingTokens: 0,
    monthlyReindexTokens: 0,
    dailyQueryTokens: 0,
    monthlyQueryTokens: 0,
    totalMonthlyRecurringTokens: 0,
    firstMonthTotalTokens: 0,
    standardRatePer1M: null,
    effectiveIndexingRatePer1M: null,
    effectiveQueryRatePer1M: null,
    initialIndexingCostUsd: null,
    monthlyReindexCostUsd: null,
    dailyQueryCostUsd: null,
    monthlyQueryCostUsd: null,
    dailyRecurringCostUsd: null,
    monthlyRecurringCostUsd: null,
    firstMonthTotalCostUsd: null,
    batchSupported: false,
    batchApplied: false,
    batchSavingsOnInitialUsd: null,
    regionalEuSurchargeRate: regionalEuSurcharge,
    regionalEuApplied: false,
    maxContextTokens,
    documentExceedsContext: null,
    queryExceedsContext: null,
    selectedOptionId: null,
    selectedOptionLabel: null,
  };

  if (errors.length > 0) {
    return {
      status: 'invalid_input',
      category: 'embeddings',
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

  if (!isEligibleEmbeddingModel(model) || standardOptions.length === 0) {
    return {
      status: 'unavailable',
      category: 'embeddings',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [],
      warnings: [
        model.readiness.reason ||
          'This model does not have a verified embedding billing schedule compatible with token-based embedding calculations.',
      ],
      disclosures,
      lineItems: [
        makeMissingLineItem({
          id: 'embeddings-unavailable',
          label: 'Embedding token pricing',
          category: 'embeddings',
          quantity: vDocs.value * vTokDoc.value,
          quantityUnit: 'tokens',
          note: 'No verified compatible embedding rate available for this model.',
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

  const selectedOption =
    standardOptions.find((opt) => opt.id === inputs.rateOptionId) ?? standardOptions[0];

  const regionalEuRate = extractDocumentedRegionalEuSurcharge(
    selectedOption.rate,
    model.scheduleConditions
  );
  const regionalEuApplied = Boolean(inputs.applyRegionalEuSurcharge && regionalEuRate !== null);
  const euMultiplier = regionalEuApplied && regionalEuRate !== null ? 1 + regionalEuRate : 1;

  // Batch support requires either an explicit verified Batch rate OR a verified batchDiscount on the model
  const verifiedBatchDiscount =
    typeof model.batchDiscount === 'number' &&
    Number.isFinite(model.batchDiscount) &&
    model.batchDiscount > 0 &&
    model.batchDiscount <= 1
      ? model.batchDiscount
      : null;

  // Explicit batch rate applies to standard text embeddings; if user chose a non-text multimodal tier
  // without a matching batch rate, only apply model.batchDiscount if verified.
  const canUseExplicitBatchRate =
    batchRate !== null && selectedOption === standardOptions[0];
  const batchSupported = canUseExplicitBatchRate || verifiedBatchDiscount !== null;
  const batchApplied = Boolean(inputs.useBatchForIndexing && batchSupported);

  const indexingSourceRate = batchApplied && canUseExplicitBatchRate ? batchRate! : selectedOption.rate;
  const indexingRateMultiplier =
    batchApplied && !canUseExplicitBatchRate && verifiedBatchDiscount !== null
      ? (1 - verifiedBatchDiscount) * euMultiplier
      : euMultiplier;

  const initialIndexingTokens = vDocs.value * vTokDoc.value;
  const monthlyReindexTokens = initialIndexingTokens * vReindex.value;
  const dailyQueryTokens = vQpd.value * vTokQ.value;
  const monthlyQueryTokens = dailyQueryTokens * DAYS_PER_MONTH;
  const totalMonthlyRecurringTokens = monthlyReindexTokens + monthlyQueryTokens;
  const firstMonthTotalTokens = initialIndexingTokens + totalMonthlyRecurringTokens;

  const initialLine = computeRateLineItem({
    id: 'initial-indexing',
    label: batchApplied ? 'Initial corpus indexing (Batch API)' : 'Initial corpus indexing (one-time)',
    expectedCategory: 'embeddings',
    rate: indexingSourceRate,
    quantity: initialIndexingTokens,
    allowedUnits: ['per_1m_input_tokens', 'per_1m_tokens'],
    rateMultiplier: indexingRateMultiplier,
    note: `${vDocs.value.toLocaleString('en-US')} docs × ${vTokDoc.value.toLocaleString('en-US')} tokens`,
  });

  const reindexLine = computeRateLineItem({
    id: 'monthly-reindex',
    label: batchApplied
      ? 'Monthly re-indexing (Batch API)'
      : 'Monthly re-indexing (recurring)',
    expectedCategory: 'embeddings',
    rate: indexingSourceRate,
    quantity: monthlyReindexTokens,
    allowedUnits: ['per_1m_input_tokens', 'per_1m_tokens'],
    rateMultiplier: indexingRateMultiplier,
    note: `${vReindex.value.toLocaleString('en-US', { maximumFractionDigits: 4 })}× corpus per month`,
  });

  const queryLine = computeRateLineItem({
    id: 'monthly-queries',
    label: 'Monthly real-time query embeddings (30 days)',
    expectedCategory: 'embeddings',
    rate: selectedOption.rate,
    quantity: monthlyQueryTokens,
    allowedUnits: ['per_1m_input_tokens', 'per_1m_tokens'],
    rateMultiplier: euMultiplier,
    note: `${vQpd.value.toLocaleString('en-US')} queries/day × ${vTokQ.value.toLocaleString('en-US')} tokens × 30 days (standard real-time rate)`,
  });

  const lineItems: CostLineItem[] = [initialLine, reindexLine, queryLine];

  const initialIndexingCostUsd = initialLine.costUsd;
  const monthlyReindexCostUsd = reindexLine.costUsd;
  const monthlyQueryCostUsd = queryLine.costUsd;
  const dailyQueryCostUsd =
    monthlyQueryCostUsd !== null ? monthlyQueryCostUsd / DAYS_PER_MONTH : null;
  const rawMonthlyRecurring =
    monthlyReindexCostUsd !== null && monthlyQueryCostUsd !== null
      ? monthlyReindexCostUsd + monthlyQueryCostUsd
      : null;
  const monthlyRecurringCostUsd =
    rawMonthlyRecurring !== null && Number.isFinite(rawMonthlyRecurring)
      ? rawMonthlyRecurring
      : null;
  const dailyRecurringCostUsd =
    monthlyRecurringCostUsd !== null ? monthlyRecurringCostUsd / DAYS_PER_MONTH : null;
  const rawFirstMonth =
    initialIndexingCostUsd !== null && monthlyRecurringCostUsd !== null
      ? initialIndexingCostUsd + monthlyRecurringCostUsd
      : null;
  const firstMonthTotalCostUsd =
    rawFirstMonth !== null && Number.isFinite(rawFirstMonth) ? rawFirstMonth : null;

  const standardRatePer1M =
    selectedOption.rate.amountUsd !== null ? selectedOption.rate.amountUsd * euMultiplier : null;
  const effectiveIndexingRatePer1M = initialLine.rateAmountUsd;
  const effectiveQueryRatePer1M = queryLine.rateAmountUsd;

  const standardInitialCost =
    standardRatePer1M !== null ? (initialIndexingTokens / 1_000_000) * standardRatePer1M : null;
  const batchSavingsOnInitialUsd =
    batchApplied && standardInitialCost !== null && initialIndexingCostUsd !== null
      ? Math.max(0, standardInitialCost - initialIndexingCostUsd)
      : null;

  const documentExceedsContext =
    maxContextTokens !== null ? vTokDoc.value > maxContextTokens : null;
  const queryExceedsContext =
    maxContextTokens !== null ? vTokQ.value > maxContextTokens : null;

  if (documentExceedsContext) {
    warnings.push(
      `Tokens per document (${vTokDoc.value.toLocaleString('en-US')}) exceeds ${model.name}'s documented ${maxContextTokens!.toLocaleString('en-US')}-token limit; split documents into smaller chunks before embedding.`
    );
  }
  if (queryExceedsContext) {
    warnings.push(
      `Tokens per query (${vTokQ.value.toLocaleString('en-US')}) exceeds ${model.name}'s documented ${maxContextTokens!.toLocaleString('en-US')}-token limit.`
    );
  }
  if (inputs.useBatchForIndexing && !batchSupported) {
    warnings.push(
      `${model.name} has no verified Batch API embedding rate in the catalog; standard pricing is applied.`
    );
  }
  for (const cond of selectedOption.rate.conditions) {
    if (cond.label) warnings.push(cond.label);
  }
  if (batchApplied && batchRate) {
    for (const cond of batchRate.conditions) {
      if (cond.label && !warnings.includes(cond.label)) warnings.push(cond.label);
    }
  }

  const hasUnknownComponents =
    initialIndexingCostUsd === null || monthlyRecurringCostUsd === null;

  return {
    status: hasUnknownComponents ? 'incomplete' : 'ok',
    category: 'embeddings',
    modelSlug: model.slug,
    modelName: model.name,
    provider: model.provider,
    errors,
    warnings,
    disclosures,
    lineItems,
    oneTimeCostUsd: initialIndexingCostUsd,
    dailyCostUsd: dailyRecurringCostUsd,
    monthlyCostUsd: monthlyRecurringCostUsd,
    hasUnknownComponents,
    evidence: buildMultimodalEvidence(model, [selectedOption.rate, batchApplied ? indexingSourceRate : null]),
    metrics: {
      initialIndexingTokens,
      monthlyReindexTokens,
      dailyQueryTokens,
      monthlyQueryTokens,
      totalMonthlyRecurringTokens,
      firstMonthTotalTokens,
      standardRatePer1M,
      effectiveIndexingRatePer1M,
      effectiveQueryRatePer1M,
      initialIndexingCostUsd,
      monthlyReindexCostUsd,
      dailyQueryCostUsd,
      monthlyQueryCostUsd,
      dailyRecurringCostUsd,
      monthlyRecurringCostUsd,
      firstMonthTotalCostUsd,
      batchSupported,
      batchApplied,
      batchSavingsOnInitialUsd,
      regionalEuSurchargeRate: regionalEuRate,
      regionalEuApplied,
      maxContextTokens,
      documentExceedsContext,
      queryExceedsContext,
      selectedOptionId: selectedOption.id,
      selectedOptionLabel: selectedOption.label,
    },
  };
}

export function compareEmbeddingModels(
  models: readonly MultimodalToolModelData[],
  inputs: EmbeddingsInputs
): EmbeddingsComparisonRow[] {
  const rows: EmbeddingsComparisonRow[] = [];
  for (const model of models) {
    if (!isEligibleEmbeddingModel(model)) continue;
    // Reset rateOptionId so each compared model uses its own default standard text embedding rate
    const res = calculateEmbeddingsCost(model, { ...inputs, rateOptionId: '' });
    rows.push({
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      standardRatePer1M: res.metrics.standardRatePer1M,
      indexingRatePer1M: res.metrics.effectiveIndexingRatePer1M,
      batchSupported: res.metrics.batchSupported,
      initialIndexingCostUsd: res.metrics.initialIndexingCostUsd,
      monthlyRecurringCostUsd: res.metrics.monthlyRecurringCostUsd,
      firstMonthTotalCostUsd: res.metrics.firstMonthTotalCostUsd,
      maxContextTokens: res.metrics.maxContextTokens,
      documentExceedsContext: res.metrics.documentExceedsContext,
      status: res.status,
    });
  }
  return rows.sort((a, b) => {
    const aCost = a.firstMonthTotalCostUsd ?? Number.POSITIVE_INFINITY;
    const bCost = b.firstMonthTotalCostUsd ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.name.localeCompare(b.name);
  });
}
