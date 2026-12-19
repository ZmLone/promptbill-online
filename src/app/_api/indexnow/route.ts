import { NextResponse } from 'next/server';

const HOST = 'promptbill.online';
const DEFAULT_KEY = 'ba1b3cd68ceb3e9efd3344a95abd5bd3';
const MAX_URLS = 500;
const BLOCKED_PREFIXES = ['/admin', '/api', '/news'];

/**
 * Normalize a candidate URL to the strict canonical form
 * https://promptbill.online/... (www. is rewritten to the apex).
 * Returns null for foreign hosts and /admin, /api, /news paths.
 */
function normalizeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol === 'http:') parsed.protocol = 'https:';
  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname === `www.${HOST}`) parsed.hostname = HOST;
  if (parsed.hostname !== HOST) return null;
  parsed.hash = '';
  parsed.search = '';
  let pathname = parsed.pathname.replace(/\/{2,}/g, '/');
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '');
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      try {
        return encodeURIComponent(decodeURIComponent(seg));
      } catch {
        return encodeURIComponent(seg);
      }
    });
  const cleanPath = segments.length ? `/${segments.join('/')}` : '/';
  const lower = cleanPath.toLowerCase();
  if (BLOCKED_PREFIXES.some((p) => lower === p || lower.startsWith(`${p}/`))) return null;
  return `https://${HOST}${cleanPath}`;
}

export async function POST(req: Request) {
  try {
    const adminSecret = process.env.ADMIN_PASSWORD;
    if (!adminSecret) {
      // Fail closed: never accept unauthenticated IndexNow submissions.
      return NextResponse.json({ error: 'IndexNow endpoint is not configured.' }, { status: 500 });
    }
    if (req.headers.get('authorization') !== `Bearer ${adminSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as { urlList?: unknown; fromSitemap?: boolean };
    if (body.fromSitemap) {
      // Removed: the old branch re-submitted the entire ~989-URL sitemap
      // (including dead URLs) on every call. Submit an explicit urlList;
      // see scripts/indexnow-collect.mjs for diff-based collection.
      return NextResponse.json(
        { error: 'fromSitemap is no longer supported. Submit an explicit urlList instead.' },
        { status: 400 }
      );
    }

    const rawUrls = Array.isArray(body.urlList) ? body.urlList : [];
    const seen = new Set<string>();
    for (const raw of rawUrls) {
      const normalized = normalizeUrl(raw);
      if (normalized) seen.add(normalized);
      if (seen.size > MAX_URLS) {
        return NextResponse.json(
          { error: `Too many URLs (max ${MAX_URLS} per request).` },
          { status: 400 }
        );
      }
    }
    const urlList = [...seen];

    if (urlList.length === 0) {
      return NextResponse.json({ error: 'No valid promptbill.online URLs found.' }, { status: 400 });
    }

    const key = (process.env.INDEXNOW_KEY || DEFAULT_KEY).trim();
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: HOST,
        key,
        keyLocation: `https://${HOST}/${key}.txt`,
        urlList,
      }),
    });

    const text = await res.text();
    return NextResponse.json(
      { ok: res.ok, status: res.status, submittedCount: urlList.length, response: text },
      { status: res.ok ? 200 : res.status }
    );
  } catch {
    return NextResponse.json({ error: 'IndexNow submission failed.' }, { status: 500 });
  }
}
