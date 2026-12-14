'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Client-side access to the community vote store (GET/POST /api/votes).
 *
 * Counts are fetched once per slug set and cached in module state; every
 * toggle broadcasts a `promptbill:vote` CustomEvent so all mounted vote
 * buttons (playground cards, leaderboard rows, model pages, homepage
 * cards) stay in sync without a refetch. UI updates are optimistic and
 * roll back if the request fails.
 */

export interface VoteClientState {
  counts: Record<string, number>;
  voted: Set<string>;
  loaded: boolean;
}

const VOTE_EVENT = 'promptbill:vote';

interface VoteToggleDetail {
  slug: string;
  count: number;
  voted: boolean;
}

const cache: { counts: Record<string, number>; voted: Set<string>; loaded: boolean } = {
  counts: {},
  voted: new Set<string>(),
  loaded: false,
};

let inflight: Promise<void> | null = null;

/**
 * Seed the cache from server-rendered counts (initialVotes props) so the
 * first client render already shows real numbers — buttons never resize
 * when the background fetch lands. Only fills unknown slugs; live state
 * (toggles, fetched counts) always wins.
 */
export function seedVoteCounts(counts: Record<string, number>): void {
  for (const [slug, count] of Object.entries(counts)) {
    if (typeof count === 'number' && Number.isFinite(count) && cache.counts[slug] === undefined) {
      cache.counts[slug] = Math.max(0, count);
    }
  }
}

async function fetchVotes(slugs: string[]): Promise<void> {
  const wanted = slugs.filter(Boolean);
  const url =
    wanted.length > 0
      ? `/api/votes?slugs=${encodeURIComponent(wanted.join(','))}`
      : '/api/votes';
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) throw new Error(`Votes request failed (${res.status})`);
  const data = (await res.json()) as {
    counts?: Record<string, number>;
    voted?: string[];
  };
  if (data.counts) {
    for (const [slug, count] of Object.entries(data.counts)) {
      if (typeof count === 'number') cache.counts[slug] = count;
    }
  }
  if (Array.isArray(data.voted)) {
    cache.voted = new Set(data.voted);
  }
  cache.loaded = true;
}

/** Load counts + the visitor's voted set for the given slugs (idempotent). */
export function loadVotes(slugs: string[]): Promise<void> {
  if (!inflight) {
    inflight = fetchVotes(slugs).catch(() => {
      // Keep the cache usable; buttons retry on the next toggle.
    });
  }
  return inflight;
}

/** Current cached count for a slug (0 when unknown). */
export function getCachedVoteCount(slug: string): number {
  return cache.counts[slug] ?? 0;
}

export function hasVoted(slug: string): boolean {
  return cache.voted.has(slug);
}

/**
 * Toggle the visitor's upvote for a model with an optimistic update.
 * Resolves to the authoritative server state; rolls back on failure.
 */
export async function toggleVoteOptimistic(
  slug: string,
  optimistic: { count: number; voted: boolean },
): Promise<VoteToggleDetail> {
  const previousCount = cache.counts[slug] ?? 0;
  const previousVoted = cache.voted.has(slug);
  cache.counts[slug] = optimistic.count;
  if (optimistic.voted) cache.voted.add(slug);
  else cache.voted.delete(slug);
  window.dispatchEvent(
    new CustomEvent<VoteToggleDetail>(VOTE_EVENT, {
      detail: { slug, count: optimistic.count, voted: optimistic.voted },
    }),
  );
  try {
    const res = await fetch('/api/votes', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
    if (!res.ok) throw new Error(`Vote request failed (${res.status})`);
    const data = (await res.json()) as { count?: number; voted?: boolean };
    const authoritative: VoteToggleDetail = {
      slug,
      count: typeof data.count === 'number' ? data.count : optimistic.count,
      voted: typeof data.voted === 'boolean' ? data.voted : optimistic.voted,
    };
    cache.counts[slug] = authoritative.count;
    if (authoritative.voted) cache.voted.add(slug);
    else cache.voted.delete(slug);
    window.dispatchEvent(new CustomEvent<VoteToggleDetail>(VOTE_EVENT, { detail: authoritative }));
    return authoritative;
  } catch {
    cache.counts[slug] = previousCount;
    if (previousVoted) cache.voted.add(slug);
    else cache.voted.delete(slug);
    window.dispatchEvent(
      new CustomEvent<VoteToggleDetail>(VOTE_EVENT, {
        detail: { slug, count: previousCount, voted: previousVoted },
      }),
    );
    return { slug, count: previousCount, voted: previousVoted };
  }
}


/**
 * React hook binding one component to a model's live vote state.
 * `initialCount` seeds the first paint (server-rendered count where known).
 */
export function useModelVote(
  slug: string,
  initialCount = 0,
): { count: number; voted: boolean; toggle: () => void } {
  const [count, setCount] = useState(() =>
    Math.max(0, cache.counts[slug] ?? initialCount ?? 0),
  );
  const [voted, setVoted] = useState(() => cache.voted.has(slug));
  const slugRef = useRef(slug);

  // Keep the ref current in an effect (never during render).
  useEffect(() => {
    slugRef.current = slug;
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    if (!cache.loaded) {
      loadVotes([slug]).then(() => {
        if (cancelled) return;
        setCount((prev) => cache.counts[slug] ?? prev);
        setVoted(cache.voted.has(slug));
      });
    }
    // Already-loaded cache is read during render via useState initializers
    // above (and re-synced by vote events), so no synchronous setState here.
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<VoteToggleDetail>).detail;
      if (!detail || detail.slug !== slugRef.current) return;
      setCount(detail.count);
      setVoted(detail.voted);
    };
    window.addEventListener(VOTE_EVENT, handler);
    return () => {
      cancelled = true;
      window.removeEventListener(VOTE_EVENT, handler);
    };
  }, [slug]);

  const toggle = useCallback(() => {
    const s = slugRef.current;
    const nextVoted = !cache.voted.has(s);
    void toggleVoteOptimistic(s, {
      count: Math.max(0, (cache.counts[s] ?? count) + (nextVoted ? 1 : -1)),
      voted: nextVoted,
    });
  }, [count]);

  return { count, voted, toggle };
}

/** Bulk hook: fetches counts for a slug list and re-renders on any change. */
export function useVoteCounts(slugs: string[]): {
  counts: Record<string, number>;
  voted: Set<string>;
  toggle: (slug: string) => void;
} {
  const [, setRevision] = useState(0);
  const slugsKey = slugs.slice(0, 250).join(',');

  useEffect(() => {
    let cancelled = false;
    loadVotes(slugsKey ? slugsKey.split(',') : []).then(() => {
      if (!cancelled) setRevision((r) => r + 1);
    });
    const handler = () => {
      if (!cancelled) setRevision((r) => r + 1);
    };
    window.addEventListener(VOTE_EVENT, handler);
    return () => {
      cancelled = true;
      window.removeEventListener(VOTE_EVENT, handler);
    };
  }, [slugsKey]);

  const toggle = useCallback((slug: string) => {
    const nextVoted = !cache.voted.has(slug);
    void toggleVoteOptimistic(slug, {
      count: Math.max(0, (cache.counts[slug] ?? 0) + (nextVoted ? 1 : -1)),
      voted: nextVoted,
    });
  }, []);

  return { counts: { ...cache.counts }, voted: new Set(cache.voted), toggle };
}
