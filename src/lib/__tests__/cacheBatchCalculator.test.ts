import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateCacheBatchScenario,
  rankCacheBatchModels,
  type CacheBatchInputs,
} from '../cacheBatchCalculator.ts';
import { calculateModelCost } from '../pricingEngine.ts';
import type { ToolModelData } from '../toolModelData.ts';

const fullFeatureModel: ToolModelData = {
  id: 'model-full',
  slug: 'model-full',
  name: 'Model Full',
  provider: 'Provider A',
  inputPer1M: 3.0,
  cachedInputPer1M: 0.3,
  cacheWritePer1M: 3.75,
  outputPer1M: 15.0,
  batchDiscount: 0.5,
  longContextThresholdTokens: 200_000,
  longContextMultiplierInput: 2,
  longContextMultiplierOutput: 1.5,
  contextWindow: '256K',
  qualityScore: 80,
  score: 80,
};

const standardOnlyModel: ToolModelData = {
  id: 'model-std',
  slug: 'model-std',
  name: 'Model Standard Only',
  provider: 'Provider B',
  inputPer1M: 1.0,
  cachedInputPer1M: null,
  cacheWritePer1M: null,
  outputPer1M: 4.0,
  batchDiscount: null,
  longContextThresholdTokens: null,
  longContextMultiplierInput: null,
  longContextMultiplierOutput: null,
  contextWindow: '128K',
  qualityScore: 70,
  score: 70,
};

const baseInputs: CacheBatchInputs = {
  inputTokensPerCall: 10_000,
  outputTokensPerCall: 2_000,
  callsPerDay: 1_000,
  cacheHitPercent: 60,
  cacheWriteSharePercent: 10,
  batchPercent: 50,
  retriesPercent: 5,
};

test('evaluateCacheBatchScenario agrees exactly with calculateModelCost', () => {
  const result = evaluateCacheBatchScenario(fullFeatureModel, baseInputs);

  const expectedBaseline = calculateModelCost(fullFeatureModel, {
    inputTokensPerCall: baseInputs.inputTokensPerCall,
    outputTokensPerCall: baseInputs.outputTokensPerCall,
    callsPerDay: baseInputs.callsPerDay,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: baseInputs.retriesPercent,
  });
  const expectedCombined = calculateModelCost(fullFeatureModel, baseInputs);

  assert.equal(result.baseline.monthlyTotalCost, expectedBaseline.monthlyTotalCost);
  assert.equal(result.combined.monthlyTotalCost, expectedCombined.monthlyTotalCost);
  assert.ok((result.cacheSavings.monthlyDeltaUsd ?? 0) > 0);
  assert.ok((result.batchSavings.monthlyDeltaUsd ?? 0) > 0);
  assert.ok((result.combinedSavings.monthlyDeltaUsd ?? 0) > (result.cacheSavings.monthlyDeltaUsd ?? 0));
  assert.equal(result.capabilities.hasCacheRead, true);
  assert.equal(result.capabilities.hasCacheWrite, true);
  assert.equal(result.capabilities.hasBatch, true);
  assert.equal(result.capabilities.hasLongContext, true);
});

test('models without cache or batch rates report zero fabricated savings', () => {
  const result = evaluateCacheBatchScenario(standardOnlyModel, baseInputs);

  assert.equal(result.capabilities.hasCacheRead, false);
  assert.equal(result.capabilities.hasBatch, false);
  assert.equal(result.cacheSavings.monthlyDeltaUsd, 0);
  assert.equal(result.batchSavings.monthlyDeltaUsd, 0);
  assert.equal(result.combinedSavings.monthlyDeltaUsd, 0);
  assert.equal(result.combined.monthlyTotalCost, result.baseline.monthlyTotalCost);
});

test('long-context threshold boundary and context-window overflow are detected', () => {
  const atBoundary = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    inputTokensPerCall: 200_000,
    outputTokensPerCall: 4_000,
  });
  assert.equal(atBoundary.contextFit.triggersLongContextMultiplier, false);
  assert.equal(atBoundary.contextFit.exceedsContextWindow, false);

  const aboveThreshold = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    inputTokensPerCall: 200_001,
    outputTokensPerCall: 4_000,
  });
  assert.equal(aboveThreshold.contextFit.triggersLongContextMultiplier, true);
  assert.equal(aboveThreshold.contextFit.exceedsContextWindow, false);

  const overflow = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    inputTokensPerCall: 250_000,
    outputTokensPerCall: 10_000,
  });
  assert.equal(overflow.contextFit.exceedsContextWindow, true);
  assert.ok((overflow.contextFit.utilizationPercent ?? 0) > 100);
});

test('rankCacheBatchModels filters by context fit and savings support', () => {
  const largeInputs: CacheBatchInputs = {
    ...baseInputs,
    inputTokensPerCall: 150_000,
    outputTokensPerCall: 2_000,
  };

  const fittingOnly = rankCacheBatchModels([fullFeatureModel, standardOnlyModel], largeInputs, {
    onlyFittingContext: true,
  });
  assert.equal(fittingOnly.length, 1);
  assert.equal(fittingOnly[0].model.slug, 'model-full');

  const savingsOnly = rankCacheBatchModels([fullFeatureModel, standardOnlyModel], baseInputs, {
    onlyWithSavingsSupport: true,
  });
  assert.equal(savingsOnly.length, 1);
  assert.equal(savingsOnly[0].model.slug, 'model-full');
});

test('cache write premium exceeding cache read savings reports negative delta cleanly', () => {
  const result = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 100,
    batchPercent: 0,
  });

  assert.ok((result.cacheSavings.monthlyDeltaUsd ?? 0) < 0);
  assert.ok((result.cacheSavings.savingsPercent ?? 0) < 0);
  assert.ok((result.combined.monthlyTotalCost ?? 0) > (result.baseline.monthlyTotalCost ?? 0));
});

test('onlyFittingContext excludes models with unknown contextWindow', () => {
  const unknownCtxModel: ToolModelData = {
    ...standardOnlyModel,
    id: 'model-unknown-ctx',
    slug: 'model-unknown-ctx',
    name: 'Model Unknown Context',
    contextWindow: null,
  };

  const fittingOnly = rankCacheBatchModels([fullFeatureModel, unknownCtxModel], baseInputs, {
    onlyFittingContext: true,
  });
  assert.equal(fittingOnly.length, 1);
  assert.equal(fittingOnly[0].model.slug, 'model-full');
});

test('zero-token and zero-call edge cases return finite zero costs and zero savings', () => {
  const zeroTokens = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    inputTokensPerCall: 0,
    outputTokensPerCall: 0,
  });
  assert.equal(zeroTokens.baseline.monthlyTotalCost, 0);
  assert.equal(zeroTokens.combined.monthlyTotalCost, 0);
  assert.equal(zeroTokens.combinedSavings.monthlyDeltaUsd, 0);
  assert.equal(zeroTokens.combinedSavings.savingsPercent, 0);

  const zeroCalls = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    callsPerDay: 0,
  });
  assert.equal(zeroCalls.baseline.monthlyTotalCost, 0);
  assert.equal(zeroCalls.combined.monthlyTotalCost, 0);
  assert.equal(zeroCalls.combinedSavings.monthlyDeltaUsd, 0);
  assert.equal(zeroCalls.combinedSavings.savingsPercent, 0);
});

test('preserves fractional callsPerDay, bounds extreme inputs, and exposes write-only cache surcharge', () => {
  // Fractional callsPerDay matches pricingEngine.ts / savedWorkloads.ts without rounding to 0
  const fractional = evaluateCacheBatchScenario(fullFeatureModel, {
    ...baseInputs,
    callsPerDay: 0.4,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });
  const directFractional = calculateModelCost(fullFeatureModel, {
    inputTokensPerCall: baseInputs.inputTokensPerCall,
    outputTokensPerCall: baseInputs.outputTokensPerCall,
    callsPerDay: 0.4,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });
  assert.equal(fractional.baseline.monthlyTotalCost, directFractional.monthlyTotalCost);
  assert.ok((fractional.baseline.monthlyTotalCost ?? 0) > 0);

  // Extreme inputs stay finite with finite savings deltas (no Infinity - Infinity NaN)
  const extreme = evaluateCacheBatchScenario(fullFeatureModel, {
    inputTokensPerCall: 1e308,
    outputTokensPerCall: 1e308,
    callsPerDay: 1e308,
    cacheHitPercent: 150,
    cacheWriteSharePercent: 150,
    batchPercent: 150,
    retriesPercent: 250,
  });
  assert.equal(Number.isFinite(extreme.combined.monthlyTotalCost), true);
  assert.equal(Number.isFinite(extreme.combinedSavings.monthlyDeltaUsd), true);
  assert.equal(Number.isFinite(extreme.combinedSavings.savingsPercent), true);

  // Write-only cache model (no cache-read rate, cacheWritePer1M > inputPer1M) reports negative savings
  const writeOnlyModel: ToolModelData = {
    ...standardOnlyModel,
    id: 'model-write-only',
    slug: 'model-write-only',
    name: 'Model Write Only',
    cachedInputPer1M: null,
    cacheWritePer1M: 1.25,
  };
  const writeOnly = evaluateCacheBatchScenario(writeOnlyModel, {
    ...baseInputs,
    cacheHitPercent: 50,
    cacheWriteSharePercent: 100,
    batchPercent: 0,
  });
  assert.equal(writeOnly.capabilities.hasCacheRead, false);
  assert.equal(writeOnly.capabilities.hasCacheWrite, true);
  assert.ok((writeOnly.cacheSavings.monthlyDeltaUsd ?? 0) < 0);
});
