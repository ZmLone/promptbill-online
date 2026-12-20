import { votePrefix } from '@/lib/communityPlayground';
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { fingerprintVoter, getVoteState, toggleVote } from '@/lib/votesServer';
import { getIncludedCatalogModels } from '../../../../worker/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VOTER_COOKIE = 'promptbill_voter';

function validSlugs(): Set<string> {
  return new Set(getIncludedCatalogModels().map((m) => m.slug));
}

function ensureVoterCookie(req: NextRequest, res: NextResponse) {
  if (!req.cookies.get(VOTER_COOKIE)?.value) {
    res.cookies.set(VOTER_COOKIE, randomUUID(), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

function jsonNoStore(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** GET /api/votes?slugs=a,b,c  → { counts, voted, persistent }
 * POST /api/votes { slug }    → { slug, count, voted, persistent } (toggle)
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
  const fingerprint = fingerprintVoter(req);
  let state;
  try {
    state = await getVoteState(fingerprint, requested.map(slug => prefix + slug));
  } catch {
    state = { counts: {}, voted: [] as string[], persistent: false };
  }
  const res = jsonNoStore({
    counts: Object.fromEntries(Object.entries(state.counts).map(([key, count]) => [key.slice(prefix.length), count])),
    voted: state.voted.map(key => key.slice(prefix.length)),
    persistent: state.persistent,
  });
  return ensureVoterCookie(req, res);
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
  const fingerprint = fingerprintVoter(req);
  const result = await toggleVote(prefix + slug, fingerprint);
  const res = jsonNoStore({
    slug,
    count: result.count,
    voted: result.voted,
    persistent: result.persistent,
  });
  return ensureVoterCookie(req, res);
}