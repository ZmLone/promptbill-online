import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import {
  AUDIO_VOICE_PARAM_SCHEMA,
  CALCULATOR_ROUTES,
  EMBEDDINGS_PARAM_SCHEMA,
  FINE_TUNING_PARAM_SCHEMA,
  IMAGE_COST_PARAM_SCHEMA,
  MULTIMODAL_CALCULATOR_ROUTES,
  TEXT_CALCULATOR_ROUTES,
  VIDEO_COST_PARAM_SCHEMA,
  buildCalculatorExportCsv,
  buildCalculatorExportJson,
  buildCalculatorShareUrl,
  parseCalculatorParams,
} from '../calculatorShare.ts';
import {
  DEFAULT_EMBEDDINGS_INPUTS,
  calculateEmbeddingsCost,
  isEligibleEmbeddingModel,
} from '../embeddingsCalculator.ts';
import {
  DEFAULT_IMAGE_COST_INPUTS,
  calculateImageCost,
  isEligibleImageModel,
} from '../imageCostCalculator.ts';
import {
  DEFAULT_VIDEO_COST_INPUTS,
  calculateVideoCost,
  isEligibleVideoModel,
} from '../videoCostCalculator.ts';
import {
  DEFAULT_AUDIO_VOICE_INPUTS,
  calculateAudioVoiceCost,
  inspectAudioVoiceModel,
  isEligibleAudioVoiceModel,
} from '../audioVoiceCalculator.ts';
import {
  DEFAULT_FINE_TUNING_INPUTS,
  calculateFineTuningCost,
  isEligibleFineTuningModel,
} from '../fineTuningCalculator.ts';
import type { MultimodalToolModelData } from '../multimodalPricingEngine.ts';
import type { StructuredPricingCategory } from '../structuredPricing.ts';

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

function projectModel(m: RawCatalogRecord, category: StructuredPricingCategory): MultimodalToolModelData {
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

describe('Multimodal share schemas, versioned URLs, and export round-trip', () => {
  it('registers all 5 new calculators cleanly while preserving all 8 text calculators', () => {
    assert.equal(TEXT_CALCULATOR_ROUTES.length, 8);
    assert.equal(MULTIMODAL_CALCULATOR_ROUTES.length, 5);
    assert.equal(CALCULATOR_ROUTES.length, 13);
    assert.deepEqual(
      MULTIMODAL_CALCULATOR_ROUTES.map((r) => r.path).sort(),
      [
        '/tools/audio-voice-calculator',
        '/tools/embeddings-calculator',
        '/tools/fine-tuning-calculator',
        '/tools/image-cost-calculator',
        '/tools/video-cost-calculator',
      ]
    );
  });

  it('round-trips versioned (v=1) share URLs for all 5 calculators with exact numerical parity and strips invalid/private fields', () => {
    // 1. Embeddings
    const embInputs = {
      ...DEFAULT_EMBEDDINGS_INPUTS,
      documentCount: 42_500,
      tokensPerDocument: 750,
      reindexesPerMonth: 0.25,
      queriesPerDay: 12_345,
      tokensPerQuery: 88,
      useBatchForIndexing: true,
      rateOptionId: 'paid-tier-text-0',
      applyRegionalEuSurcharge: true,
    };
    const embUrl = buildCalculatorShareUrl(
      'https://promptbill.online',
      '/tools/embeddings-calculator',
      'text-embedding-3-small',
      { ...embInputs, workloadName: 'SECRET_PRIVATE_APP', apiKey: 'sk-12345' } as typeof embInputs,
      EMBEDDINGS_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
    assert.ok(embUrl.includes('v=1'));
    assert.ok(!embUrl.includes('SECRET_PRIVATE_APP'));
    assert.ok(!embUrl.includes('sk-12345'));
    const embParsed = parseCalculatorParams(
      new URL(embUrl).search,
      EMBEDDINGS_PARAM_SCHEMA,
      DEFAULT_EMBEDDINGS_INPUTS
    );
    assert.equal(embParsed.schemaVersion, 1);
    assert.equal(embParsed.modelSlug, 'text-embedding-3-small');
    assert.deepEqual(embParsed.inputs, embInputs);

    // 2. Image Generation
    const imgInputs = {
      ...DEFAULT_IMAGE_COST_INPUTS,
      requestsPerDay: 333,
      imagesPerRequest: 2.5,
      megapixelsPerImage: 1.75,
      imageOutputTokensPerImage: 1680,
      textInputTokensPerRequest: 120,
      referenceImagesPerRequest: 2,
      imageInputTokensPerRequest: 560,
      cachedInputPercent: 40,
      useBatch: true,
      rateOptionId: 'standard-2k-1',
    };
    const imgUrl = buildCalculatorShareUrl(
      'https://promptbill.online',
      '/tools/image-cost-calculator',
      'gemini-3-pro-image',
      imgInputs,
      IMAGE_COST_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
    const imgParsed = parseCalculatorParams(
      new URL(imgUrl).search,
      IMAGE_COST_PARAM_SCHEMA,
      DEFAULT_IMAGE_COST_INPUTS
    );
    assert.equal(imgParsed.schemaVersion, 1);
    assert.deepEqual(imgParsed.inputs, imgInputs);

    // 3. Video Generation
    const vidInputs = {
      ...DEFAULT_VIDEO_COST_INPUTS,
      videosPerDay: 15,
      durationSeconds: 7.5,
      promptInputTokensPerVideo: 250,
      useBatch: true,
      rateOptionId: 'v2v-hd-4',
    };
    const vidUrl = buildCalculatorShareUrl(
      'https://promptbill.online',
      '/tools/video-cost-calculator',
      'flux-3-video',
      vidInputs,
      VIDEO_COST_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
    const vidParsed = parseCalculatorParams(
      new URL(vidUrl).search,
      VIDEO_COST_PARAM_SCHEMA,
      DEFAULT_VIDEO_COST_INPUTS
    );
    assert.deepEqual(vidParsed.inputs, vidInputs);

    // 4. Audio & Voice
    const audInputs = {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts' as const,
      requestsPerDay: 450,
      charactersPerRequest: 2400,
      audioOutputSecondsPerRequest: 45.5,
      inputBasis: 'tokens' as const,
      applyRegionalEuSurcharge: true,
      rateOptionId: 'standard-2027-1',
    };
    const audUrl = buildCalculatorShareUrl(
      'https://promptbill.online',
      '/tools/audio-voice-calculator',
      'gemini-3-8-flash-tts',
      audInputs,
      AUDIO_VOICE_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
    const audParsed = parseCalculatorParams(
      new URL(audUrl).search,
      AUDIO_VOICE_PARAM_SCHEMA,
      DEFAULT_AUDIO_VOICE_INPUTS
    );
    assert.deepEqual(audParsed.inputs, audInputs);

    // 5. Fine-Tuning
    const ftInputs = {
      ...DEFAULT_FINE_TUNING_INPUTS,
      trainingDatasetTokens: 3_500_000,
      trainingEpochs: 2.5,
      hostingHoursPerDay: 12.5,
      inferenceRequestsPerDay: 4_000,
      avgInputTokensPerRequest: 750,
      avgOutputTokensPerRequest: 300,
      cacheHitPercent: 35,
      projectHorizonMonths: 6,
    };
    const ftUrl = buildCalculatorShareUrl(
      'https://promptbill.online',
      '/tools/fine-tuning-calculator',
      'glm-5-3-flash',
      ftInputs,
      FINE_TUNING_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
    const ftParsed = parseCalculatorParams(
      new URL(ftUrl).search,
      FINE_TUNING_PARAM_SCHEMA,
      DEFAULT_FINE_TUNING_INPUTS
    );
    assert.deepEqual(ftParsed.inputs, ftInputs);

    // Export JSON & CSV determinism check with formula payload neutralization
    const payload = {
      toolId: 'fine-tuning' as const,
      toolTitle: 'Fine-Tuning Cost Calculator',
      exportedAt: '2026-12-23T00:00:00.000Z',
      shareUrl: ftUrl,
      model: { name: '=HYPERLINK("bad")', slug: 'glm-5-3-flash', provider: 'Z.ai' },
      assumptions: [{ label: 'Dataset', value: 3_500_000, unit: 'tokens' }],
      results: [{ label: 'One-time training', value: 77.7875, unit: 'USD' }],
      sourceNote: 'Verified rates only.',
    };
    const json = JSON.parse(buildCalculatorExportJson(payload));
    assert.equal(json.schemaVersion, 1);
    assert.equal(json.toolId, 'fine-tuning');
    const csv = buildCalculatorExportCsv(payload);
    assert.ok(csv.includes(`"'=HYPERLINK(""bad"")"`));
  });

  it('rejects malicious id params and invalid schema versions gracefully', () => {
    const parsed = parseCalculatorParams(
      '?v=abc&model=text-embedding-3-small&tier=../../etc/passwd&docs=1000',
      EMBEDDINGS_PARAM_SCHEMA,
      DEFAULT_EMBEDDINGS_INPUTS
    );
    assert.equal(parsed.schemaVersion, null);
    assert.equal(parsed.inputs.documentCount, 1000);
    assert.equal(parsed.inputs.rateOptionId, '');
    assert.ok(parsed.ignoredInvalidParams.includes('v'));
    assert.ok(parsed.ignoredInvalidParams.includes('tier'));
  });
});

describe('Catalog-wide multimodal compatibility & non-text isolation sweep (323 models)', () => {
  it('ensures every eligible model across all 5 categories computes cleanly with zero NaN/Infinity', () => {
    const counts = { embeddings: 0, image: 0, video: 0, audio_voice: 0, fine_tuning: 0 };

    for (const raw of catalogModels) {
      const emb = projectModel(raw, 'embeddings');
      if (isEligibleEmbeddingModel(emb)) {
        counts.embeddings++;
        const r = calculateEmbeddingsCost(emb, DEFAULT_EMBEDDINGS_INPUTS);
        assert.equal(r.status, 'ok', `Embeddings failed for ${raw.slug}`);
        assert.ok(Number.isFinite(r.monthlyCostUsd!));
      }

      const img = projectModel(raw, 'image');
      if (isEligibleImageModel(img)) {
        counts.image++;
        const r = calculateImageCost(img, DEFAULT_IMAGE_COST_INPUTS);
        assert.equal(r.status, 'ok', `Image failed for ${raw.slug}`);
        assert.ok(Number.isFinite(r.monthlyCostUsd!));
      }

      const vid = projectModel(raw, 'video');
      if (isEligibleVideoModel(vid)) {
        counts.video++;
        const r = calculateVideoCost(vid, DEFAULT_VIDEO_COST_INPUTS);
        assert.equal(r.status, 'ok', `Video failed for ${raw.slug}`);
        assert.ok(Number.isFinite(r.monthlyCostUsd!));
      }

      const aud = projectModel(raw, 'audio_voice');
      if (isEligibleAudioVoiceModel(aud)) {
        counts.audio_voice++;
        const info = inspectAudioVoiceModel(aud);
        const r = calculateAudioVoiceCost(aud, {
          ...DEFAULT_AUDIO_VOICE_INPUTS,
          mode: info.primaryMode!,
        });
        assert.equal(r.status, 'ok', `Audio failed for ${raw.slug}`);
        assert.ok(Number.isFinite(r.monthlyCostUsd!));
      }

      const ft = projectModel(raw, 'fine_tuning');
      if (isEligibleFineTuningModel(ft)) {
        counts.fine_tuning++;
        const r = calculateFineTuningCost(ft, DEFAULT_FINE_TUNING_INPUTS);
        assert.equal(r.status, 'ok', `Fine-tuning failed for ${raw.slug}`);
        assert.ok(Number.isFinite(r.metrics.totalEstimatedProjectCostUsd!));
      }
    }

    assert.deepEqual(counts, {
      embeddings: 8,
      image: 10,
      video: 5,
      audio_voice: 15,
      fine_tuning: 5,
    });
  });

  it('verifies non-text models remain excluded from text-only calculator eligibility', () => {
    const nonText = catalogModels.filter((m) => m.modality !== 'text');
    assert.ok(nonText.length > 0);
    for (const m of nonText) {
      const sched = buildStructuredPricingSchedule(m);
      assert.notEqual(
        sched.readiness.text_tokens.status,
        'ready',
        `Non-text model ${m.slug} (${m.modality}) must not be ready for text_tokens`
      );
    }
  });
});
