'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AudioLines, Headphones, Mic, Music, Radio, Sparkles } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import MultimodalModelSelector from '@/components/MultimodalModelSelector';
import MultimodalEvidencePanel from '@/components/MultimodalEvidencePanel';
import {
  AUDIO_VOICE_PRESETS,
  DEFAULT_AUDIO_VOICE_INPUTS,
  MAX_AUDIO_MINUTES_PER_REQUEST,
  MAX_AUDIO_REQUESTS_PER_DAY,
  MAX_AUDIO_SECONDS_PER_REQUEST,
  MAX_AUDIO_TOKENS_PER_REQUEST,
  MAX_CHARS_PER_REQUEST,
  MAX_ITEMS_PER_DAY,
  calculateAudioVoiceCost,
  compareAudioVoiceModels,
  inspectAudioVoiceModel,
  isEligibleAudioVoiceModel,
  type AudioVoiceInputs,
  type AudioVoiceMode,
} from '@/lib/audioVoiceCalculator';
import {
  formatMultimodalUsd,
  formatStructuredRatePrice,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';
import {
  AUDIO_VOICE_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';

interface AudioVoiceCalculatorClientProps {
  models: MultimodalToolModelData[];
  guideSlot?: React.ReactNode;
}

const MODE_TABS: ReadonlyArray<{
  id: AudioVoiceMode;
  label: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'stt', label: 'Speech-to-Text', subtitle: 'Transcription & audio recognition', Icon: Mic },
  { id: 'tts', label: 'Text-to-Speech', subtitle: 'Voice synthesis & narration', Icon: Headphones },
  { id: 'audio_gen', label: 'Audio & Music Gen', subtitle: 'Per-song & per-clip generation', Icon: Music },
  { id: 'audio_tokens', label: 'Realtime / Audio Tokens', subtitle: 'Duplex voice conversation', Icon: Radio },
];

export default function AudioVoiceCalculatorClient({ models, guideSlot }: AudioVoiceCalculatorClientProps) {
  const [inputs, setInputs] = useState<AudioVoiceInputs>(DEFAULT_AUDIO_VOICE_INPUTS);
  const [selectedSlug, setSelectedSlug] = useState<string>(() => {
    const firstStt = models.find((m) => isEligibleAudioVoiceModel(m, 'stt'));
    return firstStt?.slug ?? models[0]?.slug ?? '';
  });
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || typeof window === 'undefined' || !window.location.search) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        AUDIO_VOICE_PARAM_SCHEMA,
        DEFAULT_AUDIO_VOICE_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL query exceeded maximum length and was ignored.');
      } else {
        let nextInputs = parsed.hasInputParams ? { ...parsed.inputs } : { ...DEFAULT_AUDIO_VOICE_INPUTS };
        let resolvedModel = models.find((m) => isEligibleAudioVoiceModel(m, nextInputs.mode)) ?? models[0] ?? null;
        if (parsed.modelParamInvalid) {
          notices.push('Ignored invalid model parameter in URL.');
        } else if (parsed.modelSlug) {
          const matched = models.find((m) => m.slug === parsed.modelSlug);
          if (matched) {
            const info = inspectAudioVoiceModel(matched);
            setSelectedSlug(matched.slug);
            resolvedModel = matched;
            if (info.primaryMode && !info.supportedModes.includes(nextInputs.mode)) {
              nextInputs = { ...nextInputs, mode: info.primaryMode, rateOptionId: '' };
              notices.push(
                `Switched mode to match "${matched.name}" (${info.primaryMode}) because the requested mode is unsupported by this model.`
              );
            }
          } else {
            notices.push(
              `Model "${parsed.modelSlug}" is not in the verified audio & voice catalog; using default model.`
            );
          }
        }
        if (resolvedModel) {
          const info = inspectAudioVoiceModel(resolvedModel);
          if (
            nextInputs.rateOptionId &&
            !info.tierOptions.some((o) => o.id === nextInputs.rateOptionId)
          ) {
            nextInputs.rateOptionId = '';
            notices.push('Requested pricing schedule tier is not available on this model; using default schedule.');
          }
          if (nextInputs.applyRegionalEuSurcharge && info.regionalEuSurcharge === null) {
            nextInputs.applyRegionalEuSurcharge = false;
          }
        }
        if (parsed.hasInputParams || parsed.modelSlug) {
          setInputs(nextInputs);
        }
        if (parsed.ignoredInvalidParams.length > 0) {
          notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
        }
      }
      if (notices.length > 0) setUrlNotice(notices.join(' '));
    });
    return () => {
      cancelled = true;
    };
  }, [models]);

  const modeModels = useMemo(
    () => models.filter((m) => isEligibleAudioVoiceModel(m, inputs.mode)),
    [models, inputs.mode]
  );

  const selectedModel = useMemo(
    () => modeModels.find((m) => m.slug === selectedSlug) ?? modeModels[0] ?? null,
    [modeModels, selectedSlug]
  );

  const inspection = useMemo(
    () => (selectedModel ? inspectAudioVoiceModel(selectedModel) : null),
    [selectedModel]
  );

  const result = useMemo(
    () => (selectedModel ? calculateAudioVoiceCost(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const comparisonRows = useMemo(
    () => compareAudioVoiceModels(modeModels, inputs),
    [modeModels, inputs]
  );

  const handleModeChange = useCallback(
    (nextMode: AudioVoiceMode) => {
      const nextPool = models.filter((m) => isEligibleAudioVoiceModel(m, nextMode));
      setInputs((prev) => ({
        ...prev,
        mode: nextMode,
        rateOptionId: '',
        applyRegionalEuSurcharge: false,
      }));
      if (nextPool.length > 0) {
        setSelectedSlug(nextPool[0].slug);
      }
    },
    [models]
  );

  const handleModelChange = useCallback((slug: string) => {
    setSelectedSlug(slug);
    setInputs((prev) => ({ ...prev, rateOptionId: '', applyRegionalEuSurcharge: false }));
  }, []);

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/audio-voice-calculator',
      selectedModel?.slug ?? null,
      { ...inputs, rateOptionId: result?.metrics.selectedOptionId ?? '' },
      AUDIO_VOICE_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
  }, [selectedModel, inputs, result]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const res = result;
    return {
      toolId: 'audio-voice',
      toolTitle: 'Audio & Voice Cost Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      model: selectedModel
        ? {
            name: selectedModel.name,
            slug: selectedModel.slug,
            provider: selectedModel.provider,
          }
        : null,
      assumptions: [
        { label: 'Calculator mode', value: inputs.mode },
        { label: 'Billing kind', value: res?.metrics.billingKind ?? 'N/A' },
        { label: 'Selected tier / schedule', value: res?.metrics.selectedOptionLabel ?? 'N/A' },
        { label: 'Input basis', value: res?.metrics.effectiveBasis ?? 'N/A' },
        { label: 'Daily volume', value: res?.metrics.dailyVolumeSummary ?? 'N/A' },
        { label: 'Regional EU surcharge applied', value: Boolean(res?.metrics.regionalEuApplied) },
      ],
      results: [
        { label: 'Cost per request / item', value: res?.metrics.costPerRequestOrItemUsd ?? null, unit: 'USD' },
        { label: 'Daily estimated cost', value: res?.dailyCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly estimated cost (30 days)', value: res?.monthlyCostUsd ?? null, unit: 'USD / 30d' },
      ],
      sourceNote:
        'Verified catalog audio & voice schedules only. Transcription, speech synthesis, music generation, and duplex audio-token capabilities remain distinct; no undocumented character/token/duration conversions are applied.',
    };
  }, [getShareUrl, selectedModel, inputs, result]);

  const updateNum = (field: keyof AudioVoiceInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    setInputs((prev) => ({ ...prev, [field]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  if (!selectedModel || !inspection || !result) {
    return (
      <SiteShell currentPath="/tools/audio-voice-calculator">
        <div className="mx-auto max-w-4xl py-10 text-center text-sm text-slate-600">
          No verified audio or voice models are currently available in the catalog.
        </div>
      </SiteShell>
    );
  }

  const m = result.metrics;
  const kind = inspection.billingKind;
  const activeOption =
    inspection.tierOptions.find((o) => o.id === m.selectedOptionId) ?? inspection.tierOptions[0];
  const canToggleBasis = inspection.supportsDurationBasis && inspection.supportsTokenBasis;
  const modePresets = AUDIO_VOICE_PRESETS.filter((p) => p.mode === inputs.mode);

  return (
    <SiteShell currentPath="/tools/audio-voice-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-amber-100 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-800">
            <AudioLines className="h-4 w-4" aria-hidden="true" />
            <span>PromptBill · Audio &amp; Voice Calculator</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Audio &amp; Voice Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
            Dedicated billing modes for Speech-to-Text, Text-to-Speech, Music &amp; Audio
            Generation, and Duplex Audio-Token voice models across {models.length} verified models —
            with zero undocumented conversions between characters, tokens, and duration.
          </p>
        </header>

        {/* Distinct Mode Tabs */}
        <div
          role="tablist"
          aria-label="Audio and voice calculator modes"
          className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {MODE_TABS.map(({ id, label, subtitle, Icon }) => {
            const count = models.filter((mod) => isEligibleAudioVoiceModel(mod, id)).length;
            const active = inputs.mode === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleModeChange(id)}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-amber-500 bg-amber-50/80 shadow-xs ring-1 ring-amber-400/50'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={`mt-0.5 h-5 w-5 shrink-0 ${active ? 'text-amber-700' : 'text-slate-500'}`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-950">{label}</span>
                    <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                      {count}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">{subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>

        <CalculatorActionBar
          currentToolId="audio-voice"
          modelSlug={selectedModel.slug}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            <MultimodalModelSelector
              models={modeModels}
              selectedSlug={selectedModel.slug}
              onSelect={handleModelChange}
              label={`${MODE_TABS.find((t) => t.id === inputs.mode)?.label ?? 'Audio'} model`}
              getModelBadge={(mod) => {
                const info = inspectAudioVoiceModel(mod);
                if (info.documentedAudioTokensPerSecond) {
                  return `${info.documentedAudioTokensPerSecond} aud tok/s`;
                }
                if (info.perMinuteInputRate && info.perMinuteOutputRate) return 'Tokens or per-min';
                if (info.billingKind === 'tts_per_1m_chars') return 'Per 1M chars';
                if (info.billingKind === 'stt_per_minute') return 'Per minute';
                if (info.billingKind === 'audio_gen_per_song') return 'Per song';
                if (info.billingKind === 'audio_gen_per_clip') return 'Per clip';
                return 'Audio tokens';
              }}
            />

            {modePresets.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <Sparkles className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  <span>Mode preset</span>
                </div>
                {modePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setInputs((prev) => ({ ...prev, ...preset.inputs }))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-amber-500 hover:bg-amber-50/50"
                  >
                    <div className="text-xs font-bold text-slate-900">{preset.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{preset.description}</div>
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="text-sm font-bold text-slate-900">Mode-specific usage &amp; pricing</div>

              {inspection.tierOptions.length > 1 && (
                <div>
                  <label htmlFor="aud-tier" className="block text-xs font-semibold text-slate-700">
                    Verified pricing tier / schedule
                  </label>
                  <select
                    id="aud-tier"
                    value={activeOption.id}
                    onChange={(e) => setInputs((prev) => ({ ...prev, rateOptionId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {inspection.tierOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({formatStructuredRatePrice(opt.primaryRate)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {canToggleBasis && (
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Input measurement basis (both verified on {selectedModel.name})
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setInputs((prev) => ({ ...prev, inputBasis: 'duration' }))}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        inputs.inputBasis === 'duration'
                          ? 'border-amber-500 bg-amber-50 text-amber-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Audio duration
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputs((prev) => ({ ...prev, inputBasis: 'tokens' }))}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        inputs.inputBasis === 'tokens'
                          ? 'border-amber-500 bg-amber-50 text-amber-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Explicit tokens
                    </button>
                  </div>
                  {inspection.documentedAudioTokensPerSecond && (
                    <p className="mt-1 text-[11px] text-amber-900">
                      Duration mode uses the provider&apos;s documented{' '}
                      {inspection.documentedAudioTokensPerSecond} audio tokens/sec rate.
                    </p>
                  )}
                </div>
              )}

              {/* Per-song / per-clip controls */}
              {(kind === 'audio_gen_per_song' || kind === 'audio_gen_per_clip') && (
                <div>
                  <label htmlFor="aud-items" className="block text-xs font-semibold text-slate-700">
                    Generated {kind === 'audio_gen_per_song' ? 'songs' : '30-second clips'} / day
                  </label>
                  <input
                    id="aud-items"
                    type="number"
                    min={0}
                    max={MAX_ITEMS_PER_DAY}
                    step={5}
                    value={inputs.itemsPerDay}
                    onChange={(e) => updateNum('itemsPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              )}

              {/* Request-based controls for STT, TTS, Duplex, duration audio gen */}
              {kind !== 'audio_gen_per_song' && kind !== 'audio_gen_per_clip' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="aud-req" className="block text-xs font-semibold text-slate-700">
                      {inputs.mode === 'audio_tokens' ? 'Voice sessions / day' : 'Requests / day'}
                    </label>
                    <input
                      id="aud-req"
                      type="number"
                      min={0}
                      max={MAX_AUDIO_REQUESTS_PER_DAY}
                      step={50}
                      value={inputs.requestsPerDay}
                      onChange={(e) => updateNum('requestsPerDay', e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                    />
                  </div>

                  {/* STT duration input */}
                  {(kind === 'stt_per_minute' ||
                    kind === 'stt_per_second' ||
                    (kind === 'stt_tokens' && m.effectiveBasis === 'duration') ||
                    (kind === 'duplex_audio_tokens' && m.effectiveBasis === 'duration')) && (
                    <div>
                      <label htmlFor="aud-in-min" className="block text-xs font-semibold text-slate-700">
                        Input audio duration (min / req)
                      </label>
                      <input
                        id="aud-in-min"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_MINUTES_PER_REQUEST}
                        step={0.5}
                        value={inputs.audioInputMinutesPerRequest}
                        onChange={(e) => updateNum('audioInputMinutesPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Output audio duration (Gemini TTS documented 25 tok/s, Gemini Live per-min output, duration audio gen) */}
                  {((kind === 'tts_tokens' && m.effectiveBasis === 'duration') ||
                    (kind === 'duplex_audio_tokens' && m.effectiveBasis === 'duration') ||
                    kind === 'audio_gen_per_second' ||
                    kind === 'audio_gen_per_minute') && (
                    <div>
                      <label htmlFor="aud-out-sec" className="block text-xs font-semibold text-slate-700">
                        Output audio duration (sec / req)
                      </label>
                      <input
                        id="aud-out-sec"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_SECONDS_PER_REQUEST}
                        step={5}
                        value={inputs.audioOutputSecondsPerRequest}
                        onChange={(e) => updateNum('audioOutputSecondsPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Character-billed TTS */}
                  {kind === 'tts_per_1m_chars' && (
                    <div className="sm:col-span-2">
                      <label htmlFor="aud-chars" className="block text-xs font-semibold text-slate-700">
                        Input characters / request
                      </label>
                      <input
                        id="aud-chars"
                        type="number"
                        min={0}
                        max={MAX_CHARS_PER_REQUEST}
                        step={100}
                        value={inputs.charactersPerRequest}
                        onChange={(e) => updateNum('charactersPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Explicit audio input tokens */}
                  {((kind === 'stt_tokens' && m.effectiveBasis === 'tokens') ||
                    (kind === 'duplex_audio_tokens' && m.effectiveBasis === 'tokens')) && (
                    <div>
                      <label htmlFor="aud-in-tok" className="block text-xs font-semibold text-slate-700">
                        Audio input tokens / req
                      </label>
                      <input
                        id="aud-in-tok"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_TOKENS_PER_REQUEST}
                        step={250}
                        value={inputs.audioInputTokensPerRequest}
                        onChange={(e) => updateNum('audioInputTokensPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Explicit audio output tokens */}
                  {((kind === 'tts_tokens' && m.effectiveBasis === 'tokens') ||
                    (kind === 'duplex_audio_tokens' && m.effectiveBasis === 'tokens')) && (
                    <div>
                      <label htmlFor="aud-out-tok" className="block text-xs font-semibold text-slate-700">
                        Audio output tokens / req
                      </label>
                      <input
                        id="aud-out-tok"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_TOKENS_PER_REQUEST}
                        step={250}
                        value={inputs.audioOutputTokensPerRequest}
                        onChange={(e) => updateNum('audioOutputTokensPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Companion text input tokens */}
                  {(activeOption.companionTextInputRate !== null ||
                    (kind === 'duplex_audio_tokens' && inspection.textInputTokenRate !== null)) && (
                    <div>
                      <label htmlFor="aud-txt-in" className="block text-xs font-semibold text-slate-700">
                        Text input tokens / req
                      </label>
                      <input
                        id="aud-txt-in"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_TOKENS_PER_REQUEST}
                        step={50}
                        value={inputs.textInputTokensPerRequest}
                        onChange={(e) => updateNum('textInputTokensPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {/* Companion text output tokens */}
                  {(activeOption.companionTextOutputRate !== null ||
                    (kind === 'duplex_audio_tokens' && inspection.textOutputTokenRate !== null)) && (
                    <div>
                      <label htmlFor="aud-txt-out" className="block text-xs font-semibold text-slate-700">
                        {inputs.mode === 'stt' ? 'Transcript output tokens / req' : 'Text output tokens / req'}
                      </label>
                      <input
                        id="aud-txt-out"
                        type="number"
                        min={0}
                        max={MAX_AUDIO_TOKENS_PER_REQUEST}
                        step={50}
                        value={inputs.textOutputTokensPerRequest}
                        onChange={(e) => updateNum('textOutputTokensPerRequest', e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                      />
                    </div>
                  )}
                </div>
              )}

              {inspection.regionalEuSurcharge !== null && (
                <div className="border-t border-slate-100 pt-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inputs.applyRegionalEuSurcharge}
                      onChange={(e) =>
                        setInputs((prev) => ({
                          ...prev,
                          applyRegionalEuSurcharge: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-700"
                    />
                    <span className="font-semibold">
                      Regional EU endpoint (+{Math.round(inspection.regionalEuSurcharge * 100)}% documented surcharge)
                    </span>
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-5 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                  Monthly spend (30d)
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-amber-950">
                  {formatMultimodalUsd(m.monthlyCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-amber-900/80">{m.monthlyVolumeSummary}</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily spend
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.dailyCostUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{m.dailyVolumeSummary}</div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Cost / {inputs.mode === 'audio_gen' ? 'item' : 'request'}
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.costPerRequestOrItemUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Basis: {m.effectiveBasis ?? 'N/A'}
                </div>
              </div>
            </div>

            <MultimodalEvidencePanel
              model={selectedModel}
              lineItems={result.lineItems}
              evidence={result.evidence}
              warnings={result.warnings}
              disclosures={result.disclosures}
              errors={result.errors}
            />
          </div>
        </div>

        {/* Mode-scoped comparison table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Compare verified {MODE_TABS.find((t) => t.id === inputs.mode)?.label} models
            </h2>
            <p className="text-xs text-slate-600">
              Only models verified for this specific audio capability are compared; billing units
              are displayed explicitly so character-, minute-, clip-, and token-billed models are
              never silently conflated.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-3">Provider</th>
                  <th className="py-2 px-3">Primary Unit Rate</th>
                  <th className="py-2 px-3">Billing Basis</th>
                  <th className="py-2 px-3 text-right">Per Request / Item</th>
                  <th className="py-2 pl-3 text-right">Monthly (30d)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => {
                  const isSelected = row.slug === selectedModel.slug;
                  return (
                    <tr
                      key={row.slug}
                      className={isSelected ? 'bg-amber-50/60 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleModelChange(row.slug)}
                          className="text-left font-semibold text-amber-950 hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.provider}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">{row.primaryRateLabel}</td>
                      <td className="py-2.5 px-3 capitalize text-slate-600">
                        {row.effectiveBasis ?? 'N/A'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.costPerRequestOrItemUsd)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-950">
                        {formatMultimodalUsd(row.monthlyCostUsd, { compact: true })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
