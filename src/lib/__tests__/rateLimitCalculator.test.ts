import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateModelCost } from '../pricingEngine.ts';
import {
  computeTrafficSummary,
  evaluateRateLimitModel,
  parseRateLimitNumber,
  rankRateLimitEvaluations,
  RATE_LIMIT_PRESETS,
  sanitizeRateLimitInputs,
  type RateLimitInputs,
  type RateLimitModel,
} from '../rateLimitCalculator.ts';

const baseModel: RateLimitModel = {
  id: 'fast-model',
  slug: 'fast-model',
  name: 'Fast Model',
  provider: 'ExampleAI',
  inputPer1M: 1.0,
  cachedInputPer1M: 0.25,
  cacheWritePer1M: null,
  outputPer1M: 4.0,
  batchDiscount: 0.5,
  contextWindow: '128K',
  maxOutputTokens: '16K',
  tokPerSec: 100,
  rpmLimit: '500',
  tpmLimit: '500000',
  tpdLimit: null,
};

const baseInputs: RateLimitInputs = {
  requestsPerDay: 36_000,
  activeHoursPerDay: 12,
  peakBurstMultiplier: 3,
  retriesPercent: 0,
  inputTokensPerRequest: 2_000,
  outputTokensPerRequest: 500,
  ttftSeconds: 0.5,
  fallbackTokPerSec: 60,
  tpmCountsOutputTokens: true,
  cacheHitPercent: 0,
  limitSourceMode: 'catalog_or_custom',
  customRpmLimit: 1_000,
  customTpmLimit: 1_000_000,
  customRpdLimit: null,
  targetLatencySeconds: 10,
};

test('parseRateLimitNumber parses integers, commas, K/M/B suffixes and rejects invalid values', () => {
  assert.equal(parseRateLimitNumber(500), 500);
  assert.equal(parseRateLimitNumber('30000'), 30_000);
  assert.equal(parseRateLimitNumber('30,000 RPM'), 30_000);
  assert.equal(parseRateLimitNumber('500K'), 500_000);
  assert.equal(parseRateLimitNumber('1.5M TPM'), 1_500_000);
  assert.equal(parseRateLimitNumber('2B'), 2_000_000_000);
  assert.equal(parseRateLimitNumber(0), null);
  assert.equal(parseRateLimitNumber(-10), null);
  assert.equal(parseRateLimitNumber(''), null);
  assert.equal(parseRateLimitNumber('unlimited'), null);
  assert.equal(parseRateLimitNumber(null), null);
});

test('computeTrafficSummary calculates RPM, TPM, retries and input-only TPM accurately', () => {
  const summary = computeTrafficSummary({
    ...baseInputs,
    requestsPerDay: 36_000, // 36,000 / (12*60) = 50 avg RPM
    activeHoursPerDay: 12,
    peakBurstMultiplier: 3, // 150 peak RPM
    retriesPercent: 10, // +10% => 55 avg RPM, 165 peak RPM
  });

  assert.ok(Math.abs(summary.effectiveRequestsPerDay - 39_600) < 1e-9);
  assert.ok(Math.abs(summary.averageRpm - 55) < 1e-9);
  assert.ok(Math.abs(summary.peakRpm - 165) < 1e-9);
  assert.equal(summary.tokensPerRequestForTpm, 2_500);
  assert.ok(Math.abs(summary.peakTpm - 412_500) < 1e-9);

  const inputOnly = computeTrafficSummary({
    ...baseInputs,
    tpmCountsOutputTokens: false,
  });
  assert.equal(inputOnly.tokensPerRequestForTpm, 2_000);
  assert.ok(Math.abs(inputOnly.peakTpm - 300_000) < 1e-9);
});

test('evaluateRateLimitModel applies Little Law concurrency, headroom, and pricingEngine parity', () => {
  // 36,000 req/day over 12h = 50 avg RPM; 3x burst = 150 peak RPM (2.5 req/s)
  // Latency = 0.5s TTFT + 500 / 100 tok/s = 5.5s
  // Peak concurrency = 2.5 * 5.5 = 13.75 in-flight; recommended workers = ceil(13.75 * 1.25) = 18
  const evalResult = evaluateRateLimitModel(baseModel, baseInputs);

  assert.equal(evalResult.documentedTokPerSec, 100);
  assert.equal(evalResult.usesEstimatedSpeed, false);
  assert.ok(Math.abs(evalResult.generationSeconds - 5.0) < 1e-9);
  assert.ok(Math.abs(evalResult.estimatedLatencySeconds - 5.5) < 1e-9);
  assert.equal(evalResult.exceedsLatencySla, false);
  assert.ok(Math.abs(evalResult.peakConcurrency - 13.75) < 1e-9);
  assert.equal(evalResult.recommendedWorkerSlots, 18);

  // RPM check uses catalog 500 -> 150/500 = 30%
  assert.equal(evalResult.rpmCheck.source, 'catalog');
  assert.equal(evalResult.rpmCheck.limit, 500);
  assert.ok(Math.abs((evalResult.rpmCheck.utilizationPercent ?? 0) - 30) < 1e-9);

  // TPM check uses catalog 500,000 -> 375,000/500,000 = 75% (tight!)
  assert.equal(evalResult.tpmCheck.source, 'catalog');
  assert.equal(evalResult.tpmCheck.limit, 500_000);
  assert.ok(Math.abs((evalResult.tpmCheck.utilizationPercent ?? 0) - 75) < 1e-9);
  assert.equal(evalResult.status, 'tight');
  assert.equal(evalResult.primaryBottleneck, 'tpm');

  // Max sustainable peak RPM = min(500, 500000/2500) = 200; headroom = 200/150 = 1.333...
  assert.equal(evalResult.maxSustainablePeakRpm, 200);
  assert.ok(Math.abs((evalResult.headroomMultiplier ?? 0) - 200 / 150) < 1e-9);

  // Pricing parity with calculateModelCost
  const direct = calculateModelCost(baseModel, {
    inputTokensPerCall: 2_000,
    outputTokensPerCall: 500,
    reasoningTokensPerCall: 0,
    callsPerDay: 36_000,
    cacheHitPercent: 0,
    cacheWriteSharePercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });
  assert.ok(direct.monthlyTotalCost !== null);
  assert.ok(Math.abs((evalResult.monthlyCost ?? 0) - direct.monthlyTotalCost) < 1e-9);
  assert.ok(Math.abs((evalResult.monthlyBatchCost ?? 0) - direct.monthlyTotalCost * 0.5) < 1e-9);
});

test('custom_only overrides catalog limits and undocumented models report unverified_limits when custom is null', () => {
  const customOnly = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    limitSourceMode: 'custom_only',
    customRpmLimit: 2_000,
    customTpmLimit: 2_000_000,
  });
  assert.equal(customOnly.rpmCheck.source, 'custom');
  assert.equal(customOnly.rpmCheck.limit, 2_000);
  assert.equal(customOnly.tpmCheck.source, 'custom');
  assert.equal(customOnly.tpmCheck.limit, 2_000_000);
  assert.equal(customOnly.status, 'ok');

  const undocumentedModel: RateLimitModel = {
    ...baseModel,
    slug: 'undoc',
    tokPerSec: null,
    rpmLimit: null,
    tpmLimit: null,
    tpdLimit: null,
  };
  const unverified = evaluateRateLimitModel(undocumentedModel, {
    ...baseInputs,
    customRpmLimit: null,
    customTpmLimit: null,
    customRpdLimit: null,
  });
  assert.equal(unverified.usesEstimatedSpeed, true);
  assert.equal(unverified.effectiveTokPerSec, baseInputs.fallbackTokPerSec);
  assert.equal(unverified.status, 'unverified_limits');
  assert.equal(unverified.maxSustainablePeakRpm, null);
  assert.equal(unverified.headroomMultiplier, null);
});

test('blocks on context window, max output, and daily RPD cap (catalog tpdLimit)', () => {
  const rpdCappedModel: RateLimitModel = {
    ...baseModel,
    slug: 'free-router',
    rpmLimit: '20',
    tpmLimit: null,
    tpdLimit: '50',
  };
  const rpdEval = evaluateRateLimitModel(rpdCappedModel, {
    ...baseInputs,
    requestsPerDay: 100,
    activeHoursPerDay: 24,
    peakBurstMultiplier: 1,
    customRpmLimit: null,
    customTpmLimit: null,
    customRpdLimit: null,
  });
  assert.equal(rpdEval.rpdCheck.source, 'catalog');
  assert.equal(rpdEval.rpdCheck.limit, 50);
  assert.equal(rpdEval.rpdCheck.exceeds, true);
  assert.equal(rpdEval.primaryBottleneck, 'rpd');
  assert.equal(rpdEval.status, 'blocked');
  assert.ok(Math.abs((rpdEval.headroomMultiplier ?? 0) - 0.5) < 1e-9);

  const ctxOverflow = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    inputTokensPerRequest: 120_000,
    outputTokensPerRequest: 12_000, // 132K > 128K context
  });
  assert.equal(ctxOverflow.exceedsContextWindow, true);
  assert.equal(ctxOverflow.primaryBottleneck, 'context_window');
  assert.equal(ctxOverflow.status, 'blocked');

  const outOverflow = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 20_000, // > 16K max output
  });
  assert.equal(outOverflow.exceedsMaxOutput, true);
  assert.equal(outOverflow.primaryBottleneck, 'max_output');
  assert.equal(outOverflow.status, 'blocked');
});

test('sanitizes non-finite and out-of-range inputs and handles zero traffic cleanly', () => {
  const sanitized = sanitizeRateLimitInputs({
    ...baseInputs,
    requestsPerDay: Number.NaN,
    activeHoursPerDay: 0,
    peakBurstMultiplier: 999,
    retriesPercent: 500,
    fallbackTokPerSec: -5,
    customRpmLimit: -10,
  });
  assert.equal(sanitized.requestsPerDay, 25_000);
  assert.equal(sanitized.activeHoursPerDay, 1);
  assert.equal(sanitized.peakBurstMultiplier, 50);
  assert.equal(sanitized.retriesPercent, 100);
  assert.equal(sanitized.fallbackTokPerSec, 1);
  assert.equal(sanitized.customRpmLimit, null);

  const zeroTraffic = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 0,
  });
  assert.equal(zeroTraffic.peakConcurrency, 0);
  assert.equal(zeroTraffic.recommendedWorkerSlots, 0);
  assert.equal(zeroTraffic.headroomMultiplier, null);
  assert.equal(zeroTraffic.monthlyCost, 0);
});

test('rankRateLimitEvaluations sorts deterministically across modes and presets remain valid', () => {
  const fastCheap: RateLimitModel = { ...baseModel, slug: 'a', rpmLimit: '5000', tpmLimit: '5000000', tokPerSec: 150, inputPer1M: 0.5, outputPer1M: 2 };
  const slowTight: RateLimitModel = { ...baseModel, slug: 'b', rpmLimit: '500', tpmLimit: '500000', tokPerSec: 40, inputPer1M: 0.2, outputPer1M: 0.8 };
  const blocked: RateLimitModel = { ...baseModel, slug: 'c', rpmLimit: '10', tpmLimit: '10000', tokPerSec: 200, inputPer1M: 0.1, outputPer1M: 0.1 };

  const evals = [blocked, slowTight, fastCheap].map((m) => evaluateRateLimitModel(m, baseInputs));

  assert.deepEqual(
    rankRateLimitEvaluations(evals, 'status').map((e) => e.model.slug),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    rankRateLimitEvaluations(evals, 'speed').map((e) => e.model.slug),
    ['c', 'a', 'b'],
  );
  assert.deepEqual(
    rankRateLimitEvaluations(evals, 'cost').map((e) => e.model.slug),
    ['c', 'b', 'a'],
  );

  for (const preset of RATE_LIMIT_PRESETS) {
    const res = evaluateRateLimitModel(baseModel, preset.inputs);
    assert.ok(Number.isFinite(res.estimatedLatencySeconds));
    assert.ok(Number.isFinite(res.peakConcurrency));
  }
});
