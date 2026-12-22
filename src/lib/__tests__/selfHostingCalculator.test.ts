import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateSelfHostingComparison,
  classifySelfHostingLicense,
  DAYS_PER_MONTH,
  sanitizeSelfHostingInputs,
  SELF_HOSTING_PRESETS,
} from '../selfHostingCalculator.ts';
import { calculateModelCost } from '../pricingEngine.ts';
import type { SelfHostingToolModelData } from '../toolModelData.ts';

const OPEN_MODEL: SelfHostingToolModelData = {
  id: 'llama-3-3-70b',
  slug: 'llama-3-3-70b',
  name: 'Llama 3.3 70B',
  provider: 'Meta',
  inputPer1M: 0.59,
  cachedInputPer1M: 0.3,
  cacheWritePer1M: null,
  outputPer1M: 0.79,
  batchDiscount: 0.5,
  longContextMultiplierInput: null,
  longContextMultiplierOutput: null,
  longContextThresholdTokens: null,
  contextWindow: '128k',
  qualityScore: 70,
  score: 70,
  license: 'Open',
  licenseLabel: 'Apache-2.0',
  tokPerSec: 120,
  lastVerified: '2026-03-01',
};

const RESTRICTED_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'research-model',
  slug: 'research-model',
  name: 'Research Model 70B',
  license: 'Open',
  licenseLabel: 'Open Weights (CC-BY-NC-4.0)',
  cachedInputPer1M: null,
  batchDiscount: null,
};

const PROPRIETARY_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'prop-model',
  slug: 'prop-model',
  name: 'Proprietary Frontier',
  provider: 'ExampleAI',
  inputPer1M: 2.5,
  outputPer1M: 10.0,
  license: 'Closed',
  licenseLabel: 'Proprietary',
};

const MISSING_PRICING_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'missing-price',
  slug: 'missing-price',
  name: 'Unpriced Model',
  inputPer1M: null,
  outputPer1M: null,
};

const ZERO_PRICING_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'zero-price',
  slug: 'zero-price',
  name: 'Free Tier Model',
  inputPer1M: 0,
  outputPer1M: 0,
};

const TINY_PRICING_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'tiny-price',
  slug: 'tiny-price',
  name: 'Micro Priced Model',
  inputPer1M: 0.01,
  outputPer1M: 0.02,
};

const LONG_CTX_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'long-ctx',
  slug: 'long-ctx',
  name: 'Long Context Model',
  inputPer1M: 1.0,
  outputPer1M: 4.0,
  longContextThresholdTokens: 128_000,
  longContextMultiplierInput: 2,
  longContextMultiplierOutput: 1.5,
  contextWindow: '1M',
};

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running selfHostingCalculator tests...');

test('1. 30-day API parity with calculateModelCost (fractional batch, cache, retries, long-context)', () => {
  const res = calculateSelfHostingComparison(LONG_CTX_MODEL, {
    requestsPerDay: 4_000,
    inputTokensPerRequest: 150_000,
    outputTokensPerRequest: 1_000,
    cacheHitPercent: 25,
    batchPercent: 40,
    retriesPercent: 10,
    gpusPerReplica: 4,
    gpuHourlyRateUsd: 3.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 500,
  });

  const engine = calculateModelCost(LONG_CTX_MODEL, {
    inputTokensPerCall: 150_000,
    outputTokensPerCall: 1_000,
    callsPerDay: 4_000,
    cacheHitPercent: 25,
    batchPercent: 40,
    retriesPercent: 10,
  });

  assert.equal(res.hasApiPricing, true);
  assert.equal(res.apiMonthlyCostUsd, engine.monthlyTotalCost);
  assert.equal(res.effectiveMonthlyRequests, engine.effectiveCallsWithRetries);
  assert.equal(res.triggersLongContextMultiplier, true);
  assert.equal(res.batchApplied, true);
  assert.equal(res.cacheApplied, true);
});

test('2. Missing API pricing is never coerced to $0 and reports unavailable verdict', () => {
  const res = calculateSelfHostingComparison(MISSING_PRICING_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 500,
  });

  assert.equal(res.hasApiPricing, false);
  assert.equal(res.apiMonthlyCostUsd, null);
  assert.equal(res.unitApiCostPerLogicalRequestUsd, null);
  assert.equal(res.scaledCheaperOption, 'unavailable');
  assert.equal(res.singleReplicaCheaperOption, 'unavailable');
  assert.equal(res.fixedBreakEvenStatus, 'unavailable');
  assert.equal(res.capacityAdjustedBreakEvenStatus, 'unavailable');
  assert.ok(res.warnings.some((w) => w.includes('complete catalog API pricing')));
});

test('3. Zero API pricing and zero tokens/req report no_feasible_breakeven; $0 self-hosting reports immediate', () => {
  const zeroApi = calculateSelfHostingComparison(ZERO_PRICING_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 500,
    gpusPerReplica: 1,
    gpuHourlyRateUsd: 2.0,
    monthlyOpsOverheadUsd: 100,
  });
  assert.equal(zeroApi.hasApiPricing, true);
  assert.equal(zeroApi.apiMonthlyCostUsd, 0);
  assert.equal(zeroApi.fixedBreakEvenStatus, 'no_feasible_breakeven');
  assert.equal(zeroApi.capacityAdjustedBreakEvenStatus, 'no_feasible_breakeven');

  const zeroTok = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 0,
    outputTokensPerRequest: 0,
  });
  assert.equal(zeroTok.fixedBreakEvenStatus, 'no_feasible_breakeven');
  assert.equal(zeroTok.capacityAdjustedBreakEvenStatus, 'no_feasible_breakeven');

  const zeroSelfHost = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 500,
    gpuHourlyRateUsd: 0,
    monthlyOpsOverheadUsd: 0,
  });
  assert.equal(zeroSelfHost.fixedBreakEvenStatus, 'immediate');
  assert.equal(zeroSelfHost.fixedBreakEvenRequestsPerDay, 0);
  assert.equal(zeroSelfHost.capacityAdjustedBreakEvenStatus, 'immediate');
  assert.equal(zeroSelfHost.capacityAdjustedBreakEvenRequestsPerDay, 0);
  assert.equal(zeroSelfHost.capacityAdjustedBreakEvenReplicas, 1);
});

test('4. Ultra-low API unit cost avoids 6-decimal roundMoney truncation to 0 in break-even', () => {
  // 10 in @ $0.01/1M + 10 out @ $0.02/1M = $0.0000003/req (< 0.5e-6 so roundMoney(costPerRequest) === 0!)
  const res = calculateSelfHostingComparison(TINY_PRICING_MODEL, {
    requestsPerDay: 0,
    inputTokensPerRequest: 10,
    outputTokensPerRequest: 10,
    gpusPerReplica: 1,
    gpuHourlyRateUsd: 1.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 0,
    replicaTokPerSec: 100_000,
    peakToAverageMultiplier: 1,
  });

  assert.ok(res.unitApiCostPerLogicalRequestUsd !== null);
  assert.ok(Math.abs(res.unitApiCostPerLogicalRequestUsd - 3e-7) < 1e-12);
  assert.equal(res.fixedBreakEvenStatus, 'feasible');
  // $720/mo / ($3e-7/req) / 30 days = 80,000,000 req/day
  assert.ok(Math.abs((res.fixedBreakEvenRequestsPerDay ?? 0) - 80_000_000) < 1);
});

test('5. Fixed 1-replica break-even fits inside 1 replica and matches API(BE) === SH(1)', () => {
  const res = calculateSelfHostingComparison(PROPRIETARY_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 1_500,
    outputTokensPerRequest: 500,
    cacheHitPercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
    gpusPerReplica: 2,
    gpuHourlyRateUsd: 2.5,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 300,
    replicaTokPerSec: 1_000,
    peakToAverageMultiplier: 2,
  });

  assert.equal(res.fixedBreakEvenStatus, 'feasible');
  assert.equal(res.fixedBreakEvenFitsSingleReplica, true);
  assert.equal(res.capacityAdjustedBreakEvenStatus, 'feasible');
  assert.equal(res.capacityAdjustedBreakEvenReplicas, 1);
  assert.equal(res.capacityAdjustedBreakEvenRequestsPerDay, res.fixedBreakEvenRequestsPerDay);

  const atBreakEven = calculateModelCost(PROPRIETARY_MODEL, {
    inputTokensPerCall: 1_500,
    outputTokensPerCall: 500,
    callsPerDay: res.capacityAdjustedBreakEvenRequestsPerDay ?? 0,
    cacheHitPercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
  });
  assert.ok(Math.abs((atBreakEven.monthlyTotalCost ?? 0) - res.singleReplicaMonthlyTotalCostUsd) < 1e-5);
});

test('6. Multi-replica capacity-adjusted break-even solves exact k* replicas when 1 replica saturates early', () => {
  // Construct a scenario where:
  // - 1 replica = 1 GPU @ $2/hr * 24h * 30d = $1,440/mo compute
  // - Fixed ops = $3,000/mo
  // - Tokens/req = 1,000 in + 1,000 out = 2,000 tok/req
  // - API cost: $2.50/1M in + $10.00/1M out = $0.0125/req
  // - Replica throughput = 50 tok/s, 24h traffic, burst = 1x
  //   => R_max_1 = 50 * 86400 / 2000 = 2,160 req/day
  //   => V_max_1 = 30 * 0.0125 * 2,160 = $810/mo? Wait: make throughput 150 tok/s:
  //   => R_max_1 = 150 * 86400 / 2000 = 6,480 req/day
  //   => V_max_1 = 30 * 0.0125 * 6,480 = $2,430/mo
  //   => Surplus per replica = $2,430 - $1,440 = $990/mo > 0!
  //   => Fixed 1-replica break-even = ($1,440 + $3,000) / (30 * 0.0125) = 11,840 req/day > 6,480 (exceeds 1 replica!)
  //   => Minimum replicas k* = ceil(3000 / 990) = 4 replicas!
  //   => Capacity-adjusted break-even at 4 replicas = (4 * 1440 + 3000) / (30 * 0.0125) = 23,360 req/day
  //   => Verify 3 * 6480 = 19,440 < 23,360 <= 4 * 6480 = 25,920!
  const res = calculateSelfHostingComparison(PROPRIETARY_MODEL, {
    requestsPerDay: 23_360,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 1_000,
    cacheHitPercent: 0,
    batchPercent: 0,
    retriesPercent: 0,
    gpusPerReplica: 1,
    gpuHourlyRateUsd: 2.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 3_000,
    replicaTokPerSec: 150,
    peakToAverageMultiplier: 1,
  });

  assert.equal(res.fixedBreakEvenStatus, 'feasible');
  assert.equal(res.fixedBreakEvenFitsSingleReplica, false);
  assert.equal(res.capacityAdjustedBreakEvenStatus, 'feasible');
  assert.equal(res.capacityAdjustedBreakEvenReplicas, 4);
  assert.ok(Math.abs((res.capacityAdjustedBreakEvenRequestsPerDay ?? 0) - 23_360) < 1e-6);
  // At exactly R = 23,360 req/day, requiredReplicas === 4 and API cost === scaled self-hosted cost!
  assert.equal(res.requiredReplicas, 4);
  assert.equal(res.scaledSelfHostedMonthlyCostUsd, 4 * 1440 + 3000);
  assert.ok(Math.abs((res.apiMonthlyCostUsd ?? 0) - res.scaledSelfHostedMonthlyCostUsd) < 1e-5);
  assert.equal(res.scaledCheaperOption, 'tie');
});

test('7. Unfeasible replica-scaled break-even detected when GPU compute/replica >= max displaced API spend/replica', () => {
  // Cheap API ($0.59/$0.79) + expensive slow GPU (4 GPUs @ $4/hr * 24h * 30d = $11,520/mo, only 100 tok/s)
  const res = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 10_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 1_000,
    gpusPerReplica: 4,
    gpuHourlyRateUsd: 4.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 500,
    replicaTokPerSec: 100,
    peakToAverageMultiplier: 2,
  });

  assert.equal(res.fixedBreakEvenStatus, 'feasible');
  assert.equal(res.fixedBreakEvenFitsSingleReplica, false);
  assert.equal(res.capacityAdjustedBreakEvenStatus, 'no_feasible_breakeven');
  assert.equal(res.capacityAdjustedBreakEvenRequestsPerDay, null);
  assert.ok(res.capacityAdjustedBreakEvenReason?.includes('No feasible replica-scaled break-even'));
});

test('8. Infrastructure dimensional consistency: GPU count, replicas, throughput hierarchy, uptime vs utilization', () => {
  // 2 GPUs/replica @ $3/hr, billed 24h/day (100% uptime), traffic concentrated in 8h/day, burst 2x
  // 10,000 req/day * 2,000 tok/req = 20,000,000 tok/day
  // avg during 8h traffic window = 20,000,000 / 28,800 = 694.444... tok/s
  // peak = 1,388.888... tok/s
  // replicaTokPerSec = 500 => requiredReplicas = ceil(1388.888... / 500) = 3 replicas
  // totalGpusRequired = 2 * 3 = 6 GPUs (NOT double-counted)
  // scaledCompute = 6 * 3 * 24 * 30 = $12,960/mo
  // totalClusterTokPerSec = 500 * 3 = 1,500 tok/s; impliedTokPerSecPerGpu = 250 tok/s/GPU
  // clusterPeakUtilizationPercent = (1388.888... / 1500) * 100 = 92.59% (>80% -> tight headroom -> 4x recommended)
  // gpuRentalUptimePercent = 100%, while averageInferenceUtilizationOverBilledHoursPercent = 20e6 / (1500 * 86400) * 100 = 15.43%!
  const res = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 10_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 1_000,
    gpusPerReplica: 2,
    gpuHourlyRateUsd: 3.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 8,
    monthlyOpsOverheadUsd: 500,
    replicaTokPerSec: 500,
    peakToAverageMultiplier: 2,
  });

  assert.equal(res.impliedTokPerSecPerGpu, 250);
  assert.equal(res.requiredReplicas, 3);
  assert.equal(res.recommendedReplicasWithHeadroom, 4);
  assert.equal(res.totalGpusRequired, 6);
  assert.equal(res.totalClusterTokPerSec, 1500);
  assert.equal(res.singleReplicaMonthlyComputeCostUsd, 2 * 3 * 24 * DAYS_PER_MONTH);
  assert.equal(res.scaledMonthlyComputeCostUsd, 6 * 3 * 24 * DAYS_PER_MONTH);
  assert.equal(res.scaledSelfHostedMonthlyCostUsd, 6 * 3 * 24 * DAYS_PER_MONTH + 500);
  assert.equal(res.gpuRentalUptimePercent, 100);
  assert.ok(res.averageInferenceUtilizationOverBilledHoursPercent < 20);
  assert.equal(res.scaledHeadroomTight, true);
  assert.ok(Math.abs(res.clusterPeakUtilizationPercent + res.clusterPeakHeadroomPercent - 100) < 1e-9);

  // Also test warning when gpuBilledHoursPerDay < trafficActiveHoursPerDay
  const shortUptime = calculateSelfHostingComparison(OPEN_MODEL, {
    gpuBilledHoursPerDay: 8,
    trafficActiveHoursPerDay: 16,
  });
  assert.ok(shortUptime.warnings.some((w) => w.includes('GPU billed uptime')));
});

test('9. Replica rounding boundary: exact 100% stays 1 replica; 100.01% scales to 2 replicas', () => {
  // 24h traffic = 86,400s. 100 tok/s * 86,400s = 8,640,000 tok/day. At 1,000 tok/req => 8,640 req/day exact!
  const exact = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 8_640,
    inputTokensPerRequest: 500,
    outputTokensPerRequest: 500,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    replicaTokPerSec: 100,
    peakToAverageMultiplier: 1,
  });
  assert.equal(exact.requiredReplicas, 1);
  assert.equal(exact.singleReplicaPeakUtilizationPercent, 100);
  assert.equal(exact.capacityStatus, 'tight');

  const justOver = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 8_641,
    inputTokensPerRequest: 500,
    outputTokensPerRequest: 500,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    replicaTokPerSec: 100,
    peakToAverageMultiplier: 1,
  });
  assert.equal(justOver.requiredReplicas, 2);
  assert.equal(justOver.capacityStatus, 'exceeded');
});

test('10. Conservative 4-tier license classification across real catalog licenses', () => {
  assert.equal(classifySelfHostingLicense('Apache-2.0', 'Open').category, 'open_permissive');
  assert.equal(classifySelfHostingLicense('MIT', 'Open').category, 'open_permissive');
  assert.equal(classifySelfHostingLicense('Open Weights (Apache 2.0)', 'Open').category, 'open_permissive');

  // Modified MIT & community licenses MUST NOT be classified as unrestricted permissive!
  assert.equal(classifySelfHostingLicense('Modified MIT', 'Open').category, 'open_restricted');
  assert.equal(classifySelfHostingLicense('Llama 4 Community License', 'Closed').category, 'open_restricted');
  assert.equal(classifySelfHostingLicense('Gemma Terms of Use', 'Closed').category, 'open_restricted');
  assert.equal(classifySelfHostingLicense('Open Weights', 'Open').category, 'open_restricted');

  // Non-commercial / research licenses flagged explicitly
  const nc = classifySelfHostingLicense('CC BY-NC 4.0', 'Closed');
  assert.equal(nc.category, 'open_restricted');
  assert.equal(nc.nonCommercialOrResearch, true);
  assert.equal(classifySelfHostingLicense('Mistral Research License', 'Closed').nonCommercialOrResearch, true);
  assert.equal(classifySelfHostingLicense('Mistral Non-Production License', 'Closed').nonCommercialOrResearch, true);

  // Closed / proprietary
  assert.equal(classifySelfHostingLicense('Proprietary', 'Closed').category, 'closed');
  assert.equal(classifySelfHostingLicense('Closed', 'Closed').category, 'closed');
  assert.equal(classifySelfHostingLicense('Proprietary', 'Closed').isOpenWeightFilterEligible, false);

  // Unknown / missing / unverified custom licenses treated conservatively
  assert.equal(classifySelfHostingLicense(null, 'Closed').category, 'unknown');
  assert.equal(classifySelfHostingLicense(null, null).isOpenWeightFilterEligible, false);
  assert.equal(classifySelfHostingLicense('GLM-5.3 License', 'Closed').category, 'unknown');
  assert.equal(classifySelfHostingLicense('Custom Agreement', null).category, 'unknown');

  // Sweep all 294 models in src/data/models.json to verify zero misclassified Proprietary/null entries
  const catalog = JSON.parse(fs.readFileSync('src/data/models.json', 'utf8')) as Array<{
    license?: string | null;
  }>;
  for (const m of catalog) {
    const assessment = classifySelfHostingLicense(m.license ?? null);
    if (!m.license) {
      assert.equal(assessment.category, 'unknown');
      assert.equal(assessment.isOpenWeightFilterEligible, false);
    } else if (/^proprietary$/i.test(m.license)) {
      assert.equal(assessment.category, 'closed');
      assert.equal(assessment.isOpenWeightFilterEligible, false);
    }
  }
});

test('11. Input sanitization clamps zero, negative, fractional, NaN, and extreme inputs', () => {
  const sanitized = sanitizeSelfHostingInputs({
    requestsPerDay: -50,
    inputTokensPerRequest: 123.6,
    outputTokensPerRequest: Number.POSITIVE_INFINITY,
    cacheHitPercent: Number.NaN,
    batchPercent: 150,
    retriesPercent: -10,
    gpusPerReplica: 0,
    gpuHourlyRateUsd: -5,
    gpuBilledHoursPerDay: 48,
    trafficActiveHoursPerDay: 0,
    monthlyOpsOverheadUsd: -100,
    replicaTokPerSec: -10,
    peakToAverageMultiplier: 999,
  });
  assert.equal(sanitized.requestsPerDay, 0);
  assert.equal(sanitized.inputTokensPerRequest, 124);
  assert.equal(sanitized.outputTokensPerRequest, 500);
  assert.equal(sanitized.cacheHitPercent, 0);
  assert.equal(sanitized.batchPercent, 100);
  assert.equal(sanitized.retriesPercent, 0);
  assert.equal(sanitized.gpusPerReplica, 1);
  assert.equal(sanitized.gpuHourlyRateUsd, 0);
  assert.equal(sanitized.gpuBilledHoursPerDay, 24);
  assert.equal(sanitized.trafficActiveHoursPerDay, 0.1);
  assert.equal(sanitized.monthlyOpsOverheadUsd, 0);
  assert.equal(sanitized.replicaTokPerSec, 1);
  assert.equal(sanitized.peakToAverageMultiplier, 20);
});

test('12. Warnings surface restricted license, unsupported batch/cache, and exceeded capacity; all presets finite', () => {
  const res = calculateSelfHostingComparison(RESTRICTED_MODEL, {
    requestsPerDay: 50_000,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500,
    cacheHitPercent: 30,
    batchPercent: 50,
    gpusPerReplica: 1,
    gpuHourlyRateUsd: 2.0,
    gpuBilledHoursPerDay: 24,
    trafficActiveHoursPerDay: 24,
    monthlyOpsOverheadUsd: 200,
    replicaTokPerSec: 100,
    peakToAverageMultiplier: 2,
  });

  assert.equal(res.capacityStatus, 'exceeded');
  assert.ok(res.requiredReplicas > 1);
  assert.ok(res.scaledSelfHostedMonthlyCostUsd > res.singleReplicaMonthlyTotalCostUsd);
  assert.ok(res.warnings.some((w) => w.includes('non-commercial/research')));
  assert.ok(res.warnings.some((w) => w.includes('Batch API discount')));
  assert.ok(res.warnings.some((w) => w.includes('cached-input rate')));
  assert.ok(res.warnings.some((w) => w.includes('Peak demand')));

  for (const preset of SELF_HOSTING_PRESETS) {
    const pRes = calculateSelfHostingComparison(OPEN_MODEL, preset.inputs);
    assert.ok(pRes.apiMonthlyCostUsd !== null && Number.isFinite(pRes.apiMonthlyCostUsd));
    assert.ok(Number.isFinite(pRes.scaledSelfHostedMonthlyCostUsd));
    assert.ok(Number.isFinite(pRes.clusterPeakUtilizationPercent));
  }
});

console.log(`All ${passed} selfHostingCalculator tests passed.`);
