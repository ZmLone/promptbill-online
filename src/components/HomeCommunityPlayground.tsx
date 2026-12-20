'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowBigUp, Check, Heart, Search } from 'lucide-react';
import {
  isActivelyTrackedModel,
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '../lib/catalogClient';
import { formatCurrency } from '../lib/pricingEngine';
import {
  COMMUNITY_VOTES_STORAGE_KEY,
  parseCommunityVoteMap,
  serializeCommunityVoteMap,
  VOTE_CATEGORIES,
  type CommunityVoteMap,
  type VoteCategoryId,
} from '../lib/communityPlayground';
import { seedVoteCounts, useVoteCounts } from '../lib/votesClient';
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
  if (category === 'fastest') return `~${value.toLocaleString('en-US')} tok/s`;
  if (category === 'value') return `${value.toFixed(1)} pts/$`;
  return `${value.toFixed(1)} pts`;
}

function CommunityVoting({
  entries,
  initialVotes,
  communityVotes = {},
}: {
  entries: CatalogIndexEntry[];
  initialVotes: CommunityVoteMap;
  communityVotes?: Record<string, number>;
}) {
  const [category, setCategory] = useState<VoteCategoryId>('coding');
  const [votes, setVotes] = useState<CommunityVoteMap>(() => {
    // Client lazy read: stored votes win over the server prop default.
    // On the server window is undefined -> caught -> returns the prop.
    try {
      const raw = window.localStorage.getItem(COMMUNITY_VOTES_STORAGE_KEY);
      return raw ? parseCommunityVoteMap(raw) : initialVotes;
    } catch {
      return initialVotes;
    }
  });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const allSlugs = useMemo(() => entries.map((e) => e.slug), [entries]);
  // Seed from the server-rendered counts so row numbers are correct on
  // first paint — the background fetch then only refreshes values in place.
  useEffect(() => {
    seedVoteCounts(communityVotes);
  }, [communityVotes]);
  const { counts: liveCounts, toggle: toggleCommunity } = useVoteCounts(allSlugs);
  // Persisted own-votes are merged once after mount (client-only read;
  // no setState during render, no hydration divergence).
  const persist = (next: CommunityVoteMap) => { setVotes(next); try { window.localStorage.setItem(COMMUNITY_VOTES_STORAGE_KEY, serializeCommunityVoteMap(next)); } catch { /* ignore */ } };
  const toggleVote = (slug: string) => {
    const active = votes[slug]?.[category] === true;
    const next: CommunityVoteMap = { ...votes, [slug]: { ...(votes[slug] ?? {}), [category]: !active } };
    if (!next[slug]?.[category]) delete next[slug][category];
    if (Object.keys(next[slug] ?? {}).length === 0) delete next[slug];
    persist(next);
    // Keep the persistent community count in sync with the category toggle.
    if (category === 'coding') toggleCommunity(slug);
  };
  // Rankings freeze on the server-rendered community counts: live counts
  // update the displayed numbers in place, but rows never re-sort after
  // mount (which visibly shuffled the list). Category/search/own-vote
  // changes still re-rank — those are deliberate user interactions.
  const ranked = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => !q || `${e.name ?? ''} ${e.provider ?? ''} ${e.slug}`.toLowerCase().includes(q))
      .map((entry) => {
        const mine = votes[entry.slug]?.[category] === true;
        const community = liveCounts[entry.slug] ?? communityVotes[entry.slug] ?? 0;
        const rankBase = communityVotes[entry.slug] ?? community;
        return { entry, rated: metricFor(entry, category) !== null, votes: community + (mine && category !== 'coding' ? 1 : 0), rankBase, mine };
      }).sort((a, b) => Number(b.rated) - Number(a.rated) || b.rankBase - a.rankBase || (a.entry.name ?? a.entry.slug).localeCompare(b.entry.name ?? b.entry.slug));
  }, [category, entries, query, votes, liveCounts, communityVotes]);
  const pageCount = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = ranked.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const myVotes = Object.values(votes).reduce((n, v) => n + Object.values(v).filter(Boolean).length, 0);
  return (
    <section aria-labelledby="community-voting-heading" className="border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900"><Heart className="h-3.5 w-3.5" aria-hidden="true" /> Community voting</p>
          <h3 id="community-voting-heading" className="mt-1 text-lg font-extrabold text-slate-950">Vote for the models you actually use</h3>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-700">Rankings cover {entries.length} currently active models. Vote counts are stored centrally and shared with the leaderboard and model pages.</p>
        </div>
        <span className="inline-flex min-w-[118px] items-center justify-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tabular-nums text-emerald-900 ring-1 ring-emerald-700/20">Your votes: {myVotes}</span>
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
                <span className="min-w-[64px] text-right font-mono text-sm font-bold tabular-nums text-slate-950">{row.votes.toLocaleString('en-US')} {row.votes === 1 ? 'vote' : 'votes'}</span>
                <button type="button" onClick={() => toggleVote(row.entry.slug)} aria-pressed={row.mine} aria-label={`Vote for ${label} in ${VOTE_CATEGORIES.find((c) => c.id === category)?.label}`} className={`inline-flex min-h-[44px] min-w-[104px] items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold ${FOCUS} ${row.mine ? 'bg-emerald-900 text-white' : 'border border-slate-300 bg-white text-slate-900 hover:border-emerald-800 hover:text-emerald-900'}`}>
                  {row.mine ? <Check className="h-4 w-4" aria-hidden="true" /> : <ArrowBigUp className="h-4 w-4" aria-hidden="true" />}{row.mine ? 'Voted' : 'Vote'}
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


export function HomeCommunityPlayground({
  initialEntries,
  initialVotes = {},
  communityVotes = {},
}: {
  initialEntries: CatalogIndexEntry[];
  initialVotes?: CommunityVoteMap;
  communityVotes?: Record<string, number>;
}) {
  const [entries, setEntries] = useState<CatalogIndexEntry[]>(initialEntries);
  const trackedEntries = useMemo(
    () => entries.filter(isActivelyTrackedModel),
    [entries],
  );
  useEffect(() => {
    // Warm the slim catalog index for hover/search use, but never swap the
    // rendered entries post-mount — server entries are the paint source
    // of truth; replacing them re-rendered the whole voting list.
    loadCatalogIndex().catch(() => { /* keep server entries */ });
  }, []);
  return (
    <section id="community-playground" aria-labelledby="community-playground-heading" className="scroll-mt-24 space-y-4">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">Community &amp; playground</p>
        <h2 id="community-playground-heading" className="mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">Community voting &amp; Try Model playground</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">Vote across all {trackedEntries.length} currently active models, then test any prompt against real catalog rates — standard, cached, and batch — with no API key required. Preview, deprecated, retired and superseded models keep their own pages in the directory.</p>
      </div>
      <CommunityVoting entries={trackedEntries} initialVotes={initialVotes} communityVotes={communityVotes} />
      <p className="text-xs leading-relaxed text-slate-700">
        The full multi-model playground is embedded below and at{' '}
        <Link href="/playground" className={`rounded font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950 ${FOCUS}`}>
          promptbill.online/playground
        </Link>{' '}
        — votes there, on the{' '}
        <Link href="/leaderboard" className={`rounded font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950 ${FOCUS}`}>
          leaderboard
        </Link>
        , and on model pages all share one count.
      </p>
    </section>
  );
}
