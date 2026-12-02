export type CanonicalProvider = {
  name: string;
  slug: string;
};

const PROVIDER_ALIAS_MAP: Record<string, CanonicalProvider> = {
  qwen: { name: "Qwen", slug: "qwen" },
  "alibaba / qwen": { name: "Qwen", slug: "qwen" },
  "qwen / alibaba": { name: "Qwen", slug: "qwen" },
  "alibaba-qwen": { name: "Qwen", slug: "qwen" },
  "qwen-alibaba": { name: "Qwen", slug: "qwen" },
  alibaba: { name: "Qwen", slug: "qwen" },
  "alibaba cloud": { name: "Qwen", slug: "qwen" },

  google: { name: "Google", slug: "google" },
  "google gemini": { name: "Google", slug: "google" },
  "google-gemini": { name: "Google", slug: "google" },
  "google deepmind": { name: "Google", slug: "google" },
  gemini: { name: "Google", slug: "google" },

  mistral: { name: "Mistral AI", slug: "mistral-ai" },
  "mistral ai": { name: "Mistral AI", slug: "mistral-ai" },
  "mistral-ai": { name: "Mistral AI", slug: "mistral-ai" },

  meta: { name: "Meta", slug: "meta" },
  "meta ai": { name: "Meta", slug: "meta" },
  "meta llama": { name: "Meta", slug: "meta" },

  deepseek: { name: "DeepSeek", slug: "deepseek" },
  "deepseek ai": { name: "DeepSeek", slug: "deepseek" },

  openai: { name: "OpenAI", slug: "openai" },
  anthropic: { name: "Anthropic", slug: "anthropic" },
  xai: { name: "xAI", slug: "xai" },
  cohere: { name: "Cohere", slug: "cohere" },
  "moonshot ai": { name: "Moonshot AI", slug: "moonshot-ai" },
  moonshot: { name: "Moonshot AI", slug: "moonshot-ai" },
  "liquid ai": { name: "Liquid AI", slug: "liquid-ai" },
};

export function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizeProvider(rawProvider?: string | null): CanonicalProvider {
  const cleaned = (rawProvider ?? "").trim();
  if (!cleaned) {
    return { name: "Unknown Provider", slug: "unknown-provider" };
  }

  const lower = cleaned.toLowerCase().replace(/\s+/g, " ");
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
    slug: toSlug(cleaned) || "unknown-provider",
  };
}

const TAG_LABEL_OVERRIDES: Record<string, string> = {
  "long-context": "Long Context",
  long_context: "Long Context",
  longcontext: "Long Context",
  reasoning: "Reasoning",
  coding: "Coding",
  code: "Coding",
  agentic: "Agentic",
  agents: "Agentic",
  multimodal: "Multimodal",
  vision: "Vision",
  math: "Math",
  mathematics: "Math",
  instruction: "Instruction Following",
  "instruction-following": "Instruction Following",
  multilingual: "Multilingual",
  rag: "RAG",
  embedding: "Embeddings",
  embeddings: "Embeddings",
  classifier: "Classifier",
};

const STOPWORDS = new Set(["and", "or", "with", "for", "the", "a", "an", "in", "on", "to", "of"]);

export function formatSingleTag(rawTag: string): string {
  const normalized = rawTag.trim().toLowerCase().replace(/^#+/, "");
  if (!normalized || STOPWORDS.has(normalized)) return "";
  if (TAG_LABEL_OVERRIDES[normalized]) {
    return TAG_LABEL_OVERRIDES[normalized];
  }
  return normalized
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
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
 * Only converts raw comma-separated tag lists (e.g. "reasoning,coding,long-context")
 * into natural lowercase prose lists ("reasoning, coding, and long context").
 * Never alters normal English prose sentences or injects "and And" / mid-sentence Title Case.
 */
export function humanizeInlineTagsInText(text: string): string {
  if (!text) return text;
  const knownTagTokens = Object.keys(TAG_LABEL_OVERRIDES).join("|");
  // Strictly match comma-separated known tag slugs (at least 2 known tags, NO spaces except around commas)
  const strictTagListRx = new RegExp(
    `(?<![a-z0-9_-])(?:${knownTagTokens})(?:\\s*,\\s*(?:${knownTagTokens})){1,}(?![a-z0-9_-])`,
    "gi"
  );

  return text
    .replace(strictTagListRx, (match) => {
      const formatted = parseAndFormatTags(match).map((t) =>
        t === "RAG" ? "RAG" : t.toLowerCase()
      );
      if (formatted.length === 0) return match;
      if (formatted.length === 1) return formatted[0];
      if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
      return `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`;
    })
    // Repair any already-stored "and And" duplication just in case
    .replace(/\band\s+and\b/gi, "and");
}

export function stripIngestionArtifacts(text: string): string {
  if (!text) return "";
  const out = text
    .replace(/Discovered via OpenRouter\s*\([^)]*\)\s*[;,.]?\s*/gi, "")
    .replace(/Discovered via OpenRouter[^.;]*[.;]?\s*/gi, "")
    .replace(/Synced from OpenRouter[^.;]*[.;]?\s*/gi, "")
    .replace(/Added manually via PromptBill Admin[^.;]*[.;]?\s*/gi, "")
    .replace(/review official API pricing and benchmarks before publishing[^.;]*[.;]?\s*/gi, "")
    .replace(/(?:^|\s)[a-z0-9]+(?:[.-][a-z0-9]+)+\)\s*[;,.]+\s*/gi, " ")
    .replace(/\band\s+and\b/gi, "and")
    .replace(/^[#)\];,.\s]+/, "")
    .replace(/\.{2,}$/g, ".")
    .trim();

  return out.replace(/^[#)\];,.\s]+/, "").trim();
}
