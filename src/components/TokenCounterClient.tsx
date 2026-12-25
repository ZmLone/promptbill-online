'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '../lib/toolModelData';
import { SiteShell } from './SiteShell';
import CalculatorActionBar from './CalculatorActionBar';
import { estimatePromptTokensFromText, formatCurrency } from '../lib/pricingEngine';
import {
  TOKEN_COUNTER_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  buildCrossToolUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
  type TokenCounterShareInputs,
} from '../lib/calculatorShare';

import {
  DEFAULT_SAMPLE_PROMPT,
  TOKEN_SAMPLE_PRESETS,
  getTokenCountLabel,
  measureTextStats,
  type TokenCounterEncoding,
  type TokenCounterProviderStyle,
} from '../lib/tokenCounter';

const DEFAULT_TOKEN_COUNTER_SHARE_INPUTS: TokenCounterShareInputs = {
  encoding: 'estimate',
  providerStyle: 'standard',
  callsVolume: 100_000,
  hideFree: true,
};

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

const subscribeOnce = () => () => {};

export default function TokenCounterClient({ models, guideSlot }: { models: ToolModelData[]; guideSlot?: React.ReactNode }) {
  const hydrated = React.useSyncExternalStore(subscribeOnce, () => true, () => false);
  const [search] = useState(() => (typeof window === 'undefined' ? '' : window.location.search));
  const query = hydrated ? search : '';
  return <TokenCounterForm key={query} models={models} query={query} guideSlot={guideSlot} />;
}

function TokenCounterForm({ models, query, guideSlot }: { models: ToolModelData[]; query: string; guideSlot?: React.ReactNode }) {
  const parsedQuery = useMemo(
    () =>
      query
        ? parseCalculatorParams<TokenCounterShareInputs>(
            query,
            TOKEN_COUNTER_PARAM_SCHEMA,
            DEFAULT_TOKEN_COUNTER_SHARE_INPUTS
          )
        : null,
    [query]
  );

  const initialPinnedModelSlug = useMemo(() => {
    if (!parsedQuery?.modelSlug) return null;
    return models.find((m) => m.slug === parsedQuery.modelSlug)?.slug ?? null;
  }, [models, parsedQuery]);

  const urlNotice = useMemo(() => {
    if (!parsedQuery) return null;
    const notices: string[] = [];
    if (parsedQuery.ignoredInvalidParams.includes('__query__')) {
      notices.push('Shared URL parameters were too long or malformed; using defaults.');
    } else {
      if (parsedQuery.modelSlug && !initialPinnedModelSlug) {
        notices.push(
          `Model "${parsedQuery.modelSlug}" from the shared link is unavailable or deprecated in the active catalog.`
        );
      }
      if (parsedQuery.ignoredInvalidParams.length > 0) {
        notices.push(
          `Ignored invalid or duplicate URL parameter(s): ${parsedQuery.ignoredInvalidParams.join(', ')}.`
        );
      }
    }
    return notices.length > 0 ? notices.join(' ') : null;
  }, [parsedQuery, initialPinnedModelSlug]);

  const [hideFree, setHideFree] = useState(
    () => parsedQuery?.inputs.hideFree ?? DEFAULT_TOKEN_COUNTER_SHARE_INPUTS.hideFree
  );
  const [text, setText] = useState<string>(DEFAULT_SAMPLE_PROMPT);
  const [providerStyle, setProviderStyle] = useState<TokenCounterProviderStyle>(
    () => parsedQuery?.inputs.providerStyle ?? DEFAULT_TOKEN_COUNTER_SHARE_INPUTS.providerStyle
  );
  const [callsVolume, setCallsVolume] = useState<number>(
    () => parsedQuery?.inputs.callsVolume ?? DEFAULT_TOKEN_COUNTER_SHARE_INPUTS.callsVolume
  );
  const [pinnedModelSlug] = useState<string | null>(() => initialPinnedModelSlug);

  const [encoding, setEncoding] = useState<TokenCounterEncoding>(
    () => parsedQuery?.inputs.encoding ?? DEFAULT_TOKEN_COUNTER_SHARE_INPUTS.encoding
  );
  const [exact, setExact] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (encoding === 'estimate' || text.length === 0) return;
    const timer = setTimeout(async () => {
      try {
        const tokenizer = encoding === 'o200k_base'
          ? await import('gpt-tokenizer/encoding/o200k_base')
          : await import('gpt-tokenizer/encoding/cl100k_base');
        const count = tokenizer.encode(text, { disallowedSpecial: new Set() }).length;
        if (!cancelled) setExact(count);
      } catch {
        if (!cancelled) setError('Tokenizer unavailable. Choose an estimate or retry.');
      }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [text, encoding]);

  const textStats = useMemo(() => measureTextStats(text), [text]);
  const { utf16Length: chars, utf8Bytes, words } = textStats;
  const providerHint =
    providerStyle === 'anthropic'
      ? 'Anthropic'
      : providerStyle === 'gemini'
      ? 'Google Gemini'
      : 'Standard';
  const estTokens =
    chars === 0
      ? 0
      : encoding === 'estimate'
        ? estimatePromptTokensFromText(text, providerHint)
        : exact;
  const tokenCountLabel = getTokenCountLabel(encoding);

  const modelEstimates = useMemo(() => {
    if (estTokens === null) return [];
    const ranked = models
      .filter(
        (m) =>
          m.slug === pinnedModelSlug ||
          !hideFree ||
          (m.inputPer1M != null && m.inputPer1M > 0 && !/\bcontributor\b/i.test(m.name))
      )
      .map((m) => {
        const hasIn = typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M);
        const hasCached =
          typeof m.cachedInputPer1M === 'number' && Number.isFinite(m.cachedInputPer1M);

        const perCallCost = hasIn ? (estTokens * (m.inputPer1M as number)) / 1_000_000 : null;
        const cachedPerCallCost = hasCached
          ? (estTokens * (m.cachedInputPer1M as number)) / 1_000_000
          : null;
        const volumeCost =
          perCallCost !== null ? perCallCost * Math.max(0, callsVolume) : null;
        const cachedVolumeCost =
          cachedPerCallCost !== null ? cachedPerCallCost * Math.max(0, callsVolume) : null;

        return {
          model: m,
          perCallCost,
          cachedPerCallCost,
          volumeCost,
          cachedVolumeCost,
        };
      })
      .sort((a, b) => {
        if (a.model.slug === pinnedModelSlug && b.model.slug !== pinnedModelSlug) return -1;
        if (b.model.slug === pinnedModelSlug && a.model.slug !== pinnedModelSlug) return 1;
        if (a.volumeCost === null && b.volumeCost === null) return 0;
        if (a.volumeCost === null) return 1;
        if (b.volumeCost === null) return -1;
        return a.volumeCost - b.volumeCost;
      });
    return ranked.slice(0, 8);
  }, [models, estTokens, callsVolume, hideFree, pinnedModelSlug]);

  const activeModelSlug = pinnedModelSlug ?? modelEstimates[0]?.model.slug ?? null;

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/token-counter',
      pinnedModelSlug,
      {
        encoding,
        providerStyle,
        callsVolume,
        hideFree,
      },
      TOKEN_COUNTER_PARAM_SCHEMA
    );
  }, [pinnedModelSlug, encoding, providerStyle, callsVolume, hideFree]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const activeModel = models.find((m) => m.slug === activeModelSlug) ?? null;
    return {
      toolId: 'token-counter',
      toolTitle: 'Estimated LLM Token Counter & Input Cost Estimator',
      exportedAt: new Date().toISOString(),
      shareUrl: getShareUrl(),
      sourceNote:
        'Raw prompt text is processed locally in your browser and is never included in share links or exported files. Opening a shared link restores settings only and does not reproduce the original prompt or its calculated results. Counts cover entered text only; chat wrappers, tools, and media add tokens.',
      model: activeModel
        ? {
            name: activeModel.name,
            slug: activeModel.slug,
            provider: activeModel.provider,
            inputPer1M: activeModel.inputPer1M,
            outputPer1M: activeModel.outputPer1M,
            cachedInputPer1M: activeModel.cachedInputPer1M,
            contextWindow: activeModel.contextWindow ?? null,
          }
        : null,
      assumptions: [
        { label: 'Counting method', value: encoding, unit: 'mode' },
        { label: 'Heuristic style', value: providerStyle, unit: 'mode' },
        { label: 'Calls volume', value: callsVolume, unit: 'calls' },
        { label: 'Hide free/contributor models', value: hideFree, unit: 'boolean' },
        { label: 'Character count (UTF-16)', value: chars, unit: 'chars' },
        { label: 'UTF-8 byte length', value: utf8Bytes, unit: 'bytes' },
        { label: 'Word count', value: words, unit: 'words' },
        { label: tokenCountLabel, value: estTokens, unit: 'tokens' },
      ],
      results: modelEstimates.map(({ model: m, volumeCost, cachedVolumeCost }) => ({
        label: `${m.name} (${m.provider}) est. cost (${callsVolume.toLocaleString('en-US')} calls)`,
        value: volumeCost !== null ? Number(volumeCost.toFixed(6)) : null,
        unit: 'USD',
        note:
          cachedVolumeCost !== null
            ? `Cached read at volume: ${formatCurrency(cachedVolumeCost)}`
            : undefined,
      })),
    };
  }, [
    models,
    activeModelSlug,
    encoding,
    providerStyle,
    callsVolume,
    hideFree,
    chars,
    utf8Bytes,
    words,
    tokenCountLabel,
    estTokens,
    modelEstimates,
    getShareUrl,
  ]);

  return (
    <SiteShell
      title="Estimated LLM Token Counter & Input Cost Estimator"
      subtitle="COST TOOLS · LOCAL TOKENIZATION & HEURISTIC ESTIMATES"
    >
      <div className="space-y-6">
        <CalculatorActionBar
          currentToolId="token-counter"
          modelSlug={activeModelSlug}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs sm:text-sm text-slate-800 leading-relaxed space-y-1">
            {encoding === 'estimate' ? (
              <p>
                <strong>Estimated token count:</strong> Counts are character-length approximations, not exact model tokenizer outputs; actual token counts vary across code, JSON, emoji, non-English scripts, and special characters.
              </p>
            ) : (
              <p>
                <strong>{encoding} local BPE encoding:</strong> Counts entered text locally in your browser using the selected OpenAI BPE vocabulary. Other provider encodings (Anthropic, Google Gemini, Llama, etc.), chat message wrappers, tool definitions, and media add or change tokens.
              </p>
            )}
            <p className="text-xs text-slate-700">
              Text is processed locally in your browser and is not sent to a server, included in share links, or exported. Sharing a Token Counter link shares settings only and does not reproduce your prompt text or its calculated token/cost results.
            </p>
          </div>

          <label className="grid gap-2 text-sm font-medium">Counting method
            <select
              value={encoding}
              onChange={e => {
                setExact(null);
                setError('');
                setEncoding(e.target.value as TokenCounterEncoding);
              }}
              className="min-h-11 rounded-lg border border-slate-300 px-3"
            >
              <option value="estimate">Character estimate</option>
              <option value="o200k_base">o200k_base encoding (loads locally on demand)</option>
              <option value="cl100k_base">cl100k_base encoding (loads locally on demand)</option>
            </select>
          </label>
          <p className="text-xs text-slate-600">Encoding counts cover entered text only. Choose the encoding documented for your model. Chat wrappers, tools and media add tokens. Prices apply this count across models as an estimate.</p>
          {error && <p role="alert" className="text-xs font-medium text-rose-700">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">
                Heuristic{encoding !== 'estimate' ? ' (Character estimate only)' : ''}:
              </span>
              {[
                { id: 'standard', label: 'Standard (~4.0 chars/tok)' },
                { id: 'anthropic', label: 'Anthropic heuristic (~3.7 chars/tok)' },
                { id: 'gemini', label: 'Gemini heuristic (~3.8 chars/tok)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={encoding !== 'estimate'}
                  onClick={() =>
                    setProviderStyle(opt.id as TokenCounterProviderStyle)
                  }
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    encoding !== 'estimate'
                      ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                      : providerStyle === opt.id
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label
              htmlFor="tc-calls-volume"
              className="flex items-center gap-2 font-medium text-slate-800"
            >
              <span>Calls for Estimate:</span>
              <input
                id="tc-calls-volume"
                type="number"
                min={0}
                step={10000}
                value={callsVolume}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setCallsVolume(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
                }}
                className="min-h-[38px] w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-slate-900"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-800">Local validation samples:</span>
            {TOKEN_SAMPLE_PRESETS.map((preset) => {
              const isActive = text === preset.text;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    if (preset.text === text) return;
                    setExact(null);
                    setError('');
                    setText(preset.text);
                  }}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                    isActive
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <textarea
            rows={6}
            aria-label="Prompt text for estimated token count"
            value={text}
            onChange={(e) => { setExact(null); setError(''); setText(e.target.value); }}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs sm:text-sm text-slate-900"
          />

          <div className="flex flex-wrap items-center justify-between gap-4 font-mono text-sm">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <span title="UTF-16 code units (JS string length); surrogate-pair emoji count as 2 and grapheme clusters may span multiple code points">
                UTF-16 chars: <strong>{chars.toLocaleString('en-US')}</strong>
              </span>
              <span>
                UTF-8 bytes: <strong>{utf8Bytes.toLocaleString('en-US')}</strong>
              </span>
              <span>
                Words: <strong>{words.toLocaleString('en-US')}</strong>
              </span>
              <span className="text-emerald-800">
                {tokenCountLabel}:{' '}
                <strong>
                  {estTokens !== null
                    ? `${encoding === 'estimate' ? '~' : ''}${estTokens.toLocaleString('en-US')}`
                    : error
                      ? 'Unavailable'
                      : 'Counting…'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  if (text === '') return;
                  setExact(null);
                  setError('');
                  setText('');
                }}
                className="min-h-[34px] font-sans text-xs font-semibold text-slate-700 underline hover:text-slate-950"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  if (text === DEFAULT_SAMPLE_PROMPT) return;
                  setExact(null);
                  setError('');
                  setText(DEFAULT_SAMPLE_PROMPT);
                }}
                className="min-h-[34px] font-sans text-xs font-semibold text-slate-700 underline hover:text-slate-950"
              >
                Reset sample
              </button>
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <input type="checkbox" checked={hideFree} onChange={event => setHideFree(event.target.checked)}
              className="size-4 accent-emerald-700" />
            Hide free / contributor models
          </label>
          <div className="overflow-x-auto table-scroll-x rounded-lg border border-slate-200">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <caption className="sr-only">
                Estimated input token cost for ~{estTokens} estimated tokens across models
              </caption>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/90 text-xs font-semibold text-slate-800">
                  <th scope="col" className="py-2.5 px-3">Model</th>
                  <th scope="col" className="py-2.5 px-3">Input / 1M</th>
                  <th scope="col" className="py-2.5 px-3">Cached Read / 1M</th>
                  <th scope="col" className="py-2.5 px-3 text-right">
                    Est. Cost ({callsVolume.toLocaleString('en-US')} Calls)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 font-mono text-xs">
                {modelEstimates.map(
                  ({ model: m, cachedVolumeCost, volumeCost }, idx) => (
                    <tr
                      key={m.id}
                      className={
                        m.slug === pinnedModelSlug
                          ? 'bg-emerald-50/50'
                          : idx % 2 === 0
                            ? 'bg-white'
                            : 'bg-slate-50/60'
                      }
                    >
                      <th
                        scope="row"
                        className="py-2.5 px-3 font-sans font-semibold text-slate-900 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <Link
                            href={`/models/${m.slug}`}
                            className="hover:text-emerald-800 underline-offset-2 hover:underline"
                          >
                            {m.name}
                          </Link>
                          <span className="text-[11px] font-normal text-slate-700">
                            {m.provider}
                          </span>
                          {m.slug === pinnedModelSlug && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                              Pinned
                            </span>
                          )}
                          <Link
                            href={buildCrossToolUrl('/tools/cache-batch-calculator', m.slug)}
                            className="text-[11px] font-medium text-emerald-800 hover:underline"
                          >
                            Cache &amp; Batch -&gt;
                          </Link>
                        </div>
                      </th>
                      <td className="py-2.5 px-3 text-slate-800">
                        {fmtRate(m.inputPer1M)}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-800">
                        {fmtRate(m.cachedInputPer1M)}
                        {cachedVolumeCost !== null
                          ? ` (${formatCurrency(cachedVolumeCost)} at vol)`
                          : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {volumeCost !== null ? formatCurrency(volumeCost) : 'N/A'}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
