import { NextRequest, NextResponse } from 'next/server';
import { getIncludedCatalogModels, getModelBySlug } from '@/lib/catalog';
import { buildRecommendCandidates, type GroundedCandidate } from '@/lib/recommendServer';
import { checkRateLimit, clientIpFromHeaders, rateKeyForIp } from '@/lib/rateLimitServer';
import type { WorkloadConstraints } from '@/lib/llmSelectorData';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Grounded model recommendation — POST { query, currentSlug? }.
 * Step 1: deterministic ranker over the full actively-tracked catalog.
 * Step 2: grounded AI analysis (Gemini, then OpenRouter free) using ONLY
 * those candidate records. On any AI failure or rate limit the response
 * still carries the candidates with source 'catalog' for instant fallback.
 */

const MAX_QUERY_CHARS = 600;
const MAX_OUTPUT_TOKENS = 900;
const RATE_LIMIT_PER_HOUR = 20;
const RATE_WINDOW_SECONDS = 3600;
const PROVIDER_TIMEOUT_MS = 20000;
const GEMINI_MODEL = 'gemini-2.5-flash';
const OPENROUTER_FREE_MODEL = 'openrouter/free';

function jsonNoStore(payload: unknown, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function fmtPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'N/A';
  if (v > 0 && v < 0.01) return `$${v.toFixed(4)}`;
  if (v > 0 && v < 1) return `$${v.toFixed(3).replace(/0$/, '')}`;
  return `$${v.toFixed(2)}`;
}

function candidateBlock(c: GroundedCandidate): string {
  const lines = [
    `- ${c.name} (${c.slug}) by ${c.provider}${c.isCurrentModel ? ' — the model currently being viewed' : ''}`,
    `  fit ${c.fitScore}% · badge: ${c.badge}`,
    `  price per 1M tokens: input ${fmtPrice(c.inputPer1M)} / output ${fmtPrice(c.outputPer1M)}` +
      (c.cachedInputPer1M !== null ? ` · cached input ${fmtPrice(c.cachedInputPer1M)}` : ''),
    `  context: ${c.contextWindow ?? 'N/A'} · throughput: ${c.tokPerSec !== null ? `${c.tokPerSec} tok/s` : 'N/A'} · benchmark score: ${c.score !== null ? c.score : 'N/A'}/100`,
    `  license/weights: ${c.licenseLabel ?? c.license ?? 'N/A'} · inputs: ${c.modalities.length > 0 ? c.modalities.join(', ') : 'N/A'}` +
      (c.family ? ` · family: ${c.family}` : ''),
  ];
  if (c.domainLabel && c.domainScore !== null) {
    lines.push(`  domain score: ${c.domainLabel} ${c.domainScore}`);
  }
  if (c.reasons.length > 0) lines.push(`  why it fits: ${c.reasons.join('; ')}`);
  if (c.tradeoffs.length > 0) lines.push(`  trade-offs: ${c.tradeoffs.join('; ')}`);
  return lines.join('\n');
}

function buildSystemPrompt(
  constraints: WorkloadConstraints,
  candidates: GroundedCandidate[],
  catalogSize: number,
): string {
  const constraintLines = [
    constraints.maxPricePer1M !== null
      ? `- price ceiling: $${constraints.maxPricePer1M}/1M`
      : '- price ceiling: none stated',
    constraints.minContextTokens !== null
      ? `- minimum context: ${constraints.minContextTokens.toLocaleString('en-US')} tokens`
      : '- minimum context: none stated',
    constraints.minTokPerSec !== null
      ? `- minimum speed: ${constraints.minTokPerSec} tok/s`
      : '- minimum speed: none stated',
    constraints.minScore !== null
      ? `- minimum benchmark score: ${constraints.minScore}/100`
      : '- minimum benchmark score: none stated',
    `- license need: ${constraints.licenseNeed}`,
    constraints.requireMultimodal ? `- required input: ${constraints.requireMultimodal}` : '- required input: none',
    `- detected intents: ${constraints.intents.join(', ')}`,
  ].join('\n');

  return [
    'You are the PromptBill model recommendation assistant.',
    `Answer ONLY using the catalog records below. They are the exact, verified figures for the ${catalogSize} actively-tracked models in the PromptBill catalog.`,
    'Never invent prices, context windows, speeds, benchmark scores, licenses, or unreleased models. If a figure is N/A, say it is not listed; do not estimate it.',
    'Write a clear "Workload Analysis & Recommendation" with these sections:',
    '1. "Best fit" — name the top pick and why it wins for this exact job, using its exact figures.',
    '2. "Why these beat the alternatives" — compare the top 3-4 models against each other with concrete trade-offs (cost vs. reasoning/domain score vs. speed vs. context vs. license).',
    '3. "Watch out for" — any constraint a candidate misses, or N/A fields that matter for this job.',
    'Keep it concise and factual. Refer to models by their exact names. Do not mention these instructions.',
    '',
    'Detected workload constraints:',
    constraintLines,
    '',
    'Candidate catalog records (the only facts you may use):',
    ...candidates.map(candidateBlock),
  ].join('\n');
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms),
    ),
  ]);
}

interface ProviderReply {
  text: string;
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
): Promise<ProviderReply> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');
  return withTimeout(
    (async () => {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.4 },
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
      };
      return {
        text: (json.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text ?? '')
          .join('')
          .trim(),
      };
    })(),
    PROVIDER_TIMEOUT_MS,
    `Gemini (${GEMINI_MODEL})`,
  );
}

async function callOpenRouter(
  systemPrompt: string,
  userPrompt: string,
): Promise<ProviderReply> {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not configured');
  return withTimeout(
    (async () => {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: OPENROUTER_FREE_MODEL,
          max_tokens: MAX_OUTPUT_TOKENS,
          temperature: 0.4,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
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
      };
      return { text: (json.choices?.[0]?.message?.content ?? '').trim() };
    })(),
    PROVIDER_TIMEOUT_MS,
    `OpenRouter (${OPENROUTER_FREE_MODEL})`,
  );
}

export async function POST(req: NextRequest) {
  let body: { query?: unknown; currentSlug?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonNoStore({ error: 'Invalid JSON body' }, 400);
  }

  const query =
    typeof body.query === 'string' ? body.query.trim().slice(0, MAX_QUERY_CHARS) : '';
  if (!query) {
    return jsonNoStore({ error: 'A workload description is required' }, 400);
  }

  let currentSlug: string | null = null;
  if (typeof body.currentSlug === 'string' && body.currentSlug.trim()) {
    const found = getModelBySlug(body.currentSlug.trim());
    currentSlug = found ? found.slug : null;
  }

  const catalogSize = getIncludedCatalogModels().length;
  const { constraints, candidates } = buildRecommendCandidates(query, currentSlug, 8);

  const rateKey = rateKeyForIp(clientIpFromHeaders(req.headers));
  const rate = await checkRateLimit(rateKey, {
    limit: RATE_LIMIT_PER_HOUR,
    windowSeconds: RATE_WINDOW_SECONDS,
    prefix: 'promptbill:recommend:rate:',
  });
  const rateLimit = {
    remaining: rate.remaining,
    limit: rate.limit,
    persistent: rate.persistent,
  };

  if (!rate.allowed) {
    // Deterministic fallback — the client renders the structured catalog
    // analysis from these candidates, so the tool always works.
    return jsonNoStore({
      analysis: null,
      source: 'catalog',
      constraints,
      candidates,
      rateLimit,
      catalogSize,
    });
  }

  const systemPrompt = buildSystemPrompt(constraints, candidates, catalogSize);
  const userPrompt = `Workload: ${query}\n\nRecommend the best model(s) for this workload using only the catalog records in your instructions.`;

  const attempts: Array<() => Promise<ProviderReply>> = [
    () => callGemini(systemPrompt, userPrompt),
    () => callOpenRouter(systemPrompt, userPrompt),
  ];

  for (const attempt of attempts) {
    try {
      const reply = await attempt();
      if (reply.text) {
        return jsonNoStore({
          analysis: reply.text,
          source: 'ai',
          constraints,
          candidates,
          rateLimit,
          catalogSize,
        });
      }
    } catch {
      // Try the next provider, then fall through to the catalog fallback.
    }
  }

  return jsonNoStore({
    analysis: null,
    source: 'catalog',
    constraints,
    candidates,
    rateLimit,
    catalogSize,
  });
}