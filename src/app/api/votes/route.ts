import { NextRequest, NextResponse } from 'next/server';
import { tursoQuery } from '@/lib/turso';
import { randomUUID } from 'node:crypto';
import { fingerprintVoter, getVoteState, toggleVote } from '@/lib/votesServer';
import { getIncludedCatalogModels } from '@/lib/catalog';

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
  const raw = req.nextUrl.searchParams.get('slugs') || '';
  const slugs = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 250);
  const known = validSlugs();
  const requested = slugs.length > 0 ? slugs.filter((s) => known.has(s)) : [...known];
  const fingerprint = fingerprintVoter(req);
  let state;
  try {
    state = await getVoteState(fingerprint, requested);
  } catch {
    state = { counts: {}, voted: [] as string[], persistent: false };
  }
  const res = jsonNoStore({
    counts: state.counts,
    voted: state.voted,
    persistent: state.persistent,
  });
  return ensureVoterCookie(req, res);
}

export async function POST(req: NextRequest) {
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
  const result = await toggleVote(slug, fingerprint);
  const res = jsonNoStore({
    slug,
    count: result.count,
    voted: result.voted,
    persistent: result.persistent,
  });
  return ensureVoterCookie(req, res);
}