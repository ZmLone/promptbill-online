import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../lib/adminAuth';
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateKeyForIp,
} from '../../../../lib/rateLimitServer';
import {
  acceptAiCleanedName,
  cleanOfficialModelName,
  parseAiCleanedName,
} from '../../../../lib/modelNameCleanup';

export const dynamic = 'force-dynamic';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_CLEAN_MODEL = 'openrouter/free';
const UPSTREAM_TIMEOUT_MS = 15000;
const RATE_LIMIT = 30;
const RATE_WINDOW_SECONDS = 3600;

function json(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

interface UpstreamErrorInfo {
  code: number | string | null;
  message: string;
}

function upstreamError(value: unknown): UpstreamErrorInfo | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const codeValue = record.code;
  const code =
    typeof codeValue === 'number' || typeof codeValue === 'string' ? codeValue : null;
  const metadata =
    record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
      ? (record.metadata as Record<string, unknown>)
      : null;
  const message =
    typeof record.message === 'string' && record.message.trim()
      ? record.message.trim().slice(0, 300)
      : metadata && typeof metadata.raw === 'string' && metadata.raw.trim()
        ? metadata.raw.trim().slice(0, 300)
        : 'Unknown provider error';
  return { code, message };
}

function deterministicResult(rawName: string, deterministic: string, extra: Record<string, unknown> = {}) {
  return json({
    ok: true,
    configured: true,
    available: true,
    name: deterministic,
    cleanedName: deterministic,
    rawName,
    source: 'deterministic',
    ...extra,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAdminRequest(req)) {
    return json({ ok: false, error: 'Admin authentication required.' }, 401);
  }

  let body: { name?: unknown; rawName?: unknown; queueId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ ok: false, error: 'Invalid JSON request body.' }, 400);
  }

  const rawName = asString(body.rawName) || asString(body.name);
  if (!rawName) {
    return json({ ok: false, error: 'A model name is required.' }, 400);
  }

  const deterministic = cleanOfficialModelName(rawName) || rawName;
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    return deterministicResult(rawName, deterministic, {
      configured: false,
      providerModel: null,
      providerErrorCode: null,
    });
  }

  const rateKey = rateKeyForIp(clientIpFromHeaders(req.headers));
  const decision = await checkRateLimit(rateKey, {
    limit: RATE_LIMIT,
    windowSeconds: RATE_WINDOW_SECONDS,
    prefix: 'admin-clean-name:',
  });
  if (!decision.allowed) {
    return deterministicResult(rawName, deterministic, {
      rateLimited: true,
      providerModel: null,
      providerErrorCode: null,
      error: 'AI name cleanup is limited to 30 per hour. Showing the deterministic cleanup instead.',
    });
  }

  const requestedModel =
    (process.env.OPENROUTER_NAME_CLEAN_MODEL || '').trim() ||
    (process.env.OPENROUTER_DEDUPE_MODEL || '').trim() ||
    DEFAULT_CLEAN_MODEL;

  const systemPrompt =
    'You clean LLM model display names for a model registry. ' +
    'Given a raw gateway-listed title, return only the official product display name as a JSON object: {"cleanedName": "..."}. ' +
    'Strip gateway/router prefixes (OpenRouter:, Kilo Gateway:, Vercel AI Gateway, Together AI, ...), routing suffixes (:free, (free), :extended, :thinking, -free, snapshot/build/date noise), and trailing dates. ' +
    'Preserve the legitimate official product name, tiers, sizes, and version numbers exactly (for example "GPT-4o", "Qwen 3.7 Flash", "Claude Sonnet 4.6", "Flint v1.1"). ' +
    'Do not invent, translate, or reformat version numbers. Return only the JSON object.';
  const userPrompt = JSON.stringify({ rawName, deterministicCleanup: deterministic });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    // Prompt-only by design: no `response_format` key at all, so free
    // upstreams that reject structured output cannot break this endpoint.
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
          max_tokens: 120,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return deterministicResult(rawName, deterministic, {
        providerModel: requestedModel,
        providerErrorCode: aborted ? 'timeout' : 'network_error',
        failureKind: aborted ? 'timeout' : 'network_error',
        error: aborted
          ? 'AI name cleanup timed out; showing the deterministic cleanup.'
          : 'AI name cleanup could not reach OpenRouter; showing the deterministic cleanup.',
      });
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      let parsedError: UpstreamErrorInfo | null = null;
      let detailMessage = '';
      try {
        const parsedDetail: unknown = JSON.parse(detail);
        parsedError = upstreamError(
          parsedDetail && typeof parsedDetail === 'object' && !Array.isArray(parsedDetail)
            ? (parsedDetail as Record<string, unknown>).error
            : null,
        );
        detailMessage = parsedError?.message ?? '';
      } catch {
        detailMessage = detail.trim().slice(0, 200);
      }
      return deterministicResult(rawName, deterministic, {
        providerModel: requestedModel,
        providerErrorCode: parsedError?.code ?? response.status,
        failureKind: 'http_error',
        error: `AI name cleanup failed (${response.status})${detailMessage ? `: ${detailMessage}` : ''}; showing the deterministic cleanup.`,
      });
    }

    const payload = (await response.json().catch(() => null)) as {
      model?: unknown;
      error?: unknown;
      choices?: Array<{ message?: { content?: unknown }; error?: unknown }>;
    } | null;
    const providerModel =
      payload && typeof payload.model === 'string' && payload.model.trim()
        ? payload.model.trim()
        : requestedModel;
    const embeddedError =
      upstreamError(payload?.error) ?? upstreamError(payload?.choices?.[0]?.error);
    if (embeddedError) {
      return deterministicResult(rawName, deterministic, {
        providerModel,
        providerErrorCode: embeddedError.code,
        failureKind: 'provider_error_in_200',
        error: `AI name cleanup returned a provider error${embeddedError.message ? `: ${embeddedError.message}` : ''}; showing the deterministic cleanup.`,
      });
    }

    const aiName = parseAiCleanedName(payload?.choices?.[0]?.message?.content ?? null);
    const accepted = acceptAiCleanedName(rawName, aiName);
    if (accepted) {
      return json({
        ok: true,
        configured: true,
        available: true,
        name: accepted,
        cleanedName: accepted,
        rawName,
        source: 'ai',
        providerModel,
        providerErrorCode: null,
      });
    }

    return deterministicResult(rawName, deterministic, {
      providerModel,
      providerErrorCode: null,
      failureKind: 'invalid_ai_name',
      error: 'AI cleanup was unusable; showing the deterministic cleanup.',
    });
  } finally {
    clearTimeout(timer);
  }
}
