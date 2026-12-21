import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_RAG_PRESETS,
  MAX_SESSIONS_PER_DAY,
  MAX_TOKENS_PER_FIELD,
  MAX_TURNS_PER_SESSION,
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
  cacheWritePer1M: 2.5,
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

const unknownCtxModel: LLMModel = {
  id: 'unknown-ctx',
  slug: 'unknown-ctx',
  name: 'Unknown Context Cheap',
  provider: 'TestCo',
  inputPer1M: 0.05,
  cachedInputPer1M: null,
  outputPer1M: 0.15,
  contextWindow: null,
};

const unpricedModel: LLMModel = {
  id: 'unpriced',
  slug: 'unpriced',
  name: 'Unpriced Model',
  provider: 'TestCo',
  inputPer1M: null,
  cachedInputPer1M: null,
  outputPer1M: null,
  contextWindow: '128K',
};

const longCtxModel: LLMModel = {
  id: 'long-ctx',
  slug: 'long-ctx',
  name: 'Long Context Pro',
  provider: 'Google',
  inputPer1M: 1.25,
  cachedInputPer1M: 0.3125,
  cacheWritePer1M: 1.5625,
  outputPer1M: 10.0,
  longContextThresholdTokens: 10_000,
  longContextMultiplierInput: 2.0,
  longContextMultiplierOutput: 1.5,
  contextWindow: '1M',
};

test('prefix cache eligibility never credits unseen prior outputs, tool observations, or fresh RAG', () => {
  // First-turn-only RAG with full history
  const firstTurnInputs: AgentRagInputs = {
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
    cacheWriteSharePercent: 0,
    retriesPercent: 0,
    embeddingCostPer1MTokens: 0,
    embeddingTokensPerSession: 0,
  };

  const profiles = buildTurnTokenProfiles(firstTurnInputs);
  assert.equal(profiles.length, 3);

  // Turn 1: system(1000) + rag(1000) + user(200) = 2200; eligible prefix = system(1000) only
  assert.equal(profiles[0].inputTokens, 2200);
  assert.equal(profiles[0].eligibleCachePrefixTokens, 1000);

  // Turn 2: input = 1000 + history(200+300+400=900) + rag(1000) + user(200) = 3100
  // Only Turn 1's input (2200) was previously sent! Asst(300) + Obs(400) + User2(200) = 900 are NEW.
  assert.equal(profiles[1].inputTokens, 3100);
  assert.equal(profiles[1].eligibleCachePrefixTokens, 2200);

  // Turn 3: input = 4000; eligible prefix = Turn 2's input (3100).
  assert.equal(profiles[2].inputTokens, 4000);
  assert.equal(profiles[2].eligibleCachePrefixTokens, 3100);

  // Every-turn ephemeral RAG: prior turn's ephemeral RAG is dropped before next turn
  const everyTurnProfiles = buildTurnTokenProfiles({
    ...firstTurnInputs,
    ragInjectionMode: 'every_turn',
  });
  // Turn 1 input = 2200 (1000 ephemeral RAG); stable prefix carried to Turn 2 = 2200 - 1000 = 1200 (sys + user1)
  assert.equal(everyTurnProfiles[1].inputTokens, 3100);
  assert.equal(everyTurnProfiles[1].eligibleCachePrefixTokens, 1200);
  // Turn 2 stable prefix = 3100 - 1000 = 2100 -> carried to Turn 3
  assert.equal(everyTurnProfiles[2].inputTokens, 4000);
  assert.equal(everyTurnProfiles[2].eligibleCachePrefixTokens, 2100);
});

test('sliding_window caps history, evicts Turn-1 RAG, and invalidates shifted cache prefix', () => {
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
  // Turn 1: input = 1000 + 1000 + 100 = 2100, eligible = 1000
  assert.equal(profiles[0].inputTokens, 2100);
  assert.equal(profiles[0].eligibleCachePrefixTokens, 1000);

  // Turn 2: input = 1000 + 300 + 1000 + 100 = 2400, eligible = Turn 1 input (2100)
  assert.equal(profiles[1].inputTokens, 2400);
  assert.equal(profiles[1].eligibleCachePrefixTokens, 2100);

  // Turn 3 (priorTurns = 2 <= window 2): no eviction yet, eligible = Turn 2 input (2400)
  assert.equal(profiles[2].historyTokens, 600);
  assert.equal(profiles[2].ragTokens, 1000);
  assert.equal(profiles[2].eligibleCachePrefixTokens, 2400);

  // Turn 4 (priorTurns = 3 > window 2): evicting! history capped at 2 turns (600), RAG evicted (0),
  // and only systemPromptTokens (1000) remains cache-eligible.
  assert.equal(profiles[3].historyTokens, 600);
  assert.equal(profiles[3].ragTokens, 0);
  assert.equal(profiles[3].eligibleCachePrefixTokens, 1000);

  // Window size 0: evicts immediately on Turn 2
  const zeroWindow = buildTurnTokenProfiles({ ...inputs, historyWindowTurns: 0 });
  assert.equal(zeroWindow[1].historyTokens, 0);
  assert.equal(zeroWindow[1].ragTokens, 0);
  assert.equal(zeroWindow[1].eligibleCachePrefixTokens, 1000);
});

test('2-bucket evaluation agrees exactly with per-turn pricingEngine math across mixed standard and long-context turns', () => {
  // Turns 1..2 <= 10,000 input (Standard Tier); Turns 3..5 > 10,000 input (Long-Context Tier)
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[2].inputs,
    sessionsPerDay: 500,
    turnsPerSession: 5,
    systemPromptTokens: 4000,
    userPromptTokensPerTurn: 500,
    toolObservationTokensPerTurn: 2500,
    outputTokensPerTurn: 1000,
    reasoningTokensPerTurn: 500,
    prefixCacheHitPercent: 70,
    cacheWriteSharePercent: 20,
    retriesPercent: 5,
    embeddingCostPer1MTokens: 0.1,
    embeddingTokensPerSession: 1000,
  };

  const result = evaluateAgentRagModel(longCtxModel, inputs);
  assert.equal(result.triggersLongContext, true);
  assert.equal(result.longContextTurnsCount, 3); // Turns 3, 4, 5 exceed 10,000 input tokens

  let expectedLlmMonthly = 0;
  let expectedNoCacheMonthly = 0;
  let expectedRetryMonthly = 0;
  for (const tp of result.turnProfiles) {
    const turnCost = calculateModelCost(longCtxModel, {
      inputTokensPerCall: tp.inputTokens,
      outputTokensPerCall: tp.outputTokens,
      reasoningTokensPerCall: tp.reasoningTokens,
      callsPerDay: inputs.sessionsPerDay,
      cacheHitPercent: tp.effectiveCacheHitPercent,
      cacheWriteSharePercent: inputs.cacheWriteSharePercent,
      batchPercent: 0,
      retriesPercent: inputs.retriesPercent,
    });
    const turnNoCache = calculateModelCost(longCtxModel, {
      inputTokensPerCall: tp.inputTokens,
      outputTokensPerCall: tp.outputTokens,
      reasoningTokensPerCall: tp.reasoningTokens,
      callsPerDay: inputs.sessionsPerDay,
      cacheHitPercent: 0,
      cacheWriteSharePercent: 0,
      batchPercent: 0,
      retriesPercent: inputs.retriesPercent,
    });
    expectedLlmMonthly += turnCost.monthlyTotalCost ?? 0;
    expectedNoCacheMonthly += turnNoCache.monthlyTotalCost ?? 0;
    expectedRetryMonthly += turnCost.monthlyRetryOverheadCost ?? 0;
  }

  const expectedEmbedding = ((500 * 30 * 1000) / 1_000_000) * 0.1; // $1.50
  assert.equal(result.monthlyEmbeddingCost, 1.5);
  assert.ok(Math.abs((result.monthlyLlmCost ?? 0) - expectedLlmMonthly) <= 0.0005);
  assert.ok(Math.abs((result.monthlyLlmCostNoCache ?? 0) - expectedNoCacheMonthly) <= 0.0005);
  assert.ok(Math.abs((result.monthlyRetryOverheadCost ?? 0) - expectedRetryMonthly) <= 0.0005);
  assert.equal(
    result.monthlyTotalCost,
    Math.round(((result.monthlyLlmCost ?? 0) + expectedEmbedding) * 10000) / 10000
  );
  assert.equal(result.effectiveMonthlyLlmCalls, 500 * 30 * 5 * 1.05);
});

test('reasoning tokens count toward context-window overflow consistently with utilization percent', () => {
  // 8K context model: input(6000) + output(1000) = 7000 <= 8000,
  // but + reasoning(2000) = 9000 > 8000 (112.5% utilization -> MUST flag overflow!)
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[0].inputs,
    turnsPerSession: 1,
    systemPromptTokens: 5000,
    ragChunksPerTurn: 0,
    tokensPerChunk: 0,
    userPromptTokensPerTurn: 1000,
    toolObservationTokensPerTurn: 0,
    outputTokensPerTurn: 1000,
    reasoningTokensPerTurn: 2000,
  };

  const res = evaluateAgentRagModel(smallCtxModel, inputs);
  assert.equal(res.peakTurnTotalTokens, 9000);
  assert.equal(res.peakContextUtilizationPercent, 112.5);
  assert.equal(res.exceedsContextWindow, true);
});

test('3-tier ranking orders verified fits < unknown context < overflows and excludes unpriced models', () => {
  const inputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[2].inputs,
    turnsPerSession: 6,
    systemPromptTokens: 4000,
    toolObservationTokensPerTurn: 2000,
    outputTokensPerTurn: 500,
  };

  const ranked = rankAgentRagModels(
    [unpricedModel, smallCtxModel, unknownCtxModel, sampleModel, longCtxModel],
    inputs
  );
  // unpricedModel is excluded
  assert.equal(ranked.length, 4);
  assert.equal(ranked.some((r) => r.model.id === 'unpriced'), false);

  // Verified fits (sampleModel, longCtxModel) rank ahead of unknownCtxModel,
  // which ranks ahead of smallCtxModel (overflow) despite unknownCtxModel being cheapest.
  assert.equal(ranked[0].exceedsContextWindow, false);
  assert.equal(ranked[1].exceedsContextWindow, false);
  assert.equal(ranked[2].model.id, 'unknown-ctx');
  assert.equal(ranked[2].exceedsContextWindow, null);
  assert.equal(ranked[3].model.id, 'small-ctx');
  assert.equal(ranked[3].exceedsContextWindow, true);
});

test('signed monthlyCacheSavings exposes net cost increase from cache writes and reports $0 when model lacks cache rates', () => {
  // Single turn with 0% cache hit and 100% cache write share on a model where cacheWritePer1M > inputPer1M
  const writeHeavyInputs: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[0].inputs,
    turnsPerSession: 1,
    sessionsPerDay: 1000,
    prefixCacheHitPercent: 0,
    cacheWriteSharePercent: 100,
  };

  const withWrite = evaluateAgentRagModel(sampleModel, writeHeavyInputs);
  assert.equal(withWrite.hasCacheWriteRate, true);
  assert.ok((withWrite.monthlyCacheSavings ?? 0) < 0, 'Expected negative savings (net cache write overhead)');

  // Model without verified cache read or write rates always has $0 savings
  const noCacheModelEval = evaluateAgentRagModel(smallCtxModel, {
    ...AGENT_RAG_PRESETS[1].inputs,
    prefixCacheHitPercent: 90,
    cacheWriteSharePercent: 50,
  });
  assert.equal(noCacheModelEval.hasCacheReadRate, false);
  assert.equal(noCacheModelEval.hasCacheWriteRate, false);
  assert.equal(noCacheModelEval.monthlyCacheSavings, 0);
});

test('low-volume 50-turn sessions avoid per-turn rounding collapse and extreme inputs stay finite', () => {
  // 1 session/day (30/mo), 50 turns, cheap model: per-turn rounding would collapse tiny turns to $0
  const lowVol: AgentRagInputs = {
    ...AGENT_RAG_PRESETS[1].inputs,
    sessionsPerDay: 1,
    turnsPerSession: 50,
    systemPromptTokens: 200,
    ragChunksPerTurn: 0,
    tokensPerChunk: 0,
    userPromptTokensPerTurn: 50,
    outputTokensPerTurn: 50,
    prefixCacheHitPercent: 0,
    retriesPercent: 0,
  };
  const lowEval = evaluateAgentRagModel(unknownCtxModel, lowVol);
  assert.ok((lowEval.monthlyTotalCost ?? 0) > 0);
  assert.ok((lowEval.costPerSession ?? 0) > 0);

  // Extreme / invalid inputs sanitize safely and stay finite
  const sanitized = sanitizeAgentRagInputs({
    ...AGENT_RAG_PRESETS[0].inputs,
    sessionsPerDay: 1e308,
    turnsPerSession: 999,
    systemPromptTokens: 99_999_999,
    prefixCacheHitPercent: 150,
    cacheWriteSharePercent: -20,
    retriesPercent: -5,
    embeddingTokensPerSession: Number.NaN,
  });

  assert.equal(sanitized.sessionsPerDay, MAX_SESSIONS_PER_DAY);
  assert.equal(sanitized.turnsPerSession, MAX_TURNS_PER_SESSION);
  assert.equal(sanitized.systemPromptTokens, MAX_TOKENS_PER_FIELD);
  assert.equal(sanitized.prefixCacheHitPercent, 100);
  assert.equal(sanitized.cacheWriteSharePercent, 0);
  assert.equal(sanitized.retriesPercent, 0);
  assert.equal(sanitized.embeddingTokensPerSession, 0);

  const extremeEval = evaluateAgentRagModel(sampleModel, sanitized);
  assert.equal(Number.isFinite(extremeEval.monthlyTotalCost), true);

  // Zero sessions -> null unit costs
  const zeroEval = evaluateAgentRagModel(sampleModel, { ...AGENT_RAG_PRESETS[0].inputs, sessionsPerDay: 0 });
  assert.equal(zeroEval.monthlyTotalCost, 0);
  assert.equal(zeroEval.costPerSession, null);
  assert.equal(zeroEval.costPer1KSessions, null);
});

test('two-bucket aggregation is mathematically equivalent to per-turn pricingEngine reference across representative model profiles', () => {
  const representativeModels: LLMModel[] = [
    sampleModel, // cache read + 1.25x cache write
    longCtxModel, // dual-tier long context + cache read + cache write
    smallCtxModel, // no cache read or write rates
    {
      id: 'cache-read-only',
      name: 'Cache Read Only',
      provider: 'OpenAI',
      inputPer1M: 1.5,
      cachedInputPer1M: 0.375,
      cacheWritePer1M: null,
      outputPer1M: 6.0,
      contextWindow: '200K',
    },
    {
      id: 'cache-write-only',
      name: 'Cache Write Only',
      provider: 'TestCo',
      inputPer1M: 2.0,
      cachedInputPer1M: null,
      cacheWritePer1M: 2.5,
      outputPer1M: 8.0,
      contextWindow: '128K',
    },
    {
      id: 'anomalous-cache-rate',
      name: 'Anomalous Cache > Input',
      provider: 'Moonshot AI',
      inputPer1M: 0.192,
      cachedInputPer1M: 0.3,
      cacheWritePer1M: 3.0,
      outputPer1M: 0.8,
      contextWindow: '128K',
    },
    {
      id: 'exact-200k-long-ctx',
      name: '200K Threshold Model',
      provider: 'Anthropic',
      inputPer1M: 3.0,
      cachedInputPer1M: 0.3,
      cacheWritePer1M: 3.75,
      outputPer1M: 15.0,
      longContextThresholdTokens: 200_000,
      longContextMultiplierInput: 2.0,
      longContextMultiplierOutput: 1.5,
      contextWindow: '1M',
    },
    {
      id: 'free-model',
      name: 'Free Model',
      provider: 'Router',
      inputPer1M: 0,
      cachedInputPer1M: 0,
      outputPer1M: 0,
      contextWindow: '128K',
    },
    unpricedModel,
    {
      id: 'missing-output-rate',
      name: 'Missing Output Rate',
      provider: 'TestCo',
      inputPer1M: 1.0,
      cachedInputPer1M: 0.25,
      outputPer1M: null,
      contextWindow: '128K',
    },
  ];

  const scenarios: AgentRagInputs[] = [
    // Exact long-context boundary crossing (turn 1 = 200,000 <= threshold; turns 2..4 > 200,000)
    {
      ...AGENT_RAG_PRESETS[2].inputs,
      sessionsPerDay: 120,
      turnsPerSession: 4,
      systemPromptTokens: 199_000,
      ragChunksPerTurn: 0,
      tokensPerChunk: 0,
      userPromptTokensPerTurn: 1000,
      toolObservationTokensPerTurn: 0,
      outputTokensPerTurn: 1,
      reasoningTokensPerTurn: 500,
      historyRetentionMode: 'full',
      prefixCacheHitPercent: 75,
      cacheWriteSharePercent: 20,
      retriesPercent: 6,
    },
    // Sliding-window eviction + ephemeral every_turn RAG + cache reads/writes + reasoning + retries
    {
      ...AGENT_RAG_PRESETS[1].inputs,
      sessionsPerDay: 450,
      turnsPerSession: 12,
      systemPromptTokens: 3000,
      ragChunksPerTurn: 5,
      tokensPerChunk: 600,
      ragInjectionMode: 'every_turn',
      userPromptTokensPerTurn: 250,
      toolObservationTokensPerTurn: 1400,
      outputTokensPerTurn: 400,
      reasoningTokensPerTurn: 700,
      historyRetentionMode: 'sliding_window',
      historyWindowTurns: 3,
      prefixCacheHitPercent: 80,
      cacheWriteSharePercent: 15,
      retriesPercent: 9,
    },
    // Zero-input edge case (output + reasoning only; verifies no 0/0 NaN in bucket cache share)
    {
      ...AGENT_RAG_PRESETS[0].inputs,
      sessionsPerDay: 100,
      turnsPerSession: 3,
      systemPromptTokens: 0,
      ragChunksPerTurn: 0,
      tokensPerChunk: 0,
      userPromptTokensPerTurn: 0,
      toolObservationTokensPerTurn: 0,
      outputTokensPerTurn: 200,
      reasoningTokensPerTurn: 100,
      prefixCacheHitPercent: 50,
      cacheWriteSharePercent: 10,
      retriesPercent: 5,
    },
  ];

  for (const model of representativeModels) {
    for (const rawInputs of scenarios) {
      const inputs = sanitizeAgentRagInputs(rawInputs);
      const profiles = buildTurnTokenProfiles(inputs);
      const actual = evaluateAgentRagModel(model, rawInputs);

      let refHasPricing = true;
      let refWithRoundedSum = 0;
      let refNoCacheRoundedSum = 0;
      let refRetryRoundedSum = 0;
      let refLongTurns = 0;

      for (const tp of profiles) {
        const ptWith = calculateModelCost(model, {
          inputTokensPerCall: tp.inputTokens,
          outputTokensPerCall: tp.outputTokens,
          reasoningTokensPerCall: tp.reasoningTokens,
          callsPerDay: inputs.sessionsPerDay,
          cacheHitPercent: tp.effectiveCacheHitPercent,
          cacheWriteSharePercent: inputs.cacheWriteSharePercent,
          batchPercent: 0,
          retriesPercent: inputs.retriesPercent,
        });
        const ptNo = calculateModelCost(model, {
          inputTokensPerCall: tp.inputTokens,
          outputTokensPerCall: tp.outputTokens,
          reasoningTokensPerCall: tp.reasoningTokens,
          callsPerDay: inputs.sessionsPerDay,
          cacheHitPercent: 0,
          cacheWriteSharePercent: 0,
          batchPercent: 0,
          retriesPercent: inputs.retriesPercent,
        });

        if (!ptWith.hasPricingData || ptWith.monthlyTotalCost === null || ptNo.monthlyTotalCost === null) {
          refHasPricing = false;
          break;
        }
        refWithRoundedSum += ptWith.monthlyTotalCost;
        refNoCacheRoundedSum += ptNo.monthlyTotalCost;
        refRetryRoundedSum += ptWith.monthlyRetryOverheadCost ?? 0;
        if (ptWith.triggersLongContextMultiplier) refLongTurns += 1;
      }

      assert.equal(actual.hasPricingData, refHasPricing, `hasPricingData mismatch for ${model.id}`);
      if (!refHasPricing) {
        assert.equal(actual.monthlyLlmCost, null);
        assert.equal(actual.monthlyTotalCost, null);
        assert.equal(actual.monthlyCacheSavings, null);
        continue;
      }

      assert.equal(actual.longContextTurnsCount, refLongTurns, `longContextTurnsCount mismatch for ${model.id}`);
      assert.equal(actual.triggersLongContext, refLongTurns > 0, `triggersLongContext mismatch for ${model.id}`);

      // Max possible rounding difference between N per-turn roundMoney(1e-4) calls and <=2 bucket roundMoney(1e-4) calls
      const maxRoundingBound = 0.00005 * (profiles.length + 2) + 1e-9;
      assert.ok(
        Math.abs((actual.monthlyLlmCost ?? 0) - refWithRoundedSum) <= maxRoundingBound,
        `monthlyLlmCost divergence for ${model.id}`
      );
      assert.ok(
        Math.abs((actual.monthlyLlmCostNoCache ?? 0) - refNoCacheRoundedSum) <= maxRoundingBound,
        `monthlyLlmCostNoCache divergence for ${model.id}`
      );
      assert.ok(
        Math.abs((actual.monthlyRetryOverheadCost ?? 0) - refRetryRoundedSum) <= maxRoundingBound,
        `monthlyRetryOverheadCost divergence for ${model.id}`
      );
    }
  }
});

