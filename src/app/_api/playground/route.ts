import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import {
  getActivelyTrackedCatalogModels,
  getIncludedCatalogModels,
  getModelBySlug,
  type CatalogModel,
} from '../../../../worker/catalog';
import { estimatePromptTokens } from '@/lib/communityPlayground';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Live playground inference.
 *
 * Request:  POST { slugs: string[], systemPrompt: string,
 *                  threads: Record<slug, Turn[]>, prompt: string }
 *           Turn = { role: 'user' | 'assistant', text: string }
 *           Each model receives ONLY its own prior thread (no cross-model
 *           contamination); `prompt` is the new user turn appended per model.
 *           Legacy shape { slugs, systemPrompt, messages: Turn[] } is also
 *           accepted, with the last user turn treated as the prompt.
 * Optional: header `x-openrouter-key` (visitor-supplied BYOK key from the
 *           "Use My Key" drawer; kept only in their sessionStorage and sent
 *           per-request — never stored server-side).
 *
 * Response: { results: Record<slug, ModelResult>, rateLimit }
 *           ModelResult carries the streamed-by-client text, real measured
 *           latency (ms), real usage token counts from the provider (with a
 *           clean length-based fallback), exact USD cost computed from the
 *           SELECTED catalog model's per-1M rates, and — for paid models
 *           answered by a free preview model — a `preview` badge.
 *
 * Routing per selected catalog model:
 *   - provider === "Google" (any Gemini/Gemma slug) -> Gemini REST via
 *     GEMINI_API_KEY, mapped to a valid REST model id
 *     (gemini-2.5-flash-lite / gemini-2.5-flash / gemini-2.0-flash).
 *   - Catalog free-tier families (DeepSeek / Llama 4 / Qwen3 / GPT-OSS /
 *     Gemma 3 / OpenRouter free router) -> OpenRouter `:free` endpoints
 *     via OPENROUTER_API_KEY.
 *   - Everything else (paid-only) -> openrouter/free preview, automatically
 *     falling back to gemini-2.5-flash via GEMINI_API_KEY if OpenRouter
 *     rate-limits, badged "Live preview · Rated at [Model Name]".
 *   - A visitor BYOK OpenRouter key upgrades paid models to direct calls
 *     on their own quota (no preview badge).
 *
 * No simulated or template replies are ever returned: if every live path
 * fails, the per-model result carries an honest `error` and the client
 * shows a retry control.
 *
 * API keys are read from server env only and never sent to the browser.
 * Free-tier usage is protected by a per-IP rate limit (15 runs/hour) in
 * Upstash via KV_REST_API_URL / KV_REST_API_TOKEN, with an in-memory
 * fallback when KV is not configured.
 * Free-quota requests require a server-side Turnstile secret and a
 * verified token. Visitors using their own provider key retain BYOK.
 */

const MAX_MODELS = 4;
const MAX_TOKENS = 1200;
// Appended to every system prompt sent upstream so responses stay
// complete and well-structured without burning the full token budget.
const RESPONSE_STYLE_HINT = 'Give complete, well-structured, concise answers.';
const FREE_PREVIEW_MODEL = 'openrouter/free';
const RATE_LIMIT_PER_HOUR = 15;
const RATE_WINDOW_SECONDS = 3600;

interface Turn {
  role: 'user' | 'assistant';
  text: string;
}

interface ModelResult {
  slug: string;
  modelName: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  usageSource?: 'provider' | 'estimated' | 'mixed';
  costUsd: number | null;
  providerNote: string | null;
  truncated?: boolean;
  route: 'gemini' | 'openrouter-free' | 'openrouter-byok' | 'preview' | 'fallback';
  error?: string;
}

function jsonNoStore(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

// ---------------------------------------------------------------------------
// Catalog lookup (server-side, authoritative pricing/context)
// ---------------------------------------------------------------------------

function findCatalogModel(slug: string): CatalogModel | null {
  const bySlug = getModelBySlug(slug);
  if (bySlug) return bySlug;
  const wanted = slug.toLowerCase();
  return (
    getIncludedCatalogModels().find(
      (m) => m.slug.toLowerCase() === wanted || m.id.toLowerCase() === wanted,
    ) ?? null
  );
}

function validSlugs(): Set<string> {
  return new Set(getActivelyTrackedCatalogModels().flatMap((m) => [m.slug, m.id]));
}

function costFor(model: CatalogModel, inputTokens: number, outputTokens: number): number | null {
  if (inputTokens > 0 && (model.inputPer1M === null || !Number.isFinite(model.inputPer1M))) {
    return null;
  }
  if (outputTokens > 0 && (model.outputPer1M === null || !Number.isFinite(model.outputPer1M))) {
    return null;
  }
  if (model.inputPer1M === null && model.outputPer1M === null) return null;
  return (
    ((model.inputPer1M ?? 0) * inputTokens + (model.outputPer1M ?? 0) * outputTokens) /
    1_000_000
  );
}

// ---------------------------------------------------------------------------
// Upstash rate limiting (KV_REST_API_URL / KV_REST_API_TOKEN), in-memory fallback
// ---------------------------------------------------------------------------

function getWriteConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function kvPipeline(
  commands: Array<Array<string | number>>,
): Promise<unknown[] | null> {
  const cfg = getWriteConfig();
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
  if (!res.ok) throw new Error(`KV pipeline failed (${res.status})`);
  const json = (await res.json()) as Array<{ result?: unknown }>;
  return json.map((entry) => entry?.result ?? null);
}

interface RateDecision {
  allowed: boolean;
  remaining: number;
  limit: number;
  persistent: boolean;
}

const memoryRate = new Map<string, { count: number; resetAt: number }>();

async function memoryCheckRate(key: string): Promise<RateDecision> {
  const now = Date.now();
  const entry = memoryRate.get(key);
  if (!entry || entry.resetAt <= now) {
    memoryRate.set(key, { count: 1, resetAt: now + RATE_WINDOW_SECONDS * 1000 });
    return { allowed: true, remaining: RATE_LIMIT_PER_HOUR - 1, limit: RATE_LIMIT_PER_HOUR, persistent: false };
  }
  entry.count += 1;
  const allowed = entry.count <= RATE_LIMIT_PER_HOUR;
  return {
    allowed,
    remaining: Math.max(0, RATE_LIMIT_PER_HOUR - entry.count),
    limit: RATE_LIMIT_PER_HOUR,
    persistent: false,
  };
}

async function checkRateLimit(key: string): Promise<RateDecision> {
  const redisKey = `promptbill:playground:rate:${key}`;
  try {
    const results = await kvPipeline([
      ['INCR', redisKey],
      ['TTL', redisKey],
    ]);
    if (!results) return memoryCheckRate(key);
    const count = typeof results[0] === 'number' ? results[0] : Number(results[0] ?? 0);
    const ttl = typeof results[1] === 'number' ? results[1] : Number(results[1] ?? -1);
    if (ttl === -1) {
      await kvPipeline([['EXPIRE', redisKey, RATE_WINDOW_SECONDS]]).catch(() => undefined);
    }
    const allowed = count <= RATE_LIMIT_PER_HOUR;
    return {
      allowed,
      remaining: Math.max(0, RATE_LIMIT_PER_HOUR - count),
      limit: RATE_LIMIT_PER_HOUR,
      persistent: true,
    };
  } catch {
    return memoryCheckRate(key);
  }
}

function rateKeyFor(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip =
    forwarded.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    'unknown-ip';
  return createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

// ---------------------------------------------------------------------------
// Cloudflare Turnstile bot protection (free-quota runs only)
// ---------------------------------------------------------------------------

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function clientIpFor(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  return (
    forwarded.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    ''
  );
}

async function verifyTurnstileToken(token: string, remoteIp: string): Promise<boolean> {
  const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  // Graceful local fallback: no secret configured -> allow the request so
  // local development and builds never break.
  if (!secret) return true;
  if (!token) return false;
  try {
    const form = new URLSearchParams({ secret, response: token });
    if (remoteIp) form.set('remoteip', remoteIp);
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { success?: boolean };
    return json?.success === true;
  } catch {
    return false;
  }
}


// ---------------------------------------------------------------------------
// Model routing
// ---------------------------------------------------------------------------

type RouteKind = 'gemini' | 'openrouter-free' | 'preview' | 'none';

interface ResolvedRoute {
  kind: RouteKind;
  geminiId?: string;
  openRouterId?: string;
}

const FREE_OPENROUTER_MAP: Array<{ test: RegExp; id: string }> = [
  { test: /deepseek/i, id: 'deepseek/deepseek-r1:free' },
  { test: /llama[- ]?4.*maverick/i, id: 'meta-llama/llama-4-maverick:free' },
  { test: /llama[- ]?4.*scout/i, id: 'meta-llama/llama-4-scout:free' },
  { test: /llama/i, id: 'meta-llama/llama-4-maverick:free' },
  { test: /qwen/i, id: 'qwen/qwen3-235b-a22b:free' },
  { test: /gpt-oss/i, id: 'openai/gpt-oss-120b:free' },
  { test: /gemma/i, id: 'google/gemma-3-27b-it:free' },
];

const GEMINI_FALLBACK_ID = 'gemini-2.5-flash';

function geminiModelId(model: CatalogModel): string | null {
  const slug = `${model.slug} ${model.name}`.toLowerCase();
  const provider = model.provider.toLowerCase();
  const isGoogle = provider === 'google' || /google/.test(provider);
  // Only actual Gemini/Gemma text models map to the Gemini REST API; other
  // Google-hosted models (image/embeddings/etc.) fall through to preview.
  if (!isGoogle && !/gemini|gemma/.test(slug)) return null;
  if (/image|vision|embedding|audio|video/.test(slug)) return null;
  if (/3[-. ]?[015].*flash.*lite|flash-lite/.test(slug)) return GEMINI_FALLBACK_ID;
  if (/2[-. ]?5.*flash.*lite/.test(slug)) return 'gemini-2.5-flash-lite';
  if (/gemma/.test(slug)) return GEMINI_FALLBACK_ID;
  if (/gemini/.test(slug)) return GEMINI_FALLBACK_ID;
  return isGoogle ? GEMINI_FALLBACK_ID : null;
}

function resolveRoute(model: CatalogModel): ResolvedRoute {
  const geminiId = geminiModelId(model);
  if (geminiId) return { kind: 'gemini', geminiId };
  const haystack = `${model.slug} ${model.name} ${model.provider}`;
  for (const entry of FREE_OPENROUTER_MAP) {
    if (entry.test.test(haystack)) return { kind: 'openrouter-free', openRouterId: entry.id };
  }
  return { kind: 'preview', openRouterId: FREE_PREVIEW_MODEL };
}

function openRouterPaidId(model: CatalogModel): string {
  const slug = model.slug.toLowerCase();
  const provider = model.provider.toLowerCase();
  if (/claude/.test(slug) || provider.includes('anthropic')) {
    if (/sonnet-4-5/.test(slug)) return 'anthropic/claude-sonnet-4.5';
    if (/sonnet/.test(slug)) return 'anthropic/claude-sonnet-4';
    return 'anthropic/claude-sonnet-4.5';
  }
  if (/gpt-4-1/.test(slug)) return 'openai/gpt-4.1';
  if (/gpt-5/.test(slug)) return 'openai/gpt-5';
  if (/gemini.*pro/.test(slug)) return 'google/gemini-2.5-pro';
  if (/gemini.*flash/.test(slug)) return 'google/gemini-2.5-flash';
  if (/deepseek/.test(slug)) return 'deepseek/deepseek-chat';
  if (/qwen/.test(slug)) return 'qwen/qwen3-235b-a22b:free';
  if (/llama/.test(slug)) return 'meta-llama/llama-4-maverick:free';
  return FREE_PREVIEW_MODEL;
}


// ---------------------------------------------------------------------------
// Provider calls
// ---------------------------------------------------------------------------

interface ProviderReply {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
  truncated?: boolean;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function estimateInputTokens(systemPrompt: string, messages: Turn[]): number {
  return [systemPrompt, ...messages.map((m) => m.text)].reduce(
    (sum, t) => sum + estimatePromptTokens(t),
    0,
  );
}

function withStyleHint(systemPrompt: string): string {
  const base = systemPrompt.trim();
  if (!base) return RESPONSE_STYLE_HINT;
  return base.endsWith(RESPONSE_STYLE_HINT) ? base : `${base} ${RESPONSE_STYLE_HINT}`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms),
    ),
  ]);
}

async function callGemini(
  geminiId: string,
  apiKey: string,
  systemPrompt: string,
  messages: Turn[],
): Promise<ProviderReply> {
  const contents = messages.map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: turn.text }],
  }));
  const requestPromise = (async () => {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiId)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(systemPrompt.trim()
          ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
          : {}),
        contents,
            generationConfig: { maxOutputTokens: MAX_TOKENS, temperature: 0.7 },
      }),
      cache: 'no-store',
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gemini ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
  }
  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  return {
    text,
    inputTokens:
      typeof json.usageMetadata?.promptTokenCount === 'number'
        ? json.usageMetadata.promptTokenCount
        : null,
    outputTokens:
      typeof json.usageMetadata?.candidatesTokenCount === 'number'
        ? json.usageMetadata.candidatesTokenCount
        : null,
    truncated: json.candidates?.[0]?.finishReason === 'MAX_TOKENS',
  };
  })();
  return withTimeout(requestPromise, 45000, `Gemini (${geminiId})`);
}

async function callOpenRouter(
  modelId: string,
  apiKey: string,
  systemPrompt: string,
  messages: Turn[],
): Promise<ProviderReply> {
  const requestPromise = (async () => {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelId,
      max_tokens: MAX_TOKENS,
      temperature: 0.7,
      messages: [
        ...(systemPrompt.trim() ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages.map((m) => ({ role: m.role, content: m.text })),
      ],
    }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`OpenRouter ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    text: (json.choices?.[0]?.message?.content ?? '').trim(),
    inputTokens: typeof json.usage?.prompt_tokens === 'number' ? json.usage.prompt_tokens : null,
    outputTokens:
      typeof json.usage?.completion_tokens === 'number' ? json.usage.completion_tokens : null,
    truncated: json.choices?.[0]?.finish_reason === 'length',
  };
  })();
  return withTimeout(requestPromise, 45000, `OpenRouter (${modelId})`);
}


// ---------------------------------------------------------------------------
// Per-model execution
// ---------------------------------------------------------------------------

async function runForModel(
  model: CatalogModel,
  systemPrompt: string,
  messages: Turn[],
  byokKey: string | null,
): Promise<ModelResult> {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const startedAt = Date.now();
  const fallbackInput = estimateInputTokens(systemPrompt, messages);

  const finish = (
    reply: ProviderReply,
    route: ModelResult['route'],
    providerNote: string | null,
  ): ModelResult => {
    const outputTokens = reply.outputTokens ?? estimateTokens(reply.text);
    const inputTokens = reply.inputTokens ?? fallbackInput;
    return {
      slug: model.slug,
      modelName: model.name,
      text: reply.text,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      latencyMs: Math.max(1, Date.now() - startedAt),
      usageSource: typeof reply.inputTokens === 'number' && typeof reply.outputTokens === 'number' ? 'provider'
        : typeof reply.inputTokens === 'number' || typeof reply.outputTokens === 'number' ? 'mixed' : 'estimated',
      costUsd: costFor(model, inputTokens, outputTokens),
      providerNote,
      truncated: reply.truncated === true,
      route,
    };
  };

  const route = resolveRoute(model);
  const previewNote = `Live preview · Rated at ${model.name}`;
  const attempts: Array<() => Promise<ProviderReply>> = [];
  const finishers: Array<{ route: ModelResult['route']; note: string }> = [];

  if (byokKey) {
    const paidId = openRouterPaidId(model);
    attempts.push(() => callOpenRouter(paidId, byokKey, systemPrompt, messages));
    finishers.push({ route: 'openrouter-byok', note: `Live · ${paidId}` });
  }

  if (route.kind === 'gemini' && geminiKey && route.geminiId) {
    const geminiId = route.geminiId;
    attempts.push(() => callGemini(geminiId, geminiKey, systemPrompt, messages));
    finishers.push({ route: 'gemini', note: `Live · ${geminiId}` });
  }

  if (route.kind === 'openrouter-free' && openRouterKey && route.openRouterId) {
    const freeId = route.openRouterId;
    attempts.push(() => callOpenRouter(freeId, openRouterKey, systemPrompt, messages));
    finishers.push({ route: 'openrouter-free', note: `Live · ${freeId}` });
  }

  if (route.kind === 'preview') {
    if (openRouterKey) {
      attempts.push(() => callOpenRouter(FREE_PREVIEW_MODEL, openRouterKey, systemPrompt, messages));
      finishers.push({ route: 'preview', note: previewNote });
    }
    if (geminiKey) {
      attempts.push(() => callGemini('gemini-2.5-flash', geminiKey, systemPrompt, messages));
      finishers.push({ route: 'preview', note: previewNote });
    }
  }

  // Cross-provider rescue: a Gemini failure rescues via OpenRouter free and
  // vice versa. Still always a real live call — never simulated text.
  if (route.kind === 'gemini' && openRouterKey) {
    attempts.push(() => callOpenRouter(FREE_PREVIEW_MODEL, openRouterKey, systemPrompt, messages));
    finishers.push({ route: 'preview', note: previewNote });
  }
  if (route.kind === 'openrouter-free' && geminiKey) {
    attempts.push(() => callGemini('gemini-2.5-flash', geminiKey, systemPrompt, messages));
    finishers.push({ route: 'preview', note: previewNote });
  }

  let lastError: string | null = null;
  for (let i = 0; i < attempts.length; i += 1) {
    try {
      const reply = await attempts[i]();
      if (reply.text) return finish(reply, finishers[i].route, finishers[i].note);
      lastError = 'The provider returned an empty response.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Live inference failed';
    }
  }

  return {
    slug: model.slug,
    modelName: model.name,
    text: '',
    inputTokens: fallbackInput,
    outputTokens: 0,
    totalTokens: fallbackInput,
    latencyMs: Math.max(1, Date.now() - startedAt),
    costUsd: null,
    providerNote: null,
    route: 'fallback',
    error:
      lastError ??
      (route.kind === 'gemini' && !geminiKey && !openRouterKey
        ? 'No inference keys are configured on the server.'
        : 'Live inference is temporarily unavailable for this model.'),
  };
}


// ---------------------------------------------------------------------------
// POST /api/playground
// ---------------------------------------------------------------------------

function parseTurns(value: unknown): Turn[] {
  if (!Array.isArray(value)) return [];
  const turns: Turn[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role === 'user' || role === 'assistant') && typeof text === 'string' && text.trim()) {
      turns.push({ role, text: text.slice(0, 8000) });
    }
  }
  return turns.slice(-24);
}

export async function POST(req: NextRequest) {
  let body: {
    slugs?: unknown;
    systemPrompt?: unknown;
    threads?: unknown;
    prompt?: unknown;
    messages?: unknown;
    turnstileToken?: unknown;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonNoStore({ error: 'Invalid JSON body' }, 400);
  }

  const known = validSlugs();
  const slugs = (Array.isArray(body.slugs) ? body.slugs : [])
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter((s) => s && known.has(s))
    .slice(0, MAX_MODELS);
  const systemPrompt =
    typeof body.systemPrompt === 'string' ? body.systemPrompt.slice(0, 2000) : '';

  // Per-model threads only — no shared history, no cross-model contamination.
  const rawThreads =
    body.threads && typeof body.threads === 'object' && !Array.isArray(body.threads)
      ? (body.threads as Record<string, unknown>)
      : {};
  let promptText = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 8000) : '';
  const legacyMessages = parseTurns(body.messages);
  if (!promptText && legacyMessages.length > 0) {
    const lastUserIdx = [...legacyMessages].map((m) => m.role).lastIndexOf('user');
    if (lastUserIdx >= 0) {
      promptText = legacyMessages[lastUserIdx].text;
    }
  }

  if (slugs.length === 0) {
    return jsonNoStore({ error: 'Select at least one catalog model' }, 400);
  }
  if (!promptText) {
    return jsonNoStore({ error: 'A user prompt is required' }, 400);
  }

  const threadFor = (slug: string): Turn[] => {
    const own = parseTurns(rawThreads[slug]);
    if (own.length > 0) return own;
    if (legacyMessages.length > 0) {
      // Legacy clients sent one shared array whose last user turn is the
      // prompt; strip it so each model still gets only prior context here.
      const lastUserIdx = [...legacyMessages].map((m) => m.role).lastIndexOf('user');
      return lastUserIdx > 0 ? legacyMessages.slice(0, lastUserIdx) : [];
    }
    return [];
  };

  const effectiveSystemPrompt = withStyleHint(systemPrompt);

  const byokHeader = (req.headers.get('x-openrouter-key') || '').trim();
  const byokKey = byokHeader.length >= 8 ? byokHeader : null;

  const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : '';

  // Bot protection for free-quota runs: verify before any inference call.
  // Only enforced when BOTH the secret key and a client site key are
  // configured, so the server never demands a token the frontend was not
  // given a widget to produce. Skipped for BYOK requests (visitor pays
  // with their own key) and when Turnstile is not configured at all.
  const turnstileSecret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!byokKey && !turnstileSecret) {
    return jsonNoStore({ error: 'Verification is not configured on this Worker.' }, 503);
  }
  if (!byokKey) {
    const verified = await verifyTurnstileToken(turnstileToken, clientIpFor(req));
    if (!verified) {
      return jsonNoStore(
        {
          error: 'Verification failed',
          message: 'Please complete the verification check and try again.',
        },
        403,
      );
    }
  }

  const rateKey = rateKeyFor(req);
  let rate: RateDecision;
  try {
    rate = await checkRateLimit(rateKey);
  } catch {
    rate = await memoryCheckRate(rateKey);
  }
  if (!rate.allowed) {
    return jsonNoStore(
      {
        error: 'Rate limit reached',
        message: `Free playground runs are limited to ${rate.limit} per hour per IP. Add your own OpenRouter key (“Use My Key”) to keep running, or try again later.`,
        rateLimit: { remaining: 0, limit: rate.limit, persistent: rate.persistent },
      },
      429,
    );
  }

  const models = slugs
    .map((slug) => findCatalogModel(slug))
    .filter((m): m is CatalogModel => Boolean(m));

  const settled = await Promise.allSettled(
    models.map((model) => {
      const messages: Turn[] = [
        ...threadFor(model.slug),
        { role: 'user', text: promptText },
      ];
      return runForModel(model, effectiveSystemPrompt, messages, byokKey);
    }),
  );

  const results: Record<string, ModelResult> = {};
  settled.forEach((outcome, i) => {
    const model = models[i];
    if (!model) return;
    if (outcome.status === 'fulfilled') {
      results[model.slug] = outcome.value;
    } else {
      const messages: Turn[] = [
        ...threadFor(model.slug),
        { role: 'user', text: promptText },
      ];
      const fallbackInput = estimateInputTokens(withStyleHint(systemPrompt), messages);
      results[model.slug] = {
        slug: model.slug,
        modelName: model.name,
        text: '',
        inputTokens: fallbackInput,
        outputTokens: 0,
        totalTokens: fallbackInput,
        latencyMs: 0,
        costUsd: null,
        providerNote: null,
        route: 'fallback',
        error: outcome.reason instanceof Error ? outcome.reason.message : 'Live inference failed',
      };
    }
  });

  return jsonNoStore({
    results,
    rateLimit: { remaining: rate.remaining, limit: rate.limit, persistent: rate.persistent },
  });
}
