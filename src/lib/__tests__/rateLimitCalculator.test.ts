import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateModelCost } from '../pricingEngine.ts';
import {
  computeTrafficSummary,
  evaluateRateLimitModel,
  hasVerifiedCatalogRateLimit,
  parseRateLimitNumber,
  parseTokenLimit,
  rankRateLimitEvaluations,
  RATE_LIMIT_PRESETS,
  resolveCatalogDailyLimits,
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
  customTpdLimit: null,
  targetLatencySeconds: 10,
};

test('parseRateLimitNumber enforces unit matching and rejects mismatched or invalid values', () => {
  assert.equal(parseRateLimitNumber(500, 'RPM'), 500);
  assert.equal(parseRateLimitNumber('30000', 'RPM'), 30_000);
  assert.equal(parseRateLimitNumber('30,000 RPM', 'RPM'), 30_000);
  assert.equal(parseRateLimitNumber('500K TPM', 'TPM'), 500_000);
  assert.equal(parseRateLimitNumber('1.5M TPD', 'TPD'), 1_500_000);
  assert.equal(parseRateLimitNumber('14,400 RPD', 'RPD'), 14_400);
  assert.equal(parseRateLimitNumber('2B'), 2_000_000_000);

  // Strict non-conflation: reject mismatched explicit units
  assert.equal(parseRateLimitNumber('500K TPD', 'RPD'), null);
  assert.equal(parseRateLimitNumber('50 RPD', 'TPD'), null);
  assert.equal(parseRateLimitNumber('500 TPM', 'RPM'), null);
  assert.equal(parseRateLimitNumber('500 RPM', 'TPM'), null);

  // Explicit-unit requirement rejects unitless strings
  assert.equal(parseRateLimitNumber('14400', 'RPD', true), null);
  assert.equal(parseRateLimitNumber('14400', 'TPD', true), null);

  // Invalid / non-positive values
  assert.equal(parseRateLimitNumber(0), null);
  assert.equal(parseRateLimitNumber(-10), null);
  assert.equal(parseRateLimitNumber(''), null);
  assert.equal(parseRateLimitNumber('unlimited'), null);
  assert.equal(parseRateLimitNumber(null), null);
});

test('unitless catalog tpdLimit is flagged as ambiguous and never conflated with RPD or TPD', () => {
  const gemmaLike: RateLimitModel = {
    ...baseModel,
    slug: 'gemma-like',
    rpmLimit: '30',
    tpmLimit: '15000',
    tpdLimit: '14400',
  };
  const daily = resolveCatalogDailyLimits(gemmaLike);
  assert.equal(daily.catalogRpd, null);
  assert.equal(daily.catalogTpd, null);
  assert.equal(daily.ambiguousCatalogDailyLimitRaw, '14400');

  const evalRes = evaluateRateLimitModel(gemmaLike, {
    ...baseInputs,
    requestsPerDay: 1_000,
    customRpmLimit: null,
    customTpmLimit: null,
    customRpdLimit: null,
    customTpdLimit: null,
  });
  assert.equal(evalRes.rpdCheck.limit, null);
  assert.equal(evalRes.rpdCheck.source, 'none');
  assert.equal(evalRes.tpdCheck.limit, null);
  assert.equal(evalRes.tpdCheck.source, 'none');
  assert.equal(evalRes.ambiguousCatalogDailyLimitRaw, '14400');

  // Explicit unit suffixes and dedicated rpdLimit ARE parsed into their respective checks
  const explicitRpdModel: RateLimitModel = { ...baseModel, tpdLimit: '50 RPD' };
  const explicitTpdModel: RateLimitModel = { ...baseModel, tpdLimit: '10M TPD' };
  const dedicatedRpdModel: RateLimitModel = { ...baseModel, rpdLimit: '100', tpdLimit: '5M TPD' };

  assert.deepEqual(resolveCatalogDailyLimits(explicitRpdModel), {
    catalogRpd: 50,
    catalogTpd: null,
    ambiguousCatalogDailyLimitRaw: null,
  });
  assert.deepEqual(resolveCatalogDailyLimits(explicitTpdModel), {
    catalogRpd: null,
    catalogTpd: 10_000_000,
    ambiguousCatalogDailyLimitRaw: null,
  });
  assert.deepEqual(resolveCatalogDailyLimits(dedicatedRpdModel), {
    catalogRpd: 100,
    catalogTpd: 5_000_000,
    ambiguousCatalogDailyLimitRaw: null,
  });

  // Model with ONLY unitless tpdLimit is not counted as having a verified catalog rate limit
  const ambiguousOnly: RateLimitModel = {
    ...baseModel,
    rpmLimit: null,
    tpmLimit: null,
    tpdLimit: '14400',
  };
  assert.equal(hasVerifiedCatalogRateLimit(ambiguousOnly), false);
});

test('RPD (requests/day) and TPD (tokens/day) are evaluated independently without conflation', () => {
  const evalRes = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 1_000, // 1,000 req/day
    activeHoursPerDay: 10,
    peakBurstMultiplier: 1,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500, // 2,500 tok/req -> 2,500,000 tok/day
    customRpdLimit: 2_000, // 50% RPD utilization (healthy)
    customTpdLimit: 1_250_000, // 200% TPD utilization (blocked!)
  });

  assert.equal(evalRes.traffic.effectiveRequestsPerDay, 1_000);
  assert.equal(evalRes.traffic.effectiveTokensPerDay, 2_500_000);
  assert.equal(evalRes.rpdCheck.exceeds, false);
  assert.ok(Math.abs((evalRes.rpdCheck.utilizationPercent ?? 0) - 50) < 1e-9);
  assert.equal(evalRes.tpdCheck.exceeds, true);
  assert.ok(Math.abs((evalRes.tpdCheck.utilizationPercent ?? 0) - 200) < 1e-9);
  assert.equal(evalRes.primaryBottleneck, 'tpd');
  assert.equal(evalRes.status, 'blocked');
  assert.ok(Math.abs((evalRes.headroomMultiplier ?? 0) - 0.5) < 1e-9);
});

test('computeTrafficSummary calculates RPM, TPM, TPD, retries and input-only token mode accurately', () => {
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
  assert.ok(Math.abs(summary.effectiveTokensPerDay - 39_600 * 2_500) < 1e-9);

  const inputOnly = computeTrafficSummary({
    ...baseInputs,
    tpmCountsOutputTokens: false,
  });
  assert.equal(inputOnly.tokensPerRequestForTpm, 2_000);
  assert.ok(Math.abs(inputOnly.peakTpm - 300_000) < 1e-9);
  assert.ok(Math.abs(inputOnly.effectiveTokensPerDay - 36_000 * 2_000) < 1e-9);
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

test('partial limits (e.g. RPM set, TPM unset) are NEVER interpreted as unlimited capacity', () => {
  const rpmOnlyModel: RateLimitModel = {
    ...baseModel,
    slug: 'rpm-only',
    rpmLimit: '10000',
    tpmLimit: null,
    tpdLimit: null,
  };
  const partialEval = evaluateRateLimitModel(rpmOnlyModel, {
    ...baseInputs,
    customRpmLimit: null,
    customTpmLimit: null,
    customRpdLimit: null,
    customTpdLimit: null,
  });

  assert.equal(partialEval.hasCompleteCoreLimits, false);
  assert.deepEqual(partialEval.missingCoreLimits, ['tpm']);
  assert.equal(partialEval.status, 'unverified_limits');
  assert.equal(partialEval.maxSustainablePeakRpm, null);
  assert.equal(partialEval.headroomMultiplier, null);

  // Even with TPM unset, an actual RPM breach STILL blocks
  const rpmBreach = evaluateRateLimitModel(
    { ...rpmOnlyModel, rpmLimit: '50' },
    { ...baseInputs, customRpmLimit: null, customTpmLimit: null },
  );
  assert.equal(rpmBreach.status, 'blocked');
  assert.equal(rpmBreach.primaryBottleneck, 'rpm');
  assert.equal(rpmBreach.headroomMultiplier, null);
});

test('custom_only overrides catalog limits and suppresses catalog ambiguous daily cap warnings', () => {
  const customOnly = evaluateRateLimitModel(
    { ...baseModel, tpdLimit: '14400' },
    {
      ...baseInputs,
      limitSourceMode: 'custom_only',
      customRpmLimit: 2_000,
      customTpmLimit: 2_000_000,
    },
  );
  assert.equal(customOnly.rpmCheck.source, 'custom');
  assert.equal(customOnly.rpmCheck.limit, 2_000);
  assert.equal(customOnly.tpmCheck.source, 'custom');
  assert.equal(customOnly.tpmCheck.limit, 2_000_000);
  assert.equal(customOnly.ambiguousCatalogDailyLimitRaw, null);
  assert.equal(customOnly.status, 'ok');
});

test('IEEE-754 floating-point boundaries do not cause false breaches or +1 worker slot jumps', () => {
  // Exact SLA boundary: 0.1s TTFT + 20 / 100 tok/s (0.2s) = 0.30000000000000004s vs 0.3s SLA
  // Exact worker boundary: 480 peak RPM (8 req/s) * 0.3s * 1.25 = 3.0000000000000004 -> should be 3 workers, not 4!
  const boundaryEval = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 480 * 60, // 480 avg RPM over 1h
    activeHoursPerDay: 1,
    peakBurstMultiplier: 1,
    retriesPercent: 0,
    outputTokensPerRequest: 20,
    ttftSeconds: 0.1,
    targetLatencySeconds: 0.3,
    customRpmLimit: 1_000,
    customTpmLimit: 10_000_000,
  });
  assert.equal(boundaryEval.exceedsLatencySla, false);
  assert.equal(boundaryEval.recommendedWorkerSlots, 3);

  // Exact retry boundary: 1000 * (1 + 14 / 100) = 1140.0000000000002 vs 1140 RPD cap
  const retryBoundary = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 1_000,
    retriesPercent: 14,
    customRpdLimit: 1_140,
  });
  assert.equal(retryBoundary.rpdCheck.exceeds, false);

  // Tiny positive concurrency still rounds up to 1 worker slot (not 0)
  const tinyTraffic = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 1,
    activeHoursPerDay: 24,
    peakBurstMultiplier: 1,
    outputTokensPerRequest: 1,
    ttftSeconds: 0,
  });
  assert.ok(tinyTraffic.peakConcurrency > 0);
  assert.equal(tinyTraffic.recommendedWorkerSlots, 1);
});

test('verifies context window and max output independently including numeric/comma formats and simultaneous breaches', () => {
  assert.equal(parseTokenLimit(16384), 16384);
  assert.equal(parseTokenLimit('32,768'), 32768);
  assert.equal(parseTokenLimit('128K'), 128_000);
  assert.equal(parseTokenLimit('1.05M'), 1_050_000);

  const numericMaxOutModel: RateLimitModel = {
    ...baseModel,
    contextWindow: '128,000',
    maxOutputTokens: 16384,
  };

  // Output fits maxOutput (12K <= 16,384) but total overflows context (120K + 12K = 132K > 128K)
  const ctxOnly = evaluateRateLimitModel(numericMaxOutModel, {
    ...baseInputs,
    inputTokensPerRequest: 120_000,
    outputTokensPerRequest: 12_000,
  });
  assert.equal(ctxOnly.exceedsContextWindow, true);
  assert.equal(ctxOnly.exceedsMaxOutput, false);
  assert.equal(ctxOnly.primaryBottleneck, 'context_window');

  // Total fits context (2K + 20K = 22K <= 128K) but output overflows maxOutput (20K > 16,384)
  const outOnly = evaluateRateLimitModel(numericMaxOutModel, {
    ...baseInputs,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 20_000,
  });
  assert.equal(outOnly.exceedsContextWindow, false);
  assert.equal(outOnly.exceedsMaxOutput, true);
  assert.equal(outOnly.primaryBottleneck, 'max_output');

  // Simultaneous context + maxOutput + TPM breaches are all reported in activeBreaches
  const multiBreach = evaluateRateLimitModel(numericMaxOutModel, {
    ...baseInputs,
    inputTokensPerRequest: 120_000,
    outputTokensPerRequest: 20_000,
  });
  assert.ok(multiBreach.activeBreaches.includes('context_window'));
  assert.ok(multiBreach.activeBreaches.includes('max_output'));
  assert.ok(multiBreach.activeBreaches.includes('tpm'));
});

test('sanitizes zero, missing, negative, and extreme inputs without NaN or Infinity', () => {
  const sanitized = sanitizeRateLimitInputs({
    ...baseInputs,
    requestsPerDay: Number.NaN,
    activeHoursPerDay: 0,
    peakBurstMultiplier: 999,
    retriesPercent: 500,
    fallbackTokPerSec: -5,
    customRpmLimit: -10,
    customTpdLimit: 0,
  });
  assert.equal(sanitized.requestsPerDay, 25_000);
  assert.equal(sanitized.activeHoursPerDay, 1);
  assert.equal(sanitized.peakBurstMultiplier, 50);
  assert.equal(sanitized.retriesPercent, 100);
  assert.equal(sanitized.fallbackTokPerSec, 1);
  assert.equal(sanitized.customRpmLimit, null);
  assert.equal(sanitized.customTpdLimit, null);

  const zeroTraffic = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 0,
  });
  assert.equal(zeroTraffic.peakConcurrency, 0);
  assert.equal(zeroTraffic.recommendedWorkerSlots, 0);
  assert.equal(zeroTraffic.headroomMultiplier, null);
  assert.equal(zeroTraffic.monthlyCost, 0);

  const zeroTokens = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    inputTokensPerRequest: 0,
    outputTokensPerRequest: 0,
  });
  assert.equal(zeroTokens.maxSustainablePeakRpm, 500);
  assert.ok(Number.isFinite(zeroTokens.headroomMultiplier ?? Number.NaN));

  const extreme = evaluateRateLimitModel(baseModel, {
    ...baseInputs,
    requestsPerDay: 1_000_000_000,
    activeHoursPerDay: 1,
    peakBurstMultiplier: 50,
    retriesPercent: 100,
    inputTokensPerRequest: 10_000_000,
    outputTokensPerRequest: 10_000_000,
    ttftSeconds: 120,
    fallbackTokPerSec: 1,
  });
  assert.ok(Number.isFinite(extreme.traffic.peakTpm));
  assert.ok(Number.isFinite(extreme.traffic.effectiveTokensPerDay));
  assert.ok(Number.isFinite(extreme.peakConcurrency));
  assert.ok(Number.isFinite(extreme.recommendedWorkerSlots));
  assert.equal(extreme.status, 'blocked');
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
