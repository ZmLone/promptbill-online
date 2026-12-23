import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_CAPABILITY_KEYS,
  CANONICAL_MODALITY_KEYS,
  normalizeCanonicalCapabilities,
  validateCapabilityProfile,
} from '../modelCapabilities.ts';
import {
  buildStructuredPricingSchedule,
  isUnitCompatibleWithCategory,
  validateStructuredPricingSchedule,
  type StructuredPricingInput,
} from '../structuredPricing.ts';

test('P02-03 never infers generation capability from input modality and treats legacy false booleans as unknown', () => {
  const visionTextModel = normalizeCanonicalCapabilities({
    modality: 'text',
    modalities: ['text', 'image', 'video'],
    legacyCapabilities: {
      reasoning: true,
      toolCall: false,
      structuredOutput: false,
      vision: true,
      openWeight: false,
    },
    cachedInputPer1M: 0.5,
    batchDiscount: 0.5,
  });

  // Modality input vs generation separation
  assert.equal(visionTextModel.modalities.text, 'supported');
  assert.equal(visionTextModel.modalities.imageInput, 'supported');
  assert.equal(visionTextModel.modalities.imageGeneration, 'unknown');
  assert.equal(visionTextModel.modalities.videoInput, 'supported');
  assert.equal(visionTextModel.modalities.videoGeneration, 'unknown');
  assert.equal(visionTextModel.modalities.speechRecognition, 'unknown');
  assert.equal(visionTextModel.modalities.speechGeneration, 'unknown');
  assert.equal(visionTextModel.modalities.embeddings, 'unknown');
  assert.equal(visionTextModel.modalities.reranking, 'unknown');

  // Tri-state capabilities: legacy false stays unknown; verified pricing proves caching/batch
  assert.equal(visionTextModel.capabilities.reasoning, 'supported');
  assert.equal(visionTextModel.capabilities.tools, 'unknown');
  assert.equal(visionTextModel.capabilities.structuredOutput, 'unknown');
  assert.equal(visionTextModel.capabilities.caching, 'supported');
  assert.equal(visionTextModel.capabilities.batch, 'supported');
  assert.equal(visionTextModel.capabilities.parallelTools, 'unknown');
  assert.equal(visionTextModel.capabilities.search, 'unknown');
  assert.equal(visionTextModel.capabilities.codeExecution, 'unknown');
  assert.equal(visionTextModel.capabilities.fineTuning, 'unknown');
  assert.equal(visionTextModel.capabilities.streaming, 'unknown');
});

test('P02-03 preserves explicit supported, unsupported, and unknown states and catches contradictions', () => {
  const explicit = normalizeCanonicalCapabilities({
    modality: 'text',
    modalityStates: {
      imageInput: 'supported',
      imageGeneration: 'unsupported',
      embeddings: 'unsupported',
      reranking: 'unknown',
    },
    capabilityStates: {
      tools: 'supported',
      parallelTools: 'supported',
      structuredOutput: 'supported',
      search: 'unsupported',
      codeExecution: 'supported',
      fineTuning: 'unsupported',
      streaming: 'supported',
    },
  });

  assert.equal(explicit.hasExplicitTriState, true);
  assert.equal(explicit.modalities.imageGeneration, 'unsupported');
  assert.equal(explicit.modalities.embeddings, 'unsupported');
  assert.equal(explicit.capabilities.parallelTools, 'supported');
  assert.equal(explicit.capabilities.search, 'unsupported');
  assert.equal(explicit.capabilities.codeExecution, 'supported');
  assert.equal(explicit.capabilities.streaming, 'supported');
  assert.equal(validateCapabilityProfile(explicit, { slug: 'explicit-model' }).length, 0);

  // Contradiction: parallelTools=supported while tools=unsupported
  const contradictory = normalizeCanonicalCapabilities({
    modality: 'text',
    isNonGenerative: true,
    modalityStates: { imageGeneration: 'supported' },
    capabilityStates: { tools: 'unsupported', parallelTools: 'supported' },
  });
  const issues = validateCapabilityProfile(contradictory, {
    slug: 'contradictory',
    isNonGenerative: true,
  });
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has('non_generative_generation_contradiction'));
  assert.ok(codes.has('modality_capability_mismatch'));
});

test('P02-03 supports structured pricing for embeddings, image, video, audio/voice, and fine-tuning and blocks incomplete readiness', () => {
  // Complete fine-tuning schedule (training + both inference rates) -> ready
  const fineTuneSchedule = buildStructuredPricingSchedule({
    slug: 'ft-example',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 2.5,
    outputPer1M: 10,
    structuredRates: [
      {
        category: 'fine_tuning',
        metric: 'fine_tuning_training',
        unit: 'training_per_1m_tokens',
        amountUsd: 25,
        currency: 'USD',
        providerHost: 'OpenAI API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [{ kind: 'fine_tune_method', label: 'Supervised Fine-Tuning (SFT)' }],
      },
      {
        category: 'fine_tuning',
        metric: 'fine_tuning_inference_input',
        unit: 'inference_input_per_1m_tokens',
        amountUsd: 3.75,
        currency: 'USD',
        providerHost: 'OpenAI API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
      {
        category: 'fine_tuning',
        metric: 'fine_tuning_inference_output',
        unit: 'inference_output_per_1m_tokens',
        amountUsd: 15,
        currency: 'USD',
        providerHost: 'OpenAI API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
    ],
  });
  assert.equal(fineTuneSchedule.readiness.text_tokens.status, 'ready');
  assert.equal(fineTuneSchedule.readiness.fine_tuning.status, 'ready');
  assert.equal(fineTuneSchedule.readiness.image.status, 'missing_rates');
  assert.equal(fineTuneSchedule.readiness.video.status, 'missing_rates');
  assert.equal(fineTuneSchedule.readiness.audio_voice.status, 'missing_rates');
  assert.equal(fineTuneSchedule.readiness.embeddings.status, 'missing_rates');
  assert.equal(validateStructuredPricingSchedule({ slug: 'ft-example' }, fineTuneSchedule).length, 0);

  // Incomplete fine-tuning (training + only input inference, missing output inference & hosting) -> NOT ready
  const incompleteFt = buildStructuredPricingSchedule({
    slug: 'ft-incomplete',
    structuredRates: [
      {
        category: 'fine_tuning',
        metric: 'fine_tuning_training',
        unit: 'training_per_1m_tokens',
        amountUsd: 25,
        currency: 'USD',
        providerHost: 'OpenAI API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
      {
        category: 'fine_tuning',
        metric: 'fine_tuning_inference_input',
        unit: 'inference_input_per_1m_tokens',
        amountUsd: 3.75,
        currency: 'USD',
        providerHost: 'OpenAI API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
    ],
  });
  assert.equal(incompleteFt.readiness.fine_tuning.status, 'missing_rates');

  // Incomplete text model (input only, output null) -> NOT ready; non-generative with input only -> ready
  const incompleteText = buildStructuredPricingSchedule({
    slug: 'text-missing-output',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 1,
    outputPer1M: null,
  });
  assert.equal(incompleteText.readiness.text_tokens.status, 'missing_rates');

  const nonGenText = buildStructuredPricingSchedule({
    slug: 'classifier-input-only',
    modality: 'text',
    isNonGenerative: true,
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 0.2,
    outputPer1M: null,
  });
  assert.equal(nonGenText.readiness.text_tokens.status, 'ready');

  // Genuinely free text model ($0/$0) -> ready (distinct from null missing and media placeholder)
  const genuinelyFree = buildStructuredPricingSchedule({
    slug: 'free-text',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 0,
    outputPer1M: 0,
  });
  assert.equal(genuinelyFree.readiness.text_tokens.status, 'ready');

  // Legacy per_1m_tokens on image or audio model MUST NOT grant image/audio_voice calculator readiness
  const legacyImage = buildStructuredPricingSchedule({
    slug: 'gpt-5-image',
    modality: 'image',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 10,
    outputPer1M: 10,
  });
  assert.equal(legacyImage.readiness.image.status, 'missing_rates');

  const legacyAudio = buildStructuredPricingSchedule({
    slug: 'gpt-audio',
    modality: 'audio',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    inputPer1M: 2.5,
    outputPer1M: 10,
  });
  assert.equal(legacyAudio.readiness.audio_voice.status, 'missing_rates');

  // Explicit per_image and per_minute rates DO grant calculator readiness
  const explicitImage = buildStructuredPricingSchedule({
    slug: 'flux-pro',
    modality: 'image',
    pricingUnit: 'per_image',
    evidence: 'Verified',
    outputPer1M: 0.04,
  });
  assert.equal(explicitImage.readiness.image.status, 'ready');

  const explicitVoice = buildStructuredPricingSchedule({
    slug: 'whisper-large',
    modality: 'audio',
    pricingUnit: 'per_minute',
    evidence: 'Verified',
    outputPer1M: 0.006,
  });
  assert.equal(explicitVoice.readiness.audio_voice.status, 'ready');

  // Unit compatibility checks
  assert.equal(isUnitCompatibleWithCategory('per_image', 'image'), true);
  assert.equal(isUnitCompatibleWithCategory('per_image', 'embeddings'), false);
  assert.equal(isUnitCompatibleWithCategory('per_second', 'video'), true);
  assert.equal(isUnitCompatibleWithCategory('per_1m_chars', 'audio_voice'), true);
  assert.equal(isUnitCompatibleWithCategory('training_per_1m_tokens', 'fine_tuning'), true);
  assert.equal(isUnitCompatibleWithCategory('training_per_1m_tokens', 'image'), false);

  // Incompatible unit on rate is flagged as a hard error
  const badSchedule = buildStructuredPricingSchedule({
    slug: 'bad-unit',
    structuredRates: [
      {
        category: 'embeddings',
        metric: 'embedding_input',
        unit: 'per_image',
        amountUsd: 0.04,
        currency: 'USD',
        providerHost: 'Test API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
    ],
  });
  const badIssues = validateStructuredPricingSchedule({ slug: 'bad-unit' }, badSchedule);
  assert.ok(badIssues.some((i) => i.code === 'incompatible_category_unit'));
  assert.equal(badSchedule.readiness.embeddings.status, 'incompatible_unit');
});

test('P02-03 flags legacy $0/$0 per-clip/per-song audio placeholder without inventing rates', () => {
  const lyriaClip = buildStructuredPricingSchedule({
    slug: 'lyria-3-clip-preview',
    modality: 'audio',
    pricingUnit: 'per_1m_tokens',
    inputPer1M: 0,
    outputPer1M: 0,
    bestFor: '30-second 48kHz stereo music clips, loops, and audio previews ($0.04 per clip).',
    evidence: 'Verified',
  });
  assert.equal(lyriaClip.rates.length, 0, 'must not fabricate a $0.04 per_clip rate from prose');
  assert.equal(lyriaClip.readiness.audio_voice.status, 'incompatible_unit');
  const issues = validateStructuredPricingSchedule(
    {
      slug: 'lyria-3-clip-preview',
      modality: 'audio',
      pricingUnit: 'per_1m_tokens',
      inputPer1M: 0,
      outputPer1M: 0,
      bestFor: '30-second 48kHz stereo music clips, loops, and audio previews ($0.04 per clip).',
    },
    lyriaClip
  );
  assert.ok(issues.some((i) => i.code === 'legacy_unit_modality_mismatch'));
});

test('P02-03 Batch 3 structured multimodal units, STT/TTS token pairs, effectiveDate tiers, and partial fine-tuning guards', () => {
  // 1. STT token-billed pair (audio input + text output) -> audio_voice ready
  const sttTokenModel = buildStructuredPricingSchedule({
    slug: 'gemini-transcribe-1',
    modality: 'audio',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    structuredRates: [
      {
        category: 'audio_voice',
        metric: 'Audio input tokens',
        unit: 'per_1m_audio_input_tokens',
        amountUsd: 1.25,
        currency: 'USD',
        providerHost: 'Google Gemini Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Paid Tier',
        sourceUrl: 'https://aistudio.google.com/docs/models/gemini-transcribe-1',
        conditions: [{ kind: 'provider_note', label: '25 audio tokens/sec' }],
      },
      {
        category: 'audio_voice',
        metric: 'Transcript text output tokens',
        unit: 'per_1m_output_tokens',
        amountUsd: 7.5,
        currency: 'USD',
        providerHost: 'Google Gemini Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Paid Tier',
        sourceUrl: 'https://aistudio.google.com/docs/models/gemini-transcribe-1',
        conditions: [],
      },
    ],
  });
  assert.equal(sttTokenModel.readiness.audio_voice.status, 'ready');
  assert.equal(validateStructuredPricingSchedule({ slug: 'gemini-transcribe-1' }, sttTokenModel).length, 0);

  // 2. TTS token-billed pair with scheduled future effectiveDate transition -> audio_voice ready & preserved
  const ttsScheduled = buildStructuredPricingSchedule({
    slug: 'gemini-3-8-flash-tts',
    modality: 'audio',
    pricingUnit: 'per_1m_tokens',
    evidence: 'Verified',
    structuredRates: [
      {
        category: 'audio_voice',
        metric: 'Text input tokens (through 2026-12-31)',
        unit: 'per_1m_input_tokens',
        amountUsd: 0.5,
        currency: 'USD',
        providerHost: 'Google Gemini Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Introductory',
        sourceUrl: 'https://aistudio.google.com/docs/models/gemini-3.8-flash-tts',
        conditions: [],
      },
      {
        category: 'audio_voice',
        metric: 'Audio output tokens (through 2026-12-31)',
        unit: 'per_1m_audio_output_tokens',
        amountUsd: 9,
        currency: 'USD',
        providerHost: 'Google Gemini Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Introductory',
        sourceUrl: 'https://aistudio.google.com/docs/models/gemini-3.8-flash-tts',
        conditions: [],
      },
      {
        category: 'audio_voice',
        metric: 'Audio output tokens (scheduled 2027-01-01)',
        unit: 'per_1m_audio_output_tokens',
        amountUsd: 18,
        currency: 'USD',
        providerHost: 'Google Gemini Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Standard',
        effectiveDate: '2027-01-01',
        sourceUrl: 'https://aistudio.google.com/docs/models/gemini-3.8-flash-tts',
        conditions: [{ kind: 'provider_note', label: 'Scheduled post-introductory rate effective 2027-01-01' }],
      },
    ],
  });
  assert.equal(ttsScheduled.readiness.audio_voice.status, 'ready');
  assert.equal(ttsScheduled.rates.find((r) => r.effectiveDate === '2027-01-01')?.amountUsd, 18);

  // 3. Single-sided audio input token rate without output rate MUST stay missing_rates
  const incompleteStt = buildStructuredPricingSchedule({
    slug: 'incomplete-stt',
    structuredRates: [
      {
        category: 'audio_voice',
        metric: 'Audio input tokens only',
        unit: 'per_1m_audio_input_tokens',
        amountUsd: 3,
        currency: 'USD',
        providerHost: 'Test API',
        providerType: 'Official API',
        status: 'verified',
        conditions: [],
      },
    ],
  });
  assert.equal(incompleteStt.readiness.audio_voice.status, 'missing_rates');

  // 4. Per-megapixel image model -> ready for image, missing_rates for text_tokens
  const megapixelImage = buildStructuredPricingSchedule({
    slug: 'flux-2-pro',
    modality: 'image',
    pricingUnit: 'per_image',
    inputPer1M: null,
    outputPer1M: null,
    structuredRates: [
      {
        category: 'image',
        metric: 'Text-to-image output',
        unit: 'per_megapixel',
        amountUsd: 0.03,
        currency: 'USD',
        providerHost: 'Black Forest Labs Official API',
        providerType: 'Official API',
        status: 'verified',
        pricingTier: 'Text-to-Image',
        conditions: [{ kind: 'provider_note', label: 'Rounds up to next whole megapixel' }],
      },
    ],
  });
  assert.equal(megapixelImage.readiness.image.status, 'ready');
  assert.equal(megapixelImage.readiness.text_tokens.status, 'missing_rates');

  // 5. Training-only fine-tuning without verified hosting or inference rates -> missing_rates
  const trainingOnlyFt = buildStructuredPricingSchedule({
    slug: 'training-only-ft',
    modality: 'text',
    pricingUnit: 'per_1m_tokens',
    inputPer1M: 0.15,
    outputPer1M: 0.6,
    evidence: 'Verified',
    structuredRates: [
      {
        category: 'fine_tuning',
        metric: 'Serverless LoRA training tokens',
        unit: 'training_per_1m_tokens',
        amountUsd: 4.98,
        currency: 'USD',
        providerHost: 'Fireworks AI',
        providerType: 'Inference Cloud',
        status: 'verified',
        conditions: [],
      },
    ],
  });
  assert.equal(trainingOnlyFt.readiness.text_tokens.status, 'ready');
  assert.equal(trainingOnlyFt.readiness.fine_tuning.status, 'missing_rates');
});

test('P02-03 full catalog sweep across src/data/models.json verifies zero errors, zero legacy pricing warnings, and readiness across all 6 categories', () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'models.json'), 'utf8')
  ) as Array<
    StructuredPricingInput & {
      slug: string;
      isNonGenerative?: boolean | null;
      modalityStates?: Record<string, 'supported' | 'unsupported' | 'unknown'> | null;
      capabilityStates?: Record<string, 'supported' | 'unsupported' | 'unknown'> | null;
      capabilities?: {
        reasoning?: boolean;
        toolCall?: boolean;
        structuredOutput?: boolean;
        vision?: boolean;
        openWeight?: boolean;
      };
    }
  >;
  assert.ok(raw.length >= 323, `expected >=323 catalog models, got ${raw.length}`);

  let capErrors = 0;
  let pricingErrors = 0;
  let pricingWarnings = 0;
  let imageInputOnlyNotGen = 0;
  let videoInputOnlyNotGen = 0;
  const readyCounts = {
    text_tokens: 0,
    embeddings: 0,
    image: 0,
    video: 0,
    audio_voice: 0,
    fine_tuning: 0,
  };

  for (const model of raw) {
    const profile = normalizeCanonicalCapabilities({
      modality: model.modality,
      modalities: model.modalities,
      isNonGenerative: model.isNonGenerative,
      legacyCapabilities: model.capabilities,
      modalityStates: model.modalityStates ?? null,
      capabilityStates: model.capabilityStates ?? null,
      cachedInputPer1M: model.cachedInputPer1M,
      cacheWritePer1M: model.cacheWritePer1M,
      batchDiscount: model.batchDiscount,
      hostingEndpoints: model.hostingEndpoints,
      bestFor: model.bestFor,
    });

    assert.equal(Object.keys(profile.modalities).length, CANONICAL_MODALITY_KEYS.length);
    assert.equal(Object.keys(profile.capabilities).length, CANONICAL_CAPABILITY_KEYS.length);

    if (profile.modalities.imageInput === 'supported' && profile.modalities.imageGeneration !== 'supported') {
      imageInputOnlyNotGen += 1;
    }
    if (profile.modalities.videoInput === 'supported' && profile.modalities.videoGeneration !== 'supported') {
      videoInputOnlyNotGen += 1;
    }

    capErrors += validateCapabilityProfile(profile, {
      slug: model.slug,
      isNonGenerative: model.isNonGenerative,
    }).filter((i) => i.severity === 'error').length;

    const schedule = buildStructuredPricingSchedule(model);
    for (const key of Object.keys(readyCounts) as Array<keyof typeof readyCounts>) {
      if (schedule.readiness[key].status === 'ready') readyCounts[key] += 1;
    }
    const schedIssues = validateStructuredPricingSchedule(model, schedule);
    pricingErrors += schedIssues.filter((i) => i.severity === 'error').length;
    pricingWarnings += schedIssues.filter((i) => i.severity === 'warning').length;
  }

  assert.equal(capErrors, 0);
  assert.equal(pricingErrors, 0);
  assert.equal(pricingWarnings, 0, 'all 6 legacy media-unit mismatches must remain remediated');
  assert.equal(readyCounts.text_tokens, 279, `text_tokens ready must remain strictly text-modality models: ${readyCounts.text_tokens}`);
  assert.ok(readyCounts.embeddings >= 8, `embeddings ready: ${readyCounts.embeddings}`);
  assert.ok(readyCounts.image >= 10, `image ready: ${readyCounts.image}`);
  assert.ok(readyCounts.video >= 5, `video ready: ${readyCounts.video}`);
  assert.ok(readyCounts.audio_voice >= 15, `audio_voice ready: ${readyCounts.audio_voice}`);
  assert.ok(readyCounts.fine_tuning >= 5, `fine_tuning ready: ${readyCounts.fine_tuning}`);
  assert.ok(imageInputOnlyNotGen > 50, 'vision-input text models must never infer imageGeneration');
  assert.ok(videoInputOnlyNotGen > 20, 'video-input text models must never infer videoGeneration');

  // Verify zero non-text models leak into legacy text modalities or text_tokens readiness
  for (const model of raw) {
    if (model.modality && model.modality !== 'text') {
      assert.ok(
        !(model.modalities ?? []).includes('text'),
        `non-text model ${model.slug} (${model.modality}) must not include "text" in legacy modalities array`
      );
      assert.notEqual(
        buildStructuredPricingSchedule(model).readiness.text_tokens.status,
        'ready',
        `non-text model ${model.slug} (${model.modality}) must not be ready for text_tokens calculator`
      );
    }
  }

  // Verify partial fine-tuning training-only models stay honestly non-ready
  const partialFt = raw.find((m) => m.slug === 'deepseek-v4-1-flash-1017')!;
  assert.equal(buildStructuredPricingSchedule(partialFt).readiness.fine_tuning.status, 'missing_rates');

  // Verify Lyria models never carry $0/$0 legacy token placeholders
  for (const slug of ['lyria-3-clip-preview', 'lyria-3-pro-preview', 'lyria-4']) {
    const m = raw.find((x) => x.slug === slug)!;
    assert.equal(m.inputPer1M, null, `${slug} must not carry $0 legacy inputPer1M`);
    assert.equal(m.outputPer1M, null, `${slug} must not carry $0 legacy outputPer1M`);
    const sched = buildStructuredPricingSchedule(m);
    assert.equal(sched.readiness.audio_voice.status, 'ready');
    assert.equal(sched.readiness.text_tokens.status, 'missing_rates');
  }
});
