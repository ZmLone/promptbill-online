import {
  calculateModelCost,
  parseContextTokens,
  type LLMModel,
} from './pricingEngine.ts';

export type WorkflowMode = 'rag' | 'chatbot' | 'agent';
export type RagInjectionMode = 'every_turn' | 'first_turn_only';
export type HistoryRetentionMode = 'full' | 'sliding_window';

export interface AgentRagInputs {
  workflowMode: WorkflowMode;
  sessionsPerDay: number;
  turnsPerSession: number;
  systemPromptTokens: number;
  ragChunksPerTurn: number;
  tokensPerChunk: number;
  ragInjectionMode: RagInjectionMode;
  userPromptTokensPerTurn: number;
  toolObservationTokensPerTurn: number;
  outputTokensPerTurn: number;
  reasoningTokensPerTurn: number;
  historyRetentionMode: HistoryRetentionMode;
  historyWindowTurns: number;
  prefixCacheHitPercent: number;
  cacheWriteSharePercent?: number;
  retriesPercent: number;
  embeddingCostPer1MTokens: number;
  embeddingTokensPerSession: number;
}

export interface AgentRagPreset {
  id: string;
  label: string;
  description: string;
  inputs: AgentRagInputs;
}

export interface TurnTokenProfile {
  turn: number;
  systemTokens: number;
  historyTokens: number;
  ragTokens: number;
  userTokens: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  eligibleCachePrefixTokens: number;
  effectiveCacheHitPercent: number;
}

export interface AgentRagModelEvaluation {
  model: LLMModel;
  hasPricingData: boolean;
  hasCacheReadRate: boolean;
  hasCacheWriteRate: boolean;
  monthlySessions: number;
  monthlyLlmCalls: number;
  effectiveMonthlyLlmCalls: number;
  turnsPerSession: number;
  totalInputTokensPerSession: number;
  totalOutputTokensPerSession: number;
  totalReasoningTokensPerSession: number;
  peakTurnInputTokens: number;
  peakTurnTotalTokens: number;
  contextWindowTokens: number | null;
  peakContextUtilizationPercent: number | null;
  exceedsContextWindow: boolean | null;
  triggersLongContext: boolean;
  longContextTurnsCount: number;
  monthlyLlmCost: number | null;
  monthlyLlmCostNoCache: number | null;
  monthlyRetryOverheadCost: number | null;
  /** Signed 30-day delta: positive = savings vs. uncached, negative = net cost increase. */
  monthlyCacheSavings: number | null;
  monthlyEmbeddingCost: number;
  monthlyTotalCost: number | null;
  costPerSession: number | null;
  costPer1KSessions: number | null;
  turnProfiles: TurnTokenProfile[];
}

export const DAYS_PER_MONTH = 30;
export const MAX_TURNS_PER_SESSION = 50;
export const MAX_SESSIONS_PER_DAY = 100_000_000;
export const MAX_TOKENS_PER_FIELD = 10_000_000;
export const MAX_RAG_CHUNKS = 10_000;
export const MAX_EMBEDDING_RATE_PER_1M = 10_000;

export const AGENT_RAG_PRESETS: AgentRagPreset[] = [
  {
    id: 'rag-qa',
    label: 'RAG Q&A pipeline',
    description: 'Short-turn retrieval with 6 chunks (500 tok each) injected freshly per turn and grounded answers.',
    inputs: {
      workflowMode: 'rag',
      sessionsPerDay: 2000,
      turnsPerSession: 2,
      systemPromptTokens: 600,
      ragChunksPerTurn: 6,
      tokensPerChunk: 500,
      ragInjectionMode: 'every_turn',
      userPromptTokensPerTurn: 120,
      toolObservationTokensPerTurn: 0,
      outputTokensPerTurn: 450,
      reasoningTokensPerTurn: 0,
      historyRetentionMode: 'full',
      historyWindowTurns: 4,
      prefixCacheHitPercent: 60,
      cacheWriteSharePercent: 0,
      retriesPercent: 2,
      embeddingCostPer1MTokens: 0,
      embeddingTokensPerSession: 0,
    },
  },
  {
    id: 'support-chatbot',
    label: 'Multi-turn support chatbot',
    description: '8-turn customer conversation with growing history, initial KB context, and prefix caching.',
    inputs: {
      workflowMode: 'chatbot',
      sessionsPerDay: 1000,
      turnsPerSession: 8,
      systemPromptTokens: 1200,
      ragChunksPerTurn: 4,
      tokensPerChunk: 400,
      ragInjectionMode: 'first_turn_only',
      userPromptTokensPerTurn: 150,
      toolObservationTokensPerTurn: 0,
      outputTokensPerTurn: 320,
      reasoningTokensPerTurn: 0,
      historyRetentionMode: 'full',
      historyWindowTurns: 6,
      prefixCacheHitPercent: 75,
      cacheWriteSharePercent: 0,
      retriesPercent: 3,
      embeddingCostPer1MTokens: 0,
      embeddingTokensPerSession: 0,
    },
  },
  {
    id: 'coding-agent',
    label: 'Tool-using coding agent',
    description: '10-step agentic loop with tool schemas, file/test observations, reasoning tokens, and retries.',
    inputs: {
      workflowMode: 'agent',
      sessionsPerDay: 300,
      turnsPerSession: 10,
      systemPromptTokens: 3500,
      ragChunksPerTurn: 0,
      tokensPerChunk: 0,
      ragInjectionMode: 'first_turn_only',
      userPromptTokensPerTurn: 250,
      toolObservationTokensPerTurn: 1800,
      outputTokensPerTurn: 650,
      reasoningTokensPerTurn: 800,
      historyRetentionMode: 'full',
      historyWindowTurns: 6,
      prefixCacheHitPercent: 80,
      cacheWriteSharePercent: 0,
      retriesPercent: 8,
      embeddingCostPer1MTokens: 0,
      embeddingTokensPerSession: 0,
    },
  },
];

function sanitizeNonNeg(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function nullableFiniteNonNeg(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10000) / 10000;
}

function roundUnitMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1_000_000) / 1_000_000;
}

export type SanitizedAgentRagInputs = AgentRagInputs & {
  cacheWriteSharePercent: number;
};

export function sanitizeAgentRagInputs(raw: AgentRagInputs): SanitizedAgentRagInputs {
  const workflowMode: WorkflowMode =
    raw.workflowMode === 'rag' || raw.workflowMode === 'chatbot' || raw.workflowMode === 'agent'
      ? raw.workflowMode
      : 'rag';
  const ragInjectionMode: RagInjectionMode =
    raw.ragInjectionMode === 'first_turn_only' ? 'first_turn_only' : 'every_turn';
  const historyRetentionMode: HistoryRetentionMode =
    raw.historyRetentionMode === 'sliding_window' ? 'sliding_window' : 'full';

  return {
    workflowMode,
    sessionsPerDay: clamp(sanitizeNonNeg(raw.sessionsPerDay, 0), 0, MAX_SESSIONS_PER_DAY),
    turnsPerSession: clamp(Math.round(sanitizeNonNeg(raw.turnsPerSession, 1)), 1, MAX_TURNS_PER_SESSION),
    systemPromptTokens: clamp(Math.round(sanitizeNonNeg(raw.systemPromptTokens, 0)), 0, MAX_TOKENS_PER_FIELD),
    ragChunksPerTurn: clamp(Math.round(sanitizeNonNeg(raw.ragChunksPerTurn, 0)), 0, MAX_RAG_CHUNKS),
    tokensPerChunk: clamp(Math.round(sanitizeNonNeg(raw.tokensPerChunk, 0)), 0, MAX_TOKENS_PER_FIELD),
    ragInjectionMode,
    userPromptTokensPerTurn: clamp(Math.round(sanitizeNonNeg(raw.userPromptTokensPerTurn, 0)), 0, MAX_TOKENS_PER_FIELD),
    toolObservationTokensPerTurn: clamp(Math.round(sanitizeNonNeg(raw.toolObservationTokensPerTurn, 0)), 0, MAX_TOKENS_PER_FIELD),
    outputTokensPerTurn: clamp(Math.round(sanitizeNonNeg(raw.outputTokensPerTurn, 0)), 0, MAX_TOKENS_PER_FIELD),
    reasoningTokensPerTurn: clamp(Math.round(sanitizeNonNeg(raw.reasoningTokensPerTurn, 0)), 0, MAX_TOKENS_PER_FIELD),
    historyRetentionMode,
    historyWindowTurns: clamp(Math.round(sanitizeNonNeg(raw.historyWindowTurns, 0)), 0, MAX_TURNS_PER_SESSION),
    prefixCacheHitPercent: clamp(sanitizeNonNeg(raw.prefixCacheHitPercent, 0), 0, 100),
    cacheWriteSharePercent: clamp(sanitizeNonNeg(raw.cacheWriteSharePercent, 0), 0, 100),
    retriesPercent: clamp(sanitizeNonNeg(raw.retriesPercent, 0), 0, 100),
    embeddingCostPer1MTokens: clamp(sanitizeNonNeg(raw.embeddingCostPer1MTokens, 0), 0, MAX_EMBEDDING_RATE_PER_1M),
    embeddingTokensPerSession: clamp(Math.round(sanitizeNonNeg(raw.embeddingTokensPerSession, 0)), 0, MAX_TOKENS_PER_FIELD),
  };
}

/**
 * Builds the deterministic per-turn token profile for a multi-turn RAG, chatbot, or agent session.
 *
 * Accounting contract:
 * - Each completed prior turn contributes (user + assistant output + tool observation) tokens to history.
 *   Tool observations from step t-1 enter input context at step t (so a 1-turn session has 0 prior observations).
 * - In `every_turn` mode, RAG chunks are injected ephemerally at the end of each turn and not accumulated in history.
 * - In `first_turn_only` mode, Turn-1 RAG chunks remain in context across subsequent turns until evicted by a sliding window.
 * - Prefix cache eligibility on turn t includes ONLY tokens that were already sent as input in a stable prefix:
 *   - Turn 1 or any turn where `sliding_window` is evicting prior turns: only `systemPromptTokens`.
 *   - Turn t >= 2 without eviction: Turn (t-1)'s input minus any ephemeral `every_turn` RAG chunks.
 *     Newly arriving tokens on turn t (prior turn's assistant output, tool observations, current user message, and fresh RAG)
 *     are never credited as cache hits on the turn they first appear.
 */
export function buildTurnTokenProfiles(rawInputs: AgentRagInputs): TurnTokenProfile[] {
  const inputs = sanitizeAgentRagInputs(rawInputs);
  const ragTokensPerInjection = inputs.ragChunksPerTurn * inputs.tokensPerChunk;
  const perTurnHistoryDelta =
    inputs.userPromptTokensPerTurn +
    inputs.outputTokensPerTurn +
    inputs.toolObservationTokensPerTurn;

  const profiles: TurnTokenProfile[] = [];
  let prevTurnStablePrefixTokens = inputs.systemPromptTokens;

  for (let turn = 1; turn <= inputs.turnsPerSession; turn += 1) {
    const priorTurnsCount =
      inputs.historyRetentionMode === 'full'
        ? turn - 1
        : Math.min(turn - 1, inputs.historyWindowTurns);

    const historyTokens = priorTurnsCount * perTurnHistoryDelta;

    const ragTokens =
      inputs.ragInjectionMode === 'every_turn'
        ? ragTokensPerInjection
        : turn === 1 ||
            inputs.historyRetentionMode === 'full' ||
            turn - 1 <= inputs.historyWindowTurns
          ? ragTokensPerInjection
          : 0;

    const inputTokens =
      inputs.systemPromptTokens +
      historyTokens +
      ragTokens +
      inputs.userPromptTokensPerTurn;

    const windowEvicting =
      inputs.historyRetentionMode === 'sliding_window' &&
      turn - 1 > inputs.historyWindowTurns;

    const eligibleCachePrefixTokens =
      turn === 1 || windowEvicting
        ? inputs.systemPromptTokens
        : Math.min(inputTokens, prevTurnStablePrefixTokens);

    const effectiveCacheHitPercent =
      inputTokens > 0
        ? clamp((eligibleCachePrefixTokens / inputTokens) * inputs.prefixCacheHitPercent, 0, 100)
        : 0;

    profiles.push({
      turn,
      systemTokens: inputs.systemPromptTokens,
      historyTokens,
      ragTokens,
      userTokens: inputs.userPromptTokensPerTurn,
      inputTokens,
      outputTokens: inputs.outputTokensPerTurn,
      reasoningTokens: inputs.reasoningTokensPerTurn,
      eligibleCachePrefixTokens,
      effectiveCacheHitPercent,
    });

    // The prefix of this turn's input that will remain verbatim at the start of turn (t + 1)
    // assuming ephemeral every_turn RAG chunks are placed after conversation history.
    prevTurnStablePrefixTokens =
      inputs.ragInjectionMode === 'every_turn'
        ? inputTokens - ragTokens
        : inputTokens;
  }

  return profiles;
}

interface TierBucket {
  turnCount: number;
  sumInput: number;
  sumCachedInput: number;
  sumOutput: number;
  sumReasoning: number;
}

function createEmptyBucket(): TierBucket {
  return {
    turnCount: 0,
    sumInput: 0,
    sumCachedInput: 0,
    sumOutput: 0,
    sumReasoning: 0,
  };
}

function addToBucket(bucket: TierBucket, profile: TurnTokenProfile): void {
  bucket.turnCount += 1;
  bucket.sumInput += profile.inputTokens;
  bucket.sumCachedInput += (profile.inputTokens * profile.effectiveCacheHitPercent) / 100;
  bucket.sumOutput += profile.outputTokens;
  bucket.sumReasoning += profile.reasoningTokens;
}

interface BucketCostTotals {
  hasPricingData: boolean;
  monthlyTotalCost: number;
  monthlyRetryOverheadCost: number;
}

function evaluateBucketWithEngine(
  model: LLMModel,
  bucket: TierBucket,
  sessionsPerDay: number,
  retriesPercent: number,
  applyCache: boolean,
  cacheWriteSharePercent: number
): BucketCostTotals {
  if (bucket.turnCount === 0) {
    return { hasPricingData: true, monthlyTotalCost: 0, monthlyRetryOverheadCost: 0 };
  }

  const meanInput = bucket.sumInput / bucket.turnCount;
  const meanOutput = bucket.sumOutput / bucket.turnCount;
  const meanReasoning = bucket.sumReasoning / bucket.turnCount;
  const bucketCacheHitPct =
    applyCache && bucket.sumInput > 0
      ? clamp((bucket.sumCachedInput / bucket.sumInput) * 100, 0, 100)
      : 0;

  const breakdown = calculateModelCost(model, {
    inputTokensPerCall: meanInput,
    outputTokensPerCall: meanOutput,
    reasoningTokensPerCall: meanReasoning,
    callsPerDay: sessionsPerDay * bucket.turnCount,
    cacheHitPercent: bucketCacheHitPct,
    cacheWriteSharePercent: applyCache ? cacheWriteSharePercent : 0,
    batchPercent: 0,
    retriesPercent,
  });

  if (!breakdown.hasPricingData || breakdown.monthlyTotalCost === null) {
    return { hasPricingData: false, monthlyTotalCost: 0, monthlyRetryOverheadCost: 0 };
  }

  return {
    hasPricingData: true,
    monthlyTotalCost: breakdown.monthlyTotalCost,
    monthlyRetryOverheadCost: breakdown.monthlyRetryOverheadCost ?? 0,
  };
}

function evaluateAgentRagModelWithProfiles(
  model: LLMModel,
  inputs: SanitizedAgentRagInputs,
  turnProfiles: TurnTokenProfile[]
): AgentRagModelEvaluation {
  const monthlySessions = inputs.sessionsPerDay * DAYS_PER_MONTH;
  const monthlyLlmCalls = monthlySessions * inputs.turnsPerSession;
  const effectiveMonthlyLlmCalls = monthlyLlmCalls * (1 + inputs.retriesPercent / 100);

  const thresholdTokens = nullableFiniteNonNeg(model.longContextThresholdTokens);
  const rawCtxInMult = nullableFiniteNonNeg(model.longContextMultiplierInput);
  const rawCtxOutMult = nullableFiniteNonNeg(model.longContextMultiplierOutput);
  const hasLongContextConfig =
    thresholdTokens !== null &&
    thresholdTokens > 0 &&
    ((rawCtxInMult !== null && rawCtxInMult > 1) ||
      (rawCtxOutMult !== null && rawCtxOutMult > 1));

  const hasCacheReadRate = nullableFiniteNonNeg(model.cachedInputPer1M) !== null;
  const hasCacheWriteRate = nullableFiniteNonNeg(model.cacheWritePer1M) !== null;

  let totalInputTokensPerSession = 0;
  let totalOutputTokensPerSession = 0;
  let totalReasoningTokensPerSession = 0;
  let peakTurnInputTokens = 0;
  let peakTurnTotalTokens = 0;

  const standardBucket = createEmptyBucket();
  const longContextBucket = createEmptyBucket();

  for (const profile of turnProfiles) {
    totalInputTokensPerSession += profile.inputTokens;
    totalOutputTokensPerSession += profile.outputTokens;
    totalReasoningTokensPerSession += profile.reasoningTokens;

    if (profile.inputTokens > peakTurnInputTokens) {
      peakTurnInputTokens = profile.inputTokens;
    }
    const turnTotal = profile.inputTokens + profile.outputTokens + profile.reasoningTokens;
    if (turnTotal > peakTurnTotalTokens) {
      peakTurnTotalTokens = turnTotal;
    }

    if (hasLongContextConfig && thresholdTokens !== null && profile.inputTokens > thresholdTokens) {
      addToBucket(longContextBucket, profile);
    } else {
      addToBucket(standardBucket, profile);
    }
  }

  // Guard against floating-point edge case where longContextBucket mean rounds down to threshold
  const canUseBuckets =
    longContextBucket.turnCount === 0 ||
    thresholdTokens === null ||
    longContextBucket.sumInput / longContextBucket.turnCount > thresholdTokens;

  let hasPricingData = true;
  let monthlyLlmCostSum = 0;
  let monthlyLlmCostNoCacheSum = 0;
  let monthlyRetryOverheadSum = 0;

  const needsSeparateNoCachePass =
    (hasCacheReadRate && inputs.prefixCacheHitPercent > 0) ||
    (hasCacheWriteRate && inputs.cacheWriteSharePercent > 0);

  if (canUseBuckets) {
    const stdWith = evaluateBucketWithEngine(
      model,
      standardBucket,
      inputs.sessionsPerDay,
      inputs.retriesPercent,
      true,
      inputs.cacheWriteSharePercent
    );
    const longWith = evaluateBucketWithEngine(
      model,
      longContextBucket,
      inputs.sessionsPerDay,
      inputs.retriesPercent,
      true,
      inputs.cacheWriteSharePercent
    );

    if (!stdWith.hasPricingData || !longWith.hasPricingData) {
      hasPricingData = false;
    } else {
      monthlyLlmCostSum = stdWith.monthlyTotalCost + longWith.monthlyTotalCost;
      monthlyRetryOverheadSum =
        stdWith.monthlyRetryOverheadCost + longWith.monthlyRetryOverheadCost;

      if (needsSeparateNoCachePass) {
        const stdNo = evaluateBucketWithEngine(
          model,
          standardBucket,
          inputs.sessionsPerDay,
          inputs.retriesPercent,
          false,
          0
        );
        const longNo = evaluateBucketWithEngine(
          model,
          longContextBucket,
          inputs.sessionsPerDay,
          inputs.retriesPercent,
          false,
          0
        );
        monthlyLlmCostNoCacheSum = stdNo.monthlyTotalCost + longNo.monthlyTotalCost;
      } else {
        monthlyLlmCostNoCacheSum = monthlyLlmCostSum;
      }
    }
  } else {
    // Fallback per-turn evaluation if a non-integer threshold sits within 1 ULP of bucket mean
    for (const profile of turnProfiles) {
      const withCache = calculateModelCost(model, {
        inputTokensPerCall: profile.inputTokens,
        outputTokensPerCall: profile.outputTokens,
        reasoningTokensPerCall: profile.reasoningTokens,
        callsPerDay: inputs.sessionsPerDay,
        cacheHitPercent: profile.effectiveCacheHitPercent,
        cacheWriteSharePercent: inputs.cacheWriteSharePercent,
        batchPercent: 0,
        retriesPercent: inputs.retriesPercent,
      });

      if (!withCache.hasPricingData || withCache.monthlyTotalCost === null) {
        hasPricingData = false;
        break;
      }
      monthlyLlmCostSum += withCache.monthlyTotalCost;
      monthlyRetryOverheadSum += withCache.monthlyRetryOverheadCost ?? 0;

      if (needsSeparateNoCachePass) {
        const withoutCache = calculateModelCost(model, {
          inputTokensPerCall: profile.inputTokens,
          outputTokensPerCall: profile.outputTokens,
          reasoningTokensPerCall: profile.reasoningTokens,
          callsPerDay: inputs.sessionsPerDay,
          cacheHitPercent: 0,
          cacheWriteSharePercent: 0,
          batchPercent: 0,
          retriesPercent: inputs.retriesPercent,
        });
        monthlyLlmCostNoCacheSum += withoutCache.monthlyTotalCost ?? 0;
      } else {
        monthlyLlmCostNoCacheSum += withCache.monthlyTotalCost;
      }
    }
  }

  const contextWindowTokens = parseContextTokens(model.contextWindow);
  const peakContextUtilizationPercent =
    contextWindowTokens !== null && contextWindowTokens > 0
      ? Math.round((peakTurnTotalTokens / contextWindowTokens) * 1000) / 10
      : null;

  // Compute context overflow from peakTurnTotalTokens (input + output + reasoning) so fit status
  // and peakContextUtilizationPercent are always consistent even when reasoning tokens are non-zero.
  const exceedsContextWindow =
    contextWindowTokens !== null && contextWindowTokens > 0
      ? peakTurnTotalTokens > contextWindowTokens
      : null;

  const monthlyEmbeddingCost = roundMoney(
    monthlySessions * (inputs.embeddingTokensPerSession / 1_000_000) * inputs.embeddingCostPer1MTokens
  );

  const monthlyLlmCost = hasPricingData ? roundMoney(monthlyLlmCostSum) : null;
  const monthlyLlmCostNoCache = hasPricingData ? roundMoney(monthlyLlmCostNoCacheSum) : null;
  const monthlyRetryOverheadCost = hasPricingData ? roundMoney(monthlyRetryOverheadSum) : null;
  const monthlyCacheSavings =
    monthlyLlmCost !== null && monthlyLlmCostNoCache !== null
      ? roundMoney(monthlyLlmCostNoCache - monthlyLlmCost)
      : null;
  const monthlyTotalCost =
    monthlyLlmCost !== null ? roundMoney(monthlyLlmCost + monthlyEmbeddingCost) : null;

  const costPerSession =
    monthlyTotalCost !== null && monthlySessions > 0
      ? roundUnitMoney(monthlyTotalCost / monthlySessions)
      : null;
  const costPer1KSessions =
    monthlyTotalCost !== null && monthlySessions > 0
      ? roundMoney((monthlyTotalCost / monthlySessions) * 1000)
      : null;

  return {
    model,
    hasPricingData,
    hasCacheReadRate,
    hasCacheWriteRate,
    monthlySessions,
    monthlyLlmCalls,
    effectiveMonthlyLlmCalls,
    turnsPerSession: inputs.turnsPerSession,
    totalInputTokensPerSession,
    totalOutputTokensPerSession,
    totalReasoningTokensPerSession,
    peakTurnInputTokens,
    peakTurnTotalTokens,
    contextWindowTokens,
    peakContextUtilizationPercent,
    exceedsContextWindow,
    triggersLongContext: longContextBucket.turnCount > 0,
    longContextTurnsCount: longContextBucket.turnCount,
    monthlyLlmCost,
    monthlyLlmCostNoCache,
    monthlyRetryOverheadCost,
    monthlyCacheSavings,
    monthlyEmbeddingCost,
    monthlyTotalCost,
    costPerSession,
    costPer1KSessions,
    turnProfiles,
  };
}

/**
 * Evaluates a model across all turns of a RAG, chatbot, or agent workflow using the shared pricingEngine.
 */
export function evaluateAgentRagModel(
  model: LLMModel,
  rawInputs: AgentRagInputs
): AgentRagModelEvaluation {
  const inputs = sanitizeAgentRagInputs(rawInputs);
  const turnProfiles = buildTurnTokenProfiles(inputs);
  return evaluateAgentRagModelWithProfiles(model, inputs, turnProfiles);
}

function fitRankTier(exceedsContextWindow: boolean | null): number {
  if (exceedsContextWindow === false) return 0; // Verified fits
  if (exceedsContextWindow === null) return 1; // Unknown context window
  return 2; // Verified overflow
}

export function rankAgentRagModels(
  models: LLMModel[],
  rawInputs: AgentRagInputs
): AgentRagModelEvaluation[] {
  const inputs = sanitizeAgentRagInputs(rawInputs);
  const turnProfiles = buildTurnTokenProfiles(inputs);

  return models
    .map((model) => evaluateAgentRagModelWithProfiles(model, inputs, turnProfiles))
    .filter((row) => row.hasPricingData && row.monthlyTotalCost !== null)
    .sort((a, b) => {
      const tierDiff = fitRankTier(a.exceedsContextWindow) - fitRankTier(b.exceedsContextWindow);
      if (tierDiff !== 0) return tierDiff;
      const costDiff = (a.monthlyTotalCost ?? Infinity) - (b.monthlyTotalCost ?? Infinity);
      if (costDiff !== 0) return costDiff;
      return a.model.id.localeCompare(b.model.id);
    });
}
