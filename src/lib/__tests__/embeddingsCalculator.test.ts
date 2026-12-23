import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import {
  DAYS_PER_MONTH,
  computeRateLineItem,
  formatMultimodalUsd,
  parseCatalogContextLimit,
  validateRateCompatibility,
  type MultimodalToolModelData,
} from '../multimodalPricingEngine.ts';
import {
  DEFAULT_EMBEDDINGS_INPUTS,
  calculateEmbeddingsCost,
  compareEmbeddingModels,
  getEmbeddingRateOptions,
  isEligibleEmbeddingModel,
} from '../embeddingsCalculator.ts';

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

function toMultimodalModel(m: RawCatalogRecord, category: 'embeddings' = 'embeddings'): MultimodalToolModelData {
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
    category,
    readiness: sched.readiness[category],
    rates: sched.rates.filter((r) => r.category === category),
    scheduleConditions: sched.conditions,
    modalities: cap.modalities,
    capabilities: cap.capabilities,
  };
}

const embeddingModels = catalogModels
  .map((m) => toMultimodalModel(m, 'embeddings'))
  .filter(isEligibleEmbeddingModel);

describe('shared multimodalPricingEngine primitives', () => {
  it('parses comma-formatted and suffixed context limits accurately', () => {
    assert.equal(parseCatalogContextLimit('8,191'), 8191);
    assert.equal(parseCatalogContextLimit('32,000'), 32000);
    assert.equal(parseCatalogContextLimit('2,048'), 2048);
    assert.equal(parseCatalogContextLimit('128K'), 128000);
    assert.equal(parseCatalogContextLimit('1.0M'), 1000000);
    assert.equal(parseCatalogContextLimit(null), null);
  });

  it('distinguishes verified free ($0), missing (null), unavailable, and incompatible units', () => {
    const freeRate = {
      category: 'embeddings' as const,
      metric: 'Free tier test',
      unit: 'per_1m_input_tokens' as const,
      amountUsd: 0,
      currency: 'USD',
      providerHost: 'Test',
      providerType: 'Official API' as const,
      status: 'verified' as const,
      conditions: [],
    };
    const freeCheck = validateRateCompatibility(freeRate, 'embeddings');
    assert.equal(freeCheck.ok, true);
    assert.equal(freeCheck.status, 'free');

    const missingRate = { ...freeRate, amountUsd: null };
    const missingCheck = validateRateCompatibility(missingRate, 'embeddings');
    assert.equal(missingCheck.ok, false);
    assert.equal(missingCheck.status, 'missing');

    const wrongUnitRate = { ...freeRate, unit: 'per_image' as const };
    const wrongUnitCheck = validateRateCompatibility(wrongUnitRate, 'embeddings');
    assert.equal(wrongUnitCheck.ok, false);
    assert.equal(wrongUnitCheck.status, 'unsupported');

    const line = computeRateLineItem({
      id: 'test-free',
      label: 'Free test',
      expectedCategory: 'embeddings',
      rate: freeRate,
      quantity: 5_000_000,
    });
    assert.equal(line.rateStatus, 'free');
    assert.equal(line.costUsd, 0);

    const missingLine = computeRateLineItem({
      id: 'test-missing',
      label: 'Missing test',
      expectedCategory: 'embeddings',
      rate: missingRate,
      quantity: 5_000_000,
    });
    assert.equal(missingLine.rateStatus, 'missing');
    assert.equal(missingLine.costUsd, null);
  });

  it('rejects negative/non-finite quantity, invalid rateMultiplier, and numeric overflow in computeRateLineItem', () => {
    const validRate = {
      category: 'embeddings' as const,
      metric: 'Embeddings',
      unit: 'per_1m_tokens' as const,
      amountUsd: 0.1,
      currency: 'USD',
      providerHost: 'Test',
      providerType: 'Official API' as const,
      status: 'verified' as const,
      conditions: [],
    };
    const negQty = computeRateLineItem({
      id: 'neg-qty',
      label: 'Negative qty',
      expectedCategory: 'embeddings',
      rate: validRate,
      quantity: -100,
    });
    assert.equal(negQty.rateStatus, 'unavailable');
    assert.equal(negQty.costUsd, null);

    const badMult = computeRateLineItem({
      id: 'bad-mult',
      label: 'Bad multiplier',
      expectedCategory: 'embeddings',
      rate: validRate,
      quantity: 1_000_000,
      rateMultiplier: -0.5,
    });
    assert.equal(badMult.rateStatus, 'unavailable');
    assert.equal(badMult.costUsd, null);

    const overflow = computeRateLineItem({
      id: 'overflow',
      label: 'Overflow rate',
      expectedCategory: 'embeddings',
      rate: { ...validRate, amountUsd: Number.MAX_VALUE },
      quantity: 1_000_000_000,
    });
    assert.equal(overflow.rateStatus, 'unavailable');
    assert.equal(overflow.costUsd, null);
  });

  it('preserves sub-cent presentation formatting without losing precision', () => {
    assert.equal(formatMultimodalUsd(0), '$0.00');
    assert.equal(formatMultimodalUsd(0.0035), '$0.0035');
    assert.equal(formatMultimodalUsd(0.00005), '$0.00005');
    assert.equal(formatMultimodalUsd(null), 'Unknown');
  });
});

describe('Embeddings Cost Calculator', () => {
  it('loads all 8 verified embedding models from the canonical catalog', () => {
    assert.equal(embeddingModels.length, 8);
    const slugs = embeddingModels.map((m) => m.slug).sort();
    assert.deepEqual(slugs, [
      'codestral-embed',
      'gemini-embedding-001',
      'gemini-embedding-2',
      'mistral-embed',
      'text-embedding-3-large',
      'text-embedding-3-small',
      'voyage-3-5',
      'voyage-3-5-lite',
    ]);
  });

  it('matches hand-calculated OpenAI text-embedding-3-small standard and Batch API costs with full precision', () => {
    const model = embeddingModels.find((m) => m.slug === 'text-embedding-3-small')!;
    // 100,000 docs * 500 tok = 50,000,000 tokens (50M)
    // Standard rate = $0.02/1M -> Initial = $1.00
    // Reindex 0.5x/mo = 25M tokens -> Reindex = $0.50
    // Queries 10,000/day * 64 tok * 30 days = 19,200,000 tokens (19.2M) -> Queries = 19.2 * 0.02 = $0.384
    // Monthly recurring = $0.50 + $0.384 = $0.884
    // First month total = $1.00 + $0.884 = $1.884
    const std = calculateEmbeddingsCost(model, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      tokensPerDocument: 500,
      documentCount: 100_000,
      reindexesPerMonth: 0.5,
      queriesPerDay: 10_000,
      tokensPerQuery: 64,
      useBatchForIndexing: false,
    });
    assert.equal(std.status, 'ok');
    assert.equal(std.metrics.initialIndexingTokens, 50_000_000);
    assert.equal(std.metrics.monthlyReindexTokens, 25_000_000);
    assert.equal(std.metrics.monthlyQueryTokens, 19_200_000);
    assert.ok(Math.abs(std.metrics.initialIndexingCostUsd! - 1.0) < 1e-12);
    assert.ok(Math.abs(std.metrics.monthlyReindexCostUsd! - 0.5) < 1e-12);
    assert.ok(Math.abs(std.metrics.monthlyQueryCostUsd! - 0.384) < 1e-12);
    assert.ok(Math.abs(std.metrics.monthlyRecurringCostUsd! - 0.884) < 1e-12);
    assert.ok(Math.abs(std.metrics.dailyRecurringCostUsd! - 0.884 / DAYS_PER_MONTH) < 1e-12);
    assert.ok(Math.abs(std.metrics.firstMonthTotalCostUsd! - 1.884) < 1e-12);

    // With Batch API enabled: indexing & re-indexing use $0.01/1M; real-time queries stay at $0.02/1M
    const batch = calculateEmbeddingsCost(model, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      tokensPerDocument: 500,
      documentCount: 100_000,
      reindexesPerMonth: 0.5,
      queriesPerDay: 10_000,
      tokensPerQuery: 64,
      useBatchForIndexing: true,
    });
    assert.equal(batch.metrics.batchApplied, true);
    assert.ok(Math.abs(batch.metrics.initialIndexingCostUsd! - 0.5) < 1e-12);
    assert.ok(Math.abs(batch.metrics.monthlyReindexCostUsd! - 0.25) < 1e-12);
    assert.ok(Math.abs(batch.metrics.monthlyQueryCostUsd! - 0.384) < 1e-12);
    assert.ok(Math.abs(batch.metrics.batchSavingsOnInitialUsd! - 0.5) < 1e-12);
  });

  it('supports multimodal embedding tiers on gemini-embedding-2 and Regional EU +10% surcharge on mistral-embed', () => {
    const gemini2 = embeddingModels.find((m) => m.slug === 'gemini-embedding-2')!;
    const { standardOptions } = getEmbeddingRateOptions(gemini2);
    assert.equal(standardOptions.length, 4);
    const audioOpt = standardOptions.find((o) => /audio/i.test(o.label))!;
    const resAudio = calculateEmbeddingsCost(gemini2, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      documentCount: 1_000,
      tokensPerDocument: 1_000, // 1M tokens -> $6.50
      reindexesPerMonth: 0,
      queriesPerDay: 0,
      tokensPerQuery: 0,
      rateOptionId: audioOpt.id,
    });
    assert.equal(resAudio.status, 'ok');
    assert.ok(Math.abs(resAudio.metrics.initialIndexingCostUsd! - 6.5) < 1e-12);

    const mistral = embeddingModels.find((m) => m.slug === 'mistral-embed')!;
    const resEu = calculateEmbeddingsCost(mistral, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      documentCount: 10_000,
      tokensPerDocument: 1_000, // 10M tokens at $0.10 * 1.10 = $1.10
      reindexesPerMonth: 0,
      queriesPerDay: 0,
      tokensPerQuery: 0,
      applyRegionalEuSurcharge: true,
    });
    assert.equal(resEu.metrics.regionalEuApplied, true);
    assert.ok(Math.abs(resEu.metrics.initialIndexingCostUsd! - 1.1) < 1e-12);
  });

  it('handles zero usage, context-window warnings, invalid inputs, and ineligible non-embedding models', () => {
    const gemini1 = embeddingModels.find((m) => m.slug === 'gemini-embedding-001')!;
    const zeroRes = calculateEmbeddingsCost(gemini1, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      documentCount: 0,
      tokensPerDocument: 0,
      reindexesPerMonth: 0,
      queriesPerDay: 0,
      tokensPerQuery: 0,
    });
    assert.equal(zeroRes.status, 'ok');
    assert.equal(zeroRes.oneTimeCostUsd, 0);
    assert.equal(zeroRes.monthlyCostUsd, 0);

    const overCtx = calculateEmbeddingsCost(gemini1, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      tokensPerDocument: 4096, // exceeds 2,048 context limit
    });
    assert.equal(overCtx.metrics.maxContextTokens, 2048);
    assert.equal(overCtx.metrics.documentExceedsContext, true);
    assert.ok(overCtx.warnings.some((w) => w.includes('2,048')));

    const invalid = calculateEmbeddingsCost(gemini1, {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      documentCount: -10,
      queriesPerDay: Number.NaN,
    });
    assert.equal(invalid.status, 'invalid_input');
    assert.ok(invalid.errors.length >= 2);
    assert.equal(invalid.monthlyCostUsd, null);

    // Non-embedding model must be rejected as unavailable
    const textModelRaw = catalogModels.find((m) => m.modality === 'text');
    assert.ok(textModelRaw);
    const ineligible = toMultimodalModel(textModelRaw, 'embeddings');
    assert.equal(isEligibleEmbeddingModel(ineligible), false);
    const unavail = calculateEmbeddingsCost(ineligible, DEFAULT_EMBEDDINGS_INPUTS);
    assert.equal(unavail.status, 'unavailable');
    assert.equal(unavail.monthlyCostUsd, null);
  });

  it('produces sorted cross-model comparison across all 8 verified embedding models', () => {
    const rows = compareEmbeddingModels(embeddingModels, DEFAULT_EMBEDDINGS_INPUTS);
    assert.equal(rows.length, 8);
    for (let i = 1; i < rows.length; i++) {
      assert.ok(
        (rows[i - 1].firstMonthTotalCostUsd ?? Infinity) <=
          (rows[i].firstMonthTotalCostUsd ?? Infinity)
      );
    }
  });
});
