'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Code2, Gauge, Heart, Layers, Play, Scale, Search, Sparkles, ThumbsUp, Zap } from 'lucide-react';
import { loadCatalogIndex, type CatalogIndexEntry } from '../lib/catalogClient';
import { calculateModelCost, formatCurrency, parseContextTokens } from '../lib/pricingEngine';
import {
  baseVoteCountForCategory,
  COMMUNITY_VOTES_STORAGE_KEY,
  parseCommunityVoteMap,
  serializeCommunityVoteMap,
  estimatePromptTokens,
  parsePlaygroundContextTokens,
  PLAYGROUND_PRESETS,
  tieAwareMonthlyVerdict,
  VOTE_CATEGORIES,
  type CommunityVoteMap,
  type PlaygroundPresetId,
  type VoteCategoryId,
} from '../lib/communityPlayground';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800';
const PAGE_SIZE = 8;

function fmtRate(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? formatCurrency(v) : 'N/A';
}
function metricFor(entry: CatalogIndexEntry, category: VoteCategoryId): number | null {
  if (category === 'coding') return typeof entry.co === 'number' && Number.isFinite(entry.co) ? entry.co : null;
  if (category === 'reasoning') return typeof entry.re === 'number' && Number.isFinite(entry.re) ? entry.re : null;
  if (category === 'fastest') return typeof entry.tokPerSec === 'number' && entry.tokPerSec > 0 ? entry.tokPerSec : null;
  if (typeof entry.score === 'number' && typeof entry.outputPer1M === 'number' && entry.outputPer1M > 0) {
    return Number((entry.score / entry.outputPer1M).toFixed(1));
  }
  return null;
}
function metricLabel(entry: CatalogIndexEntry, category: VoteCategoryId): string {
  const value = metricFor(entry, category);
  if (value === null) return 'Metric N/A';
  if (category === 'fastest') return `~${value} tok/s`;
  if (category === 'value') return `${value.toFixed(1)} pts/$`;
  return `${value.toFixed(1)} pts`;
}

function CommunityVoting({ entries, initialVotes }: { entries: CatalogIndexEntry[]; initialVotes: CommunityVoteMap }) {
  const [category, setCategory] = useState<VoteCategoryId>('coding');
  const [votes, setVotes] = useState<CommunityVoteMap>(initialVotes);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    try { const raw = window.localStorage.getItem(COMMUNITY_VOTES_STORAGE_KEY); if (raw) setVotes(parseCommunityVoteMap(raw)); } catch { /* storage unavailable */ }
  }, []);
  const persist = (next: CommunityVoteMap) => { setVotes(next); try { window.localStorage.setItem(COMMUNITY_VOTES_STORAGE_KEY, serializeCommunityVoteMap(next)); } catch { /* ignore */ } };
  const toggleVote = (slug: string) => {
    const active = votes[slug]?.[category] === true;
    const next: CommunityVoteMap = { ...votes, [slug]: { ...(votes[slug] ?? {}), [category]: !active } };
    if (!next[slug]?.[category]) delete next[slug][category];
    if (Object.keys(next[slug] ?? {}).length === 0) delete next[slug];
    persist(next);
  };
  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => !q || `${e.name ?? ''} ${e.provider ?? ''} ${e.slug}`.toLowerCase().includes(q))
      .map((entry) => {
        const mine = votes[entry.slug]?.[category] === true;
        const seeds = entry.slug.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0);
        return { entry, votes: baseVoteCountForCategory(entry.slug, category, seeds) + (mine ? 1 : 0), mine };
      }).sort((a, b) => b.votes - a.votes || (a.entry.name ?? a.entry.slug).localeCompare(b.entry.name ?? b.entry.slug));
  }, [category, entries, query, votes]);
  const pageCount = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = ranked.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const myVotes = Object.values(votes).reduce((n, v) => n + Object.values(v).filter(Boolean).length, 0);
  return (
    <section aria-labelledby="community-voting-heading" className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900"><Heart className="h-3.5 w-3.5" aria-hidden="true" /> Community voting</p>
          <h3 id="community-voting-heading" className="mt-1 text-lg font-extrabold text-slate-950">Vote for the models you actually use</h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-700">Rankings cover {entries.length} actively tracked models. Your votes are saved only in this browser.</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-700/20">Your votes: {myVotes}</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Voting category">
        {VOTE_CATEGORIES.map((item) => { const active = category === item.id; return (
          <button key={item.id} type="button" aria-pressed={active} onClick={() => { setCategory(item.id); setPage(1); }} className={`inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-bold ${FOCUS} ${active ? 'bg-emerald-900 text-white' : 'border border-slate-300 bg-white text-slate-800 hover:border-emerald-700 hover:text-emerald-900'}`}>{item.label}</button>); })}
      </div>
      <div className="relative mt-3 max-w-md">
        <label htmlFor="community-vote-search" className="sr-only">Search models to vote for</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" aria-hidden="true" />
        <input id="community-vote-search" type="search" value={query} placeholder="Search a model or provider" onChange={(e) => { setQuery(e.target.value); setPage(1); }} className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-950 placeholder:text-slate-600 focus:border-emerald-800 focus:outline-none" />
      </div>

      {visible.length > 0 ? (
        <ol className="mt-4 space-y-2">
          {visible.map((row, index) => {
            const rank = (safePage - 1) * PAGE_SIZE + index + 1;
            const label = row.entry.name ?? row.entry.slug;
            return (
              <li key={row.entry.slug} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3">
                <span className="w-9 shrink-0 font-mono text-sm font-extrabold tabular-nums text-slate-950">#{rank}</span>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-slate-200"><ProviderLogo provider={row.entry.provider ?? ''} providerSlug={row.entry.providerSlug ?? undefined} modelId={row.entry.id} modelName={label} modelSlug={row.entry.slug} size="sm" /></span>
                <span className="min-w-0 flex-1 basis-48">
                  <Link href={`/models/${row.entry.slug}`} className={`block truncate rounded text-sm font-bold text-slate-950 hover:text-emerald-900 hover:underline ${FOCUS}`}>{label}</Link>
                  <span className="block truncate text-xs text-slate-700">{row.entry.provider ?? 'N/A'} · {metricLabel(row.entry, category)} · {fmtRate(row.entry.inputPer1M)} in / {fmtRate(row.entry.outputPer1M)} out per 1M</span>
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-slate-950">{row.votes} votes</span>
                <button type="button" onClick={() => toggleVote(row.entry.slug)} aria-pressed={row.mine} aria-label={`Vote for ${label} in ${VOTE_CATEGORIES.find((c) => c.id === category)?.label}`} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold ${FOCUS} ${row.mine ? 'bg-emerald-900 text-white' : 'border border-slate-300 bg-white text-slate-900 hover:border-emerald-800 hover:text-emerald-900'}`}>
                  {row.mine ? <Check className="h-4 w-4" aria-hidden="true" /> : <ThumbsUp className="h-4 w-4" aria-hidden="true" />}{row.mine ? 'Voted' : 'Vote'}
                </button>
              </li>
            );
          })}
        </ol>
      ) : <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-sm text-slate-700">No models match that search.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-700">Page {safePage} of {pageCount} · {ranked.length} models in this category</p>
        <div className="flex gap-2">
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className={`min-h-[44px] rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-900 disabled:opacity-50 ${FOCUS}`}>Previous</button>
          <button type="button" disabled={safePage >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} className={`min-h-[44px] rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-900 disabled:opacity-50 ${FOCUS}`}>Next</button>
        </div>
      </div>
    </section>
  );
}

function costFor(entry: CatalogIndexEntry, inputTokens: number, outputTokens: number, callsPerDay: number, cachePct: number, batchPct: number) {
  return calculateModelCost(
    { id: entry.id, slug: entry.slug, name: entry.name ?? entry.slug, provider: entry.provider ?? 'Unknown', modality: (entry.modality as never) ?? 'text', modalities: (entry.modalities as never) ?? undefined, inputPer1M: entry.inputPer1M, cachedInputPer1M: entry.cachedInputPer1M, cacheWritePer1M: entry.cacheWritePer1M, outputPer1M: entry.outputPer1M, batchDiscount: entry.batchDiscount, longContextMultiplierInput: entry.longContextMultiplierInput, longContextMultiplierOutput: entry.longContextMultiplierOutput, longContextThresholdTokens: entry.longContextThresholdTokens, contextWindow: entry.contextWindow, score: entry.score, tokPerSec: entry.tokPerSec },
    { inputTokensPerCall: Math.max(0, inputTokens), outputTokensPerCall: entry.isNonGenerative ? 0 : Math.max(0, outputTokens), reasoningTokensPerCall: 0, callsPerDay: Math.max(0, callsPerDay), cacheHitPercent: Math.max(0, Math.min(100, cachePct)), cacheWriteSharePercent: 0, batchPercent: Math.max(0, Math.min(100, batchPct)), retriesPercent: 0 },
  );
}

function TryModelPlayground({ entries }: { entries: CatalogIndexEntry[] }) {
  const sortedByScore = useMemo(() => [...entries].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)), [entries]);
  const [presetId, setPresetId] = useState<PlaygroundPresetId>('coding');
  const [modelSlug, setModelSlug] = useState(() => sortedByScore[0]?.slug ?? entries[0]?.slug ?? '');
  const [rivalSlug, setRivalSlug] = useState(() => sortedByScore.find((e) => e.slug !== sortedByScore[0]?.slug)?.slug ?? '');
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [callsPerDay, setCallsPerDay] = useState(800);
  const [cachePct, setCachePct] = useState(60);
  const [batchPct, setBatchPct] = useState(0);
  const [expectedOutput, setExpectedOutput] = useState(420);
  const [showSample, setShowSample] = useState(false);
  const preset = PLAYGROUND_PRESETS.find((p) => p.id === presetId) ?? PLAYGROUND_PRESETS[0];
  const prompt = customPrompt ?? preset.prompt;
  const estimatedInput = estimatePromptTokens(prompt);
  const primary = entries.find((e) => e.slug === modelSlug) ?? sortedByScore[0];
  const rival = entries.find((e) => e.slug === rivalSlug);

  useEffect(() => {
    if (modelSlug && !entries.some((e) => e.slug === modelSlug)) setModelSlug(sortedByScore[0]?.slug ?? entries[0]?.slug ?? '');
    if (rivalSlug && (!entries.some((e) => e.slug === rivalSlug) || rivalSlug === modelSlug)) {
      setRivalSlug(sortedByScore.find((e) => e.slug !== modelSlug)?.slug ?? '');
    }
  }, [entries, modelSlug, rivalSlug, sortedByScore]);

  const applyPreset = (id: PlaygroundPresetId) => {
    const next = PLAYGROUND_PRESETS.find((p) => p.id === id) ?? PLAYGROUND_PRESETS[0];
    setPresetId(next.id); setCustomPrompt(null); setCallsPerDay(next.callsPerDay);
    setCachePct(next.cacheHitPercent); setBatchPct(next.batchPercent); setExpectedOutput(next.expectedOutputTokens);
  };
  const primaryCost = primary ? costFor(primary, estimatedInput, expectedOutput, callsPerDay, cachePct, batchPct) : null;
  const primaryStandard = primary ? costFor(primary, estimatedInput, expectedOutput, callsPerDay, 0, 0) : null;
  const primaryBatch = primary ? costFor(primary, estimatedInput, expectedOutput, callsPerDay, cachePct, 100) : null;
  const rivalCost = rival ? costFor(rival, estimatedInput, expectedOutput, callsPerDay, cachePct, batchPct) : null;
  const contextLimit = primary ? parsePlaygroundContextTokens(primary.contextWindow) ?? parseContextTokens(primary.contextWindow) : null;
  const contextUsed = estimatedInput + expectedOutput;
  const fits = contextLimit === null ? null : contextUsed <= contextLimit;
  const verdict = primary && rival ? tieAwareMonthlyVerdict(primary.name ?? primary.slug, primaryCost?.monthlyTotalCost ?? null, rival.name ?? rival.slug, rivalCost?.monthlyTotalCost ?? null) : '';

  const selectCls = `min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-950 ${FOCUS}`;
  const inputCls = `min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-slate-950 ${FOCUS}`;
  return (
    <section aria-labelledby="try-model-playground-heading" className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900"><Play className="h-3.5 w-3.5" aria-hidden="true" /> Try Model playground</p>
      <h3 id="try-model-playground-heading" className="mt-1 text-lg font-extrabold text-slate-950">Preview a prompt. Price it instantly. No API key.</h3>
      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-700 sm:text-sm">Pick a preset, edit the prompt, choose any catalog model, and see standard, cached, and batch pricing side by side. Sample output is pre-written for illustration — this sandbox never calls a model API and needs no key or secret.</p>


      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Prompt preset">
        {PLAYGROUND_PRESETS.map((item) => { const active = presetId === item.id; return (
          <button key={item.id} type="button" aria-pressed={active} onClick={() => applyPreset(item.id)} className={`inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-bold ${FOCUS} ${active ? 'bg-slate-950 text-white' : 'border border-slate-300 bg-white text-slate-800 hover:border-slate-950 hover:text-slate-950'}`}>{item.label}</button>); })}
      </div>

      <div className="mt-3">
        <label htmlFor="playground-prompt" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Your prompt</label>
        <textarea id="playground-prompt" value={prompt} rows={4} onChange={(e) => setCustomPrompt(e.target.value)}
          className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-950 ${FOCUS}`} />
        <p className="mt-1 text-xs text-slate-700">Estimated input: <strong className="font-mono text-slate-950">{estimatedInput.toLocaleString('en-US')}</strong> tokens (~4 chars/token)</p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="playground-model" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Model</label>
          <select id="playground-model" value={primary?.slug ?? ''} onChange={(e) => setModelSlug(e.target.value)} className={selectCls}>
            {entries.map((e) => <option key={e.slug} value={e.slug}>{e.name ?? e.slug} · {e.provider ?? 'N/A'}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="playground-rival" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Compare against</label>
          <select id="playground-rival" value={rival?.slug ?? ''} onChange={(e) => setRivalSlug(e.target.value)} className={selectCls}>
            <option value="">None</option>
            {entries.filter((e) => e.slug !== primary?.slug).map((e) => <option key={e.slug} value={e.slug}>{e.name ?? e.slug} · {e.provider ?? 'N/A'}</option>)}
          </select>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div><label htmlFor="playground-calls" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Requests / day</label><input id="playground-calls" type="number" min={0} step={100} value={callsPerDay} onChange={(e) => setCallsPerDay(Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></div>
        <div><label htmlFor="playground-output" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Output / req</label><input id="playground-output" type="number" min={0} step={10} value={expectedOutput} onChange={(e) => setExpectedOutput(Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></div>
        <div><label htmlFor="playground-cache" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Cache hit %</label><input id="playground-cache" type="number" min={0} max={100} step={5} value={cachePct} onChange={(e) => setCachePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className={inputCls} /></div>
        <div><label htmlFor="playground-batch" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">Batch %</label><input id="playground-batch" type="number" min={0} max={100} step={10} value={batchPct} onChange={(e) => setBatchPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className={inputCls} /></div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" aria-pressed={showSample} onClick={() => setShowSample((v) => !v)} className={`inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-900 px-5 text-sm font-bold text-white hover:bg-emerald-950 ${FOCUS}`}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />{showSample ? 'Hide sample output' : 'Show sample output preview'}
        </button>
        {primary ? <Link href={`/models/${primary.slug}`} className={`inline-flex min-h-[44px] items-center rounded-full border border-slate-300 px-4 text-sm font-bold text-slate-900 hover:border-emerald-800 hover:text-emerald-900 ${FOCUS}`}>Open model page</Link> : null}
        {primary && rival ? <Link href={`/compare/${primary.slug}-vs-${rival.slug}`} className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-800 bg-emerald-50 px-4 text-sm font-bold text-emerald-950 hover:bg-emerald-100 ${FOCUS}`}><Scale className="h-4 w-4" aria-hidden="true" /> Compare head-to-head</Link> : null}
      </div>

      {showSample ? (
        <div className="mt-3 rounded-xl border border-slate-300 bg-slate-950 p-4" role="region" aria-label="Sample output preview">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Sample output preview — pre-written, not generated live</p>
          <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-white">{preset.sampleOutput}</pre>
        </div>
      ) : null}


      {primary && primaryCost ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-emerald-950 ring-1 ring-emerald-700/20"><Layers className="h-3.5 w-3.5" aria-hidden="true" />{primary.contextWindow ?? 'Context N/A'}{contextLimit ? <span className="font-mono font-semibold">· {contextUsed.toLocaleString('en-US')} / {contextLimit.toLocaleString('en-US')} used</span> : null}</span>
            {fits === true ? <span className="rounded-full bg-emerald-900 px-3 py-1 text-white">Fits context window</span> : null}
            {fits === false ? <span className="rounded-full bg-red-900 px-3 py-1 text-white">Exceeds context window</span> : null}
            {typeof primary.tokPerSec === 'number' && primary.tokPerSec > 0 ? <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-900"><Zap className="h-3.5 w-3.5" aria-hidden="true" />~{primary.tokPerSec} tok/s</span> : null}
            {typeof primary.score === 'number' ? <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-900"><Gauge className="h-3.5 w-3.5" aria-hidden="true" />Score {primary.score.toFixed(1)}</span> : null}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-700">Standard · 30 days</span><span className="font-mono text-base font-extrabold tabular-nums text-slate-950">{primaryStandard?.monthlyTotalCost != null ? formatCurrency(primaryStandard.monthlyTotalCost) : 'N/A'}</span></div>
            <div className="rounded-xl bg-emerald-50 px-3 py-2.5 ring-1 ring-emerald-700/20"><span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-950">Cached + batch · 30 days</span><span className="font-mono text-base font-extrabold tabular-nums text-emerald-950">{primaryCost.monthlyTotalCost != null ? formatCurrency(primaryCost.monthlyTotalCost) : 'N/A'}</span></div>
            <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200"><span className="block text-[11px] font-bold uppercase tracking-wide text-slate-700">Batch 100% · 30 days</span><span className="font-mono text-base font-extrabold tabular-nums text-slate-950">{primaryBatch?.monthlyTotalCost != null ? formatCurrency(primaryBatch.monthlyTotalCost) : 'N/A'}</span><span className="block text-[11px] text-slate-700">{primaryCost.batchSupported ? `Batch discount ${Math.round(primaryCost.batchDiscountRate * 100)}% applies` : 'No batch discount listed'}</span></div>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs text-slate-700 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-bold text-slate-800">Input / 1M</dt><dd className="font-mono font-bold text-slate-950">{fmtRate(primary.inputPer1M)}</dd></div>
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-bold text-slate-800">Cached read / 1M</dt><dd className="font-mono font-bold text-slate-950">{fmtRate(primary.cachedInputPer1M)}</dd></div>
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-bold text-slate-800">Output / 1M</dt><dd className="font-mono font-bold text-slate-950">{fmtRate(primary.outputPer1M)}</dd></div>
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-bold text-slate-800">Per 1K calls</dt><dd className="font-mono font-bold text-slate-950">{primaryCost.costPer1KCalls != null ? formatCurrency(primaryCost.costPer1KCalls) : 'N/A'}</dd></div>
          </dl>
          <p className="text-xs leading-relaxed text-slate-700">{primaryCost.activeContextTierLabel} · {new Intl.NumberFormat('en-US').format(callsPerDay * 30)} calls / 30 days · input {formatCurrency(primaryCost.monthlyInputCost ?? 0)} + output {formatCurrency(primaryCost.monthlyOutputCost ?? 0)}</p>
          {rival && rivalCost ? <p className="rounded-xl border border-emerald-800/25 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-950">{verdict}</p> : null}
        </div>
      ) : <p className="mt-4 text-sm text-slate-700">Pricing is N/A for this model at the current inputs.</p>}
    </section>
  );
}


export function HomeCommunityPlayground({ initialEntries, initialVotes = {} }: { initialEntries: CatalogIndexEntry[]; initialVotes?: CommunityVoteMap }) {
  const [entries, setEntries] = useState<CatalogIndexEntry[]>(initialEntries);
  useEffect(() => {
    let cancelled = false;
    loadCatalogIndex().then((fresh) => { if (!cancelled && Array.isArray(fresh) && fresh.length > 0) setEntries(fresh); }).catch(() => { /* keep server entries */ });
    return () => { cancelled = true; };
  }, []);
  return (
    <section id="community-playground" aria-labelledby="community-playground-heading" className="scroll-mt-24 space-y-4">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">Community &amp; playground</p>
        <h2 id="community-playground-heading" className="mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">Community voting &amp; Try Model playground</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">Vote across all {entries.length} actively tracked models, then test any prompt against real catalog rates — standard, cached, and batch — with no API key required.</p>
      </div>
      <CommunityVoting entries={entries} initialVotes={initialVotes} />
      <TryModelPlayground entries={entries} />
      <p className="inline-flex items-center gap-1.5 text-xs text-slate-700"><Code2 className="h-3.5 w-3.5" aria-hidden="true" /> Sandbox math uses catalog $/1M rates and <Link href="/tools/token-counter" className={`rounded font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950 ${FOCUS}`}>the prompt tokenizer</Link> for exact counts.</p>
    </section>
  );
}
