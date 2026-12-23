import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import type { MultimodalToolModelData } from '../multimodalPricingEngine.ts';
import {
  DEFAULT_IMAGE_COST_INPUTS,
  calculateImageCost,
  compareImageModels,
  inspectImageModelRates,
  isEligibleImageModel,
} from '../imageCostCalculator.ts';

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

function toImageModel(m: RawCatalogRecord): MultimodalToolModelData {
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
    category: 'image',
    readiness: sched.readiness.image,
    rates: sched.rates.filter((r) => r.category === 'image'),
    scheduleConditions: sched.conditions,
    modalities: cap.modalities,
    capabilities: cap.capabilities,
  };
}

const imageModels = catalogModels.map(toImageModel).filter(isEligibleImageModel);

describe('Image Generation Cost Calculator', () => {
  it('loads all 10 verified ready image models and excludes legacy missing_rates image models', () => {
    assert.equal(imageModels.length, 10);
    assert.ok(!imageModels.some((m) => m.slug === 'gpt-5-image'));
    assert.ok(!imageModels.some((m) => m.slug === 'gpt-5-image-mini'));
  });

  it('matches hand-calculated per-megapixel ceil rounding on FLUX.2 Pro (text-to-image and editing)', () => {
    const flux2 = imageModels.find((m) => m.slug === 'flux-2-pro')!;
    const caps = inspectImageModelRates(flux2);
    assert.equal(caps.outputOptions.length, 2);
    const t2iOpt = caps.outputOptions.find((o) => /text-to-image/i.test(o.label))!;
    const editOpt = caps.outputOptions.find((o) => /editing/i.test(o.label))!;
    assert.equal(t2iOpt.ceilMegapixels, true);

    // 1.3 MP rounds up to 2 MP per BFL documented rule -> 2 * $0.03 = $0.06/image
    // 100 req/day * 2 images/req * 30 days = 6,000 images -> $360/mo
    const res = calculateImageCost(flux2, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 100,
      imagesPerRequest: 2,
      megapixelsPerImage: 1.3,
      rateOptionId: t2iOpt.id,
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.metrics.billedMegapixelsPerImage, 2);
    assert.equal(res.metrics.megapixelRoundingApplied, true);
    assert.ok(Math.abs(res.metrics.costPerImageUsd! - 0.06) < 1e-12);
    assert.ok(Math.abs(res.monthlyCostUsd! - 360) < 1e-12);

    // Editing tier: $0.045/MP at 2.1 MP -> 3 MP -> $0.135/img; 10 req/day * 1 img * 30 = 300 imgs -> $40.50
    const editRes = calculateImageCost(flux2, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 10,
      imagesPerRequest: 1,
      megapixelsPerImage: 2.1,
      rateOptionId: editOpt.id,
    });
    assert.equal(editRes.metrics.billedMegapixelsPerImage, 3);
    assert.ok(Math.abs(editRes.monthlyCostUsd! - 40.5) < 1e-12);
  });

  it('uses explicit token billing with image/text input caching on GPT Image 2.6 Sunburst without inventing resolution tokens', () => {
    const gptImg = imageModels.find((m) => m.slug === 'gpt-image-2-6-sunburst')!;
    const caps = inspectImageModelRates(gptImg);
    assert.equal(caps.outputOptions.length, 1);
    assert.equal(caps.outputOptions[0].billingMethod, 'per_1m_image_output_tokens');
    assert.equal(caps.supportsImageInputTokens, true);
    assert.equal(caps.supportsTextInputTokens, true);
    assert.equal(caps.supportsCaching, true);
    assert.equal(caps.supportsBatch, false);

    // 100 req/day * 30 days = 3,000 requests, 1 image/req = 3,000 images
    // Image output: 3,000 * 1,000 tok = 3M tokens @ $30/1M = $90
    // Image input: 3,000 * 500 tok = 1.5M tokens; 50% cached @ $2/1M ($1.50) + 50% uncached @ $8/1M ($6.00) = $7.50
    // Text input: 3,000 * 200 tok = 0.6M tokens; 50% cached @ $1.25/1M ($0.375) + 50% uncached @ $5/1M ($1.50) = $1.875
    // Total monthly = $90 + $7.50 + $1.875 = $99.375
    const res = calculateImageCost(gptImg, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 100,
      imagesPerRequest: 1,
      imageOutputTokensPerImage: 1000,
      imageInputTokensPerRequest: 500,
      textInputTokensPerRequest: 200,
      cachedInputPercent: 50,
      rateOptionId: caps.outputOptions[0].id,
    });
    assert.equal(res.status, 'ok');
    assert.ok(Math.abs(res.monthlyCostUsd! - 99.375) < 1e-12);
  });

  it('distinguishes reference input image pricing from output tiers on Gemini 3 Pro Image and supports Batch on Gemini 2.5 Flash Image', () => {
    const proImg = imageModels.find((m) => m.slug === 'gemini-3-pro-image')!;
    const proCaps = inspectImageModelRates(proImg);
    assert.equal(proCaps.supportsReferenceImageInput, true);
    assert.ok(proCaps.outputOptions.every((o) => !/image input/i.test(o.label)));

    const tier4k = proCaps.outputOptions.find((o) => /4k/i.test(o.label))!;
    // 10 req/day * 30 = 300 reqs: 300 * $0.24 = $72 output + 300 * 2 ref imgs * $0.0011 = $0.66 -> $72.66
    const proRes = calculateImageCost(proImg, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 10,
      imagesPerRequest: 1,
      referenceImagesPerRequest: 2,
      rateOptionId: tier4k.id,
    });
    assert.ok(Math.abs(proRes.monthlyCostUsd! - 72.66) < 1e-12);

    const flash25 = imageModels.find((m) => m.slug === 'gemini-2-5-flash-image')!;
    const fCaps = inspectImageModelRates(flash25);
    const std1k = fCaps.outputOptions.find((o) => /standard/i.test(o.label) && o.billingMethod === 'per_image')!;
    const batchRes = calculateImageCost(flash25, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 100,
      imagesPerRequest: 1,
      rateOptionId: std1k.id,
      useBatch: true,
    });
    // 3,000 images * $0.0195 = $58.50 (50% savings vs $117.00)
    assert.equal(batchRes.metrics.batchApplied, true);
    assert.ok(Math.abs(batchRes.monthlyCostUsd! - 58.5) < 1e-12);
    assert.ok(Math.abs(batchRes.metrics.batchSavingsMonthlyUsd! - 58.5) < 1e-12);
  });

  it('handles zero usage, invalid inputs, and full 10-model catalog sweep', () => {
    const flux1 = imageModels.find((m) => m.slug === 'flux-1-1-pro')!;
    const zeroRes = calculateImageCost(flux1, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 0,
      imagesPerRequest: 1,
    });
    assert.equal(zeroRes.status, 'ok');
    assert.equal(zeroRes.monthlyCostUsd, 0);

    const badRes = calculateImageCost(flux1, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: -5,
      cachedInputPercent: 150,
    });
    assert.equal(badRes.status, 'invalid_input');
    assert.ok(badRes.errors.length >= 2);

    const rows = compareImageModels(imageModels, DEFAULT_IMAGE_COST_INPUTS);
    assert.equal(rows.length, 10);
    assert.ok(rows.every((r) => r.status === 'ok' && r.monthlyCostUsd !== null));
  });

  it('does not claim batchApplied on a tier without batch pricing and flags auxiliary overflow as incomplete', () => {
    const base = imageModels.find((m) => m.slug === 'flux-1-1-pro')!;
    const partialBatchFixture: MultimodalToolModelData = {
      ...base,
      slug: 'fixture-partial-batch-img',
      batchDiscount: null,
      rates: [
        {
          category: 'image',
          metric: '1K standard output',
          unit: 'per_image',
          amountUsd: 0.04,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          pricingTier: 'Standard',
          conditions: [],
        },
        {
          category: 'image',
          metric: '1K batch output',
          unit: 'per_image',
          amountUsd: 0.02,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          pricingTier: 'Batch',
          conditions: [{ kind: 'batch_window', label: 'Batch API' }],
        },
        {
          category: 'image',
          metric: '4K HD output',
          unit: 'per_image',
          amountUsd: 0.12,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          pricingTier: 'HD 4K',
          conditions: [],
        },
      ],
    };
    const caps = inspectImageModelRates(partialBatchFixture);
    const tier4k = caps.outputOptions.find((o) => /4k/i.test(o.label))!;
    const res4k = calculateImageCost(partialBatchFixture, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 10,
      imagesPerRequest: 1,
      rateOptionId: tier4k.id,
      useBatch: true,
    });
    assert.equal(res4k.metrics.batchApplied, false);
    assert.ok(Math.abs(res4k.monthlyCostUsd! - 36) < 1e-12);

    const overflowAuxFixture: MultimodalToolModelData = {
      ...base,
      slug: 'fixture-overflow-aux-img',
      rates: [
        {
          category: 'image',
          metric: 'Output image',
          unit: 'per_image',
          amountUsd: 0.05,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          conditions: [],
        },
        {
          category: 'image',
          metric: 'Reference image input',
          unit: 'per_image',
          amountUsd: Number.MAX_VALUE,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          conditions: [],
        },
      ],
    };
    const overflowRes = calculateImageCost(overflowAuxFixture, {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 10,
      imagesPerRequest: 1,
      referenceImagesPerRequest: 2,
    });
    assert.equal(overflowRes.status, 'incomplete');
    assert.equal(overflowRes.monthlyCostUsd, null);
    assert.equal(overflowRes.hasUnknownComponents, true);
  });
});
