import {
  calculateModelCost,
  parseContextTokens,
  type CostBreakdown,
  type CostInputs,
} from './pricingEngine.ts';
import type { ToolModelData } from './toolModelData.ts';

export interface CacheBatchInputs {
  inputTokensPerCall: number;
  outputTokensPerCall: number;
  callsPerDay: number;
  cacheHitPercent: number;
  cacheWriteSharePercent: number;
  batchPercent: number;
  retriesPercent: number;
}

export interface CacheBatchPreset {
  id: string;
  label: string;
  description: string;
  inputs: CacheBatchInputs;
}

export const DEFAULT_CACHE_BATCH_INPUTS: CacheBatchInputs = {
  inputTokensPerCall: 4000,
  outputTokensPerCall: 800,
  callsPerDay: 2000,
  cacheHitPercent: 60,
  cacheWriteSharePercent: 10,
  batchPercent: 0,
  retriesPercent: 3,
};

export const CACHE_BATCH_PRESETS: CacheBatchPreset[] = [
  {
    id: 'rag-cache',
    label: 'System-prompt RAG',
    description: '4K input, 800 output, 75% cache hit, 10% cache write',
    inputs: {
      inputTokensPerCall: 4000,
      outputTokensPerCall: 800,
      callsPerDay: 5000,
      cacheHitPercent: 75,
      cacheWriteSharePercent: 10,
      batchPercent: 0,
      retriesPercent: 3,
    },
  },
  {
    id: 'nightly-batch',
    label: 'Nightly batch jobs',
    description: '2.5K input, 600 output, 100% batch API',
    inputs: {
      inputTokensPerCall: 2500,
      outputTokensPerCall: 600,
      callsPerDay: 10000,
      cacheHitPercent: 0,
      cacheWriteSharePercent: 0,
      batchPercent: 100,
      retriesPercent: 2,
    },
  },
  {
    id: 'long-context',
    label: 'Long-document review',
    description: '180K input, 2K output, 50% cache hit',
    inputs: {
      inputTokensPerCall: 180000,
      outputTokensPerCall: 2000,
      callsPerDay: 200,
      cacheHitPercent: 50,
      cacheWriteSharePercent: 15,
      batchPercent: 0,
      retriesPercent: 5,
    },
  },
  {
    id: 'hybrid-prod',
    label: 'Hybrid cache + batch',
    description: '6K input, 1K output, 50% cache hit, 40% batch',
    inputs: {
      inputTokensPerCall: 6000,
      outputTokensPerCall: 1000,
      callsPerDay: 3000,
      cacheHitPercent: 50,
      cacheWriteSharePercent: 10,
      batchPercent: 40,
      retriesPercent: 3,
    },
  },
];

export interface ScenarioSavings {
  monthlyDeltaUsd: number | null;
  savingsPercent: number | null;
}

export interface ContextFitAssessment {
  maxContextTokens: number | null;
  requestTokens: number;
  utilizationPercent: number | null;
  exceedsContextWindow: boolean | null;
  triggersLongContextMultiplier: boolean;
  activeContextTierLabel: string;
  longContextThresholdTokens: number | null;
}

export interface CacheBatchEvaluation {
  model: ToolModelData;
  baseline: CostBreakdown;
  cacheOnly: CostBreakdown;
  batchOnly: CostBreakdown;
  combined: CostBreakdown;
  cacheSavings: ScenarioSavings;
  batchSavings: ScenarioSavings;
  combinedSavings: ScenarioSavings;
  contextFit: ContextFitAssessment;
  capabilities: {
    hasCacheRead: boolean;
    hasCacheWrite: boolean;
    hasBatch: boolean;
    hasLongContext: boolean;
  };
}

export const MAX_TOKENS_PER_CALL = 10_000_000;
export const MAX_CALLS_PER_DAY = 100_000_000;

function sanitizeNonNeg(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampPercent(value: number): number {
  return clamp(sanitizeNonNeg(value), 0, 100);
}

function computeSavings(
  baselineTotal: number | null,
  scenarioTotal: number | null
): ScenarioSavings {
  if (
    baselineTotal === null ||
    scenarioTotal === null ||
    !Number.isFinite(baselineTotal) ||
    !Number.isFinite(scenarioTotal)
  ) {
    return { monthlyDeltaUsd: null, savingsPercent: null };
  }
  const delta = Math.round((baselineTotal - scenarioTotal) * 10000) / 10000;
  const pct =
    baselineTotal > 0 ? Math.round(((baselineTotal - scenarioTotal) / baselineTotal) * 1000) / 10 : 0;
  return {
    monthlyDeltaUsd: delta,
    savingsPercent: pct,
  };
}

export function normalizeCacheBatchInputs(inputs: CacheBatchInputs): CacheBatchInputs {
  return {
    inputTokensPerCall: clamp(Math.round(sanitizeNonNeg(inputs.inputTokensPerCall)), 0, MAX_TOKENS_PER_CALL),
    outputTokensPerCall: clamp(Math.round(sanitizeNonNeg(inputs.outputTokensPerCall)), 0, MAX_TOKENS_PER_CALL),
    callsPerDay: clamp(sanitizeNonNeg(inputs.callsPerDay), 0, MAX_CALLS_PER_DAY),
    cacheHitPercent: clampPercent(inputs.cacheHitPercent),
    cacheWriteSharePercent: clampPercent(inputs.cacheWriteSharePercent),
    batchPercent: clampPercent(inputs.batchPercent),
    retriesPercent: clampPercent(inputs.retriesPercent),
  };
}

export function evaluateCacheBatchScenario(
  model: ToolModelData,
  rawInputs: CacheBatchInputs
): CacheBatchEvaluation {
  const inputs = normalizeCacheBatchInputs(rawInputs);
  const sharedBase: Omit<CostInputs, 'cacheHitPercent' | 'cacheWriteSharePercent' | 'batchPercent'> = {
    inputTokensPerCall: inputs.inputTokensPerCall,
    outputTokensPerCall: inputs.outputTokensPerCall,
    callsPerDay: inputs.callsPerDay,
    retriesPercent: inputs.retriesPercent,
  };

  const baseline = calculateModelCost(model, {
    ...sharedBase,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
  });

  const cacheOnly = calculateModelCost(model, {
    ...sharedBase,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: inputs.cacheWriteSharePercent,
    batchPercent: 0,
  });

  const batchOnly = calculateModelCost(model, {
    ...sharedBase,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: inputs.batchPercent,
  });

  const combined = calculateModelCost(model, {
    ...sharedBase,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: inputs.cacheWriteSharePercent,
    batchPercent: inputs.batchPercent,
  });

  const maxContextTokens = parseContextTokens(model.contextWindow);
  const requestTokens = inputs.inputTokensPerCall + inputs.outputTokensPerCall;
  const utilizationPercent =
    maxContextTokens !== null && maxContextTokens > 0
      ? Math.round((requestTokens / maxContextTokens) * 1000) / 10
      : null;

  const hasCacheRead =
    typeof model.cachedInputPer1M === 'number' &&
    Number.isFinite(model.cachedInputPer1M) &&
    model.cachedInputPer1M >= 0;
  const hasCacheWrite =
    typeof model.cacheWritePer1M === 'number' &&
    Number.isFinite(model.cacheWritePer1M) &&
    model.cacheWritePer1M >= 0;
  const hasBatch = combined.batchSupported;
  const hasLongContext =
    typeof model.longContextThresholdTokens === 'number' &&
    model.longContextThresholdTokens > 0 &&
    ((typeof model.longContextMultiplierInput === 'number' && model.longContextMultiplierInput > 1) ||
      (typeof model.longContextMultiplierOutput === 'number' && model.longContextMultiplierOutput > 1));

  return {
    model,
    baseline,
    cacheOnly,
    batchOnly,
    combined,
    cacheSavings: computeSavings(baseline.monthlyTotalCost, cacheOnly.monthlyTotalCost),
    batchSavings: computeSavings(baseline.monthlyTotalCost, batchOnly.monthlyTotalCost),
    combinedSavings: computeSavings(baseline.monthlyTotalCost, combined.monthlyTotalCost),
    contextFit: {
      maxContextTokens,
      requestTokens,
      utilizationPercent,
      exceedsContextWindow: combined.exceedsContextWindow,
      triggersLongContextMultiplier: combined.triggersLongContextMultiplier,
      activeContextTierLabel: combined.activeContextTierLabel,
      longContextThresholdTokens:
        typeof model.longContextThresholdTokens === 'number' && model.longContextThresholdTokens > 0
          ? model.longContextThresholdTokens
          : null,
    },
    capabilities: {
      hasCacheRead,
      hasCacheWrite,
      hasBatch,
      hasLongContext,
    },
  };
}

export interface RankCacheBatchOptions {
  hideFree?: boolean;
  onlyFittingContext?: boolean;
  onlyWithSavingsSupport?: boolean;
  limit?: number;
}

export function rankCacheBatchModels(
  models: ToolModelData[],
  inputs: CacheBatchInputs,
  options: RankCacheBatchOptions = {}
): CacheBatchEvaluation[] {
  const {
    hideFree = true,
    onlyFittingContext = false,
    onlyWithSavingsSupport = false,
    limit = 12,
  } = options;

  return models
    .filter((m) => {
      if (m.inputPer1M == null || m.outputPer1M == null) return false;
      if (hideFree && m.inputPer1M <= 0 && m.outputPer1M <= 0) return false;
      if (hideFree && /\bcontributor\b/i.test(m.name)) return false;
      return true;
    })
    .map((m) => evaluateCacheBatchScenario(m, inputs))
    .filter((ev) => {
      if (!ev.combined.hasPricingData || ev.combined.monthlyTotalCost === null) return false;
      if (onlyFittingContext && ev.contextFit.exceedsContextWindow !== false) return false;
      if (onlyWithSavingsSupport && !ev.capabilities.hasCacheRead && !ev.capabilities.hasBatch) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aCost = a.combined.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
      const bCost = b.combined.monthlyTotalCost ?? Number.POSITIVE_INFINITY;
      if (aCost !== bCost) return aCost - bCost;
      return a.model.name.localeCompare(b.model.name);
    })
    .slice(0, Math.max(1, limit));
}
