import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import type { MultimodalToolModelData } from '../multimodalPricingEngine.ts';
import {
  DEFAULT_VIDEO_COST_INPUTS,
  calculateVideoCost,
  compareVideoModels,
  inspectVideoModelRates,
  isEligibleVideoModel,
} from '../videoCostCalculator.ts';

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

function toVideoModel(m: RawCatalogRecord): MultimodalToolModelData {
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
    category: 'video',
    readiness: sched.readiness.video,
    rates: sched.rates.filter((r) => r.category === 'video'),
    scheduleConditions: sched.conditions,
    modalities: cap.modalities,
    capabilities: cap.capabilities,
  };
}

const videoModels = catalogModels.map(toVideoModel).filter(isEligibleVideoModel);

describe('Video Generation Cost Calculator', () => {
  it('loads all 5 verified ready video models from the canonical catalog', () => {
    assert.equal(videoModels.length, 5);
    assert.deepEqual(videoModels.map((m) => m.slug).sort(), [
      'flux-3-video',
      'gemini-omni-1-2-flash',
      'genie-4',
      'runway-gen-4-5',
      'runway-gen-4-turbo',
    ]);
  });

  it('enforces documented 2-second minimum charge on Runway Gen-4.5 while keeping 0s strictly free', () => {
    const gen45 = videoModels.find((m) => m.slug === 'runway-gen-4-5')!;
    // 1 second requested -> billed as 2 seconds @ $0.12/sec = $0.24/video
    // 10 videos/day * 30 days = 300 videos -> $72/mo
    const minRes = calculateVideoCost(gen45, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 10,
      durationSeconds: 1,
    });
    assert.equal(minRes.status, 'ok');
    assert.equal(minRes.metrics.minDurationApplied, true);
    assert.equal(minRes.metrics.billedDurationSecondsPerVideo, 2);
    assert.ok(Math.abs(minRes.metrics.costPerVideoUsd! - 0.24) < 1e-12);
    assert.ok(Math.abs(minRes.monthlyCostUsd! - 72) < 1e-12);

    // 0 duration -> $0 (never charges minimum on zero usage)
    const zeroDur = calculateVideoCost(gen45, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 10,
      durationSeconds: 0,
    });
    assert.equal(zeroDur.monthlyCostUsd, 0);
    assert.equal(zeroDur.metrics.minDurationApplied, false);

    // 5 seconds -> billed as 5 seconds -> 5 * $0.12 = $0.60/video
    const normRes = calculateVideoCost(gen45, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 10,
      durationSeconds: 5,
    });
    assert.equal(normRes.metrics.minDurationApplied, false);
    assert.ok(Math.abs(normRes.metrics.costPerVideoUsd! - 0.6) < 1e-12);
  });

  it('matches hand-calculated tiers on FLUX.3 Video, Genie 4 prompt tokens, and Gemini Omni 1.2 Flash Batch', () => {
    const flux3 = videoModels.find((m) => m.slug === 'flux-3-video')!;
    const fluxCaps = inspectVideoModelRates(flux3);
    assert.equal(fluxCaps.options.length, 6);
    assert.equal(fluxCaps.audioPolicy, 'included');
    const v2vFhd = fluxCaps.options.find((o) => /v2v.*full hd/i.test(o.label))!;
    // $0.54/s * 4.5s = $2.43/video; 5 videos/day * 30 = 150 videos -> $364.50/mo
    const fluxRes = calculateVideoCost(flux3, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 5,
      durationSeconds: 4.5,
      rateOptionId: v2vFhd.id,
    });
    assert.ok(Math.abs(fluxRes.metrics.costPerVideoUsd! - 2.43) < 1e-12);
    assert.ok(Math.abs(fluxRes.monthlyCostUsd! - 364.5) < 1e-12);

    // Genie 4: $0.10/sec + $1.50/1M prompt input tokens
    const genie = videoModels.find((m) => m.slug === 'genie-4')!;
    // 10 videos/day * 30 = 300 videos * 10s * $0.10 = $300 + 300 * 10,000 tok = 3M tok * $1.50 = $4.50 -> $304.50
    const genieRes = calculateVideoCost(genie, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 10,
      durationSeconds: 10,
      promptInputTokensPerVideo: 10_000,
    });
    assert.ok(Math.abs(genieRes.monthlyCostUsd! - 304.5) < 1e-12);

    // Gemini Omni 1.2 Flash 4K ($0.209/s) with 50% Batch discount -> $0.1045/s
    const omni = videoModels.find((m) => m.slug === 'gemini-omni-1-2-flash')!;
    const omniCaps = inspectVideoModelRates(omni);
    const tier4k = omniCaps.options.find((o) => /4k/i.test(o.label))!;
    const batchRes = calculateVideoCost(omni, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 10,
      durationSeconds: 10,
      rateOptionId: tier4k.id,
      useBatch: true,
    });
    // 300 videos * 10s = 3,000s * $0.209 * 0.5 = $313.50
    assert.equal(batchRes.metrics.batchApplied, true);
    assert.ok(Math.abs(batchRes.monthlyCostUsd! - 313.5) < 1e-12);
  });

  it('supports per_video flat billing, silent vs audio tiers, and billing increments via synthetic verified fixtures', () => {
    const base = videoModels[0];
    const fixture: MultimodalToolModelData = {
      ...base,
      slug: 'fixture-video-tiers',
      name: 'Fixture Video Tiers',
      batchDiscount: null,
      rates: [
        {
          category: 'video',
          metric: '720p Silent clip',
          unit: 'per_second',
          amountUsd: 0.08,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          pricingTier: 'Silent',
          conditions: [
            { kind: 'duration', label: 'Silent video (without audio); billed in 5-second increments; maximum 60 seconds' },
          ],
        },
        {
          category: 'video',
          metric: 'Flat 10s promo video',
          unit: 'per_video',
          amountUsd: 0.75,
          currency: 'USD',
          providerHost: 'Fixture API',
          providerType: 'Official API',
          status: 'verified',
          pricingTier: 'With audio',
          conditions: [{ kind: 'provider_note', label: 'With audio flat per-video rate' }],
        },
      ],
    };

    const caps = inspectVideoModelRates(fixture);
    assert.equal(caps.audioPolicy, 'selectable');

    // 7s rounds up to 10s (5-second increments): 10 * $0.08 = $0.80/video * 30 = $24/mo
    const incRes = calculateVideoCost(fixture, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 1,
      durationSeconds: 7,
      rateOptionId: caps.options[0].id,
    });
    assert.equal(incRes.metrics.incrementRoundingApplied, true);
    assert.equal(incRes.metrics.billedDurationSecondsPerVideo, 10);
    assert.ok(Math.abs(incRes.monthlyCostUsd! - 24) < 1e-12);

    // 90s exceeds documented max 60s -> must reject as invalid_input rather than produce a misleading quote
    const overMax = calculateVideoCost(fixture, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 1,
      durationSeconds: 90,
      rateOptionId: caps.options[0].id,
    });
    assert.equal(overMax.status, 'invalid_input');
    assert.equal(overMax.metrics.exceedsMaxDuration, true);
    assert.equal(overMax.metrics.documentedMaxDurationSeconds, 60);
    assert.equal(overMax.monthlyCostUsd, null);
    assert.equal(overMax.dailyCostUsd, null);
    assert.equal(overMax.metrics.costPerVideoUsd, null);
    assert.equal(overMax.hasUnknownComponents, true);
    assert.equal(overMax.errors.length, 1);

    // Flat per_video rate: 2 videos/day * 30 * $0.75 = $45/mo
    const flatRes = calculateVideoCost(fixture, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 2,
      durationSeconds: 10,
      rateOptionId: caps.options[1].id,
    });
    assert.ok(Math.abs(flatRes.monthlyCostUsd! - 45) < 1e-12);
  });

  it('rejects invalid inputs and runs full 5-model catalog comparison sweep', () => {
    const turbo = videoModels.find((m) => m.slug === 'runway-gen-4-turbo')!;
    const invalid = calculateVideoCost(turbo, {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: -1,
      durationSeconds: Number.POSITIVE_INFINITY,
    });
    assert.equal(invalid.status, 'invalid_input');
    assert.ok(invalid.errors.length >= 2);

    const rows = compareVideoModels(videoModels, DEFAULT_VIDEO_COST_INPUTS);
    assert.equal(rows.length, 5);
    assert.ok(rows.every((r) => r.status === 'ok' && r.monthlyCostUsd !== null));
  });
});
