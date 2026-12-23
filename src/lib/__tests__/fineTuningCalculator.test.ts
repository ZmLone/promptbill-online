import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import type { MultimodalToolModelData } from '../multimodalPricingEngine.ts';
import {
  DEFAULT_FINE_TUNING_INPUTS,
  calculateFineTuningCost,
  compareFineTuningModels,
  inspectFineTuningSchedule,
  isEligibleFineTuningModel,
} from '../fineTuningCalculator.ts';

type RawCatalogRecord = Parameters<typeof buildStructuredPricingSchedule>[0] &
  Parameters<typeof buildCanonicalEvidenceProfile>[0] & {
    id: string;
    slug: string;
    name: string;
    provider: string;
    providerSlug?: string | null;
    modality: string;
    status?: string | null;
    lifecycleStatus?: string | null;
    successorSlug?: string | null;
    contextWindow?: string | null;
    capabilities?: Parameters<typeof normalizeCanonicalCapabilities>[0]['legacyCapabilities'];
    modalityStates?: Parameters<typeof normalizeCanonicalCapabilities>[0]['modalityStates'];
    capabilityStates?: Parameters<typeof normalizeCanonicalCapabilities>[0]['capabilityStates'];
  };

const rawCatalog = JSON.parse(fs.readFileSync('src/data/models.json', 'utf8'));
const catalogModels: RawCatalogRecord[] = Array.isArray(rawCatalog) ? rawCatalog : rawCatalog.models;

function toFineTuningModel(m: RawCatalogRecord): MultimodalToolModelData {
  const sched = buildStructuredPricingSchedule(m);
  const cap = normalizeCanonicalCapabilities({
    modality: m.modality,
    modalities: m.modalities,
    isNonGenerative: m.isNonGenerative,
    legacyCapabilities: m.capabilities,
    modalityStates: m.modalityStates,
    capabilityStates: m.capabilityStates,
    cachedInputPer1M: m.cachedInputPer1M,
    cacheWritePer1M: m.cacheWritePer1M,
    batchDiscount: m.batchDiscount,
    hostingEndpoints: m.hostingEndpoints,
    bestFor: m.bestFor,
  });
  const ev = buildCanonicalEvidenceProfile(m);
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    providerSlug: m.providerSlug ?? m.provider.toLowerCase(),
    modality: m.modality,
    status: m.status ?? null,
    lifecycleStatus: m.lifecycleStatus ?? null,
    successorSlug: m.successorSlug ?? null,
    contextWindow: m.contextWindow ?? null,
    batchDiscount: m.batchDiscount ?? null,
    bestFor: m.bestFor ?? null,
    notes: m.notes ?? null,
    lastVerified: m.lastVerified ?? null,
    pricingVerifiedDate: ev.fields.pricing.verificationDate ?? m.lastVerified ?? null,
    pricingSourceUrl: ev.fields.pricing.sourceUrl ?? null,
    pricingSourceTier: ev.fields.pricing.sourceTier,
    category: 'fine_tuning',
    readiness: sched.readiness.fine_tuning,
    rates: sched.rates.filter((r) => r.category === 'fine_tuning'),
    scheduleConditions: sched.conditions,
    modalities: cap.modalities,
    capabilities: cap.capabilities,
  };
}

const allFtProjected = catalogModels.map(toFineTuningModel);
const eligibleFtModels = allFtProjected.filter(isEligibleFineTuningModel);

describe('Fine-Tuning Cost Calculator', () => {
  it('includes strictly the 5 catalog-ready fine-tuning models and excludes the 3 training-only Fireworks models', () => {
    assert.equal(eligibleFtModels.length, 5);
    assert.deepEqual(eligibleFtModels.map((m) => m.slug).sort(), [
      'glm-5-3-flash',
      'gpt-4-1',
      'gpt-4-1-mini',
      'gpt-4o-2024-08-06',
      'kimi-k3',
    ]);
    // 3 Fireworks training-only models must stay excluded from eligible list
    for (const excluded of ['kimi-k3-1-pro', 'deepseek-v4-1-flash-1017', 'qwen3-8-27b']) {
      assert.ok(!eligibleFtModels.some((m) => m.slug === excluded));
    }
  });

  it('matches hand-calculated Fireworks Serverless LoRA costs on GLM 5.3 Flash including verified $0/hr hosting and cached inference', () => {
    const glm = eligibleFtModels.find((m) => m.slug === 'glm-5-3-flash')!;
    const info = inspectFineTuningSchedule(glm);
    assert.equal(info.hostingStatus, 'free');
    assert.equal(info.isDeprecated, false);

    // Training: 2M dataset * 3 epochs = 6M billable tokens @ $8.89/1M = $53.34
    // Hosting: $0/hr verified free -> $0.00
    // Inference: 1,000 req/day * 30 = 30,000 reqs/mo
    //   Input: 30,000 * 1,000 tok = 30M tokens; 50% uncached @ $0.15 ($2.25) + 50% cached @ $0.03 ($0.45) = $2.70
    //   Output: 30,000 * 200 tok = 6M tokens @ $0.50/1M = $3.00
    //   Monthly recurring = $0 + $2.70 + $3.00 = $5.70
    //   3-month total project cost = $53.34 + 3 * $5.70 = $70.44
    const res = calculateFineTuningCost(glm, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingDatasetTokens: 2_000_000,
      trainingEpochs: 3,
      hostingHoursPerDay: 24,
      inferenceRequestsPerDay: 1_000,
      avgInputTokensPerRequest: 1_000,
      avgOutputTokensPerRequest: 200,
      cacheHitPercent: 50,
      projectHorizonMonths: 3,
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.metrics.billableTrainingTokens, 6_000_000);
    assert.ok(Math.abs(res.metrics.oneTimeTrainingCostUsd! - 53.34) < 1e-12);
    assert.equal(res.metrics.monthlyHostingCostUsd, 0);
    assert.ok(Math.abs(res.metrics.monthlyInferenceInputCostUsd! - 2.7) < 1e-12);
    assert.ok(Math.abs(res.metrics.monthlyInferenceOutputCostUsd! - 3.0) < 1e-12);
    assert.ok(Math.abs(res.metrics.monthlyRecurringCostUsd! - 5.7) < 1e-12);
    assert.ok(Math.abs(res.metrics.totalEstimatedProjectCostUsd! - 70.44) < 1e-12);
  });

  it('matches hand-calculated OpenAI SFT costs on GPT-4.1 Mini and surfaces deprecation warnings', () => {
    const mini = eligibleFtModels.find((m) => m.slug === 'gpt-4-1-mini')!;
    const info = inspectFineTuningSchedule(mini);
    assert.equal(info.isDeprecated, true);
    assert.equal(info.hostingStatus, 'documented_no_fee');

    // Training: 1M * 4 epochs = 4M @ $5/1M = $20
    // Inference: 1,000 req/day * 30 = 30,000 reqs; 500 in (15M * $0.80 = $12), 200 out (6M * $3.20 = $19.20) -> $31.20/mo
    // 2-month total = $20 + $62.40 = $82.40
    const res = calculateFineTuningCost(mini, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingDatasetTokens: 1_000_000,
      trainingEpochs: 4,
      inferenceRequestsPerDay: 1_000,
      avgInputTokensPerRequest: 500,
      avgOutputTokensPerRequest: 200,
      cacheHitPercent: 0,
      projectHorizonMonths: 2,
    });
    assert.equal(res.status, 'ok');
    assert.ok(Math.abs(res.metrics.oneTimeTrainingCostUsd! - 20) < 1e-12);
    assert.equal(res.metrics.monthlyHostingCostUsd, 0);
    assert.ok(Math.abs(res.metrics.monthlyRecurringCostUsd! - 31.2) < 1e-12);
    assert.ok(Math.abs(res.metrics.totalEstimatedProjectCostUsd! - 82.4) < 1e-12);
    assert.ok(res.warnings.some((w) => /deprecated/i.test(w)));
  });

  it('reports missing hosting or missing inference as strictly Unknown (null) rather than $0', () => {
    // Training-only catalog model: deepseek-v4-1-flash-1017 has training_per_1m_tokens=$4.98, NO hosting, NO inference
    const trainingOnly = allFtProjected.find((m) => m.slug === 'deepseek-v4-1-flash-1017')!;
    const res = calculateFineTuningCost(trainingOnly, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingDatasetTokens: 1_000_000,
      trainingEpochs: 2, // 2M * $4.98 = $9.96
    });
    assert.equal(res.status, 'incomplete');
    assert.equal(res.hasUnknownComponents, true);
    assert.ok(Math.abs(res.metrics.oneTimeTrainingCostUsd! - 9.96) < 1e-12);
    assert.equal(res.metrics.hostingStatus, 'unknown');
    assert.equal(res.metrics.monthlyHostingCostUsd, null);
    assert.equal(res.metrics.inferenceStatus, 'unknown');
    assert.equal(res.metrics.monthlyInferenceCostUsd, null);
    assert.equal(res.metrics.monthlyRecurringCostUsd, null);
    assert.equal(res.metrics.totalEstimatedProjectCostUsd, null);

    // Synthetic model with priced hourly hosting ($2.50/hr) and training_per_hour ($10/hr), missing inference
    const hostedFixture: MultimodalToolModelData = {
      ...trainingOnly,
      slug: 'fixture-hourly-ft',
      rates: [
        {
          category: 'fine_tuning',
          metric: 'GPU training hours',
          unit: 'training_per_hour',
          amountUsd: 10,
          currency: 'USD',
          providerHost: 'Fixture Cloud',
          providerType: 'Inference Cloud',
          status: 'verified',
          conditions: [],
        },
        {
          category: 'fine_tuning',
          metric: 'Dedicated endpoint hosting',
          unit: 'hosting_per_hour',
          amountUsd: 2.5,
          currency: 'USD',
          providerHost: 'Fixture Cloud',
          providerType: 'Inference Cloud',
          status: 'verified',
          conditions: [],
        },
      ],
    };
    const hostRes = calculateFineTuningCost(hostedFixture, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingHours: 4, // $40
      hostingHoursPerDay: 10, // 300 hrs/mo * $2.50 = $750
    });
    assert.equal(hostRes.status, 'incomplete');
    assert.ok(Math.abs(hostRes.metrics.oneTimeTrainingCostUsd! - 40) < 1e-12);
    assert.ok(Math.abs(hostRes.metrics.monthlyHostingCostUsd! - 750) < 1e-12);
    assert.equal(hostRes.metrics.monthlyInferenceCostUsd, null);
    assert.equal(hostRes.metrics.totalEstimatedProjectCostUsd, null);
  });

  it('rejects invalid inputs and orders active models before deprecated models in comparison', () => {
    const glm = eligibleFtModels.find((m) => m.slug === 'glm-5-3-flash')!;
    const bad = calculateFineTuningCost(glm, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      hostingHoursPerDay: 30,
      projectHorizonMonths: 0,
    });
    assert.equal(bad.status, 'invalid_input');
    assert.ok(bad.errors.length >= 2);

    const rows = compareFineTuningModels(eligibleFtModels, DEFAULT_FINE_TUNING_INPUTS);
    assert.equal(rows.length, 5);
    assert.equal(rows[0].isDeprecated, false);
    assert.equal(rows[1].isDeprecated, false);
    assert.equal(rows[2].isDeprecated, true);
  });

  it('guards against numeric overflow rather than returning Infinity', () => {
    const glm = eligibleFtModels.find((m) => m.slug === 'glm-5-3-flash')!;
    const overflowFixture: MultimodalToolModelData = {
      ...glm,
      slug: 'fixture-overflow-ft',
      rates: glm.rates.map((r) =>
        r.unit === 'training_per_1m_tokens' ? { ...r, amountUsd: Number.MAX_VALUE } : r
      ),
    };
    const res = calculateFineTuningCost(overflowFixture, {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingDatasetTokens: 5_000_000,
      trainingEpochs: 4,
    });
    assert.equal(res.status, 'incomplete');
    assert.equal(res.metrics.oneTimeTrainingCostUsd, null);
    assert.equal(res.metrics.totalEstimatedProjectCostUsd, null);
    assert.equal(res.hasUnknownComponents, true);
  });
});
