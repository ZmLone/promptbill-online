export type CanonicalProvider = {
  name: string;
  slug: string;
};

const PROVIDER_ALIAS_MAP: Record<string, CanonicalProvider> = {
  qwen: { name: 'Qwen', slug: 'qwen' },
  'alibaba / qwen': { name: 'Qwen', slug: 'qwen' },
  'qwen / alibaba': { name: 'Qwen', slug: 'qwen' },
  'alibaba-qwen': { name: 'Qwen', slug: 'qwen' },
  'qwen-alibaba': { name: 'Qwen', slug: 'qwen' },
  alibaba: { name: 'Qwen', slug: 'qwen' },
  'alibaba cloud': { name: 'Qwen', slug: 'qwen' },

  google: { name: 'Google', slug: 'google' },
  'google gemini': { name: 'Google', slug: 'google' },
  'google-gemini': { name: 'Google', slug: 'google' },
  'google deepmind': { name: 'Google', slug: 'google' },
  gemini: { name: 'Google', slug: 'google' },

  mistral: { name: 'Mistral AI', slug: 'mistral-ai' },
  'mistral ai': { name: 'Mistral AI', slug: 'mistral-ai' },
  'mistral-ai': { name: 'Mistral AI', slug: 'mistral-ai' },

  meta: { name: 'Meta', slug: 'meta' },
  'meta ai': { name: 'Meta', slug: 'meta' },
  'meta llama': { name: 'Meta', slug: 'meta' },

  deepseek: { name: 'DeepSeek', slug: 'deepseek' },
  'deepseek ai': { name: 'DeepSeek', slug: 'deepseek' },

  openai: { name: 'OpenAI', slug: 'openai' },
  anthropic: { name: 'Anthropic', slug: 'anthropic' },
  xai: { name: 'xAI', slug: 'xai' },
  cohere: { name: 'Cohere', slug: 'cohere' },
  'moonshot ai': { name: 'Moonshot AI', slug: 'moonshot-ai' },
  moonshot: { name: 'Moonshot AI', slug: 'moonshot-ai' },
  'liquid ai': { name: 'Liquid AI', slug: 'liquid-ai' },
};

export function toSlug(input: string): string {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeProvider(rawProvider?: string | null): CanonicalProvider {
  const cleaned = (rawProvider ?? '').trim();
  if (!cleaned) {
    return { name: 'Unknown Provider', slug: 'unknown-provider' };
  }

  const lower = cleaned.toLowerCase().replace(/\s+/g, ' ');
  if (PROVIDER_ALIAS_MAP[lower]) {
    return PROVIDER_ALIAS_MAP[lower];
  }

  const parts = lower
    .split(/[\/|+,]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (PROVIDER_ALIAS_MAP[part]) {
      return PROVIDER_ALIAS_MAP[part];
    }
  }

  return {
    name: cleaned,
    slug: toSlug(cleaned) || 'unknown-provider',
  };
}

const TAG_LABEL_OVERRIDES: Record<string, string> = {
  'long-context': 'Long Context',
  long_context: 'Long Context',
  longcontext: 'Long Context',
  'frontier-reasoning': 'Frontier Reasoning',
  'frontier reasoning': 'Frontier Reasoning',
  reasoning: 'Reasoning',
  coding: 'Coding',
  code: 'Coding',
  'agentic-coding': 'Agentic Coding',
  agentic: 'Agentic',
  agents: 'Agentic',
  multimodal: 'Multimodal',
  vision: 'Vision',
  math: 'Math',
  mathematics: 'Math',
  instruction: 'Instruction Following',
  'instruction-following': 'Instruction Following',
  multilingual: 'Multilingual',
  rag: 'RAG',
  embedding: 'Embeddings',
  embeddings: 'Embeddings',
  classifier: 'Classifier',
  cybersecurity: 'Cybersecurity',
  engineering: 'Engineering',
  'tool-use': 'Tool Use',
  'function-calling': 'Function Calling',
};

const STOPWORDS = new Set(['and', 'or', 'with', 'for', 'the', 'a', 'an', 'in', 'on', 'to', 'of']);

export function formatSingleTag(rawTag: string): string {
  const normalized = rawTag.trim().toLowerCase().replace(/^#+/, '');
  if (!normalized || STOPWORDS.has(normalized)) return '';
  if (TAG_LABEL_OVERRIDES[normalized]) {
    return TAG_LABEL_OVERRIDES[normalized];
  }
  return normalized
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function parseAndFormatTags(
  rawTags: string[] | string | null | undefined
): string[] {
  if (!rawTags) return [];
  const items = Array.isArray(rawTags)
    ? rawTags.flatMap((entry) => String(entry).split(/[,;|]+/))
    : String(rawTags).split(/[,;|]+/);

  const seen = new Set<string>();
  const formatted: string[] = [];

  for (const item of items) {
    const label = formatSingleTag(item);
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      formatted.push(label);
    }
  }

  return formatted;
}

/**
 * Detects whether a text string is strictly a raw CSV tag list
 * (e.g., "Cybersecurity,Engineering,Long-Context,Frontier Reasoning" or "reasoning,coding,multimodal")
 * versus a natural prose sentence.
 */
export function extractRawTagList(text?: string | null): string[] | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed || !trimmed.includes(',')) return null;
  // Prose sentences end with a period or contain conjunctions/prepositions as standalone words
  if (/[.!?]$/.test(trimmed)) return null;
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 8) return null;
  // Every segment in a raw tag list should be short (1-3 words, <= 28 chars, no sentence verbs/articles)
  const validTagSegments = parts.every(
    (p) =>
      p.length <= 28 &&
      p.split(/\s+/).length <= 3 &&
      !/\b(with|for|that|which|from|into|using|based|designed|built|and|or)\b/i.test(p)
  );
  if (!validTagSegments) return null;
  const formatted = parseAndFormatTags(parts);
  return formatted.length >= 2 ? formatted : null;
}

/**
 * Leaves normal prose sentences completely untouched (preventing "and And" or mid-sentence Title Case),
 * while cleaning up any legacy "and And" duplication if already present in data.
 */
export function humanizeInlineTagsInText(text: string): string {
  if (!text) return text;
  return text.replace(/\band\s+and\b/gi, 'and').trim();
}

export function stripIngestionArtifacts(text: string): string {
  if (!text) return '';
  return text
    .replace(/Discovered via OpenRouter\s*\([^)]*\)\s*[;,.]?\s*/gi, '')
    .replace(/Discovered via OpenRouter[^.;]*[.;]?\s*/gi, '')
    .replace(/Synced from OpenRouter[^.;]*[.;]?\s*/gi, '')
    .replace(/Added manually via PromptBill Admin[^.;]*[.;]?\s*/gi, '')
    .replace(/review official API pricing and benchmarks before publishing[^.;]*[.;]?\s*/gi, '')
    .replace(/(?:^|\s)[a-z0-9]+(?:[.-][a-z0-9]+)+\)\s*[;,.]+\s*/gi, ' ')
    .replace(/\band\s+and\b/gi, 'and')
    .replace(/^[#)\];,.\s]+/, '')
    .replace(/\.{2,}$/g, '.')
    .trim();
}
