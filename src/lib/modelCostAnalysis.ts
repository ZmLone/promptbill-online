import {
  calculateModelCost,
  computeBlendedPrice,
  formatTokenThreshold,
  parseContextTokens,
  type LLMModel,
} from './pricingEngine.ts';
import { workloadValue } from './ranking.ts';

export type CostPagePricingMode =
  | 'token_generative'
  | 'token_single_pass'
  | 'token_free'
  | 'structured_multimodal'
  | 'unpriced';

export interface WorkloadScenarioResult {
  id: string;
  label: string;
  description: string;
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  callsPerDay: number;
  monthlyCalls: number;
  cacheHitPercent: number;
  batchPercent: number;
  cacheApplied: boolean;
  batchApplied: boolean;
  monthlyTotalCost: number | null;
  costPer1KCalls: number | null;
  costPerRequest: number | null;
  exceedsContextWindow: boolean | null;
  triggersLongContextMultiplier: boolean;
  activeContextTierLabel: string;
}

export interface SinglePassScenarioResult {
  id: string;
  label: string;
  inputTokens: number;
  standardCost: number | null;
  batchCost: number | null;
}

export interface StructuredRateExample {
  category: string;
  metric: string;
  unit: string;
  amountUsd: number;
  pricingTier: string;
  providerHost: string;
  providerType: string;
  status: string;
  sourceUrl: string | null;
  effectiveDate: string | null;
  conditions: string[];
  cost100Units: number;
  cost1KUnits: number;
  cost10KUnits: number;
}

export interface CostEndpointSpread {
  endpointCount: number;
  officialHost: string | null;
  officialBlended3to1: number | null;
  cheapestHost: string | null;
  cheapestType: string | null;
  cheapestBlended3to1: number | null;
  savingsPercentVsOfficial: number | null;
}

export interface CostLongContextAnalysis {
  thresholdTokens: number;
  thresholdLabel: string;
  thresholdInclusive?: boolean;
  inputMultiplier: number;
  outputMultiplier: number;
  exampleInputTokens: number;
  exampleOutputTokens: number;
  exampleSingleCallCost: number | null;
  exampleStandardEquivalentCost: number | null;
}

export interface CostAlternativeComparison {
  slug: string;
  name: string;
  provider: string;
  lifecycleLabel: string;
  contextWindow: string | null;
  blended3to1: number | null;
  standardMonthlyCost: number | null;
  deltaPercent: number | null;
  score: number | null;
  scorePerDollar: number | null;
  hasCache: boolean;
  hasBatch: boolean;
  samePricingAsTarget: boolean;
}

export interface ConsolidationCandidateInfo {
  isCandidate: boolean;
  reasons: string[];
}

export interface ModelCostInput extends LLMModel {
  slug: string;
  lifecycleStatus?: string | null;
  archived?: boolean | null;
  isNonGenerative?: boolean | null;
  pricingProvenance?: {
    status?: string | null;
    sourceUrl?: string | null;
    lastVerified?: string | null;
    notes?: string | null;
  } | null;
  structuredRates?: ReadonlyArray<{
    category?: string | null;
    metric?: string | null;
    unit?: string | null;
    amountUsd?: number | null;
    currency?: string | null;
    status?: string | null;
    providerHost?: string | null;
    providerType?: string | null;
    pricingTier?: string | null;
    effectiveDate?: string | null;
    sourceUrl?: string | null;
    conditions?: ReadonlyArray<{ kind?: string; label?: string } | null> | null;
  }> | null;
}

export interface ModelCostAnalysis {
  pricingMode: CostPagePricingMode;
  blended3to1: number | null;
  scorePerDollar: number | null;
  outputToInputRatio: number | null;
  cacheReadDiscountPercent: number | null;
  cacheSavings30dExample: {
    baselineMonthly: number;
    cachedMonthly: number;
    savingsUsd: number;
    savingsPercent: number;
  } | null;
  batchDiscountPercent: number | null;
  batchSavings30dExample: {
    baselineMonthly: number;
    batchMonthly: number;
    savingsUsd: number;
    savingsPercent: number;
  } | null;
  longContext: CostLongContextAnalysis | null;
  endpointSpread: CostEndpointSpread;
  generativeScenarios: WorkloadScenarioResult[];
  singlePassScenarios: SinglePassScenarioResult[];
  structuredExamples: StructuredRateExample[];
  limitations: string[];
  consolidation: ConsolidationCandidateInfo;
}

function isFiniteNonNeg(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isPositiveFinite(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

function computeEndpointSpread(model: ModelCostInput): CostEndpointSpread {
  const eps = Array.isArray(model.hostingEndpoints) ? model.hostingEndpoints : [];
  let officialHost: string | null = null;
  let officialBlended: number | null = null;
  let cheapestHost: string | null = null;
  let cheapestType: string | null = null;
  let cheapestBlended: number | null = null;

  for (const ep of eps) {
    if (!ep) continue;
    const blend = computeBlendedPrice(ep.inputPer1M, ep.outputPer1M, 3, 1);
    if (blend === null) continue;
    if (ep.providerType === 'Official API' && (officialBlended === null || blend < officialBlended)) {
      officialHost = ep.host;
      officialBlended = blend;
    }
    if (cheapestBlended === null || blend < cheapestBlended) {
      cheapestHost = ep.host;
      cheapestType = ep.providerType ?? 'Endpoint';
      cheapestBlended = blend;
    }
  }

  let savingsPercentVsOfficial: number | null = null;
  if (
    officialBlended !== null &&
    officialBlended > 0 &&
    cheapestBlended !== null &&
    cheapestBlended < officialBlended
  ) {
    savingsPercentVsOfficial = Math.round(((officialBlended - cheapestBlended) / officialBlended) * 100);
  }

  return {
    endpointCount: eps.length,
    officialHost,
    officialBlended3to1: officialBlended,
    cheapestHost,
    cheapestType,
    cheapestBlended3to1: cheapestBlended,
    savingsPercentVsOfficial,
  };
}

function buildStructuredExamples(model: ModelCostInput): StructuredRateExample[] {
  const list = Array.isArray(model.structuredRates) ? model.structuredRates : [];
  const out: StructuredRateExample[] = [];
  for (const r of list) {
    if (!r || !isFiniteNonNeg(r.amountUsd)) continue;
    const conds = (r.conditions ?? [])
      .map((c: { kind?: string; label?: string } | null) =>
        c && typeof c.label === 'string' ? c.label.trim() : ''
      )
      .filter(Boolean);
    out.push({
      category: String(r.category ?? 'general'),
      metric: String(r.metric ?? 'Unit rate'),
      unit: String(r.unit ?? 'per_unit'),
      amountUsd: r.amountUsd,
      pricingTier: String(r.pricingTier ?? 'Standard'),
      providerHost: String(r.providerHost ?? model.provider),
      providerType: String(r.providerType ?? 'API'),
      status: String(r.status ?? 'estimated'),
      sourceUrl: typeof r.sourceUrl === 'string' && r.sourceUrl.startsWith('https://') ? r.sourceUrl : null,
      effectiveDate: typeof r.effectiveDate === 'string' && r.effectiveDate.trim() ? r.effectiveDate.slice(0, 10) : null,
      conditions: conds,
      cost100Units: r.amountUsd * 100,
      cost1KUnits: r.amountUsd * 1000,
      cost10KUnits: r.amountUsd * 10_000,
    });
  }
  return out;
}

const GENERATIVE_WORKLOAD_DEFS = [
  {
    id: 'interactive-chat',
    label: 'Interactive Support / Chat',
    description: 'Standard uncached conversational workload (3:1 input/output ratio).',
    inputTokensPerCall: 1500,
    outputTokensPerCall: 500,
    callsPerDay: 1000,
    cacheHitPercent: 0,
    batchPercent: 0,
  },
  {
    id: 'cached-rag',
    label: 'Prompt-Cached RAG / Agent',
    description: 'Repeated system prompt and retrieved context with 70% cache hits when supported.',
    inputTokensPerCall: 4000,
    outputTokensPerCall: 600,
    callsPerDay: 2000,
    cacheHitPercent: 70,
    batchPercent: 0,
  },
  {
    id: 'long-output',
    label: 'Long-Form / Code Generation',
    description: 'Output-heavy workload (1:3 input/output) where output token rate dominates spend.',
    inputTokensPerCall: 800,
    outputTokensPerCall: 2400,
    callsPerDay: 500,
    cacheHitPercent: 0,
    batchPercent: 0,
  },
  {
    id: 'offline-batch',
    label: 'Offline Batch Pipeline',
    description: 'Asynchronous evaluation, extraction, or classification at 100% Batch API share when supported.',
    inputTokensPerCall: 2000,
    outputTokensPerCall: 500,
    callsPerDay: 5000,
    cacheHitPercent: 0,
    batchPercent: 100,
  },
] as const;

export const COMPARISON_STANDARD_WORKLOAD = {
  inputTokensPerCall: 1500,
  outputTokensPerCall: 500,
  callsPerDay: 1000,
  cacheHitPercent: 0,
  batchPercent: 0,
} as const;

export function analyzeModelCost(
  model: ModelCostInput,
  opts?: { identicalRateSiblingCount?: number }
): ModelCostAnalysis {
  const isNonGen = Boolean(model.isNonGenerative);
  const inRate = isFiniteNonNeg(model.inputPer1M) ? model.inputPer1M : null;
  const outRate = isFiniteNonNeg(model.outputPer1M) ? model.outputPer1M : null;
  const cachedRate = isFiniteNonNeg(model.cachedInputPer1M) ? model.cachedInputPer1M : null;
  const batchRate =
    isFiniteNonNeg(model.batchDiscount) && model.batchDiscount > 0 && model.batchDiscount <= 1
      ? model.batchDiscount
      : null;

  const structuredExamples = buildStructuredExamples(model);
  const endpointSpread = computeEndpointSpread(model);

  let pricingMode: CostPagePricingMode;
  if (isNonGen && inRate !== null) {
    pricingMode = 'token_single_pass';
  } else if (model.pricingUnit === 'per_1m_tokens' && inRate === 0 && outRate === 0) {
    pricingMode = 'token_free';
  } else if (model.pricingUnit === 'per_1m_tokens' && inRate !== null && outRate !== null) {
    pricingMode = 'token_generative';
  } else if (structuredExamples.length > 0) {
    pricingMode = 'structured_multimodal';
  } else if (inRate !== null && outRate !== null) {
    pricingMode = 'token_generative';
  } else {
    pricingMode = 'unpriced';
  }

  const blended3to1 =
    pricingMode === 'token_single_pass'
      ? inRate
      : computeBlendedPrice(inRate, outRate, 3, 1);

  const scorePerDollar =
    pricingMode === 'token_generative'
      ? workloadValue(model.score ?? model.qualityScore ?? null, inRate, outRate)
      : null;

  const outputToInputRatio =
    isPositiveFinite(inRate) && isFiniteNonNeg(outRate) && !isNonGen
      ? Number((outRate / inRate).toFixed(2))
      : null;

  const cacheReadDiscountPercent =
    isPositiveFinite(inRate) && cachedRate !== null && cachedRate <= inRate
      ? Math.round(((inRate - cachedRate) / inRate) * 100)
      : null;

  const batchDiscountPercent = batchRate !== null ? Math.round(batchRate * 100) : null;

  let cacheSavings30dExample: ModelCostAnalysis['cacheSavings30dExample'] = null;
  if (pricingMode === 'token_generative' && cachedRate !== null && isPositiveFinite(inRate)) {
    const base = calculateModelCost(model, {
      inputTokensPerCall: 4000,
      outputTokensPerCall: 600,
      callsPerDay: 2000,
      cacheHitPercent: 0,
      batchPercent: 0,
    });
    const withCache = calculateModelCost(model, {
      inputTokensPerCall: 4000,
      outputTokensPerCall: 600,
      callsPerDay: 2000,
      cacheHitPercent: 70,
      batchPercent: 0,
    });
    if (
      base.monthlyTotalCost !== null &&
      withCache.monthlyTotalCost !== null &&
      base.monthlyTotalCost > 0
    ) {
      const savingsUsd = Math.max(0, base.monthlyTotalCost - withCache.monthlyTotalCost);
      cacheSavings30dExample = {
        baselineMonthly: base.monthlyTotalCost,
        cachedMonthly: withCache.monthlyTotalCost,
        savingsUsd,
        savingsPercent: Math.round((savingsUsd / base.monthlyTotalCost) * 100),
      };
    }
  }

  let batchSavings30dExample: ModelCostAnalysis['batchSavings30dExample'] = null;
  if (pricingMode === 'token_generative' && batchRate !== null) {
    const base = calculateModelCost(model, {
      inputTokensPerCall: 2000,
      outputTokensPerCall: 500,
      callsPerDay: 5000,
      cacheHitPercent: 0,
      batchPercent: 0,
    });
    const withBatch = calculateModelCost(model, {
      inputTokensPerCall: 2000,
      outputTokensPerCall: 500,
      callsPerDay: 5000,
      cacheHitPercent: 0,
      batchPercent: 100,
    });
    if (
      base.monthlyTotalCost !== null &&
      withBatch.monthlyTotalCost !== null &&
      base.monthlyTotalCost > 0
    ) {
      const savingsUsd = Math.max(0, base.monthlyTotalCost - withBatch.monthlyTotalCost);
      batchSavings30dExample = {
        baselineMonthly: base.monthlyTotalCost,
        batchMonthly: withBatch.monthlyTotalCost,
        savingsUsd,
        savingsPercent: Math.round((savingsUsd / base.monthlyTotalCost) * 100),
      };
    }
  }

  let longContext: CostLongContextAnalysis | null = null;
  const thresh = model.longContextThresholdTokens;
  const multIn = model.longContextMultiplierInput ?? 1;
  const multOut = model.longContextMultiplierOutput ?? 1;
  if (
    pricingMode === 'token_generative' &&
    isPositiveFinite(thresh) &&
    (multIn > 1 || multOut > 1)
  ) {
    const exampleIn = Math.round(thresh * 1.15);
    const exampleOut = 1000;
    const lcBreak = calculateModelCost(model, {
      inputTokensPerCall: exampleIn,
      outputTokensPerCall: exampleOut,
      callsPerDay: 1,
      cacheHitPercent: 0,
      batchPercent: 0,
    });
    const stdEquiv =
      inRate !== null && outRate !== null
        ? (exampleIn * inRate + exampleOut * outRate) / 1_000_000
        : null;
    longContext = {
      thresholdTokens: thresh,
      thresholdLabel: formatTokenThreshold(thresh),
      thresholdInclusive: Boolean(model.longContextThresholdInclusive),
      inputMultiplier: multIn,
      outputMultiplier: multOut,
      exampleInputTokens: exampleIn,
      exampleOutputTokens: exampleOut,
      exampleSingleCallCost: lcBreak.costPerRequest,
      exampleStandardEquivalentCost: stdEquiv,
    };
  }

  const generativeScenarios: WorkloadScenarioResult[] =
    pricingMode === 'token_generative' || pricingMode === 'token_free'
      ? GENERATIVE_WORKLOAD_DEFS.map((def) => {
          const effCache = cachedRate !== null ? def.cacheHitPercent : 0;
          const effBatch = batchRate !== null ? def.batchPercent : 0;
          const res = calculateModelCost(model, {
            inputTokensPerCall: def.inputTokensPerCall,
            outputTokensPerCall: def.outputTokensPerCall,
            callsPerDay: def.callsPerDay,
            cacheHitPercent: effCache,
            batchPercent: effBatch,
          });
          return {
            id: def.id,
            label: def.label,
            description: def.description,
            inputTokensPerCall: def.inputTokensPerCall,
            outputTokensPerCall: def.outputTokensPerCall,
            callsPerDay: def.callsPerDay,
            monthlyCalls: res.monthlyCalls,
            cacheHitPercent: effCache,
            batchPercent: effBatch,
            cacheApplied: effCache > 0,
            batchApplied: effBatch > 0,
            monthlyTotalCost: res.monthlyTotalCost,
            costPer1KCalls: res.costPer1KCalls,
            costPerRequest: res.costPerRequest,
            exceedsContextWindow: res.exceedsContextWindow,
            triggersLongContextMultiplier: res.triggersLongContextMultiplier,
            activeContextTierLabel: res.activeContextTierLabel,
          };
        })
      : [];

  const singlePassScenarios: SinglePassScenarioResult[] =
    pricingMode === 'token_single_pass'
      ? [
          { id: '10m', label: '10M Input Tokens', inputTokens: 10_000_000 },
          { id: '100m', label: '100M Input Tokens', inputTokens: 100_000_000 },
          { id: '1b', label: '1B Input Tokens (corpus)', inputTokens: 1_000_000_000 },
        ].map((item) => {
          const std = inRate !== null ? (item.inputTokens * inRate) / 1_000_000 : null;
          const batch = std !== null && batchRate !== null ? std * (1 - batchRate) : null;
          return {
            id: item.id,
            label: item.label,
            inputTokens: item.inputTokens,
            standardCost: std,
            batchCost: batch,
          };
        })
      : [];

  const limitations: string[] = [
    'Estimates exclude applicable taxes, enterprise committed-use discounts, minimum spend tiers, and network/observability costs.',
    'Actual token counts depend on the provider’s tokenizer and may differ by 5–20% across model families for identical text.',
  ];
  if (pricingMode === 'token_generative' && model.cacheWritePer1M != null) {
    limitations.push(
      `Prompt cache writes carry a separate write rate ($${model.cacheWritePer1M}/1M tokens); cache savings depend on how often cached prefixes are reused before TTL expiry.`
    );
  }
  if (pricingMode === 'token_generative' && cachedRate === null) {
    limitations.push(
      'No separate cached input rate is recorded for this model in the current catalog; prompt caching scenarios therefore assume standard input billing.'
    );
  }
  if (batchRate === null && pricingMode === 'token_generative') {
    limitations.push(
      'No asynchronous Batch API discount is recorded for this model; offline pipeline scenarios therefore reflect standard synchronous rates.'
    );
  }
  if (pricingMode === 'token_free') {
    limitations.push(
      'Free ($0) API tiers typically enforce strict per-minute or daily request quotas, lower availability guarantees, or data-usage terms. Verify current provider terms before production use.'
    );
  }
  if (pricingMode === 'structured_multimodal') {
    limitations.push(
      'Non-token models bill by resolution, duration, character volume, or clip/tier minimums; see each rate condition row above before comparing across providers.'
    );
  }
  if (parseContextTokens(model.contextWindow) === null) {
    limitations.push('Context-window limit is not documented for this model in the current catalog; context-fit checks remain unavailable.');
  }

  // Consolidation candidacy (reporting only — never auto-deletes/redirects pages)
  const reasons: string[] = [];
  const lcLower = String(model.lifecycleStatus ?? '').toLowerCase();
  const isNonActive = Boolean(
    model.archived || ['deprecated', 'retired', 'superseded', 'legacy'].includes(lcLower)
  );
  if (pricingMode === 'unpriced') reasons.push('unpriced_no_token_or_structured_rates');
  if (isNonActive && (opts?.identicalRateSiblingCount ?? 0) > 0) {
    reasons.push('non_active_identical_rates_to_sibling');
  }
  if (pricingMode === 'token_free' && isNonActive) {
    reasons.push('non_active_free_offer_stub');
  }

  return {
    pricingMode,
    blended3to1,
    scorePerDollar,
    outputToInputRatio,
    cacheReadDiscountPercent,
    cacheSavings30dExample,
    batchDiscountPercent,
    batchSavings30dExample,
    longContext,
    endpointSpread,
    generativeScenarios,
    singlePassScenarios,
    structuredExamples,
    limitations,
    consolidation: {
      isCandidate: reasons.length > 0,
      reasons,
    },
  };
}

export function buildAlternativeCostComparisons(
  target: ModelCostInput,
  candidates: ReadonlyArray<ModelCostInput>,
  limit = 4
): CostAlternativeComparison[] {
  const targetStd = calculateModelCost(target, COMPARISON_STANDARD_WORKLOAD).monthlyTotalCost;
  const targetBlend = computeBlendedPrice(target.inputPer1M, target.outputPer1M, 3, 1);

  return candidates
    .filter((c) => c.slug !== target.slug)
    .slice(0, limit)
    .map((c) => {
      const cStd = calculateModelCost(c, COMPARISON_STANDARD_WORKLOAD).monthlyTotalCost;
      const cBlend = computeBlendedPrice(c.inputPer1M, c.outputPer1M, 3, 1);
      const deltaPercent =
        targetStd !== null && targetStd > 0 && cStd !== null
          ? Math.round(((cStd - targetStd) / targetStd) * 100)
          : null;
      return {
        slug: c.slug,
        name: c.name,
        provider: c.provider,
        lifecycleLabel: String(c.lifecycleStatus ?? 'Active'),
        contextWindow: c.contextWindow ?? null,
        blended3to1: cBlend,
        standardMonthlyCost: cStd,
        deltaPercent,
        score: c.score ?? null,
        scorePerDollar: workloadValue(c.score ?? null, c.inputPer1M, c.outputPer1M),
        hasCache: isFiniteNonNeg(c.cachedInputPer1M),
        hasBatch: isFiniteNonNeg(c.batchDiscount) && (c.batchDiscount ?? 0) > 0,
        samePricingAsTarget:
          targetBlend !== null && cBlend !== null && Math.abs(targetBlend - cBlend) < 1e-6,
      };
    });
}
