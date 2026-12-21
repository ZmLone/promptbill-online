import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_RAG_PRESETS,
  buildTurnTokenProfiles,
  evaluateAgentRagModel,
  rankAgentRagModels,
  sanitizeAgentRagInputs,
  type AgentRagInputs,
} from '../agentRagCalculator.ts';
import { calculateModelCost, type LLMModel } from '../pricingEngine.ts';

const sampleModel: LLMModel = {
  id: 'test-gpt',
  slug: 'test-gpt',
  name: 'Test GPT',
  provider: 'OpenAI',
  inputPer1M: 2.0,
  cachedInputPer1M: 0.5,
  outputPer1M: 8.0,
  contextWindow: '128K',
};

const smallCtxModel: LLMModel = {
  id: 'small-ctx',
  slug: 'small-ctx',
  name: 'Small Context',
  provider: 'TestCo',
  inputPer1M: 0.2,
  cachedInputPer1M: null,
  outputPer1M: 0.6,
  contextWindow: '8K',
};

const longCtxModel: LLMModel = {
  id: 'long-ctx',
  slug: 'long-ctx',
  name: 'Long Context Pro',
  provider: 'Google',
  inputPer1M: 1.25,
  cachedInputPer1M: 0.3125,
  outputPer1M: 10.0,
  longContextThresholdTokens: 10_000,
  longContextMultiplierInput: 2.0,
  longContextMultiplierOutput: 1.5,
  contextWindow: '1M',
};

test('buildTurnTokenProfiles accumulates full history and computes cache eligibility', () => {
  const inputs: AgentRagInputs = {
    workflowMode: 'agent',
    sessionsPerDay: 100,
    turnsPerSession: 3,
    systemPromptTokens: 1000,
    ragChunksPerTurn: 2,
    tokensPerChunk: 500,
    ragInjectionMode: 'first_turn_only',
    userPromptTokensPerTurn: 200,
    toolObservationTokensPerTurn: 400,
    outputTokensPerTurn: 300,
    reasoningTokensPerTurn: 100,
    historyRetentionMode: 'full',
    historyWindowTurns: 4,
    prefixCacheHitPercent: 100,
    retriesPercent: 0,
    embeddingCostPer1MTokens: 0,
    embeddingTokensPerSession: 0,
  };

  const profiles = buildTurnTokenProfiles(inputs);
  assert.equal(profiles.length, 3);

  // Turn 1: system(1000) + rag(1000) + user(200) = 2200; eligible prefix = system(1000)
  assert.equal(profiles[0].inputTokens, 2200);
  assert.equal(profiles[0].eligibleCachePrefixTokens, 1000);

  // Turn 2: system(1000) + history(200+300+400=900) + rag(1000) + user(200) = 3100
  // Eligible prefix = 1000 + 900 + 1000 = 2900
  assert.equal(profiles[1].inputTokens, 3100);
  assert.equal(profiles[1].eligibleCachePrefixTokens, 2900);

  // Turn 3: system(1000) + history(1800) + rag(1000) + user(200) = 4000
  assert.equal(profiles[2].inputTokens, 4000);
  assert.equal(profiles[2].eligibleCachePrefixTokens, 3800);
});

test('sliding_window caps history growth and invalidates shifted history cache prefix', () => {
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[1].inputs,
    turnsPerSession: 5,
    systemPromptTokens: 1000,
    ragChunksPerTurn: 2,
    tokensPerChunk: 500,
    ragInjectionMode: 'first_turn_only',
    userPromptTokensPerTurn: 100,
    toolObservationTokensPerTurn: 0,
    outputTokensPerTurn: 200,
    historyRetentionMode: 'sliding_window',
    historyWindowTurns: 2,
    prefixCacheHitPercent: 100,
  };

  const profiles = buildTurnTokenProfiles(inputs);
  // Turn 3 (priorTurns = 2 <= window 2): not evicting yet, retains turn-1 RAG + 2 prior turns
  assert.equal(profiles[2].historyTokens, 600);
  assert.equal(profiles[2].ragTokens, 1000);
  assert.equal(profiles[2].eligibleCachePrefixTokens, 1000 + 600 + 1000);

  // Turn 4 (priorTurns = 3 > window 2): evicting! history capped at 2 turns (600), RAG evicted (0),
  // and only systemPromptTokens (1000) remains cache-eligible.
  assert.equal(profiles[3].historyTokens, 600);
  assert.equal(profiles[3].ragTokens, 0);
  assert.equal(profiles[3].eligibleCachePrefixTokens, 1000);
});

test('evaluateAgentRagModel agrees exactly with pricingEngine.calculateModelCost per turn', () => {
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[0].inputs,
    sessionsPerDay: 500,
    turnsPerSession: 4,
    embeddingCostPer1MTokens: 0.1,
    embeddingTokensPerSession: 1000,
  };

  const result = evaluateAgentRagModel(sampleModel, inputs);
  let expectedLlmMonthly = 0;
  for (const tp of result.turnProfiles) {
    const turnCost = calculateModelCost(sampleModel, {
      inputTokensPerCall: tp.inputTokens,
      outputTokensPerCall: tp.outputTokens,
      reasoningTokensPerCall: tp.reasoningTokens,
      callsPerDay: inputs.sessionsPerDay,
      cacheHitPercent: tp.effectiveCacheHitPercent,
      batchPercent: 0,
      retriesPercent: inputs.retriesPercent,
    });
    expectedLlmMonthly += turnCost.monthlyTotalCost ?? 0;
  }

  const expectedEmbedding = ((500 * 30 * 1000) / 1_000_000) * 0.1; // $1.50
  assert.equal(result.monthlyEmbeddingCost, 1.5);
  assert.equal(result.monthlyLlmCost, Math.round(expectedLlmMonthly * 10000) / 10000);
  assert.equal(
    result.monthlyTotalCost,
    Math.round((result.monthlyLlmCost! + expectedEmbedding) * 10000) / 10000
  );
  assert.ok((result.monthlyCacheSavings ?? 0) > 0);
});

test('ranking places fitting models ahead of context-overflowing models and detects long-context tier', () => {
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[2].inputs,
    turnsPerSession: 6,
    systemPromptTokens: 4000,
    toolObservationTokensPerTurn: 2000,
    outputTokensPerTurn: 500,
  };

  const ranked = rankAgentRagModels([smallCtxModel, sampleModel, longCtxModel], inputs);
  assert.equal(ranked.length, 3);

  // smallCtxModel (8K) overflows peak turn (> 15K tokens), so it must rank last despite being cheapest
  assert.equal(ranked[ranked.length - 1].model.id, 'small-ctx');
  assert.equal(ranked[ranked.length - 1].exceedsContextWindow, true);

  // longCtxModel triggers long-context multiplier (> 10K threshold)
  const longEval = ranked.find((r) => r.model.id === 'long-ctx');
  assert.ok(longEval);
  assert.equal(longEval.triggersLongContext, true);
  assert.equal(longEval.exceedsContextWindow, false);
});

test('sanitizeAgentRagInputs handles zero sessions, NaN, and out-of-range values safely', () => {
  const sanitized = sanitizeAgentRagInputs({
    ...AGENT_RAG_PRESETS[0].inputs,
    sessionsPerDay: 0,
    turnsPerSession: 999,
    prefixCacheHitPercent: 150,
    retriesPercent: -5,
    systemPromptTokens: Number.NaN,
  });

  assert.equal(sanitized.sessionsPerDay, 0);
  assert.equal(sanitized.turnsPerSession, 50);
  assert.equal(sanitized.prefixCacheHitPercent, 100);
  assert.equal(sanitized.retriesPercent, 0);
  assert.equal(sanitized.systemPromptTokens, 0);

  const zeroEval = evaluateAgentRagModel(sampleModel, sanitized);
  assert.equal(zeroEval.monthlyTotalCost, 0);
  assert.equal(zeroEval.costPerSession, null);
  assert.equal(zeroEval.costPer1KSessions, null);
});
