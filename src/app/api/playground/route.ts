import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { getIncludedCatalogModels, getModelBySlug, type CatalogModel } from '@/lib/catalog';
import { estimatePromptTokens } from '@/lib/communityPlayground';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Live playground inference.
 *
 * Request:  POST { slugs: string[], systemPrompt: string, messages: Turn[] }
 *           Turn = { role: 'user' | 'assistant', text: string }
 *           The LAST user turn is the current prompt; prior turns are the
 *           conversation thread each model answers in context of.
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
 *   - Google text models  -> Gemini REST (GEMINI_API_KEY), when present.
 *   - Catalog free-tier families (DeepSeek / Llama 4 / Qwen3 / GPT-OSS /
 *     Gemma 3 / OpenRouter free router) -> OpenRouter `:free` endpoints.
 *   - Everything else (paid-only) -> strong free preview model
 *     (openrouter/free, falling back to Gemini 2.5 Flash), badged
 *     "Free-tier preview · Pricing for [Model Name]".
 *   - A visitor BYOK OpenRouter key upgrades paid models to direct calls
 *     on their own quota (no preview badge).
 *
 * API keys are read from server env only and never sent to the browser.
 * Free-tier usage is protected by a per-IP rate limit (15 runs/hour) in
 * Upstash via KV_REST_API_URL / KV_REST_API_TOKEN, with an in-memory
 * fallback when KV is not configured.
 */

const MAX_MODELS = 4;
const MAX_TOKENS = 450;
const FREE_PREVIEW_MODEL = 'openrouter/free';
const DISPLAY_FREE_PREVIEW = 'openrouter/free';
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
  costUsd: number | null;
  providerNote: string | null;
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
  return new Set(getIncludedCatalogModels().flatMap((m) => [m.slug, m.id]));
}

function costFor(model: CatalogModel, inputTokens: number, outputTokens: number): number | null {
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

function geminiModelId(model: CatalogModel): string | null {
  const haystack = `${model.slug} ${model.name}`.toLowerCase();
  if (!/gemini|gemma/.test(haystack)) return null;
  if (/image|vision|embedding|audio|video/.test(haystack)) return null;
  const slug = model.slug.toLowerCase();
  if (/gemini-2-5-flash-lite/.test(slug)) return 'gemini-2.5-flash-lite';
  if (/gemini-2-5-flash/.test(slug)) return 'gemini-2.5-flash';
  if (/gemini-2-0-flash/.test(slug)) return 'gemini-2.0-flash';
  if (/gemini-2-5-pro/.test(slug)) return 'gemini-2.5-pro';
  if (/gemma-3/.test(slug)) return 'gemma-3-27b-it';
  if (/gemma/.test(slug)) return 'gemma-3-27b-it';
  if (/gemini/.test(slug)) return 'gemini-2.5-flash';
  return null;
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
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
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
  };
}

async function callOpenRouter(
  modelId: string,
  apiKey: string,
  systemPrompt: string,
  messages: Turn[],
): Promise<ProviderReply> {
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
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    text: (json.choices?.[0]?.message?.content ?? '').trim(),
    inputTokens: typeof json.usage?.prompt_tokens === 'number' ? json.usage.prompt_tokens : null,
    outputTokens:
      typeof json.usage?.completion_tokens === 'number' ? json.usage.completion_tokens : null,
  };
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
      costUsd: costFor(model, inputTokens, outputTokens),
      providerNote,
      route,
    };
  };

  const route = resolveRoute(model);

  try {
    if (byokKey) {
      const reply = await callOpenRouter(
        openRouterPaidId(model),
        byokKey,
        systemPrompt,
        messages,
      );
      if (reply.text) return finish(reply, 'openrouter-byok', null);
    }

    if (route.kind === 'gemini' && geminiKey && route.geminiId) {
      const reply = await callGemini(route.geminiId, geminiKey, systemPrompt, messages);
      if (reply.text) return finish(reply, 'gemini', `Live · ${route.geminiId}`);
    }

    if (route.kind === 'openrouter-free' && openRouterKey && route.openRouterId) {
      const reply = await callOpenRouter(route.openRouterId, openRouterKey, systemPrompt, messages);
      if (reply.text) return finish(reply, 'openrouter-free', `Live · ${route.openRouterId}`);
    }

    if (route.kind === 'preview') {
      const previewNote = `Free-tier preview · Pricing for ${model.name}`;
      if (openRouterKey) {
        try {
          const reply = await callOpenRouter(
            FREE_PREVIEW_MODEL,
            openRouterKey,
            systemPrompt,
            messages,
          );
          if (reply.text) return finish(reply, 'preview', previewNote);
        } catch {
          /* fall through to Gemini preview */
        }
      }
      if (geminiKey) {
        const reply = await callGemini('gemini-2.5-flash', geminiKey, systemPrompt, messages);
        if (reply.text) return finish(reply, 'preview', previewNote);
      }
    }
  } catch (err) {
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
      error: err instanceof Error ? err.message : 'Live inference failed',
    };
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
      route.kind === 'gemini' && !geminiKey
        ? 'GEMINI_API_KEY is not configured on the server.'
        : route.kind !== 'preview' && !openRouterKey && !geminiKey
          ? 'No inference keys are configured on the server.'
          : 'Live inference is temporarily unavailable for this model.',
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
  let body: { slugs?: unknown; systemPrompt?: unknown; messages?: unknown } = {};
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
  const messages = parseTurns(body.messages);

  if (slugs.length === 0) {
    return jsonNoStore({ error: 'Select at least one catalog model' }, 400);
  }
  if (messages.length === 0 || !messages.some((m) => m.role === 'user')) {
    return jsonNoStore({ error: 'A user prompt is required' }, 400);
  }

  const byokHeader = (req.headers.get('x-openrouter-key') || '').trim();
  const byokKey = byokHeader.length >= 8 ? byokHeader : null;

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
    models.map((model) => runForModel(model, systemPrompt, messages, byokKey)),
  );

  const results: Record<string, ModelResult> = {};
  settled.forEach((outcome, i) => {
    const model = models[i];
    if (!model) return;
    if (outcome.status === 'fulfilled') {
      results[model.slug] = outcome.value;
    } else {
      results[model.slug] = {
        slug: model.slug,
        modelName: model.name,
        text: '',
        inputTokens: estimateInputTokens(systemPrompt, messages),
        outputTokens: 0,
        totalTokens: estimateInputTokens(systemPrompt, messages),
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
