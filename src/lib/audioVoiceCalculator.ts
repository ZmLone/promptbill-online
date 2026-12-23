// Audio & Voice Cost Calculator pure calculation engine (P05-02 Batch 4 — Task 5).
//
// Keeps transcription (STT), speech synthesis (TTS), audio/music generation,
// and duplex audio-token voice models strictly distinct, supporting verified
// per-minute, per-second, per-1M-characters, per-clip/per-song, and audio-token
// billing schedules without EVER using undocumented conversions between
// characters, tokens, and audio duration.
//
// Pure TypeScript (no fs/React), erasable types compatible with `node --experimental-strip-types`.

import type { StructuredPriceRate } from './structuredPricing.ts';
import {
  DAYS_PER_MONTH,
  buildMultimodalEvidence,
  computeRateLineItem,
  extractDocumentedAudioTokensPerSecond,
  extractDocumentedRegionalEuSurcharge,
  makeMissingLineItem,
  makeRateOptionId,
  validateNonNegativeNumber,
  validateRateCompatibility,
  type CostLineItem,
  type MultimodalCalculationResult,
  type MultimodalToolModelData,
} from './multimodalPricingEngine.ts';

export const AUDIO_VOICE_MODES = ['stt', 'tts', 'audio_gen', 'audio_tokens'] as const;
export type AudioVoiceMode = (typeof AUDIO_VOICE_MODES)[number];

export const MAX_AUDIO_REQUESTS_PER_DAY = 10_000_000;
export const MAX_AUDIO_MINUTES_PER_REQUEST = 1_440;
export const MAX_AUDIO_SECONDS_PER_REQUEST = 86_400;
export const MAX_CHARS_PER_REQUEST = 10_000_000;
export const MAX_AUDIO_TOKENS_PER_REQUEST = 10_000_000;
export const MAX_ITEMS_PER_DAY = 1_000_000;

export interface AudioVoiceInputs {
  mode: AudioVoiceMode;
  requestsPerDay: number;
  /** Audio input duration in minutes/request (STT per-minute, or Gemini Live per-minute mode, or Gemini STT documented 25 tok/s). */
  audioInputMinutesPerRequest: number;
  /** Audio output duration in seconds/request (Gemini TTS documented 25 tok/s, or per-second audio gen, or Gemini Live per-minute output). */
  audioOutputSecondsPerRequest: number;
  /** Character count per request (strictly for per_1m_chars TTS models). */
  charactersPerRequest: number;
  /** Explicit audio input tokens per request (token-billed STT and duplex audio-token models). */
  audioInputTokensPerRequest: number;
  /** Explicit audio output tokens per request (token-billed TTS and duplex audio-token models). */
  audioOutputTokensPerRequest: number;
  /** Optional text prompt input tokens per request (token-billed TTS, STT prompt, or duplex text input). */
  textInputTokensPerRequest: number;
  /** Optional text output tokens per request (transcript output tokens on STT or text output on duplex). */
  textOutputTokensPerRequest: number;
  /** Generated clips or songs per day (strictly for per_clip / per_song audio generation). */
  itemsPerDay: number;
  /** Selected pricing tier / schedule option ID (e.g. Deepgram PAYG vs Growth, Gemini Intro vs 2027-01-01 Standard). */
  rateOptionId: string;
  /**
   * For models with BOTH explicit token rates AND documented duration billing/conversion
   * (e.g. Gemini Transcribe / Gemini TTS 25 audio tok/sec, or Gemini Live verified per-minute rates):
   * lets user pick 'tokens' vs 'duration'. Ignored for models without documented duration rules!
   */
  inputBasis: 'tokens' | 'duration';
  /** Applies documented +10% Regional EU surcharge ONLY when explicitly documented on the model. */
  applyRegionalEuSurcharge: boolean;
}

export const DEFAULT_AUDIO_VOICE_INPUTS: AudioVoiceInputs = {
  mode: 'stt',
  requestsPerDay: 200,
  audioInputMinutesPerRequest: 3,
  audioOutputSecondsPerRequest: 30,
  charactersPerRequest: 1_500,
  audioInputTokensPerRequest: 4_500,
  audioOutputTokensPerRequest: 750,
  textInputTokensPerRequest: 250,
  textOutputTokensPerRequest: 500,
  itemsPerDay: 50,
  rateOptionId: '',
  inputBasis: 'duration',
  applyRegionalEuSurcharge: false,
};

export interface AudioVoicePreset {
  id: string;
  mode: AudioVoiceMode;
  label: string;
  description: string;
  inputs: Partial<AudioVoiceInputs>;
}

export const AUDIO_VOICE_PRESETS: readonly AudioVoicePreset[] = [
  {
    id: 'stt-calls',
    mode: 'stt',
    label: 'Support Call Transcription',
    description: '200 calls/day × 5 min audio, 600 transcript output tokens',
    inputs: {
      mode: 'stt',
      requestsPerDay: 200,
      audioInputMinutesPerRequest: 5,
      audioInputTokensPerRequest: 7_500,
      textOutputTokensPerRequest: 600,
      textInputTokensPerRequest: 0,
    },
  },
  {
    id: 'tts-narration',
    mode: 'tts',
    label: 'Article / Voice Assistant TTS',
    description: '500 responses/day × 1,200 chars (or 300 text in / 750 audio out tok)',
    inputs: {
      mode: 'tts',
      requestsPerDay: 500,
      charactersPerRequest: 1_200,
      audioOutputSecondsPerRequest: 30,
      textInputTokensPerRequest: 300,
      audioOutputTokensPerRequest: 750,
    },
  },
  {
    id: 'music-studio',
    mode: 'audio_gen',
    label: 'Soundtrack Generation',
    description: '50 songs or clips generated per day',
    inputs: {
      mode: 'audio_gen',
      itemsPerDay: 50,
    },
  },
  {
    id: 'voice-agent',
    mode: 'audio_tokens',
    label: 'Realtime Voice Agent',
    description: '100 sessions/day × 3 min in / 2 min out (or 4.5K/3K audio tokens)',
    inputs: {
      mode: 'audio_tokens',
      requestsPerDay: 100,
      audioInputMinutesPerRequest: 3,
      audioOutputSecondsPerRequest: 120,
      audioInputTokensPerRequest: 4_500,
      audioOutputTokensPerRequest: 3_000,
      textInputTokensPerRequest: 200,
      textOutputTokensPerRequest: 200,
    },
  },
];

export type AudioModelBillingKind =
  | 'stt_per_minute'
  | 'stt_per_second'
  | 'stt_tokens'
  | 'tts_per_1m_chars'
  | 'tts_tokens'
  | 'audio_gen_per_song'
  | 'audio_gen_per_clip'
  | 'audio_gen_per_second'
  | 'audio_gen_per_minute'
  | 'duplex_audio_tokens';

export interface AudioRateTierOption {
  id: string;
  label: string;
  pricingTier: string;
  effectiveDate: string | null;
  primaryRate: StructuredPriceRate;
  companionTextInputRate: StructuredPriceRate | null;
  companionTextOutputRate: StructuredPriceRate | null;
}

export interface AudioModelInspection {
  supportedModes: AudioVoiceMode[];
  primaryMode: AudioVoiceMode | null;
  billingKind: AudioModelBillingKind | null;
  tierOptions: AudioRateTierOption[];
  audioInputTokenRate: StructuredPriceRate | null;
  audioOutputTokenRate: StructuredPriceRate | null;
  textInputTokenRate: StructuredPriceRate | null;
  textOutputTokenRate: StructuredPriceRate | null;
  perMinuteInputRate: StructuredPriceRate | null;
  perMinuteOutputRate: StructuredPriceRate | null;
  documentedAudioTokensPerSecond: number | null;
  supportsDurationBasis: boolean;
  supportsTokenBasis: boolean;
  regionalEuSurcharge: number | null;
}

export interface AudioVoiceMetrics {
  mode: AudioVoiceMode;
  billingKind: AudioModelBillingKind | null;
  effectiveBasis: 'tokens' | 'duration' | 'characters' | 'items' | null;
  selectedOptionId: string | null;
  selectedOptionLabel: string | null;
  documentedAudioTokensPerSecond: number | null;
  regionalEuSurchargeRate: number | null;
  regionalEuApplied: boolean;
  costPerRequestOrItemUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  dailyVolumeSummary: string;
  monthlyVolumeSummary: string;
}

export type AudioVoiceCalculationResult = MultimodalCalculationResult<AudioVoiceMetrics>;

export interface AudioComparisonRow {
  slug: string;
  name: string;
  provider: string;
  billingKind: AudioModelBillingKind | null;
  primaryRateLabel: string;
  effectiveBasis: AudioVoiceMetrics['effectiveBasis'];
  costPerRequestOrItemUsd: number | null;
  dailyCostUsd: number | null;
  monthlyCostUsd: number | null;
  status: AudioVoiceCalculationResult['status'];
}

/**
 * Classifies an audio_voice catalog model strictly using canonical modalities
 * (speechRecognition, speechGeneration) and verified structured rate units.
 */
export function inspectAudioVoiceModel(model: MultimodalToolModelData): AudioModelInspection {
  const usable = model.rates.filter((r) => validateRateCompatibility(r, 'audio_voice').ok);

  const sttSupported = model.modalities.speechRecognition === 'supported';
  const ttsSupported = model.modalities.speechGeneration === 'supported';

  const audioInRates = usable.filter((r) => r.unit === 'per_1m_audio_input_tokens');
  const audioOutRates = usable.filter((r) => r.unit === 'per_1m_audio_output_tokens');
  const textInRates = usable.filter((r) => r.unit === 'per_1m_input_tokens');
  const textOutRates = usable.filter((r) => r.unit === 'per_1m_output_tokens');
  const perMinRates = usable.filter((r) => r.unit === 'per_minute');
  const perSecRates = usable.filter((r) => r.unit === 'per_second');
  const perCharRates = usable.filter((r) => r.unit === 'per_1m_chars');
  const perSongRates = usable.filter((r) => r.unit === 'per_song');
  const perClipRates = usable.filter((r) => r.unit === 'per_clip');

  const hasDuplexAudioTokens = audioInRates.length > 0 && audioOutRates.length > 0;

  let primaryMode: AudioVoiceMode | null = null;
  const supportedModes: AudioVoiceMode[] = [];

  if (hasDuplexAudioTokens) {
    primaryMode = 'audio_tokens';
    supportedModes.push('audio_tokens');
  } else if (sttSupported && ttsSupported && perMinRates.length > 0) {
    primaryMode = 'audio_tokens';
    supportedModes.push('audio_tokens');
  } else if (sttSupported) {
    primaryMode = 'stt';
    supportedModes.push('stt');
  } else if (ttsSupported) {
    primaryMode = 'tts';
    supportedModes.push('tts');
  } else if (perSongRates.length > 0 || perClipRates.length > 0 || perSecRates.length > 0 || perMinRates.length > 0) {
    primaryMode = 'audio_gen';
    supportedModes.push('audio_gen');
  }

  let billingKind: AudioModelBillingKind | null = null;
  const tierOptions: AudioRateTierOption[] = [];

  if (primaryMode === 'audio_tokens') {
    const primaryDuplexRate = audioInRates[0] ?? perMinRates[0] ?? null;
    if (primaryDuplexRate) {
      billingKind = 'duplex_audio_tokens';
      tierOptions.push({
        id: makeRateOptionId(primaryDuplexRate, 0),
        label: primaryDuplexRate.pricingTier || 'Standard',
        pricingTier: primaryDuplexRate.pricingTier || 'Standard',
        effectiveDate: primaryDuplexRate.effectiveDate ?? null,
        primaryRate: primaryDuplexRate,
        companionTextInputRate: textInRates[0] ?? null,
        companionTextOutputRate: textOutRates[0] ?? null,
      });
    }
  } else if (primaryMode === 'stt') {
    if (perMinRates.length > 0) {
      billingKind = 'stt_per_minute';
      perMinRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.pricingTier && !rate.metric.includes(rate.pricingTier) ? `${rate.metric} — ${rate.pricingTier}` : rate.metric,
          pricingTier: rate.pricingTier || rate.metric,
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: textInRates[0] ?? null,
          companionTextOutputRate: textOutRates[0] ?? null,
        });
      });
    } else if (perSecRates.length > 0) {
      billingKind = 'stt_per_second';
      perSecRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.pricingTier || rate.metric,
          pricingTier: rate.pricingTier || rate.metric,
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: textInRates[0] ?? null,
          companionTextOutputRate: textOutRates[0] ?? null,
        });
      });
    } else if (audioInRates.length > 0) {
      billingKind = 'stt_tokens';
      audioInRates.forEach((rate, idx) => {
        const tierKey = rate.pricingTier || 'Standard';
        const effKey = rate.effectiveDate ?? null;
        const matchingTextIn =
          textInRates.find(
            (r) => (r.pricingTier || 'Standard') === tierKey && (r.effectiveDate ?? null) === effKey
          ) ??
          textInRates.find((r) => (r.effectiveDate ?? null) === effKey) ??
          textInRates.find((r) => (r.pricingTier || 'Standard') === tierKey) ??
          textInRates[0] ??
          null;
        const matchingTextOut =
          textOutRates.find(
            (r) => (r.pricingTier || 'Standard') === tierKey && (r.effectiveDate ?? null) === effKey
          ) ??
          textOutRates.find((r) => (r.effectiveDate ?? null) === effKey) ??
          textOutRates.find((r) => (r.pricingTier || 'Standard') === tierKey) ??
          textOutRates[0] ??
          null;
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: tierKey,
          pricingTier: tierKey,
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: matchingTextIn,
          companionTextOutputRate: matchingTextOut,
        });
      });
    }
  } else if (primaryMode === 'tts') {
    if (perCharRates.length > 0) {
      billingKind = 'tts_per_1m_chars';
      perCharRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.pricingTier && !rate.metric.includes(rate.pricingTier) ? `${rate.metric} — ${rate.pricingTier}` : rate.metric,
          pricingTier: rate.pricingTier || rate.metric,
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: null,
          companionTextOutputRate: null,
        });
      });
    } else if (audioOutRates.length > 0) {
      billingKind = 'tts_tokens';
      audioOutRates.forEach((rate, idx) => {
        const tierKey = rate.pricingTier || 'Standard';
        const effKey = rate.effectiveDate ?? null;
        const matchingTextIn =
          textInRates.find(
            (r) => (r.pricingTier || 'Standard') === tierKey && (r.effectiveDate ?? null) === effKey
          ) ??
          textInRates.find((r) => (r.effectiveDate ?? null) === effKey) ??
          textInRates.find((r) => (r.pricingTier || 'Standard') === tierKey) ??
          textInRates[0] ??
          null;
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.effectiveDate ? `${tierKey}` : tierKey,
          pricingTier: tierKey,
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: matchingTextIn,
          companionTextOutputRate: null,
        });
      });
    }
  } else if (primaryMode === 'audio_gen') {
    if (perSongRates.length > 0) {
      billingKind = 'audio_gen_per_song';
      perSongRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.metric,
          pricingTier: rate.pricingTier || 'Standard',
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: null,
          companionTextOutputRate: null,
        });
      });
    } else if (perClipRates.length > 0) {
      billingKind = 'audio_gen_per_clip';
      perClipRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.metric,
          pricingTier: rate.pricingTier || 'Standard',
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: null,
          companionTextOutputRate: null,
        });
      });
    } else if (perSecRates.length > 0) {
      billingKind = 'audio_gen_per_second';
      perSecRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.metric,
          pricingTier: rate.pricingTier || 'Standard',
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: null,
          companionTextOutputRate: null,
        });
      });
    } else if (perMinRates.length > 0) {
      billingKind = 'audio_gen_per_minute';
      perMinRates.forEach((rate, idx) => {
        tierOptions.push({
          id: makeRateOptionId(rate, idx),
          label: rate.metric,
          pricingTier: rate.pricingTier || 'Standard',
          effectiveDate: rate.effectiveDate ?? null,
          primaryRate: rate,
          companionTextInputRate: null,
          companionTextOutputRate: null,
        });
      });
    }
  }

  // Documented per-minute input/output equivalents on duplex models (e.g. Gemini Live 1)
  const perMinuteInputRate =
    primaryMode === 'audio_tokens'
      ? perMinRates.find((r) => /\binput\b/i.test(`${r.metric} ${r.pricingTier ?? ''}`)) ?? null
      : null;
  const perMinuteOutputRate =
    primaryMode === 'audio_tokens'
      ? perMinRates.find((r) => /\boutput\b/i.test(`${r.metric} ${r.pricingTier ?? ''}`)) ?? null
      : null;

  // Documented audio tokens/sec conversion (ONLY when explicitly written in rate conditions!)
  const documentedAudioTokensPerSecond =
    usable.map((r) => extractDocumentedAudioTokensPerSecond(r)).find((v) => v !== null) ?? null;

  const supportsDurationBasis =
    billingKind === 'stt_per_minute' ||
    billingKind === 'stt_per_second' ||
    billingKind === 'audio_gen_per_second' ||
    billingKind === 'audio_gen_per_minute' ||
    (billingKind === 'stt_tokens' && documentedAudioTokensPerSecond !== null) ||
    (billingKind === 'tts_tokens' && documentedAudioTokensPerSecond !== null) ||
    (billingKind === 'duplex_audio_tokens' &&
      perMinuteInputRate !== null &&
      perMinuteOutputRate !== null);

  const supportsTokenBasis =
    billingKind === 'stt_tokens' ||
    billingKind === 'tts_tokens' ||
    (billingKind === 'duplex_audio_tokens' && hasDuplexAudioTokens);

  const regionalEuSurcharge =
    usable
      .map((r) => extractDocumentedRegionalEuSurcharge(r, model.scheduleConditions))
      .find((v) => v !== null) ?? null;

  return {
    supportedModes,
    primaryMode,
    billingKind,
    tierOptions,
    audioInputTokenRate: audioInRates[0] ?? null,
    audioOutputTokenRate: audioOutRates[0] ?? null,
    textInputTokenRate: textInRates[0] ?? null,
    textOutputTokenRate: textOutRates[0] ?? null,
    perMinuteInputRate,
    perMinuteOutputRate,
    documentedAudioTokensPerSecond,
    supportsDurationBasis,
    supportsTokenBasis,
    regionalEuSurcharge,
  };
}

const ISO_YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Pure, deterministic schedule selector for models with dated rate transitions
 * (e.g., introductory rates valid through `2026-12-31` and standard rates
 * effective `2027-01-01`).
 *
 * Strictly compares ISO calendar dates (`YYYY-MM-DD`) lexicographically — never
 * reads build-time clocks or local client timezones. When `asOfDateYmd` is
 * omitted or invalid, returns `tierOptions[0]` deterministically.
 */
export function resolveAudioScheduleForDate(
  tierOptions: readonly AudioRateTierOption[],
  asOfDateYmd?: string | null
): AudioRateTierOption | null {
  if (tierOptions.length === 0) return null;
  if (!asOfDateYmd || !ISO_YMD_PATTERN.test(asOfDateYmd)) {
    return tierOptions[0];
  }

  // Pick the latest dated option whose effectiveDate <= asOfDateYmd; otherwise fall back
  // to the introductory/undated baseline option.
  let bestDated: AudioRateTierOption | null = null;
  for (const opt of tierOptions) {
    if (opt.effectiveDate && ISO_YMD_PATTERN.test(opt.effectiveDate) && opt.effectiveDate <= asOfDateYmd) {
      if (!bestDated || (bestDated.effectiveDate ?? '') < opt.effectiveDate) {
        bestDated = opt;
      }
    }
  }
  if (bestDated) return bestDated;

  const baseline = tierOptions.find((opt) => !opt.effectiveDate);
  return baseline ?? tierOptions[0];
}

export function isEligibleAudioVoiceModel(
  model: MultimodalToolModelData,
  mode?: AudioVoiceMode
): boolean {
  if (model.category !== 'audio_voice') return false;
  if (model.readiness.status !== 'ready') return false;
  const info = inspectAudioVoiceModel(model);
  if (!info.primaryMode || info.tierOptions.length === 0) return false;
  return mode ? info.supportedModes.includes(mode) : true;
}

export function calculateAudioVoiceCost(
  model: MultimodalToolModelData,
  inputs: AudioVoiceInputs,
  options?: { asOfDateYmd?: string | null }
): AudioVoiceCalculationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disclosures: string[] = [
    'Speech-to-text (STT), text-to-speech (TTS), music/audio generation, and duplex audio-token models are evaluated strictly in their documented billing units.',
    'Undocumented conversions between characters, tokens, and audio duration are never invented; duration-to-token conversion is offered only when the provider explicitly documents a fixed rate (for example, 25 audio tokens/sec on Gemini audio models).',
    'Monthly projections use a standard 30-day month.',
  ];

  if (!AUDIO_VOICE_MODES.includes(inputs.mode)) {
    errors.push(`Unsupported audio calculator mode "${String(inputs.mode)}".`);
  }

  const vReq = validateNonNegativeNumber(inputs.requestsPerDay, 'Requests / sessions per day', MAX_AUDIO_REQUESTS_PER_DAY);
  const vInMin = validateNonNegativeNumber(
    inputs.audioInputMinutesPerRequest,
    'Audio input duration (minutes)',
    MAX_AUDIO_MINUTES_PER_REQUEST
  );
  const vOutSec = validateNonNegativeNumber(
    inputs.audioOutputSecondsPerRequest,
    'Audio output duration (seconds)',
    MAX_AUDIO_SECONDS_PER_REQUEST
  );
  const vChars = validateNonNegativeNumber(
    inputs.charactersPerRequest,
    'Characters per request',
    MAX_CHARS_PER_REQUEST
  );
  const vAudInTok = validateNonNegativeNumber(
    inputs.audioInputTokensPerRequest,
    'Audio input tokens per request',
    MAX_AUDIO_TOKENS_PER_REQUEST
  );
  const vAudOutTok = validateNonNegativeNumber(
    inputs.audioOutputTokensPerRequest,
    'Audio output tokens per request',
    MAX_AUDIO_TOKENS_PER_REQUEST
  );
  const vTxtInTok = validateNonNegativeNumber(
    inputs.textInputTokensPerRequest,
    'Text input tokens per request',
    MAX_AUDIO_TOKENS_PER_REQUEST
  );
  const vTxtOutTok = validateNonNegativeNumber(
    inputs.textOutputTokensPerRequest,
    'Text output tokens per request',
    MAX_AUDIO_TOKENS_PER_REQUEST
  );
  const vItems = validateNonNegativeNumber(inputs.itemsPerDay, 'Clips or songs per day', MAX_ITEMS_PER_DAY);

  for (const r of [vReq, vInMin, vOutSec, vChars, vAudInTok, vAudOutTok, vTxtInTok, vTxtOutTok, vItems]) {
    if (!r.ok && r.error) errors.push(r.error);
  }

  const info = inspectAudioVoiceModel(model);
  const emptyMetrics: AudioVoiceMetrics = {
    mode: inputs.mode,
    billingKind: info.billingKind,
    effectiveBasis: null,
    selectedOptionId: null,
    selectedOptionLabel: null,
    documentedAudioTokensPerSecond: info.documentedAudioTokensPerSecond,
    regionalEuSurchargeRate: info.regionalEuSurcharge,
    regionalEuApplied: false,
    costPerRequestOrItemUsd: null,
    dailyCostUsd: null,
    monthlyCostUsd: null,
    dailyVolumeSummary: 'N/A',
    monthlyVolumeSummary: 'N/A',
  };

  if (errors.length > 0) {
    return {
      status: 'invalid_input',
      category: 'audio_voice',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors,
      warnings,
      disclosures,
      lineItems: [],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  if (!isEligibleAudioVoiceModel(model, inputs.mode) || !info.billingKind || info.tierOptions.length === 0) {
    return {
      status: 'unavailable',
      category: 'audio_voice',
      modelSlug: model.slug,
      modelName: model.name,
      provider: model.provider,
      errors: [],
      warnings: [
        `${model.name} is not eligible for ${inputs.mode} mode (verified mode: ${info.primaryMode ?? 'none'}).`,
      ],
      disclosures,
      lineItems: [
        makeMissingLineItem({
          id: 'audio-unavailable',
          label: 'Audio / voice pricing',
          category: 'audio_voice',
          quantity: null,
          quantityUnit: 'units',
          note: `Model does not have verified ${inputs.mode} pricing rates.`,
          status: 'unsupported',
        }),
      ],
      oneTimeCostUsd: null,
      dailyCostUsd: null,
      monthlyCostUsd: null,
      hasUnknownComponents: true,
      evidence: buildMultimodalEvidence(model, []),
      metrics: emptyMetrics,
    };
  }

  const selectedOpt =
    (inputs.rateOptionId ? info.tierOptions.find((o) => o.id === inputs.rateOptionId) : null) ??
    resolveAudioScheduleForDate(info.tierOptions, options?.asOfDateYmd) ??
    info.tierOptions[0];

  const regionalEuRate = info.regionalEuSurcharge;
  const regionalEuApplied = Boolean(inputs.applyRegionalEuSurcharge && regionalEuRate !== null);
  const euMult = regionalEuApplied && regionalEuRate !== null ? 1 + regionalEuRate : 1;

  const monthlyRequests = vReq.value * DAYS_PER_MONTH;
  const monthlyItems = vItems.value * DAYS_PER_MONTH;
  const lineItems: CostLineItem[] = [];
  const usedRates: StructuredPriceRate[] = [];

  let effectiveBasis: AudioVoiceMetrics['effectiveBasis'] = null;
  let dailyVolumeSummary = '';
  let monthlyVolumeSummary = '';
  let denominatorPerMonth = monthlyRequests;

  const kind = info.billingKind;

  if (kind === 'stt_per_minute') {
    effectiveBasis = 'duration';
    const dailyMinutes = vReq.value * vInMin.value;
    const monthlyMinutes = dailyMinutes * DAYS_PER_MONTH;
    dailyVolumeSummary = `${dailyMinutes.toLocaleString('en-US', { maximumFractionDigits: 2 })} audio min / day`;
    monthlyVolumeSummary = `${monthlyMinutes.toLocaleString('en-US', { maximumFractionDigits: 2 })} audio min / 30d`;

    const sttLine = computeRateLineItem({
      id: 'stt-audio-minutes',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyMinutes,
      allowedUnits: ['per_minute'],
      rateMultiplier: euMult,
      note: `${vReq.value.toLocaleString('en-US')} req/day × ${vInMin.value} min × 30 days`,
    });
    lineItems.push(sttLine);
    usedRates.push(selectedOpt.primaryRate);

    if (selectedOpt.companionTextOutputRate && vTxtOutTok.value > 0) {
      const txtOutLine = computeRateLineItem({
        id: 'stt-text-output',
        label: 'Transcript / text output tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: selectedOpt.companionTextOutputRate,
        quantity: monthlyRequests * vTxtOutTok.value,
        allowedUnits: ['per_1m_output_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtOutLine);
      usedRates.push(selectedOpt.companionTextOutputRate);
    }
  } else if (kind === 'stt_per_second') {
    effectiveBasis = 'duration';
    const dailySeconds = vReq.value * vInMin.value * 60;
    const monthlySeconds = dailySeconds * DAYS_PER_MONTH;
    dailyVolumeSummary = `${dailySeconds.toLocaleString('en-US', { maximumFractionDigits: 1 })} audio sec / day`;
    monthlyVolumeSummary = `${monthlySeconds.toLocaleString('en-US', { maximumFractionDigits: 1 })} audio sec / 30d`;

    const sttLine = computeRateLineItem({
      id: 'stt-audio-seconds',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlySeconds,
      allowedUnits: ['per_second'],
      rateMultiplier: euMult,
    });
    lineItems.push(sttLine);
    usedRates.push(selectedOpt.primaryRate);
  } else if (kind === 'stt_tokens') {
    const useDocumentedDuration =
      inputs.inputBasis === 'duration' && info.documentedAudioTokensPerSecond !== null;
    effectiveBasis = useDocumentedDuration ? 'duration' : 'tokens';

    const audioTokensPerReq = useDocumentedDuration
      ? vInMin.value * 60 * info.documentedAudioTokensPerSecond!
      : vAudInTok.value;

    const monthlyAudioTokens = monthlyRequests * audioTokensPerReq;
    dailyVolumeSummary = useDocumentedDuration
      ? `${(vReq.value * vInMin.value).toLocaleString('en-US', { maximumFractionDigits: 2 })} min/day (${(vReq.value * audioTokensPerReq).toLocaleString('en-US')} audio tok)`
      : `${(vReq.value * audioTokensPerReq).toLocaleString('en-US')} audio in tok / day`;
    monthlyVolumeSummary = `${(monthlyAudioTokens / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 3 })}M audio in tokens / 30d`;

    const audLine = computeRateLineItem({
      id: 'stt-audio-input-tokens',
      label: 'Audio input tokens (30 days)',
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyAudioTokens,
      allowedUnits: ['per_1m_audio_input_tokens'],
      rateMultiplier: euMult,
      note: useDocumentedDuration
        ? `Using documented ${info.documentedAudioTokensPerSecond} audio tokens/sec (${vInMin.value} min = ${audioTokensPerReq.toLocaleString('en-US')} tokens/req)`
        : 'Explicit audio input token count',
    });
    lineItems.push(audLine);
    usedRates.push(selectedOpt.primaryRate);

    if (selectedOpt.companionTextInputRate && vTxtInTok.value > 0) {
      const txtInLine = computeRateLineItem({
        id: 'stt-prompt-text-input',
        label: 'Prompt text input tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: selectedOpt.companionTextInputRate,
        quantity: monthlyRequests * vTxtInTok.value,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtInLine);
      usedRates.push(selectedOpt.companionTextInputRate);
    }

    if (selectedOpt.companionTextOutputRate) {
      const txtOutLine = computeRateLineItem({
        id: 'stt-transcript-text-output',
        label: 'Transcript text output tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: selectedOpt.companionTextOutputRate,
        quantity: monthlyRequests * vTxtOutTok.value,
        allowedUnits: ['per_1m_output_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtOutLine);
      usedRates.push(selectedOpt.companionTextOutputRate);
    }
  } else if (kind === 'tts_per_1m_chars') {
    effectiveBasis = 'characters';
    const dailyChars = vReq.value * vChars.value;
    const monthlyChars = dailyChars * DAYS_PER_MONTH;
    dailyVolumeSummary = `${dailyChars.toLocaleString('en-US')} chars / day`;
    monthlyVolumeSummary = `${(monthlyChars / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 3 })}M chars / 30d`;

    const charLine = computeRateLineItem({
      id: 'tts-characters',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyChars,
      allowedUnits: ['per_1m_chars'],
      rateMultiplier: euMult,
      note: `${vReq.value.toLocaleString('en-US')} req/day × ${vChars.value.toLocaleString('en-US')} chars × 30 days`,
    });
    lineItems.push(charLine);
    usedRates.push(selectedOpt.primaryRate);
  } else if (kind === 'tts_tokens') {
    const useDocumentedDuration =
      inputs.inputBasis === 'duration' && info.documentedAudioTokensPerSecond !== null;
    effectiveBasis = useDocumentedDuration ? 'duration' : 'tokens';

    const audioOutTokensPerReq = useDocumentedDuration
      ? vOutSec.value * info.documentedAudioTokensPerSecond!
      : vAudOutTok.value;

    const monthlyAudioOutTokens = monthlyRequests * audioOutTokensPerReq;
    dailyVolumeSummary = useDocumentedDuration
      ? `${(vReq.value * vOutSec.value).toLocaleString('en-US', { maximumFractionDigits: 1 })} sec/day (${(vReq.value * audioOutTokensPerReq).toLocaleString('en-US')} audio out tok)`
      : `${(vReq.value * audioOutTokensPerReq).toLocaleString('en-US')} audio out tok / day`;
    monthlyVolumeSummary = `${(monthlyAudioOutTokens / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 3 })}M audio out tokens / 30d`;

    if (selectedOpt.companionTextInputRate) {
      const txtInLine = computeRateLineItem({
        id: 'tts-text-input-tokens',
        label: `Text input tokens — ${selectedOpt.pricingTier} (30 days)`,
        expectedCategory: 'audio_voice',
        rate: selectedOpt.companionTextInputRate,
        quantity: monthlyRequests * vTxtInTok.value,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtInLine);
      usedRates.push(selectedOpt.companionTextInputRate);
    }

    const audOutLine = computeRateLineItem({
      id: 'tts-audio-output-tokens',
      label: `Audio output tokens — ${selectedOpt.pricingTier} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyAudioOutTokens,
      allowedUnits: ['per_1m_audio_output_tokens'],
      rateMultiplier: euMult,
      note: useDocumentedDuration
        ? `Using documented ${info.documentedAudioTokensPerSecond} audio tokens/sec (${vOutSec.value}s = ${audioOutTokensPerReq.toLocaleString('en-US')} tokens/req)`
        : 'Explicit audio output token count',
    });
    lineItems.push(audOutLine);
    usedRates.push(selectedOpt.primaryRate);
  } else if (kind === 'audio_gen_per_song' || kind === 'audio_gen_per_clip') {
    effectiveBasis = 'items';
    denominatorPerMonth = monthlyItems;
    const itemNoun = kind === 'audio_gen_per_song' ? 'songs' : 'clips';
    dailyVolumeSummary = `${vItems.value.toLocaleString('en-US')} ${itemNoun} / day`;
    monthlyVolumeSummary = `${monthlyItems.toLocaleString('en-US')} ${itemNoun} / 30d`;

    const itemLine = computeRateLineItem({
      id: 'audio-gen-items',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyItems,
      allowedUnits: [kind === 'audio_gen_per_song' ? 'per_song' : 'per_clip'],
      rateMultiplier: euMult,
      note: `${vItems.value.toLocaleString('en-US')} ${itemNoun}/day × 30 days`,
    });
    lineItems.push(itemLine);
    usedRates.push(selectedOpt.primaryRate);
  } else if (kind === 'audio_gen_per_second' || kind === 'audio_gen_per_minute') {
    effectiveBasis = 'duration';
    const isPerSec = kind === 'audio_gen_per_second';
    const monthlyQty = isPerSec
      ? monthlyRequests * vOutSec.value
      : (monthlyRequests * vOutSec.value) / 60;
    dailyVolumeSummary = `${(vReq.value * vOutSec.value).toLocaleString('en-US')} audio sec / day`;
    monthlyVolumeSummary = `${monthlyQty.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${isPerSec ? 'sec' : 'min'} / 30d`;

    const genLine = computeRateLineItem({
      id: 'audio-gen-duration',
      label: `${selectedOpt.label} (30 days)`,
      expectedCategory: 'audio_voice',
      rate: selectedOpt.primaryRate,
      quantity: monthlyQty,
      allowedUnits: [isPerSec ? 'per_second' : 'per_minute'],
      rateMultiplier: euMult,
    });
    lineItems.push(genLine);
    usedRates.push(selectedOpt.primaryRate);
  } else if (kind === 'duplex_audio_tokens') {
    const useVerifiedPerMinute =
      info.perMinuteInputRate !== null &&
      info.perMinuteOutputRate !== null &&
      (inputs.inputBasis === 'duration' || !info.supportsTokenBasis);
    effectiveBasis = useVerifiedPerMinute ? 'duration' : 'tokens';

    if (useVerifiedPerMinute) {
      const monthlyInMin = monthlyRequests * vInMin.value;
      const monthlyOutMin = monthlyRequests * (vOutSec.value / 60);
      dailyVolumeSummary = `${(vReq.value * vInMin.value).toLocaleString('en-US', { maximumFractionDigits: 1 })} min in · ${(vReq.value * vOutSec.value / 60).toLocaleString('en-US', { maximumFractionDigits: 1 })} min out / day`;
      monthlyVolumeSummary = `${monthlyInMin.toLocaleString('en-US', { maximumFractionDigits: 1 })} min in · ${monthlyOutMin.toLocaleString('en-US', { maximumFractionDigits: 1 })} min out / 30d`;

      const inLine = computeRateLineItem({
        id: 'duplex-audio-in-min',
        label: 'Audio input (verified per-minute equivalent, 30 days)',
        expectedCategory: 'audio_voice',
        rate: info.perMinuteInputRate,
        quantity: monthlyInMin,
        allowedUnits: ['per_minute'],
        rateMultiplier: euMult,
      });
      const outLine = computeRateLineItem({
        id: 'duplex-audio-out-min',
        label: 'Audio output (verified per-minute equivalent, 30 days)',
        expectedCategory: 'audio_voice',
        rate: info.perMinuteOutputRate,
        quantity: monthlyOutMin,
        allowedUnits: ['per_minute'],
        rateMultiplier: euMult,
      });
      lineItems.push(inLine, outLine);
      usedRates.push(info.perMinuteInputRate!, info.perMinuteOutputRate!);
    } else {
      const monthlyAudIn = monthlyRequests * vAudInTok.value;
      const monthlyAudOut = monthlyRequests * vAudOutTok.value;
      dailyVolumeSummary = `${(vReq.value * vAudInTok.value).toLocaleString('en-US')} in · ${(vReq.value * vAudOutTok.value).toLocaleString('en-US')} out audio tok / day`;
      monthlyVolumeSummary = `${(monthlyAudIn / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}M in · ${(monthlyAudOut / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}M out audio tok / 30d`;

      const inLine = computeRateLineItem({
        id: 'duplex-audio-in-tokens',
        label: 'Audio input tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: info.audioInputTokenRate,
        quantity: monthlyAudIn,
        allowedUnits: ['per_1m_audio_input_tokens'],
        rateMultiplier: euMult,
      });
      const outLine = computeRateLineItem({
        id: 'duplex-audio-out-tokens',
        label: 'Audio output tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: info.audioOutputTokenRate,
        quantity: monthlyAudOut,
        allowedUnits: ['per_1m_audio_output_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(inLine, outLine);
      if (info.audioInputTokenRate) usedRates.push(info.audioInputTokenRate);
      if (info.audioOutputTokenRate) usedRates.push(info.audioOutputTokenRate);
    }

    if (info.textInputTokenRate && vTxtInTok.value > 0) {
      const txtIn = computeRateLineItem({
        id: 'duplex-text-in-tokens',
        label: 'Companion text input tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: info.textInputTokenRate,
        quantity: monthlyRequests * vTxtInTok.value,
        allowedUnits: ['per_1m_input_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtIn);
      usedRates.push(info.textInputTokenRate);
    }
    if (info.textOutputTokenRate && vTxtOutTok.value > 0) {
      const txtOut = computeRateLineItem({
        id: 'duplex-text-out-tokens',
        label: 'Companion text output tokens (30 days)',
        expectedCategory: 'audio_voice',
        rate: info.textOutputTokenRate,
        quantity: monthlyRequests * vTxtOutTok.value,
        allowedUnits: ['per_1m_output_tokens'],
        rateMultiplier: euMult,
      });
      lineItems.push(txtOut);
      usedRates.push(info.textOutputTokenRate);
    }
  }

  for (const r of usedRates) {
    for (const c of r.conditions) {
      if (c.label && !warnings.includes(c.label)) warnings.push(c.label);
    }
  }

  const hasUnknownLine = lineItems.length === 0 || lineItems.some((l) => l.costUsd === null);
  const rawMonthly = hasUnknownLine
    ? null
    : lineItems.reduce((sum, item) => sum + (item.costUsd ?? 0), 0);
  const monthlyCostUsd = rawMonthly !== null && Number.isFinite(rawMonthly) ? rawMonthly : null;
  const hasUnknown = hasUnknownLine || monthlyCostUsd === null;
  const dailyCostUsd = monthlyCostUsd !== null ? monthlyCostUsd / DAYS_PER_MONTH : null;
  const costPerRequestOrItemUsd =
    monthlyCostUsd !== null && denominatorPerMonth > 0
      ? monthlyCostUsd / denominatorPerMonth
      : monthlyCostUsd === 0
        ? 0
        : null;

  return {
    status: hasUnknown ? 'incomplete' : 'ok',
    category: 'audio_voice',
    modelSlug: model.slug,
    modelName: model.name,
    provider: model.provider,
    errors,
    warnings,
    disclosures,
    lineItems,
    oneTimeCostUsd: null,
    dailyCostUsd,
    monthlyCostUsd,
    hasUnknownComponents: hasUnknown,
    evidence: buildMultimodalEvidence(model, usedRates),
    metrics: {
      mode: inputs.mode,
      billingKind: kind,
      effectiveBasis,
      selectedOptionId: selectedOpt.id,
      selectedOptionLabel: selectedOpt.label,
      documentedAudioTokensPerSecond: info.documentedAudioTokensPerSecond,
      regionalEuSurchargeRate: regionalEuRate,
      regionalEuApplied,
      costPerRequestOrItemUsd,
      dailyCostUsd,
      monthlyCostUsd,
      dailyVolumeSummary,
      monthlyVolumeSummary,
    },
  };
}

export function compareAudioVoiceModels(
  models: readonly MultimodalToolModelData[],
  inputs: AudioVoiceInputs
): AudioComparisonRow[] {
  const rows: AudioComparisonRow[] = [];
  for (const model of models) {
    if (!isEligibleAudioVoiceModel(model, inputs.mode)) continue;
    const info = inspectAudioVoiceModel(model);
    const defaultOpt = info.tierOptions[0];
    const res = calculateAudioVoiceCost(model, { ...inputs, rateOptionId: defaultOpt.id });
    const rate = defaultOpt.primaryRate;
    const primaryRateLabel = `$${rate.amountUsd} (${rate.unit.replace(/_/g, ' ')})`;

    rows.push({
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      billingKind: info.billingKind,
      primaryRateLabel,
      effectiveBasis: res.metrics.effectiveBasis,
      costPerRequestOrItemUsd: res.metrics.costPerRequestOrItemUsd,
      dailyCostUsd: res.dailyCostUsd,
      monthlyCostUsd: res.monthlyCostUsd,
      status: res.status,
    });
  }
  return rows.sort((a, b) => {
    const aCost = a.monthlyCostUsd ?? Number.POSITIVE_INFINITY;
    const bCost = b.monthlyCostUsd ?? Number.POSITIVE_INFINITY;
    if (aCost !== bCost) return aCost - bCost;
    return a.name.localeCompare(b.name);
  });
}
