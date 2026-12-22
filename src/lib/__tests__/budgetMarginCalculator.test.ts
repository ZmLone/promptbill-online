import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BUDGET_MARGIN_INPUTS,
  MAX_ACTIVE_USERS,
  MAX_TOKENS_PER_CALL,
  MAX_USD_INPUT,
  evaluateBudgetMargin,
  rankModelsForBudgetMargin,
  sanitizeBudgetMarginInputs,
} from '../budgetMarginCalculator.ts';
import { calculateModelCost } from '../pricingEngine.ts';
import type { ToolModelData } from '../toolModelData.ts';

const MOCK_MODEL_MID: ToolModelData = {
  id: 'mid-model',
  slug: 'mid-model',
  name: 'Mid Model',
  provider: 'ExampleAI',
  contextWindow: '128K',
  inputPer1M: 2.0,
  outputPer1M: 8.0,
  cachedInputPer1M: 0.5,
  cacheWritePer1M: 2.5,
  batchDiscount: 0.5,
};

const MOCK_MODEL_CHEAP: ToolModelData = {
  id: 'cheap-model',
  slug: 'cheap-model',
  name: 'Cheap Model',
  provider: 'ExampleAI',
  contextWindow: '64K',
  inputPer1M: 0.2,
  outputPer1M: 0.8,
  cachedInputPer1M: 0.05,
  batchDiscount: 0.5,
};

const MOCK_MODEL_FREE: ToolModelData = {
  id: 'free-model',
  slug: 'free-model',
  name: 'Free Model',
  provider: 'OpenHost',
  contextWindow: '32K',
  inputPer1M: 0,
  outputPer1M: 0,
  cachedInputPer1M: null,
};

test('evaluateBudgetMargin agrees with pricingEngine.ts on monthly spend and per-call cost', () => {
  const inputs = {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    activeUsers: 100,
    callsPerUserPerDay: 20,
    inputTokensPerCall: 2500,
    outputTokensPerCall: 600,
    cacheHitPercent: 40,
    cacheWriteSharePercent: 10,
    batchPercent: 25,
    retriesPercent: 5,
  };

  const result = evaluateBudgetMargin(MOCK_MODEL_MID, inputs);
  const direct = calculateModelCost(MOCK_MODEL_MID, {
    inputTokensPerCall: inputs.inputTokensPerCall,
    outputTokensPerCall: inputs.outputTokensPerCall,
    callsPerDay: inputs.activeUsers * inputs.callsPerUserPerDay,
    cacheHitPercent: inputs.cacheHitPercent,
    cacheWriteSharePercent: inputs.cacheWriteSharePercent,
    batchPercent: inputs.batchPercent,
    retriesPercent: inputs.retriesPercent,
  });

  assert.equal(result.breakdown.batchSupported, true);
  assert.notEqual(result.budget.monthlyAiSpendUsd, null);
  assert.notEqual(direct.monthlyTotalCost, null);
  assert.ok(Math.abs((result.budget.monthlyAiSpendUsd ?? 0) - (direct.monthlyTotalCost ?? 0)) < 1e-9);
  assert.ok(
    Math.abs((result.budget.costPerCallUsd ?? 0) - (direct.monthlyTotalCost ?? 0) / direct.monthlyCalls) < 1e-7
  );
  assert.ok(Math.abs((result.saas.aiCogsPerUserUsd ?? 0) - (direct.monthlyTotalCost ?? 0) / 100) < 1e-9);
});

test('budget capacity, subscription break-even, and SaaS margin formulas are exact', () => {
  // Simple exact numbers: input $1/1M, output $0/1M, 1M input tokens/call -> $1/call
  const exactModel: ToolModelData = {
    id: 'exact',
    slug: 'exact',
    name: 'Exact',
    provider: 'Test',
    contextWindow: '2M',
    inputPer1M: 1.0,
    outputPer1M: 0,
    cachedInputPer1M: null,
  };

  const result = evaluateBudgetMargin(exactModel, {
    monthlyBudgetUsd: 300,
    subscriptionMonthlyUsd: 30,
    seatPriceMonthlyUsd: 50,
    activeUsers: 10,
    callsPerUserPerDay: 0.5, // 15 calls/user/month -> $15 AI COGS/user/month
    otherCogsPerUserUsd: 5,  // total COGS = $20/user/month -> $30 gross profit -> 60% margin
    targetGrossMarginPercent: 75, // target cost ratio = 0.25 -> recommended price = $20 / 0.25 = $80
    inputTokensPerCall: 1_000_000,
    outputTokensPerCall: 0,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });

  assert.equal(result.budget.costPerCallUsd, 1);
  assert.equal(result.budget.monthlyAiSpendUsd, 150);
  assert.equal(result.budget.maxCallsPerMonth, 300);
  assert.equal(result.budget.maxCallsPerDay, 10);
  assert.equal(result.budget.maxUsersWithinBudget, 20);
  assert.equal(result.budget.fitsBudget, true);
  assert.equal(result.budget.budgetUtilizationPercent, 50);

  // Break-even vs $30/mo subscription at $1/call -> 30 calls/mo = 1 call/day
  assert.equal(result.breakEven.breakEvenCallsPerMonth, 30);
  assert.equal(result.breakEven.breakEvenCallsPerDay, 1);
  assert.equal(result.breakEven.apiCheaperPerSeat, true);
  assert.equal(result.breakEven.seatSavingsVsSubscriptionUsd, 15);

  // SaaS margin
  assert.equal(result.saas.aiCogsPerUserUsd, 15);
  assert.equal(result.saas.totalCogsPerUserUsd, 20);
  assert.equal(result.saas.grossProfitPerUserUsd, 30);
  assert.equal(result.saas.grossMarginPercent, 60);
  assert.equal(result.saas.meetsTargetMargin, false);
  assert.equal(result.saas.recommendedSeatPriceUsd, 80);
  // Allowed AI COGS for 75% margin at $50 seat: $50 * 0.25 - $5 = $7.50/mo -> 7.5 calls/mo = 0.25 calls/day
  assert.equal(result.saas.maxCallsPerUserPerDayForTargetMargin, 0.25);
});

test('handles boundary cases: $0 model, $0 seat price, NaN/negative/extreme inputs, and context overflow', () => {
  const sanitized = sanitizeBudgetMarginInputs({
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    monthlyBudgetUsd: -100,
    seatPriceMonthlyUsd: Number.NaN,
    activeUsers: 1e308,
    inputTokensPerCall: 1e308,
    subscriptionMonthlyUsd: 1e308,
    cacheHitPercent: 85,
    cacheWriteSharePercent: 40, // % of uncached input -> preserved at 40 (NOT clamped to 15)
    retriesPercent: 180, // clamped to 100 to match pricingEngine.ts
    targetGrossMarginPercent: 120, // clamped to 100
  });

  assert.equal(sanitized.monthlyBudgetUsd, 0);
  assert.equal(sanitized.seatPriceMonthlyUsd, 0);
  assert.equal(sanitized.activeUsers, MAX_ACTIVE_USERS);
  assert.equal(sanitized.inputTokensPerCall, MAX_TOKENS_PER_CALL);
  assert.equal(sanitized.subscriptionMonthlyUsd, MAX_USD_INPUT);
  assert.equal(sanitized.cacheHitPercent, 85);
  assert.equal(sanitized.cacheWriteSharePercent, 40);
  assert.equal(sanitized.retriesPercent, 100);
  assert.equal(sanitized.targetGrossMarginPercent, 100);

  const freeEval = evaluateBudgetMargin(MOCK_MODEL_FREE, {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    seatPriceMonthlyUsd: 0,
    inputTokensPerCall: 40_000,
    outputTokensPerCall: 1_000,
  });

  assert.equal(freeEval.budget.costPerCallUsd, 0);
  assert.equal(freeEval.budget.maxCallsPerMonth, null);
  assert.equal(freeEval.breakEven.breakEvenCallsPerMonth, null);
  assert.equal(freeEval.saas.grossMarginPercent, null);
  assert.equal(freeEval.saas.maxCallsPerUserPerDayForTargetMargin, null);
  assert.equal(freeEval.contextFit.exceedsContextWindow, true);
});

test('handles 0% and 100% target margin boundaries and IEEE-754 floor precision', () => {
  // $0.10 per call ($0.10/1M input, 1M input tokens)
  const tenthModel: ToolModelData = {
    id: 'tenth',
    slug: 'tenth',
    name: 'Tenth',
    provider: 'Test',
    contextWindow: '2M',
    inputPer1M: 0.1,
    outputPer1M: 0,
    cachedInputPer1M: null,
  };

  // IEEE-754: 0.3 / 0.1 === 2.9999999999999996; must still afford 3 full calls
  const floorCheck = evaluateBudgetMargin(tenthModel, {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    monthlyBudgetUsd: 0.3,
    activeUsers: 1,
    callsPerUserPerDay: 1,
    inputTokensPerCall: 1_000_000,
    outputTokensPerCall: 0,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
    otherCogsPerUserUsd: 0,
    targetGrossMarginPercent: 0,
  });
  assert.equal(floorCheck.budget.maxCallsPerMonth, 3);
  // 0% target margin -> recommended seat price equals total COGS ($3.00/mo)
  assert.ok(Math.abs((floorCheck.saas.recommendedSeatPriceUsd ?? 0) - 3) < 1e-9);

  // 100% target margin with positive COGS -> impossible (null seat price, 0 max calls/day)
  const hundredPctPositiveCogs = evaluateBudgetMargin(tenthModel, {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    seatPriceMonthlyUsd: 50,
    activeUsers: 1,
    callsPerUserPerDay: 1,
    inputTokensPerCall: 1_000_000,
    outputTokensPerCall: 0,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
    otherCogsPerUserUsd: 0,
    targetGrossMarginPercent: 100,
  });
  assert.equal(hundredPctPositiveCogs.saas.recommendedSeatPriceUsd, null);
  assert.equal(hundredPctPositiveCogs.saas.maxCallsPerUserPerDayForTargetMargin, 0);

  // 100% target margin with $0 COGS -> $0 recommended seat price, unlimited calls (null)
  const hundredPctZeroCogs = evaluateBudgetMargin(MOCK_MODEL_FREE, {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    seatPriceMonthlyUsd: 50,
    otherCogsPerUserUsd: 0,
    targetGrossMarginPercent: 100,
  });
  assert.equal(hundredPctZeroCogs.saas.recommendedSeatPriceUsd, 0);
  assert.equal(hundredPctZeroCogs.saas.maxCallsPerUserPerDayForTargetMargin, null);
});

test('cacheWriteSharePercent matches pricingEngine.ts without double-clamping and low-cost paid models preserve precision', () => {
  // 85% cache hit + 100% cache write of uncached misses -> 85% cached read + 15% cache write
  const cacheInputs = {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    activeUsers: 10,
    callsPerUserPerDay: 100,
    inputTokensPerCall: 10_000,
    outputTokensPerCall: 0,
    cacheHitPercent: 85,
    cacheWriteSharePercent: 100,
    batchPercent: 0,
    retriesPercent: 0,
  };
  const cacheEval = evaluateBudgetMargin(MOCK_MODEL_MID, cacheInputs);
  const directCache = calculateModelCost(MOCK_MODEL_MID, {
    inputTokensPerCall: 10_000,
    outputTokensPerCall: 0,
    callsPerDay: 1000,
    cacheHitPercent: 85,
    cacheWriteSharePercent: 100,
    batchPercent: 0,
    retriesPercent: 0,
  });
  assert.equal(cacheEval.budget.monthlyAiSpendUsd, directCache.monthlyTotalCost);

  // Ultra-low-cost paid model ($0.01/1M in, $0.04/1M out, 500 in / 100 out -> $0.000009/call)
  // Previously single-call costPerRequest rounded to $0.0000 and falsely reported Unlimited capacity!
  const ultraCheapModel: ToolModelData = {
    id: 'ultra-cheap',
    slug: 'ultra-cheap',
    name: 'Ultra Cheap Paid',
    provider: 'Test',
    contextWindow: '128K',
    inputPer1M: 0.01,
    outputPer1M: 0.04,
    cachedInputPer1M: null,
  };
  const cheapEval = evaluateBudgetMargin(ultraCheapModel, {
    ...DEFAULT_BUDGET_MARGIN_INPUTS,
    monthlyBudgetUsd: 9, // $9 / $0.000009 = exactly 1,000,000 calls/month
    subscriptionMonthlyUsd: 18, // $18 / $0.000009 = exactly 2,000,000 calls/month
    activeUsers: 100,
    callsPerUserPerDay: 100,
    inputTokensPerCall: 500,
    outputTokensPerCall: 100,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });
  assert.ok((cheapEval.budget.costPerCallUsd ?? 0) > 0);
  assert.ok(Math.abs((cheapEval.budget.costPerCallUsd ?? 0) - 0.000009) < 1e-10);
  assert.equal(cheapEval.budget.maxCallsPerMonth, 1_000_000);
  assert.equal(cheapEval.breakEven.breakEvenCallsPerMonth, 2_000_000);
});

test('rankModelsForBudgetMargin sorts by margin, spend, and capacity and excludes unknown context when onlyFitContext is true', () => {
  const unknownCtxModel: ToolModelData = {
    ...MOCK_MODEL_CHEAP,
    id: 'unknown-ctx',
    slug: 'unknown-ctx',
    name: 'Unknown Context Model',
    contextWindow: null,
  };
  const models = [MOCK_MODEL_MID, MOCK_MODEL_CHEAP];
  const byMargin = rankModelsForBudgetMargin(models, DEFAULT_BUDGET_MARGIN_INPUTS, { sortBy: 'margin' });
  assert.equal(byMargin[0].model.id, 'cheap-model');

  const bySpend = rankModelsForBudgetMargin(models, DEFAULT_BUDGET_MARGIN_INPUTS, { sortBy: 'spend' });
  assert.equal(bySpend[0].model.id, 'cheap-model');

  const byCapacity = rankModelsForBudgetMargin(models, DEFAULT_BUDGET_MARGIN_INPUTS, { sortBy: 'capacity' });
  assert.equal(byCapacity[0].model.id, 'cheap-model');

  const contextFiltered = rankModelsForBudgetMargin(
    [MOCK_MODEL_MID, MOCK_MODEL_CHEAP, unknownCtxModel],
    { ...DEFAULT_BUDGET_MARGIN_INPUTS, inputTokensPerCall: 100_000, outputTokensPerCall: 2_000 },
    { onlyFitContext: true }
  );
  assert.equal(contextFiltered.length, 1);
  assert.equal(contextFiltered[0].model.id, 'mid-model');

  // Even on small prompts, onlyFitContext excludes unknown-context models (parity with Cache/Batch & Agent/RAG)
  const smallPromptFiltered = rankModelsForBudgetMargin(
    [MOCK_MODEL_CHEAP, unknownCtxModel],
    DEFAULT_BUDGET_MARGIN_INPUTS,
    { onlyFitContext: true }
  );
  assert.equal(smallPromptFiltered.length, 1);
  assert.equal(smallPromptFiltered[0].model.id, 'cheap-model');

  // Deterministic tie-breaking with multiple $0 models (no Infinity - Infinity NaN issues)
  const freeB: ToolModelData = { ...MOCK_MODEL_FREE, id: 'free-b', slug: 'free-b', name: 'B Free' };
  const freeA: ToolModelData = { ...MOCK_MODEL_FREE, id: 'free-a', slug: 'free-a', name: 'A Free' };
  const capTie = rankModelsForBudgetMargin([freeB, freeA], DEFAULT_BUDGET_MARGIN_INPUTS, { sortBy: 'capacity' });
  assert.deepEqual(
    capTie.map((r) => r.model.id),
    ['free-a', 'free-b']
  );
});
