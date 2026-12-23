import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { buildStructuredPricingSchedule } from '../structuredPricing.ts';
import { normalizeCanonicalCapabilities } from '../modelCapabilities.ts';
import { buildCanonicalEvidenceProfile } from '../evidenceProvenance.ts';
import type { MultimodalToolModelData } from '../multimodalPricingEngine.ts';
import {
  AUDIO_VOICE_MODES,
  DEFAULT_AUDIO_VOICE_INPUTS,
  calculateAudioVoiceCost,
  compareAudioVoiceModels,
  inspectAudioVoiceModel,
  isEligibleAudioVoiceModel,
  resolveAudioScheduleForDate,
  type AudioVoiceMode,
} from '../audioVoiceCalculator.ts';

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

function toAudioModel(m: RawCatalogRecord): MultimodalToolModelData {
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
    category: 'audio_voice',
    readiness: sched.readiness.audio_voice,
    rates: sched.rates.filter((r) => r.category === 'audio_voice'),
    scheduleConditions: sched.conditions,
    modalities: cap.modalities,
    capabilities: cap.capabilities,
  };
}

const audioModels = catalogModels.map(toAudioModel).filter((m) => isEligibleAudioVoiceModel(m));

describe('Audio & Voice Cost Calculator', () => {
  it('partitions all 15 ready audio_voice models cleanly across the 4 distinct modes', () => {
    assert.equal(audioModels.length, 15);
    const stt = audioModels.filter((m) => isEligibleAudioVoiceModel(m, 'stt'));
    const tts = audioModels.filter((m) => isEligibleAudioVoiceModel(m, 'tts'));
    const gen = audioModels.filter((m) => isEligibleAudioVoiceModel(m, 'audio_gen'));
    const duplex = audioModels.filter((m) => isEligibleAudioVoiceModel(m, 'audio_tokens'));
    assert.equal(stt.length, 5);
    assert.equal(tts.length, 5);
    assert.equal(gen.length, 3);
    assert.equal(duplex.length, 2);

    // Ensure STT model cannot be evaluated in TTS mode
    const deepgramStt = stt.find((m) => m.slug === 'deepgram-nova-3')!;
    const mismatch = calculateAudioVoiceCost(deepgramStt, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts',
    });
    assert.equal(mismatch.status, 'unavailable');
  });

  it('matches hand-calculated STT costs: Deepgram Nova-3 tiers, Voxtral EU surcharge, Gemini 25 tok/sec, and OpenAI explicit tokens', () => {
    // Deepgram Nova-3 Multilingual Growth ($0.005/min): 100 req/day * 4 min * 30 = 12,000 min -> $60/mo
    const nova3 = audioModels.find((m) => m.slug === 'deepgram-nova-3')!;
    const novaInfo = inspectAudioVoiceModel(nova3);
    const multiGrowth = novaInfo.tierOptions.find((t) => /multilingual/i.test(t.label) && /growth/i.test(t.label))!;
    const novaRes = calculateAudioVoiceCost(nova3, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'stt',
      requestsPerDay: 100,
      audioInputMinutesPerRequest: 4,
      rateOptionId: multiGrowth.id,
    });
    assert.equal(novaRes.status, 'ok');
    assert.ok(Math.abs(novaRes.monthlyCostUsd! - 60) < 1e-12);

    // Voxtral Mini Transcribe 3.1 ($0.0035/min) + 10% Regional EU = $0.00385/min
    // 100 req/day * 10 min * 30 = 30,000 min -> $115.50
    const voxStt = audioModels.find((m) => m.slug === 'voxtral-mini-transcribe-3-1')!;
    const voxRes = calculateAudioVoiceCost(voxStt, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'stt',
      requestsPerDay: 100,
      audioInputMinutesPerRequest: 10,
      applyRegionalEuSurcharge: true,
    });
    assert.equal(voxRes.metrics.regionalEuApplied, true);
    assert.ok(Math.abs(voxRes.monthlyCostUsd! - 115.5) < 1e-12);

    // Gemini Transcribe 1: documented 25 audio tokens/sec = 1,500 tokens/min @ $1.25/1M + output text @ $7.50/1M
    // 100 req/day * 30 = 3,000 reqs * 1 min = 4.5M audio tokens * $1.25/1M = $5.625
    // + 3,000 * 200 text output tokens = 0.6M * $7.50/1M = $4.50 -> Total = $10.125
    const gemStt = audioModels.find((m) => m.slug === 'gemini-transcribe-1')!;
    const gemRes = calculateAudioVoiceCost(gemStt, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'stt',
      requestsPerDay: 100,
      audioInputMinutesPerRequest: 1,
      textOutputTokensPerRequest: 200,
      inputBasis: 'duration',
    });
    assert.equal(gemRes.metrics.effectiveBasis, 'duration');
    assert.ok(Math.abs(gemRes.monthlyCostUsd! - 10.125) < 1e-12);

    // GPT-4o Mini Transcribe: NO documented duration->token conversion, MUST stay in 'tokens' basis even if inputBasis='duration'
    const gptStt = audioModels.find((m) => m.slug === 'gpt-4o-mini-transcribe')!;
    const gptSttInfo = inspectAudioVoiceModel(gptStt);
    assert.equal(gptSttInfo.supportsDurationBasis, false);
    const gptSttRes = calculateAudioVoiceCost(gptStt, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'stt',
      requestsPerDay: 100, // 3,000/mo
      audioInputTokensPerRequest: 1000, // 3M * $3 = $9
      textInputTokensPerRequest: 0,
      textOutputTokensPerRequest: 200, // 0.6M * $5 = $3 -> $12 total
      inputBasis: 'duration',
    });
    assert.equal(gptSttRes.metrics.effectiveBasis, 'tokens');
    assert.ok(Math.abs(gptSttRes.monthlyCostUsd! - 12) < 1e-12);
  });

  it('matches hand-calculated TTS costs: per-1M-chars (Deepgram Aura-2) and dated Gemini 3.8 Flash TTS schedules', () => {
    // Deepgram Aura-2 PAYG $30/1M chars: 1,000 req/day * 1,000 chars * 30 = 30M chars -> $900/mo
    const aura = audioModels.find((m) => m.slug === 'deepgram-aura-2')!;
    const auraRes = calculateAudioVoiceCost(aura, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts',
      requestsPerDay: 1_000,
      charactersPerRequest: 1_000,
    });
    assert.ok(Math.abs(auraRes.monthlyCostUsd! - 900) < 1e-12);

    // Gemini 3.8 Flash TTS: Introductory ($0.50 text in / $9 audio out) vs 2027-01-01 Standard ($1.00 / $18)
    const gemTts = audioModels.find((m) => m.slug === 'gemini-3-8-flash-tts')!;
    const gemTtsInfo = inspectAudioVoiceModel(gemTts);
    assert.equal(gemTtsInfo.tierOptions.length, 2);
    const introTier = gemTtsInfo.tierOptions.find((t) => /introductory/i.test(t.label))!;
    const std2027 = gemTtsInfo.tierOptions.find((t) => t.effectiveDate === '2027-01-01')!;
    assert.ok(introTier && std2027);

    // 100 req/day * 30 = 3,000 reqs; 40s audio * 25 tok/s = 1,000 audio out tok/req = 3M tokens; 200 text in tok = 0.6M tokens
    // Intro: 0.6 * $0.50 ($0.30) + 3 * $9 ($27.00) = $27.30
    // 2027 Standard: 0.6 * $1.00 ($0.60) + 3 * $18 ($54.00) = $54.60
    const introRes = calculateAudioVoiceCost(gemTts, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts',
      requestsPerDay: 100,
      audioOutputSecondsPerRequest: 40,
      textInputTokensPerRequest: 200,
      inputBasis: 'duration',
      rateOptionId: introTier.id,
    });
    assert.ok(Math.abs(introRes.monthlyCostUsd! - 27.3) < 1e-12);

    const stdRes = calculateAudioVoiceCost(gemTts, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts',
      requestsPerDay: 100,
      audioOutputSecondsPerRequest: 40,
      textInputTokensPerRequest: 200,
      inputBasis: 'duration',
      rateOptionId: std2027.id,
    });
    assert.ok(Math.abs(stdRes.monthlyCostUsd! - 54.6) < 1e-12);
    assert.ok(stdRes.evidence.effectiveDates.includes('2027-01-01'));
  });

  it('matches hand-calculated audio generation (Lyria per-song/per-clip) and duplex voice (Gemini Live per-minute & GPT Audio tokens)', () => {
    // Lyria 4 ($0.10/song): 20 songs/day * 30 = 600 songs -> $60/mo
    const lyria4 = audioModels.find((m) => m.slug === 'lyria-4')!;
    const lyriaRes = calculateAudioVoiceCost(lyria4, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'audio_gen',
      itemsPerDay: 20,
    });
    assert.ok(Math.abs(lyriaRes.monthlyCostUsd! - 60) < 1e-12);

    // Lyria 3 Clip ($0.04/clip): 25 clips/day * 30 = 750 clips -> $30/mo
    const lyriaClip = audioModels.find((m) => m.slug === 'lyria-3-clip-preview')!;
    const clipRes = calculateAudioVoiceCost(lyriaClip, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'audio_gen',
      itemsPerDay: 25,
    });
    assert.ok(Math.abs(clipRes.monthlyCostUsd! - 30) < 1e-12);

    // Gemini Live 1 verified per-minute mode: $0.005/min in + $0.018/min out
    // 100 sessions/day * 30 = 3,000 sessions; 2 min in ($30) + 60s=1 min out ($54) = $84/mo (with 0 text tokens)
    const gemLive = audioModels.find((m) => m.slug === 'gemini-live-1')!;
    const liveMinRes = calculateAudioVoiceCost(gemLive, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'audio_tokens',
      requestsPerDay: 100,
      audioInputMinutesPerRequest: 2,
      audioOutputSecondsPerRequest: 60,
      textInputTokensPerRequest: 0,
      textOutputTokensPerRequest: 0,
      inputBasis: 'duration',
    });
    assert.equal(liveMinRes.metrics.effectiveBasis, 'duration');
    assert.ok(Math.abs(liveMinRes.monthlyCostUsd! - 84) < 1e-12);

    // GPT Audio 1.5 token mode: $32/1M audio in, $64/1M audio out, $2.50/1M text in, $10/1M text out
    // 100 req/day * 30 = 3,000 reqs: 1K aud in (3M * $32 = $96) + 1K aud out (3M * $64 = $192) = $288
    const gptAudio = audioModels.find((m) => m.slug === 'gpt-audio-1-5')!;
    const gptAudRes = calculateAudioVoiceCost(gptAudio, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'audio_tokens',
      requestsPerDay: 100,
      audioInputTokensPerRequest: 1_000,
      audioOutputTokensPerRequest: 1_000,
      textInputTokensPerRequest: 0,
      textOutputTokensPerRequest: 0,
      inputBasis: 'duration', // must stay 'tokens' because no duration conversion is documented
    });
    assert.equal(gptAudRes.metrics.effectiveBasis, 'tokens');
    assert.ok(Math.abs(gptAudRes.monthlyCostUsd! - 288) < 1e-12);
  });

  it('validates invalid inputs and completes full 4-mode comparison sweep across all 15 models', () => {
    const aura = audioModels.find((m) => m.slug === 'deepgram-aura-2')!;
    const bad = calculateAudioVoiceCost(aura, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'tts',
      charactersPerRequest: -50,
    });
    assert.equal(bad.status, 'invalid_input');

    let totalRows = 0;
    for (const mode of AUDIO_VOICE_MODES) {
      const rows = compareAudioVoiceModels(audioModels, { ...DEFAULT_AUDIO_VOICE_INPUTS, mode });
      assert.ok(rows.length > 0);
      assert.ok(rows.every((r) => r.status === 'ok' && r.monthlyCostUsd !== null));
      totalRows += rows.length;
    }
    assert.equal(totalRows, 15);
  });

  it('deterministically resolves dated introductory (through 2026-12-31) vs standard (from 2027-01-01) Gemini TTS schedules without clock or timezone dependence', () => {
    const cases = [
      {
        slug: 'gemini-3-8-flash-tts',
        // 100 req/day * 30 = 3,000 reqs; 40s * 25 tok/s = 1,000 aud out tok (3M); 200 text in tok (0.6M)
        // Intro ($0.50/$9): 0.30 + 27.00 = $27.30
        // 2027 Standard ($1.00/$18): 0.60 + 54.00 = $54.60
        expectedIntroUsd: 27.3,
        expectedStandardUsd: 54.6,
      },
      {
        slug: 'gemini-3-8-flash-lite-tts',
        // Intro ($0.50/$6): 0.30 + 18.00 = $18.30
        // 2027 Standard ($1.00/$12): 0.60 + 36.00 = $36.60
        expectedIntroUsd: 18.3,
        expectedStandardUsd: 36.6,
      },
    ];

    for (const tc of cases) {
      const model = audioModels.find((m) => m.slug === tc.slug)!;
      const info = inspectAudioVoiceModel(model);
      assert.equal(info.tierOptions.length, 2, `${tc.slug} should expose 2 dated tiers`);

      const onDec31 = resolveAudioScheduleForDate(info.tierOptions, '2026-12-31');
      const onJan01 = resolveAudioScheduleForDate(info.tierOptions, '2027-01-01');
      const noDate = resolveAudioScheduleForDate(info.tierOptions);
      assert.ok(onDec31 && !onDec31.effectiveDate, `${tc.slug} on 2026-12-31 should pick introductory`);
      assert.equal(onJan01?.effectiveDate, '2027-01-01', `${tc.slug} on 2027-01-01 should pick standard`);
      assert.equal(noDate?.id, info.tierOptions[0].id, `${tc.slug} default without asOfDateYmd must be deterministic`);

      const baseInputs = {
        ...DEFAULT_AUDIO_VOICE_INPUTS,
        mode: 'tts' as const,
        requestsPerDay: 100,
        audioOutputSecondsPerRequest: 40,
        textInputTokensPerRequest: 200,
        inputBasis: 'duration' as const,
        rateOptionId: '',
      };

      const resDec31 = calculateAudioVoiceCost(model, baseInputs, { asOfDateYmd: '2026-12-31' });
      assert.equal(resDec31.status, 'ok');
      assert.equal(resDec31.metrics.selectedOptionId, onDec31!.id);
      assert.ok(Math.abs(resDec31.monthlyCostUsd! - tc.expectedIntroUsd) < 1e-12);

      const resJan01 = calculateAudioVoiceCost(model, baseInputs, { asOfDateYmd: '2027-01-01' });
      assert.equal(resJan01.status, 'ok');
      assert.equal(resJan01.metrics.selectedOptionId, onJan01!.id);
      assert.ok(Math.abs(resJan01.monthlyCostUsd! - tc.expectedStandardUsd) < 1e-12);
      assert.ok(resJan01.evidence.effectiveDates.includes('2027-01-01'));
    }
  });

  it('rejects unrecognized audio mode and safely handles duplex per-minute schedules without audio token rates', () => {
    const aura = audioModels.find((m) => m.slug === 'deepgram-aura-2')!;
    const badMode = calculateAudioVoiceCost(aura, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'unknown_mode' as unknown as AudioVoiceMode,
    });
    assert.equal(badMode.status, 'invalid_input');
    assert.ok(badMode.errors.some((e) => /unsupported audio calculator mode/i.test(e)));

    const gemLive = audioModels.find((m) => m.slug === 'gemini-live-1')!;
    const duplexPerMinuteOnly: MultimodalToolModelData = {
      ...gemLive,
      slug: 'fixture-duplex-per-minute-only',
      rates: gemLive.rates.filter((r) => r.unit === 'per_minute'),
    };
    const info = inspectAudioVoiceModel(duplexPerMinuteOnly);
    assert.equal(info.primaryMode, 'audio_tokens');
    assert.equal(info.billingKind, 'duplex_audio_tokens');
    assert.equal(info.supportsDurationBasis, true);
    assert.equal(info.supportsTokenBasis, false);
    assert.ok(info.tierOptions.length > 0);

    const res = calculateAudioVoiceCost(duplexPerMinuteOnly, {
      ...DEFAULT_AUDIO_VOICE_INPUTS,
      mode: 'audio_tokens',
      requestsPerDay: 10,
      audioInputMinutesPerRequest: 1,
      audioOutputSecondsPerRequest: 60,
      textInputTokensPerRequest: 0,
      textOutputTokensPerRequest: 0,
      inputBasis: 'duration',
    });
    assert.equal(res.status, 'ok');
    assert.equal(res.metrics.effectiveBasis, 'duration');
    assert.ok(res.monthlyCostUsd !== null && res.monthlyCostUsd > 0);
  });
});
