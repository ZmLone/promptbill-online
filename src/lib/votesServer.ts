import { createHash } from 'node:crypto';

/**
 * Server-side community vote storage.
 *
 * Counts live in a single Redis hash (`promptbill:votes:counts`, field = model
 * slug, value = upvote count). Per-voter deduplication lives in one set per
 * model (`promptbill:votes:voters:{slug}`) holding a hashed fingerprint of
 * IP + visitor cookie + user agent, so a visitor can toggle their vote but
 * cannot inflate a count by refreshing.
 *
 * Credentials come from the existing KV_REST_API_URL / KV_REST_API_TOKEN
 * environment variables (the Upstash instance already used across this
 * project, e.g. together-hawk-149278.upstash.io) — no UPSTASH_REDIS_REST_URL
 * is expected. When KV_REST_API_* is unset (local dev without .env), the
 * same contract is served from process memory so the feature stays fully
 * functional.
 */

export const VOTES_COUNTS_KEY = 'promptbill:votes:counts';
export const VOTES_VOTERS_PREFIX = 'promptbill:votes:voters:';

export interface VoteState {
  counts: Record<string, number>;
  voted: string[];
  persistent: boolean;
}

// Same env pair the rest of the project uses for its Upstash store
// (KV_REST_API_URL / KV_REST_API_TOKEN). No UPSTASH_REDIS_REST_URL expected.
function getRedisWriteConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

function getRedisReadConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || '').trim();
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.KV_REST_API_READ_ONLY_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isVoteStoragePersistent(): boolean {
  return getRedisWriteConfig() !== null;
}

async function redisPipeline(
  commands: Array<Array<string | number>>,
  config: { url: string; token: string } | null = getRedisWriteConfig(),
): Promise<unknown[] | null> {
  const cfg = config;
  if (!cfg) return null;
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Redis pipeline failed (${res.status})`);
  const json = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  return json.map((entry) => entry?.result ?? null);
}

function parseCount(value: unknown): number {
  const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseHashResult(result: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!result) return out;
  if (Array.isArray(result)) {
    for (let i = 0; i + 1 < result.length; i += 2) {
      const field = String(result[i] ?? '');
      if (field) out[field] = parseCount(result[i + 1]);
    }
    return out;
  }
  if (typeof result === 'object') {
    for (const [field, value] of Object.entries(result as Record<string, unknown>)) {
      out[field] = parseCount(value);
    }
  }
  return out;
}


// ---------------------------------------------------------------------------
// In-memory fallback (no Redis credentials configured)
// ---------------------------------------------------------------------------

const memoryCounts = new Map<string, number>();
const memoryVoters = new Map<string, Set<string>>();

function memoryGetState(fingerprint: string | null, slugs: string[]): VoteState {
  const counts: Record<string, number> = {};
  const wanted = slugs.length > 0 ? slugs : [...memoryCounts.keys()];
  for (const slug of wanted) {
    const count = memoryCounts.get(slug) ?? 0;
    if (count > 0) counts[slug] = count;
  }
  const voted = fingerprint
    ? [...memoryVoters.entries()]
        .filter(([, set]) => set.has(fingerprint))
        .map(([slug]) => slug)
        .filter((slug) => slugs.length === 0 || slugs.includes(slug))
    : [];
  return { counts, voted, persistent: false };
}

function memoryToggleVote(slug: string, fingerprint: string): { count: number; voted: boolean } {
  let set = memoryVoters.get(slug);
  if (!set) {
    set = new Set<string>();
    memoryVoters.set(slug, set);
  }
  let voted: boolean;
  if (set.has(fingerprint)) {
    set.delete(fingerprint);
    memoryCounts.set(slug, Math.max(0, (memoryCounts.get(slug) ?? 0) - 1));
    voted = false;
  } else {
    set.add(fingerprint);
    memoryCounts.set(slug, (memoryCounts.get(slug) ?? 0) + 1);
    voted = true;
  }
  return { count: memoryCounts.get(slug) ?? 0, voted };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function fingerprintVoter(req: Request, overrideVisitorId?: string): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip =
    forwarded.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    'unknown-ip';
  let visitor = (overrideVisitorId ?? '').trim();
  if (!visitor) {
    const cookieHeader = req.headers.get('cookie') || '';
    for (const part of cookieHeader.split(';')) {
      const [key, ...rest] = part.trim().split('=');
      if (key === 'promptbill_voter') visitor = rest.join('=').trim();
    }
  }
  const ua = req.headers.get('user-agent') || '';
  const secret = process.env.PROMPTBILL_VOTE_SECRET || 'promptbill-community';
  return createHash('sha256')
    .update(`${secret}:${ip}:${visitor}:${ua}`)
    .digest('hex')
    .slice(0, 32);
}

export async function getVoteState(
  fingerprint: string | null,
  slugs: string[],
): Promise<VoteState> {
  const readCfg = getRedisReadConfig();
  if (!readCfg) return memoryGetState(fingerprint, slugs);
  try {
    const commands: Array<Array<string | number>> = [['HGETALL', VOTES_COUNTS_KEY]];
    const cleanSlugs = slugs.filter(Boolean);
    if (fingerprint) {
      for (const slug of cleanSlugs) {
        commands.push(['SISMEMBER', `${VOTES_VOTERS_PREFIX}${slug}`, fingerprint]);
      }
    }
    const results = await redisPipeline(commands, readCfg);
    if (!results) return memoryGetState(fingerprint, slugs);
    const all = parseHashResult(results[0]);
    const counts: Record<string, number> = {};
    for (const slug of cleanSlugs.length > 0 ? cleanSlugs : Object.keys(all)) {
      if (all[slug] && all[slug] > 0) counts[slug] = all[slug];
    }
    const voted: string[] = [];
    if (fingerprint) {
      cleanSlugs.forEach((slug, i) => {
        if (results[i + 1] === 1 || results[i + 1] === true) voted.push(slug);
      });
    }
    return { counts, voted, persistent: true };
  } catch {
    return memoryGetState(fingerprint, slugs);
  }
}

export async function getVoteCounts(slugs: string[]): Promise<Record<string, number>> {
  // Static HTML gets live counts from the browser after hydration.
  if (process.env.NEXT_PHASE === 'phase-production-build') return {};
  const state = await getVoteState(null, slugs);
  return state.counts;
}

export async function toggleVote(
  slug: string,
  fingerprint: string,
): Promise<{ count: number; voted: boolean; persistent: boolean }> {
  if (!getRedisWriteConfig()) {
    return { ...memoryToggleVote(slug, fingerprint), persistent: false };
  }
  try {
    const votersKey = `${VOTES_VOTERS_PREFIX}${slug}`;
    const check = await redisPipeline([['SISMEMBER', votersKey, fingerprint]]);
    const alreadyVoted = check?.[0] === 1 || check?.[0] === true;
    if (alreadyVoted) {
      const results = await redisPipeline([
        ['SREM', votersKey, fingerprint],
        ['HINCRBY', VOTES_COUNTS_KEY, slug, -1],
        ['HGET', VOTES_COUNTS_KEY, slug],
      ]);
      let count = parseCount(results?.[2]);
      if (count < 0) {
        count = 0;
        await redisPipeline([['HSET', VOTES_COUNTS_KEY, slug, '0']]).catch(() => undefined);
      }
      return { count, voted: false, persistent: true };
    }
    const results = await redisPipeline([
      ['SADD', votersKey, fingerprint],
      ['HINCRBY', VOTES_COUNTS_KEY, slug, 1],
      ['HGET', VOTES_COUNTS_KEY, slug],
    ]);
    return { count: parseCount(results?.[2]), voted: true, persistent: true };
  } catch {
    return { ...memoryToggleVote(slug, fingerprint), persistent: false };
  }
}

/** InteractionCounter JSON-LD fragment for a model's real upvote count (omitted when 0). */
export function voteInteractionStatistic(count: number, url: string) {
  const safeCount = Math.floor(count);
  if (!Number.isFinite(safeCount) || safeCount <= 0) return null;
  return {
    '@type': 'InteractionCounter',
    interactionType: 'https://schema.org/LikeAction',
    userInteractionCount: safeCount,
    url,
  };
}
