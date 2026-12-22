import type { CatalogIndexEntry } from './catalogClient';

/**
 * Playground presentation helpers (client-safe).
 *
 * This module intentionally contains NO response text generation: every
 * answer shown in the playground comes from a live provider call made
 * server-side by /api/playground. If an upstream call fails, the UI shows
 * an honest error state with a retry action — never simulated copy.
 */

export interface PlaygroundTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface PlaygroundResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  usageSource?: 'provider' | 'estimated' | 'mixed';
  costUsd: number | null;
  speedNote: string;
  truncated?: boolean;
}


export interface PlaygroundModelView {
  slug: string;
  name: string;
  provider: string;
  providerSlug: string | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  contextWindow: string | null;
  tokPerSec: number | null;
  score: number | null;
  bestFor: string | null;
  tier: string | null;
  license: string | null;
  featured: boolean;
  strengths: Array<{ label: string; value: number }>;
}

const DOMAIN_LABELS: Array<[keyof CatalogIndexEntry, string]> = [
  ['re', 'reasoning'],
  ['co', 'coding'],
  ['ag', 'agentic workflows'],
  ['ma', 'math'],
  ['kn', 'knowledge recall'],
  ['mm', 'multimodal understanding'],
  ['ml', 'multilingual tasks'],
  ['if', 'instruction following'],
];

export function toPlaygroundModel(entry: CatalogIndexEntry): PlaygroundModelView {
  const strengths = DOMAIN_LABELS.map(([key, label]) => ({
    label,
    value: typeof entry[key] === 'number' ? (entry[key] as number) : null,
  }))
    .filter((s): s is { label: string; value: number } => s.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  return {
    slug: entry.slug,
    name: entry.name ?? entry.slug,
    provider: entry.provider ?? 'Unknown provider',
    providerSlug: entry.providerSlug ?? null,
    inputPer1M: entry.inputPer1M ?? null,
    outputPer1M: entry.outputPer1M ?? null,
    contextWindow: entry.contextWindow ?? null,
    tokPerSec: entry.tokPerSec ?? null,
    score: entry.score ?? null,
    bestFor: entry.bestFor ?? null,
    tier: entry.tier ?? null,
    license: entry.license ?? null,
    featured: entry.featured === true,
    strengths,
  };
}

/**
 * Quick-toggle presets, resolved against the actively-tracked catalog.
 * Each pattern is an ordered preference list; the first ACTIVE text-model
 * match wins (GPT-4.1 and Claude Sonnet 4.5, for example, are retired from
 * the public catalog, so their presets resolve to the nearest active
 * successor instead of rendering disabled).
 */
export const QUICK_MODEL_PATTERNS: Array<{ label: string; patterns: RegExp[] }> = [
  {
    label: 'Gemini 2.5 Flash',
    patterns: [/^gemini-2-5-flash$/i, /gemini.*2\.5.*flash/i, /gemini.*flash/i],
  },
  {
    label: 'Claude Sonnet 4.5',
    patterns: [/^claude-sonnet-4-5$/i, /claude-sonnet/i],
  },
  {
    label: 'GPT-4.1',
    patterns: [/^gpt-4-1$/i, /gpt-5/i, /gpt-[45]/i],
  },
  {
    label: 'DeepSeek R1',
    patterns: [/deepseek.*\br1\b/i, /^deepseek-v4-pro/i, /deepseek/i],
  },
  {
    label: 'Llama 4',
    patterns: [/llama-4-maverick/i, /llama-4/i],
  },
  {
    label: 'Qwen3',
    patterns: [/qwen3/i],
  },
];

const QUICK_EXCLUDED = /image|vision|embedding|audio|video|nano-banana/i;

function isQuickCandidate(e: CatalogIndexEntry): boolean {
  if (QUICK_EXCLUDED.test(e.slug) || QUICK_EXCLUDED.test(e.name ?? '')) return false;
  const modality = String(e.modality ?? 'text').toLowerCase();
  if (modality && modality !== 'text') return false;
  return true;
}

export function resolveQuickModels(
  entries: CatalogIndexEntry[],
): Array<{ label: string; slug: string | null }> {
  const candidates = entries.filter(isQuickCandidate);
  const used = new Set<string>();
  return QUICK_MODEL_PATTERNS.map(({ label, patterns }) => {
    let hit: CatalogIndexEntry | undefined;
    for (const pattern of patterns) {
      hit =
        candidates.find((e) => !used.has(e.slug) && pattern.test(e.slug)) ??
        candidates.find((e) => !used.has(e.slug) && pattern.test(e.name ?? ''));
      if (hit) break;
    }
    if (hit) used.add(hit.slug);
    return { label, slug: hit?.slug ?? null };
  });
}

export type ScaleFactor = 1 | 10000 | 100000 | 1000000;

export const SCALE_OPTIONS: Array<{ value: ScaleFactor; label: string }> = [
  { value: 1, label: '1 req' },
  { value: 10000, label: '10K' },
  { value: 100000, label: '100K' },
  { value: 1000000, label: '1M' },
];

/** Scale a per-request USD cost to the selected request volume. */
export function scaledCostUsd(costUsd: number | null, scale: number): number | null {
  if (costUsd === null || !Number.isFinite(costUsd) || costUsd < 0) return null;
  if (!Number.isFinite(scale) || scale < 0) return null;
  return costUsd * scale;
}

export interface PlaygroundCostModelRates {
  inputPer1M: number | null;
  outputPer1M: number | null;
  pricingUnit?: string | null;
}

/**
 * Compute single-request Playground cost from verified per-1M token rates.
 * Returns null when rates are missing/non-finite/negative, token counts are
 * invalid, pricingUnit is non-token, or a non-zero token direction lacks a rate.
 * Genuinely free ($0/$0) models and zero-token requests on priced models return 0.
 */
export function calculatePlaygroundCost(
  model: PlaygroundCostModelRates,
  inputTokens: number,
  outputTokens: number,
): number | null {
  if (model.pricingUnit != null && model.pricingUnit !== 'per_1m_tokens') return null;
  if (
    !Number.isFinite(inputTokens) ||
    !Number.isFinite(outputTokens) ||
    inputTokens < 0 ||
    outputTokens < 0
  ) {
    return null;
  }
  const inRate = model.inputPer1M;
  const outRate = model.outputPer1M;
  if (inRate !== null && (!Number.isFinite(inRate) || inRate < 0)) return null;
  if (outRate !== null && (!Number.isFinite(outRate) || outRate < 0)) return null;
  if (inRate === null && outRate === null) return null;
  if (inputTokens > 0 && inRate === null) return null;
  if (outputTokens > 0 && outRate === null) return null;
  return ((inRate ?? 0) * inputTokens + (outRate ?? 0) * outputTokens) / 1_000_000;
}

/**
 * Aggregate session cost across succeeded runs. Returns null if any succeeded
 * run has an unknown/non-finite cost so missing rates are never coerced to $0.
 */
export function aggregateSessionCostUsd(costs: readonly (number | null)[]): number | null {
  if (costs.length === 0) return null;
  let total = 0;
  for (const cost of costs) {
    if (cost === null || !Number.isFinite(cost) || cost < 0) return null;
    total += cost;
  }
  return total;
}

/**
 * Return the unique lowest-cost slug only when >= 2 models finished, EVERY
 * finished model has a finite non-negative cost, and there is no tie.
 */
export function findUniqueLowestCostSlug(
  entries: readonly { slug: string; costUsd: number | null }[],
): string | null {
  if (entries.length < 2) return null;
  let bestSlug: string | null = null;
  let bestCost = Infinity;
  let tied = false;
  for (const entry of entries) {
    if (entry.costUsd === null || !Number.isFinite(entry.costUsd) || entry.costUsd < 0) {
      return null;
    }
    if (entry.costUsd < bestCost) {
      bestCost = entry.costUsd;
      bestSlug = entry.slug;
      tied = false;
    } else if (entry.costUsd === bestCost) {
      tied = true;
    }
  }
  return tied ? null : bestSlug;
}

/**
 * Return the unique fastest slug only when >= 2 models finished with finite
 * non-negative latencies and there is no tie.
 */
export function findUniqueFastestSlug(
  entries: readonly { slug: string; latencyMs: number | null }[],
): string | null {
  if (entries.length < 2) return null;
  let bestSlug: string | null = null;
  let bestLatency = Infinity;
  let tied = false;
  for (const entry of entries) {
    if (entry.latencyMs === null || !Number.isFinite(entry.latencyMs) || entry.latencyMs < 0) {
      return null;
    }
    if (entry.latencyMs < bestLatency) {
      bestLatency = entry.latencyMs;
      bestSlug = entry.slug;
      tied = false;
    } else if (entry.latencyMs === bestLatency) {
      tied = true;
    }
  }
  return tied ? null : bestSlug;
}

export function blendedPer1M(model: PlaygroundModelView): number | null {
  if (model.inputPer1M === null || model.outputPer1M === null) return null;
  return (3 * model.inputPer1M + model.outputPer1M) / 4;
}

// ---------------------------------------------------------------------------
// Minimal dependency-free Markdown parsing (blocks + inline). The client
// component renders these as React elements — no HTML injection.
// ---------------------------------------------------------------------------

export type MdInline =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: MdInline[] }
  | { type: 'em'; children: MdInline[] }
  | { type: 'link'; href: string; children: MdInline[] };

export function parseInline(text: string): MdInline[] {
  const out: MdInline[] = [];
  let rest = text;
  const pushText = (value: string) => {
    if (value) out.push({ type: 'text', value });
  };
  while (rest.length > 0) {
    const code = rest.match(/`([^`]+)`/);
    const strong = rest.match(/\*\*([^*]+)\*\*/);
    const em = rest.match(/\*([^*]+)\*/);
    const link = rest.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);
    const candidates: Array<{ index: number; kind: 'code' | 'strong' | 'em' | 'link'; match: RegExpMatchArray }> = [];
    if (code) candidates.push({ index: code.index ?? 0, kind: 'code', match: code });
    if (strong) candidates.push({ index: strong.index ?? 0, kind: 'strong', match: strong });
    if (em) candidates.push({ index: em.index ?? 0, kind: 'em', match: em });
    if (link) candidates.push({ index: link.index ?? 0, kind: 'link', match: link });
    if (candidates.length === 0) {
      pushText(rest);
      break;
    }
    candidates.sort((a, b) => a.index - b.index);
    const next = candidates[0];
    pushText(rest.slice(0, next.index));
    const consumed = next.match[0].length;
    if (next.kind === 'code') out.push({ type: 'code', value: next.match[1] });
    else if (next.kind === 'strong') out.push({ type: 'strong', children: parseInline(next.match[1]) });
    else if (next.kind === 'em') out.push({ type: 'em', children: parseInline(next.match[1]) });
    else out.push({ type: 'link', href: next.match[2], children: parseInline(next.match[1]) });
    rest = rest.slice(next.index + consumed);
  }
  return out;
}

export type MdBlock =
  | { type: 'heading'; level: 2 | 3 | 4; inline: MdInline[] }
  | { type: 'paragraph'; inline: MdInline[] }
  | { type: 'list'; ordered: boolean; items: MdInline[][] }
  | { type: 'code'; lang: string | null; code: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'quote'; inline: MdInline[] };

function isTableRow(line: string): boolean {
  return /^\s*\|.*\|\s*$/.test(line);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
}

export const SAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Coding review',
    prompt:
      'Review this billing retry handler you’d ship in TypeScript. Find the race condition, then return a minimal patch and two regression tests. Keep it under 200 words.',
  },
  {
    label: 'Latency check',
    prompt:
      'Our support chat feels slow. How would you cut perceived latency without changing the model, and when is it worth switching to a faster tier?',
  },
  {
    label: 'Cost at scale',
    prompt:
      'Estimate the monthly cost of running this prompt 30,000 times a day and tell me which lever — caching, batch, or a cheaper model — saves the most.',
  },
  {
    label: 'Shorten this',
    prompt:
      'Give me a shorter, punchier version of a two-paragraph product announcement while keeping the pricing details intact.',
  },
];

export function parseMarkdown(source: string): MdBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const fence = line.match(/^\s*```(\w+)?\s*$/);
    if (fence) {
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', lang: fence[1] ?? null, code: buf.join('\n') });
      continue;
    }
    const heading = line.match(/^(#{2,4})\s+(.+)$/);
    if (heading) {
      const level = Math.min(4, Math.max(2, heading[1].length)) as 2 | 3 | 4;
      blocks.push({ type: 'heading', level, inline: parseInline(heading[2].trim()) });
      i += 1;
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const head = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push({ type: 'quote', inline: parseInline(quote[1]) });
      i += 1;
      continue;
    }
    if (/^\s*(?:[-*•])\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: MdInline[][] = [];
      while (
        i < lines.length &&
        (ordered ? /^\s*\d+[.)]\s+/.test(lines[i]) : /^\s*(?:[-*•])\s+/.test(lines[i]))
      ) {
        items.push(parseInline(lines[i].replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const buf: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*```/.test(lines[i]) &&
      !/^#{2,4}\s+/.test(lines[i]) &&
      !/^\s*(?:[-*•]|\d+[.)])\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !isTableRow(lines[i])
    ) {
      buf.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', inline: parseInline(buf.join(' ')) });
  }
  return blocks;
}
