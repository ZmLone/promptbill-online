// Parsing and validation helpers for the optional OpenRouter Stage-2
// deduplication verdict.
//
// Pure functions only: no React, no I/O, and no environment access. They
// are intentionally tolerant of real-world provider variations (fenced
// JSON, prose around JSON, structured content parts, and common verdict
// aliases) while still returning a precise failure category. The route
// uses these categories for its one controlled retry and for actionable
// diagnostics instead of collapsing every failure into "could not parse".

export type DedupeVerdict =
  | 'exact_duplicate'
  | 'version_or_tier_variant'
  | 'distinct_model';

export type DedupeVerdictParseFailure =
  | 'empty_content'
  | 'invalid_json'
  | 'invalid_verdict'
  | 'finish_reason_length'
  | 'unsupported_content_shape';

export interface ParsedDedupeVerdict {
  verdict: DedupeVerdict;
  matchedSlug: string | null;
  confidence: number | null;
  reason: string;
}

export type ParsedDedupeVerdictResult =
  | { ok: true; value: ParsedDedupeVerdict }
  | { ok: false; failure: DedupeVerdictParseFailure };

const VALID_VERDICTS = new Set<string>([
  'exact_duplicate',
  'version_or_tier_variant',
  'distinct_model',
]);

const VERDICT_ALIASES: Record<string, DedupeVerdict> = {
  duplicate: 'exact_duplicate',
  exactduplicate: 'exact_duplicate',
  exact: 'exact_duplicate',
  same_model: 'exact_duplicate',
  samemodel: 'exact_duplicate',
  variant: 'version_or_tier_variant',
  versionvariant: 'version_or_tier_variant',
  tiervariant: 'version_or_tier_variant',
  version_or_variant: 'version_or_tier_variant',
  versionortiervariant: 'version_or_tier_variant',
  distinct: 'distinct_model',
  different_model: 'distinct_model',
  differentmodel: 'distinct_model',
  distinctmodel: 'distinct_model',
  unique: 'distinct_model',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function normalizeVerdict(value: unknown): DedupeVerdict | null {
  if (typeof value !== 'string') return null;
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (VALID_VERDICTS.has(normalized)) return normalized as DedupeVerdict;
  return VERDICT_ALIASES[normalized] ?? VERDICT_ALIASES[normalized.replace(/_/g, '')] ?? null;
}

function parseConfidence(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Some models emit percentages (0..100) despite the schema. Accept
    // them defensively, but only within a plausible percentage range.
    if (value > 1 && value <= 100) return Math.min(1, Math.max(0, value / 100));
    return Math.min(1, Math.max(0, value));
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim().replace(/%$/, ''));
    if (Number.isFinite(parsed)) {
      const adjusted = value.trim().endsWith('%') ? parsed / 100 : parsed;
      return Math.min(1, Math.max(0, adjusted));
    }
  }
  return null;
}

function verdictFromRecord(record: Record<string, unknown>): ParsedDedupeVerdict | null {
  const verdict = normalizeVerdict(record.verdict ?? record.decision ?? record.result);
  if (!verdict) return null;

  const matchedRaw = firstString(record, [
    'matchedSlug',
    'matched_slug',
    'matchSlug',
    'matchedModelSlug',
    'matchedModel',
    'slug',
  ]);

  return {
    verdict,
    matchedSlug: matchedRaw || null,
    confidence: parseConfidence(record.confidence ?? record.score),
    reason:
      firstString(record, ['reason', 'rationale', 'explanation', 'summary']).slice(0, 240),
  };
}

function balancedJsonObjects(text: string): string[] {
  const candidates: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        candidates.push(text.slice(start, i + 1));
        start = -1;
      }
    }
  }
  return candidates;
}

function jsonCandidatesFromText(text: string): string[] {
  const candidates: string[] = [];
  const add = (value: string | undefined) => {
    const trimmed = value?.trim();
    if (trimmed && !candidates.includes(trimmed)) candidates.push(trimmed);
  };

  add(text);

  const fencePattern = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fence: RegExpExecArray | null;
  while ((fence = fencePattern.exec(text)) !== null) add(fence[1]);

  for (const candidate of balancedJsonObjects(text)) add(candidate);
  return candidates;
}

function verdictFromJsonText(text: string): ParsedDedupeVerdict | null {
  for (const candidate of jsonCandidatesFromText(text)) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (isRecord(parsed)) {
        const verdict = verdictFromRecord(parsed);
        if (verdict) return verdict;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function textFromContentPart(part: unknown): string | null {
  if (typeof part === 'string') return part;
  if (!isRecord(part)) return null;

  const direct = firstString(part, ['text', 'content', 'value']);
  if (direct) return direct;

  if (Array.isArray(part.content)) {
    const nested = extractTextFromContent(part.content);
    if (nested) return nested;
  }
  if (isRecord(part.text)) {
    const nested = firstString(part.text, ['value', 'text']);
    if (nested) return nested;
  }
  return null;
}

/**
 * Convert the many shapes providers use for `message.content` into text:
 * a plain string, an array of text/content parts, or nested part objects.
 * Returns null only when no textual content can be recovered.
 */
export function extractTextFromContent(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = content
      .map((part) => textFromContentPart(part))
      .filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join('') : null;
  }
  if (isRecord(content)) return textFromContentPart(content);
  return null;
}


/**
 * Parse a model completion into a dedupe verdict.
 *
 * Failure categories are deliberately more informative than a binary
 * success/failure result:
 * - empty_content: no usable completion text was present;
 * - finish_reason_length: generation stopped at the output-token limit;
 * - unsupported_content_shape: content existed but was not string/part text;
 * - invalid_json: text existed but no balanced JSON object could be parsed;
 * - invalid_verdict: JSON parsed, but no recognized verdict field/value.
 */
export function parseDedupeVerdictContent(
  content: unknown,
  finishReason?: string | null,
): ParsedDedupeVerdictResult {
  const text = extractTextFromContent(content);

  if (text === null) {
    return { ok: false, failure: 'unsupported_content_shape' };
  }
  if (!text.trim()) {
    return {
      ok: false,
      failure: finishReason === 'length' ? 'finish_reason_length' : 'empty_content',
    };
  }

  const verdict = verdictFromJsonText(text);
  if (verdict) return { ok: true, value: verdict };

  if (finishReason === 'length') {
    return { ok: false, failure: 'finish_reason_length' };
  }

  // Distinguish syntactically valid JSON with the wrong shape from prose
  // or malformed/truncated JSON. This is diagnostic-only; both are
  // retryable upstream failures and neither is cached.
  for (const candidate of jsonCandidatesFromText(text)) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (isRecord(parsed)) return { ok: false, failure: 'invalid_verdict' };
    } catch {
      continue;
    }
  }

  return { ok: false, failure: 'invalid_json' };
}

/**
 * Backwards-compatible helper for callers that only need the verdict.
 * New code should prefer parseDedupeVerdictContent() so failures retain
 * their diagnostic category.
 */
export function parseVerdictJson(text: string): ParsedDedupeVerdict | null {
  const result = parseDedupeVerdictContent(text);
  return result.ok ? result.value : null;
}

/**
 * True when an upstream HTTP error most likely means the selected free
 * provider does not support the requested `response_format` (structured
 * output). OpenRouter surfaces this as 400/422 with wording that varies by
 * provider ("response_format is not supported", "json_schema unsupported",
 * "structured outputs are not supported for this model", ...). Callers use
 * this to retry immediately with a prompt-only request that omits
 * `response_format` entirely.
 */
export function isResponseFormatRejection(status: number, message: unknown): boolean {
  if (status !== 400 && status !== 422) return false;
  let text = '';
  if (typeof message === 'string') {
    text = message;
  } else if (message !== null && message !== undefined) {
    try {
      text = JSON.stringify(message);
    } catch {
      text = String(message);
    }
  }
  return /response_format|json_schema|json_object|structured\s*output|output\s*format|not supported|unsupported/i.test(text);
}

