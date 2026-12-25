import { votePrefix } from '@/lib/communityPlayground';
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { fingerprintVoter, getVoteState, toggleVote } from '@/lib/votesServer';
import { buildVoterCookieOptions, VOTER_COOKIE_NAME } from '@/lib/voterCookie';
import { getIncludedCatalogModels } from '../../../../worker/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validSlugs(): Set<string> {
  return new Set(getIncludedCatalogModels().map((m) => m.slug));
}

function readExistingVoterId(req: NextRequest): string | null {
  const value = req.cookies.get(VOTER_COOKIE_NAME)?.value?.trim();
  return value ? value : null;
}

function jsonNoStore(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** GET /api/votes?slugs=a,b,c  → { counts, voted, persistent }
 *  Passive GET never sets a voter cookie; it only checks an existing one if present.
 * POST /api/votes { slug }    → { slug, count, voted, persistent } (toggle)
 *  Issues promptbill_voter (HttpOnly, SameSite=Lax, Secure on HTTPS, 90d) on first vote.
 */
export async function GET(req: NextRequest) {
  const prefix = votePrefix(req.nextUrl.searchParams.get('category'));
  if (prefix === null) return jsonNoStore({ error: 'Unknown category' }, 400);
  const raw = req.nextUrl.searchParams.get('slugs') || '';
  const slugs = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 250);
  const known = validSlugs();
  const requested = slugs.length > 0 ? slugs.filter((s) => known.has(s)) : [...known];
  if (!requested.length) return jsonNoStore({ counts: {}, voted: [], persistent: false });
  const existingId = readExistingVoterId(req);
  const fingerprint = existingId ? fingerprintVoter(req, existingId) : null;
  let state;
  try {
    state = await getVoteState(fingerprint, requested.map((slug) => prefix + slug));
  } catch {
    state = { counts: {}, voted: [] as string[], persistent: false };
  }
  return jsonNoStore({
    counts: Object.fromEntries(Object.entries(state.counts).map(([key, count]) => [key.slice(prefix.length), count])),
    voted: state.voted.map((key) => key.slice(prefix.length)),
    persistent: state.persistent,
  });
}

export async function POST(req: NextRequest) {
  const prefix = votePrefix(req.nextUrl.searchParams.get('category'));
  if (prefix === null) return jsonNoStore({ error: 'Unknown category' }, 400);
  let slug = '';
  try {
    const body = (await req.json()) as { slug?: unknown };
    slug = typeof body?.slug === 'string' ? body.slug.trim() : '';
  } catch {
    slug = '';
  }
  if (!slug || !validSlugs().has(slug)) {
    return jsonNoStore({ error: 'Unknown model slug' }, 400);
  }
  const existingId = readExistingVoterId(req);
  const voterId = existingId || randomUUID();
  const fingerprint = fingerprintVoter(req, voterId);
  const result = await toggleVote(prefix + slug, fingerprint);
  const res = jsonNoStore({
    slug,
    count: result.count,
    voted: result.voted,
    persistent: result.persistent,
  });
  if (!existingId) {
    res.cookies.set(VOTER_COOKIE_NAME, voterId, buildVoterCookieOptions(req));
  }
  return res;
}