import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { verifyAdminRequest } from '../../../../lib/adminAuth';
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateKeyForIp,
} from '../../../../lib/rateLimitServer';
import { normalizeDedupeRecord } from '../../../../lib/modelDedupe';
import {
  parseDedupeVerdictContent,
  type DedupeVerdict,
  type DedupeVerdictParseFailure,
} from '../../../../lib/dedupeVerdict';

export const dynamic = 'force-dynamic';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_DEDUPE_MODEL = 'openrouter/free';
const MAX_MATCHES = 8;
// One overall deadline for the initial call plus its single retry. The
// route remains an interactive admin action, so this stays bounded.
const UPSTREAM_TIMEOUT_MS = 20000;
const MAX_OUTPUT_TOKENS = 800;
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

interface UpstreamErrorInfo {
  code: number | string | null;
  message: string;
}

interface OpenRouterPayload {
  id?: string;
  model?: string;
  error?: unknown;
  choices?: Array<{
    finish_reason?: string | null;
    error?: unknown;
    message?: {
      content?: unknown;
      refusal?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

type DedupeAttemptFailureKind =
  | 'http_error'
  | 'provider_error_in_200'
  | 'invalid_json_response'
  | 'network_error'
  | 'timeout'
  | DedupeVerdictParseFailure;

interface DedupeAttemptFailure {
  kind: DedupeAttemptFailureKind;
  status: number;
  retryable: boolean;
  message: string;
  providerModel?: string;
  finishReason?: string | null;
  providerError?: UpstreamErrorInfo | null;
}

type DedupeAttemptResult =
  | {
      ok: true;
      verdict: DedupeVerdict;
      matchedSlug: string | null;
      confidence: number | null;
      reason: string;
      providerModel: string;
      attempts: number;
    }
  | {
      ok: false;
      failure: DedupeAttemptFailure;
      attempts: number;
    };

const DEDUPE_RESPONSE_FORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'dedupe_verdict',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        verdict: {
          type: 'string',
          enum: ['exact_duplicate', 'version_or_tier_variant', 'distinct_model'],
        },
        matchedSlug: {
          type: ['string', 'null'],
        },
        confidence: {
          type: 'number',
          minimum: 0,
          maximum: 1,
        },
        reason: {
          type: 'string',
          maxLength: 240,
        },
      },
      required: ['verdict', 'matchedSlug', 'confidence', 'reason'],
      additionalProperties: false,
    },
  },
} as const;

function upstreamError(value: unknown): UpstreamErrorInfo | null {
  if (!isRecord(value)) return null;
  const codeValue = value.code;
  const code =
    typeof codeValue === 'number' || typeof codeValue === 'string' ? codeValue : null;
  const message =
    typeof value.message === 'string' && value.message.trim()
      ? value.message.trim().slice(0, 300)
      : isRecord(value.metadata) && typeof value.metadata.provider_name === 'string'
        ? `Provider error (${value.metadata.provider_name})`
        : 'Unknown provider error';
  return { code, message };
}

function unsupportedStructuredOutput(
  status: number,
  detailMessage: string,
): boolean {
  return (
    (status === 400 || status === 404 || status === 422) &&
    /structured|response_format|json_schema|not supported|unsupported/i.test(detailMessage)
  );
}

function errorMessageForAttempt(failure: DedupeAttemptFailure): string {
  switch (failure.kind) {
    case 'provider_error_in_200':
      return failure.providerError?.message
        ? `OpenRouter returned a provider error instead of a verdict: ${failure.providerError.message}`
        : 'OpenRouter returned a provider error instead of a verdict.';
    case 'finish_reason_length':
      return 'The AI verdict was truncated before it produced JSON.';
    case 'empty_content':
      return 'OpenRouter returned an empty verdict response.';
    case 'invalid_json':
      return 'The AI response was not valid JSON.';
    case 'invalid_verdict':
      return 'The AI response did not contain a recognized dedupe verdict.';
    case 'unsupported_content_shape':
      return 'OpenRouter returned an unsupported response shape.';
    case 'invalid_json_response':
      return 'OpenRouter returned an unreadable JSON response.';
    case 'timeout':
      return 'AI check timed out.';
    case 'http_error':
      return failure.message || `OpenRouter request failed (${failure.status}).`;
    case 'network_error':
      return 'AI check could not reach OpenRouter.';
  }
}


function json(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

interface RunDedupeAttemptInput {
  apiKey: string;
  requestedModel: string;
  systemPrompt: string;
  userPrompt: string;
  matches: SlimRecord[];
  signal: AbortSignal;
  attempt: number;
  useStructuredOutput: boolean;
}

async function runDedupeAttempt(
  input: RunDedupeAttemptInput,
): Promise<DedupeAttemptResult> {
  const { apiKey, requestedModel, systemPrompt, userPrompt, matches, signal, attempt } = input;

  let response: Response;
  try {
    response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: requestedModel,
        temperature: 0,
        max_tokens: MAX_OUTPUT_TOKENS,
        response_format: input.useStructuredOutput
          ? DEDUPE_RESPONSE_FORMAT
          : { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: aborted ? 'timeout' : 'network_error',
        status: aborted ? 504 : 502,
        retryable: !aborted,
        message: aborted ? 'AI check timed out.' : 'AI check could not reach OpenRouter.',
      },
    };
  }

  if (response.status === 429) {
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: 'http_error',
        status: 429,
        retryable: false,
        message: 'OpenRouter free tier is rate-limited right now.',
      },
    };
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    let detailMessage = '';
    try {
      const parsedDetail: unknown = JSON.parse(detail);
      detailMessage =
        upstreamError(isRecord(parsedDetail) ? parsedDetail.error : null)?.message ?? '';
    } catch {
      detailMessage = detail.trim().slice(0, 200);
    }
    const unsupported = input.useStructuredOutput &&
      unsupportedStructuredOutput(response.status, detailMessage);
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: unsupported ? 'unsupported_content_shape' : 'http_error',
        status: response.status,
        retryable: unsupported || response.status >= 500,
        message: detailMessage || `OpenRouter request failed (${response.status}).`,
      },
    };
  }

  const payload = (await response.json().catch(() => null)) as OpenRouterPayload | null;
  if (!payload) {
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: 'invalid_json_response',
        status: 502,
        retryable: true,
        message: 'OpenRouter returned an unreadable JSON response.',
      },
    };
  }

  const providerModel =
    typeof payload.model === 'string' && payload.model.trim()
      ? payload.model.trim()
      : requestedModel;
  const choice = payload.choices?.[0];
  const embeddedError = upstreamError(payload.error) ?? upstreamError(choice?.error);

  if (embeddedError) {
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: 'provider_error_in_200',
        status: 200,
        retryable: true,
        message: embeddedError.message,
        providerModel,
        finishReason: choice?.finish_reason ?? null,
        providerError: embeddedError,
      },
    };
  }

  const parsed = parseDedupeVerdictContent(
    choice?.message?.content ?? null,
    choice?.finish_reason ?? null,
  );
  if (!parsed.ok) {
    const refusal =
      typeof choice?.message?.refusal === 'string' && choice.message.refusal.trim()
        ? choice.message.refusal.trim().slice(0, 300)
        : null;
    return {
      ok: false,
      attempts: attempt,
      failure: {
        kind: parsed.failure,
        status: 200,
        retryable: true,
        message: refusal ?? 'OpenRouter response could not be parsed.',
        providerModel,
        finishReason: choice?.finish_reason ?? null,
        providerError: null,
      },
    };
  }

  return {
    ok: true,
    verdict: parsed.value.verdict,
    matchedSlug:
      parsed.value.matchedSlug &&
      matches.some((m) => m.slug === parsed.value.matchedSlug)
        ? parsed.value.matchedSlug
        : null,
    confidence: parsed.value.confidence,
    reason: parsed.value.reason,
    providerModel,
    attempts: attempt,
  };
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

  const requestedModel =
    (process.env.OPENROUTER_DEDUPE_MODEL || '').trim() || DEFAULT_DEDUPE_MODEL;
  const systemPrompt =
    'You are a strict catalog deduplication judge for an LLM model registry. ' +
    'Given one candidate model and a shortlist of existing models, decide whether the candidate is the SAME model as one of them (exact_duplicate), a different version/tier/size of the same family (version_or_tier_variant), or a genuinely distinct model (distinct_model). ' +
    'Dated snapshots of the same release, -preview/-latest/-exp/-instruct suffix variants, and gateway re-listings of the same underlying model count as exact_duplicate. ' +
    'Different sizes (3B vs 8B), different tiers (Pro vs standard, Plus vs base), and different version numbers (3.1 vs 3.5) are version_or_tier_variant, never exact_duplicate. ' +
    'Return only the requested JSON object. ' +
    'confidence is 0..1. reason is at most 25 words. matchedSlug must be one of the shortlist slugs or null.';
  const userPrompt = JSON.stringify({ candidate, shortlist: matches });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const attemptInput = {
      apiKey,
      requestedModel,
      systemPrompt,
      userPrompt,
      matches,
      signal: controller.signal,
    };

    let result = await runDedupeAttempt({
      ...attemptInput,
      attempt: 1,
      useStructuredOutput: true,
    });

    // One controlled retry for transient, truncated, or unparseable
    // responses. A structured-output rejection retries in json_object
    // mode; otherwise the free router may select another eligible model.
    if (!result.ok && result.failure.retryable && !controller.signal.aborted) {
      result = await runDedupeAttempt({
        ...attemptInput,
        attempt: 2,
        useStructuredOutput: result.failure.kind !== 'unsupported_content_shape',
      });
    }

    if (!result.ok) {
      const { failure, attempts } = result;
      return json(
        {
          ok: true,
          configured: true,
          available: false,
          rateLimited: failure.status === 429,
          verdict: null,
          error: errorMessageForAttempt(failure),
          failureKind: failure.kind,
          providerModel: failure.providerModel ?? null,
          finishReason: failure.finishReason ?? null,
          providerErrorCode: failure.providerError?.code ?? null,
          attempts,
        },
        failure.status === 429 ? 429 : failure.status === 200 ? 502 : failure.status,
      );
    }

    const responseResult: Record<string, unknown> = {
      configured: true,
      available: true,
      verdict: result.verdict,
      matchedSlug: result.matchedSlug,
      confidence: result.confidence,
      reason: result.reason,
      model: requestedModel,
      providerModel: result.providerModel,
      attempts: result.attempts,
    };
    cacheSet(key, responseResult);
    return json({ ok: true, ...responseResult });
  } finally {
    clearTimeout(timer);
  }
}

