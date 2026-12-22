import assert from 'node:assert/strict';
import {
  calculateSelfHostingComparison,
  classifySelfHostingLicense,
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
  license: 'Apache-2.0',
  tokPerSec: 120,
  lastVerified: '2026-03-01',
};

const RESTRICTED_MODEL: SelfHostingToolModelData = {
  ...OPEN_MODEL,
  id: 'research-model',
  slug: 'research-model',
  name: 'Research Model 70B',
  license: 'Open Weights (CC-BY-NC-4.0)',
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
  license: 'Proprietary',
};

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running selfHostingCalculator tests...');

test('1. API monthly cost matches pricingEngine.calculateModelCost exactly', () => {
  const res = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 10_000,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500,
    cacheHitPercent: 25,
    useBatchApi: true,
    gpuCount: 2,
    gpuHourlyRateUsd: 2.5,
    hoursPerDay: 24,
    monthlyOpsOverheadUsd: 300,
  });

  const engine = calculateModelCost(OPEN_MODEL, {
    inputTokensPerCall: 2_000,
    outputTokensPerCall: 500,
    callsPerDay: 10_000,
    cacheHitPercent: 25,
    batchPercent: 100,
  });

  assert.equal(res.apiMonthlyCostUsd, engine.monthlyTotalCost);
  assert.equal(res.batchApplied, true);
  assert.equal(res.cacheApplied, true);
});

test('2. Self-hosted monthly cost and blended $/1M calculation are exact', () => {
  const res = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 10_000,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 1_000,
    gpuCount: 2,
    gpuHourlyRateUsd: 3.0,
    hoursPerDay: 24,
    monthlyOpsOverheadUsd: 500,
  });

  // 2 * 3 * 24 * 30 = 4320 compute + 500 ops = 4820
  assert.equal(res.monthlyComputeCostUsd, 4320);
  assert.equal(res.selfHostedMonthlyCostUsd, 4820);
  // 10_000 * 30 * 2_000 = 600M tokens
  assert.equal(res.totalMonthlyTokens, 600_000_000);
  assert.ok(Math.abs((res.selfHostedCostPer1MBlendedTokens ?? 0) - 4820 / 600) < 1e-9);
});

test('3. Break-even volume satisfies API(breakEven) === SelfHostedCost', () => {
  const res = calculateSelfHostingComparison(PROPRIETARY_MODEL, {
    requestsPerDay: 5_000,
    inputTokensPerRequest: 1_500,
    outputTokensPerRequest: 500,
    cacheHitPercent: 0,
    useBatchApi: false,
    gpuCount: 2,
    gpuHourlyRateUsd: 2.5,
    hoursPerDay: 24,
    monthlyOpsOverheadUsd: 300,
  });

  assert.ok(res.breakEvenRequestsPerDay !== null && res.breakEvenRequestsPerDay > 0);
  const atBreakEven = calculateModelCost(PROPRIETARY_MODEL, {
    inputTokensPerCall: 1_500,
    outputTokensPerCall: 500,
    callsPerDay: res.breakEvenRequestsPerDay ?? 0,
    cacheHitPercent: 0,
    batchPercent: 0,
  });
  assert.ok(Math.abs((atBreakEven.monthlyTotalCost ?? 0) - res.selfHostedMonthlyCostUsd) < 1e-6);
});

test('4. Break-even is still computed when requestsPerDay is 0', () => {
  const res = calculateSelfHostingComparison(OPEN_MODEL, {
    requestsPerDay: 0,
    inputTokensPerRequest: 1_000,
    outputTokensPerRequest: 500,
    gpuCount: 1,
    gpuHourlyRateUsd: 2.0,
    hoursPerDay: 24,
    monthlyOpsOverheadUsd: 100,
  });

  assert.equal(res.apiMonthlyCostUsd, 0);
  assert.equal(res.apiCostPer1MBlendedTokens, null);
  assert.ok(res.breakEvenRequestsPerDay !== null && res.breakEvenRequestsPerDay > 0);
});

test('5. License classification distinguishes permissive, restricted, and proprietary', () => {
  assert.equal(classifySelfHostingLicense('Apache-2.0').category, 'permissive');
  assert.equal(classifySelfHostingLicense('MIT').category, 'permissive');
  assert.equal(classifySelfHostingLicense('Open Weights (CC-BY-NC-4.0)').category, 'restricted');
  assert.equal(classifySelfHostingLicense('Mistral Research License').category, 'restricted');
  assert.equal(classifySelfHostingLicense('Mistral Non-Production License').category, 'restricted');
  assert.equal(classifySelfHostingLicense('Proprietary').category, 'proprietary');
  assert.equal(classifySelfHostingLicense('Closed').category, 'proprietary');
  assert.equal(classifySelfHostingLicense(null).category, 'proprietary');
});

test('6. Warnings surface proprietary, restricted, unsupported batch/cache, and exceeded capacity', () => {
  const res = calculateSelfHostingComparison(RESTRICTED_MODEL, {
    requestsPerDay: 50_000,
    inputTokensPerRequest: 2_000,
    outputTokensPerRequest: 500,
    cacheHitPercent: 30,
    useBatchApi: true,
    gpuCount: 1,
    gpuHourlyRateUsd: 2.0,
    hoursPerDay: 24,
    monthlyOpsOverheadUsd: 200,
    selfHostedTokPerSec: 100,
    peakToAverageMultiplier: 2,
  });

  assert.equal(res.capacityStatus, 'exceeded');
  assert.ok(res.estimatedReplicasNeeded > 1);
  assert.ok(res.scaledSelfHostedMonthlyCostUsd > res.selfHostedMonthlyCostUsd);
  assert.ok(res.warnings.some((w) => w.includes('restricted license')));
  assert.ok(res.warnings.some((w) => w.includes('Batch API discount')));
  assert.ok(res.warnings.some((w) => w.includes('cached-input rate')));
  assert.ok(res.warnings.some((w) => w.includes('Peak demand')));
});

test('7. Input sanitization clamps extreme and NaN values safely', () => {
  const sanitized = sanitizeSelfHostingInputs({
    requestsPerDay: -50,
    gpuCount: 0,
    hoursPerDay: 48,
    cacheHitPercent: Number.NaN,
    selfHostedTokPerSec: -10,
    peakToAverageMultiplier: 999,
  });
  assert.equal(sanitized.requestsPerDay, 0);
  assert.equal(sanitized.gpuCount, 1);
  assert.equal(sanitized.hoursPerDay, 24);
  assert.equal(sanitized.cacheHitPercent, 0);
  assert.equal(sanitized.selfHostedTokPerSec, 1);
  assert.equal(sanitized.peakToAverageMultiplier, 20);
});

test('8. All presets produce finite, valid results', () => {
  for (const preset of SELF_HOSTING_PRESETS) {
    const res = calculateSelfHostingComparison(OPEN_MODEL, preset.inputs);
    assert.ok(Number.isFinite(res.apiMonthlyCostUsd));
    assert.ok(Number.isFinite(res.selfHostedMonthlyCostUsd));
    assert.ok(Number.isFinite(res.peakUtilizationPercent));
  }
});

console.log(`All ${passed} selfHostingCalculator tests passed.`);
