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
  monthlySessions: number;
  monthlyLlmCalls: number;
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
  monthlyLlmCost: number | null;
  monthlyLlmCostNoCache: number | null;
  monthlyCacheSavings: number | null;
  monthlyEmbeddingCost: number;
  monthlyTotalCost: number | null;
  costPerSession: number | null;
  costPer1KSessions: number | null;
  turnProfiles: TurnTokenProfile[];
}

export const MAX_TURNS_PER_SESSION = 50;

export const AGENT_RAG_PRESETS: AgentRagPreset[] = [
  {
    id: 'rag-qa',
    label: 'RAG Q&A pipeline',
    description: 'Single-turn or short-turn retrieval with 6 chunks (500 tok each) and grounded answers.',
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundMoney(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function sanitizeAgentRagInputs(raw: AgentRagInputs): AgentRagInputs {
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
    sessionsPerDay: sanitizeNonNeg(raw.sessionsPerDay, 0),
    turnsPerSession: clamp(Math.round(sanitizeNonNeg(raw.turnsPerSession, 1)), 1, MAX_TURNS_PER_SESSION),
    systemPromptTokens: sanitizeNonNeg(raw.systemPromptTokens, 0),
    ragChunksPerTurn: sanitizeNonNeg(raw.ragChunksPerTurn, 0),
    tokensPerChunk: sanitizeNonNeg(raw.tokensPerChunk, 0),
    ragInjectionMode,
    userPromptTokensPerTurn: sanitizeNonNeg(raw.userPromptTokensPerTurn, 0),
    toolObservationTokensPerTurn: sanitizeNonNeg(raw.toolObservationTokensPerTurn, 0),
    outputTokensPerTurn: sanitizeNonNeg(raw.outputTokensPerTurn, 0),
    reasoningTokensPerTurn: sanitizeNonNeg(raw.reasoningTokensPerTurn, 0),
    historyRetentionMode,
    historyWindowTurns: clamp(Math.round(sanitizeNonNeg(raw.historyWindowTurns, 0)), 0, MAX_TURNS_PER_SESSION),
    prefixCacheHitPercent: clamp(sanitizeNonNeg(raw.prefixCacheHitPercent, 0), 0, 100),
    retriesPercent: clamp(sanitizeNonNeg(raw.retriesPercent, 0), 0, 100),
    embeddingCostPer1MTokens: sanitizeNonNeg(raw.embeddingCostPer1MTokens, 0),
    embeddingTokensPerSession: sanitizeNonNeg(raw.embeddingTokensPerSession, 0),
  };
}

/**
 * Builds the deterministic per-turn token profile for a multi-turn RAG, chatbot, or agent session.
 * Each completed prior turn contributes user + assistant output + tool observation tokens to history.
 */
export function buildTurnTokenProfiles(rawInputs: AgentRagInputs): TurnTokenProfile[] {
  const inputs = sanitizeAgentRagInputs(rawInputs);
  const ragTokensPerInjection = inputs.ragChunksPerTurn * inputs.tokensPerChunk;
  const perTurnHistoryDelta =
    inputs.userPromptTokensPerTurn +
    inputs.outputTokensPerTurn +
    inputs.toolObservationTokensPerTurn;

  const profiles: TurnTokenProfile[] = [];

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
        : inputs.systemPromptTokens +
          historyTokens +
          (inputs.ragInjectionMode === 'first_turn_only' ? ragTokens : 0);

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
  }

  return profiles;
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

  const monthlySessions = inputs.sessionsPerDay * 30;
  const monthlyLlmCalls = monthlySessions * inputs.turnsPerSession;

  let totalInputTokensPerSession = 0;
  let totalOutputTokensPerSession = 0;
  let totalReasoningTokensPerSession = 0;
  let peakTurnInputTokens = 0;
  let peakTurnTotalTokens = 0;

  let hasPricingData = true;
  let monthlyLlmCostSum = 0;
  let monthlyLlmCostNoCacheSum = 0;
  let triggersLongContext = false;
  let exceedsContextWindow: boolean | null = null;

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

    const withCache = calculateModelCost(model, {
      inputTokensPerCall: profile.inputTokens,
      outputTokensPerCall: profile.outputTokens,
      reasoningTokensPerCall: profile.reasoningTokens,
      callsPerDay: inputs.sessionsPerDay,
      cacheHitPercent: profile.effectiveCacheHitPercent,
      batchPercent: 0,
      retriesPercent: inputs.retriesPercent,
    });

    const withoutCache = calculateModelCost(model, {
      inputTokensPerCall: profile.inputTokens,
      outputTokensPerCall: profile.outputTokens,
      reasoningTokensPerCall: profile.reasoningTokens,
      callsPerDay: inputs.sessionsPerDay,
      cacheHitPercent: 0,
      batchPercent: 0,
      retriesPercent: inputs.retriesPercent,
    });

    if (!withCache.hasPricingData || withCache.monthlyTotalCost === null || withoutCache.monthlyTotalCost === null) {
      hasPricingData = false;
    } else {
      monthlyLlmCostSum += withCache.monthlyTotalCost;
      monthlyLlmCostNoCacheSum += withoutCache.monthlyTotalCost;
    }

    if (withCache.triggersLongContextMultiplier) {
      triggersLongContext = true;
    }

    if (withCache.exceedsContextWindow === true) {
      exceedsContextWindow = true;
    } else if (withCache.exceedsContextWindow === false && exceedsContextWindow === null) {
      exceedsContextWindow = false;
    }
  }

  const contextWindowTokens = parseContextTokens(model.contextWindow);
  const peakContextUtilizationPercent =
    contextWindowTokens && contextWindowTokens > 0
      ? Math.round((peakTurnTotalTokens / contextWindowTokens) * 1000) / 10
      : null;

  const monthlyEmbeddingCost = roundMoney(
    ((monthlySessions * inputs.embeddingTokensPerSession) / 1_000_000) *
      inputs.embeddingCostPer1MTokens
  );

  const monthlyLlmCost = hasPricingData ? roundMoney(monthlyLlmCostSum) : null;
  const monthlyLlmCostNoCache = hasPricingData ? roundMoney(monthlyLlmCostNoCacheSum) : null;
  const monthlyCacheSavings =
    monthlyLlmCost !== null && monthlyLlmCostNoCache !== null
      ? roundMoney(Math.max(0, monthlyLlmCostNoCache - monthlyLlmCost))
      : null;
  const monthlyTotalCost =
    monthlyLlmCost !== null ? roundMoney(monthlyLlmCost + monthlyEmbeddingCost) : null;

  const costPerSession =
    monthlyTotalCost !== null && monthlySessions > 0
      ? roundMoney(monthlyTotalCost / monthlySessions)
      : null;
  const costPer1KSessions =
    monthlyTotalCost !== null && monthlySessions > 0
      ? roundMoney((monthlyTotalCost / monthlySessions) * 1000)
      : null;

  return {
    model,
    hasPricingData,
    monthlySessions,
    monthlyLlmCalls,
    turnsPerSession: inputs.turnsPerSession,
    totalInputTokensPerSession,
    totalOutputTokensPerSession,
    totalReasoningTokensPerSession,
    peakTurnInputTokens,
    peakTurnTotalTokens,
    contextWindowTokens,
    peakContextUtilizationPercent,
    exceedsContextWindow,
    triggersLongContext,
    monthlyLlmCost,
    monthlyLlmCostNoCache,
    monthlyCacheSavings,
    monthlyEmbeddingCost,
    monthlyTotalCost,
    costPerSession,
    costPer1KSessions,
    turnProfiles,
  };
}

export function rankAgentRagModels(
  models: LLMModel[],
  rawInputs: AgentRagInputs
): AgentRagModelEvaluation[] {
  return models
    .map((model) => evaluateAgentRagModel(model, rawInputs))
    .filter((row) => row.hasPricingData && row.monthlyTotalCost !== null)
    .sort((a, b) => {
      // Models that fit within context window rank ahead of overflowing models
      const aOverflow = a.exceedsContextWindow === true ? 1 : 0;
      const bOverflow = b.exceedsContextWindow === true ? 1 : 0;
      if (aOverflow !== bOverflow) return aOverflow - bOverflow;
      return (a.monthlyTotalCost ?? Infinity) - (b.monthlyTotalCost ?? Infinity);
    });
}
