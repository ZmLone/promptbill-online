import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { verifyAdminRequest } from '../../../../lib/adminAuth';
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateKeyForIp,
} from '../../../../lib/rateLimitServer';
import { normalizeDedupeRecord } from '../../../../lib/modelDedupe';

export const dynamic = 'force-dynamic';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_DEDUPE_MODEL = 'openrouter/free';
const MAX_MATCHES = 8;
const UPSTREAM_TIMEOUT_MS = 15000;
const RATE_LIMIT = 30;
const RATE_WINDOW_SECONDS = 3600;

// In-instance verdict cache: dedupe checks repeat whenever the admin
// re-opens a card, and free-tier quota is precious. Module scope is fine
// on Render's single instance; the cap prevents unbounded growth.
const VERDICT_CACHE_MAX = 100;
const verdictCache = new Map<string, Record<string, unknown>>();

interface SlimRecord {
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  contextWindow: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSlimRecord(value: unknown): SlimRecord | null {
  if (!isRecord(value)) return null;
  const normalized = normalizeDedupeRecord(value);
  return {
    slug: normalized.slug,
    name: normalized.name,
    provider: normalized.provider,
    providerSlug: normalized.providerKey,
    inputPer1M: normalized.fingerprint.inputPer1M,
    outputPer1M: normalized.fingerprint.outputPer1M,
    contextWindow: normalized.fingerprint.contextWindow,
  };
}

function cacheKey(candidate: SlimRecord, matches: SlimRecord[]): string {
  const payload = JSON.stringify({
    c: candidate.slug,
    m: matches.map((m) => m.slug).sort(),
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

function cacheGet(key: string): Record<string, unknown> | null {
  const hit = verdictCache.get(key);
  if (!hit) return null;
  verdictCache.delete(key);
  verdictCache.set(key, hit);
  return hit;
}

function cacheSet(key: string, value: Record<string, unknown>): void {
  verdictCache.set(key, value);
  while (verdictCache.size > VERDICT_CACHE_MAX) {
    const oldest = verdictCache.keys().next().value;
    if (!oldest) break;
    verdictCache.delete(oldest);
  }
}

const VALID_VERDICTS = new Set([
  'exact_duplicate',
  'version_or_tier_variant',
  'distinct_model',
]);

function parseVerdictJson(text: string): {
  verdict: string;
  matchedSlug: string | null;
  confidence: number | null;
  reason: string;
} | null {
  if (!text) return null;
  const candidates = [text];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced && fenced[1]) candidates.push(fenced[1]);
  const braceStart = text.indexOf('{');
  const braceEnd = text.lastIndexOf('}');
  if (braceStart >= 0 && braceEnd > braceStart) candidates.push(text.slice(braceStart, braceEnd + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      const verdict = typeof parsed.verdict === 'string' ? parsed.verdict : '';
      if (!VALID_VERDICTS.has(verdict)) continue;
      const confidenceRaw = Number(parsed.confidence);
      return {
        verdict,
        matchedSlug: typeof parsed.matchedSlug === 'string' ? parsed.matchedSlug : null,
        confidence: Number.isFinite(confidenceRaw)
          ? Math.min(1, Math.max(0, confidenceRaw))
          : null,
        reason: typeof parsed.reason === 'string' ? parsed.reason.slice(0, 240) : '',
      };
    } catch {
      continue;
    }
  }
  return null;
}

function json(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAdminRequest(req)) {
    return json({ ok: false, error: 'Admin authentication required.' }, 401);
  }

  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    return json({
      ok: true,
      configured: false,
      available: false,
      verdict: null,
      error: 'OPENROUTER_API_KEY is not configured on the server.',
    });
  }

  let body: { candidate?: unknown; matches?: unknown; queueId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const candidate = toSlimRecord(body.candidate);
  if (!candidate) {
    return json({ ok: false, error: 'A candidate model record is required.' }, 400);
  }
  const rawMatches = Array.isArray(body.matches) ? body.matches : [];
  const matches = rawMatches
    .map((m) => toSlimRecord(m))
    .filter((m): m is SlimRecord => m !== null && m.slug !== candidate.slug)
    .slice(0, MAX_MATCHES);

  if (matches.length === 0) {
    return json({
      ok: true,
      configured: true,
      available: false,
      verdict: null,
      error: 'No Stage-1 matches to disambiguate.',
    });
  }

  const key = cacheKey(candidate, matches);
  const cached = cacheGet(key);
  if (cached) {
    return json({ ok: true, ...cached, cached: true });
  }

  // Rate limit BEFORE spending free-tier quota.
  const rateKey = rateKeyForIp(clientIpFromHeaders(req.headers));
  const decision = await checkRateLimit(rateKey, {
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
    prefix: 'admin-dedupe:',
  });
  if (!decision.allowed) {
    return json(
      {
        ok: true,
        configured: true,
        available: false,
        rateLimited: true,
        verdict: null,
        error: 'AI duplicate checks are limited to 30 per hour. Stage-1 results still apply.',
      },
      429,
    );
  }

  const model = (process.env.OPENROUTER_DEDUPE_MODEL || '').trim() || DEFAULT_DEDUPE_MODEL;
  const systemPrompt =
    'You are a strict catalog deduplication judge for an LLM model registry. ' +
    'Given one candidate model and a shortlist of existing models, decide whether the candidate is the SAME model as one of them (exact_duplicate), a different version/tier/size of the same family (version_or_tier_variant), or a genuinely distinct model (distinct_model). ' +
    'Dated snapshots of the same release, -preview/-latest/-exp/-instruct suffix variants, and gateway re-listings of the same underlying model count as exact_duplicate. ' +
    'Different sizes (3B vs 8B), different tiers (Pro vs standard, Plus vs base), and different version numbers (3.1 vs 3.5) are version_or_tier_variant, never exact_duplicate. ' +
    'Reply with ONLY a JSON object: {"verdict":"exact_duplicate"|"version_or_tier_variant"|"distinct_model","matchedSlug":string|null,"confidence":number,"reason":string}. ' +
    'confidence is 0..1. reason is at most 25 words. matchedSlug must be one of the shortlist slugs or null.';
  const userPrompt = JSON.stringify({ candidate, shortlist: matches });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 300,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (res.status === 429) {
      return json(
        {
          ok: true,
          configured: true,
          available: false,
          rateLimited: true,
          verdict: null,
          error: 'OpenRouter free tier is rate-limited right now. Stage-1 results still apply.',
        },
        429,
      );
    }
    if (!res.ok) {
      return json(
        {
          ok: true,
          configured: true,
          available: false,
          verdict: null,
          error: `OpenRouter request failed (${res.status}). Stage-1 results still apply.`,
        },
        502,
      );
    }

    const payload = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const text = payload?.choices?.[0]?.message?.content ?? '';
    const parsed = parseVerdictJson(text);
    if (!parsed) {
      return json({
        ok: true,
        configured: true,
        available: false,
        verdict: null,
        error: 'Could not parse the AI verdict. Stage-1 results still apply.',
      });
    }

    const matchedSlug =
      parsed.matchedSlug && matches.some((m) => m.slug === parsed.matchedSlug)
        ? parsed.matchedSlug
        : null;
    const result: Record<string, unknown> = {
      configured: true,
      available: true,
      verdict: parsed.verdict,
      matchedSlug,
      confidence: parsed.confidence,
      reason: parsed.reason,
      model,
    };
    cacheSet(key, result);
    return json({ ok: true, ...result });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return json(
      {
        ok: true,
        configured: true,
        available: false,
        verdict: null,
        error: aborted
          ? 'AI check timed out. Stage-1 results still apply.'
          : 'AI check failed. Stage-1 results still apply.',
      },
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

