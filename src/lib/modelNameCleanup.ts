// Official display-name cleanup for synced / gateway-listed models.
//
// Pure functions only: no React, no I/O, no environment access (mirrors the
// pattern of modelDedupe.ts / dedupeVerdict.ts so it can be verified under
// Node's --experimental-strip-types). scripts/modelNameCleanup.mjs is the
// JS mirror used by scripts/sync-registry.mjs - keep the two in sync.
//
// Deterministic cleanup strips gateway/router prefixes ("OpenRouter:",
// "Kilo Gateway:", "Vercel AI Gateway"), routing suffixes (":free",
// "(free)", ":extended", ":thinking"), and redundant trailing date/build
// noise, while preserving legitimate official product names, tiers, sizes,
// and version numbers ("GPT-4o", "Qwen 3.7 Flash", "Claude Sonnet 4.6",
// "Flint v1.1" all survive unchanged).

const GATEWAY_PHRASES = [
  'vercel ai gateway',
  'veeam ai gateway',
  'openrouter',
  'kilo gateway',
  'together ai',
  'fireworks ai',
  'llm gateway',
  'hugging face',
  'opencode go',
  'nano gpt',
  'nano-gpt',
  'samba nova',
  'novita ai',
  'venice ai',
  'aimlapi',
  'vercel',
  'kilo',
  'together',
  'fireworks',
  'deepinfra',
  'opencode',
  'nanogpt',
  'llmgateway',
  'huggingface',
  'perplexity',
  'hyperbolic',
  'sambanova',
  'cerebras',
  'baseten',
  'replicate',
  'astorias',
  'nebius',
  'novita',
  'chutes',
  'morph',
  'groq',
  'fal.ai',
  'fal',
  'hf',
  'venice',
  'providers',
  'provider',
  'router',
].sort((a, b) => b.length - a.length);

// Creator/lab segment before a "/" in an id-style string ("anthropic/...",
// "qwen/..."). Display names rarely contain "/", but synced raw titles
// occasionally do; the provider is stored separately so the bare official
// product name is the cleaner display name.
const CREATOR_SLASH_PREFIXES = new Set([
  'openai', 'anthropic', 'google', 'qwen', 'alibaba', 'deepseek', 'deepseek-ai',
  'meta-llama', 'meta', 'mistralai', 'mistral', 'cohere', 'x-ai', 'xai',
  'z-ai', 'moonshotai', 'moonshot', 'minimax', 'amazon', 'nvidia', 'microsoft',
]);

// Colon routing suffixes ("model:free", "model:extended", ...). Discriminating
// tier/size tokens (pro, plus, flash, turbo, ...) are deliberately absent.
const ROUTING_SUFFIX_TOKENS = new Set([
  'free', 'batch', 'extended', 'thinking', 'beta', 'exacto', 'nitro', 'floor',
  'online', 'preview', 'latest', 'exp', 'experimental', 'instruct', 'chat',
  'base', 'stealth', 'zdr', 'tee', 'abliterated', 'uncensored', 'reasoning',
  'reasoner', 'gguf', 'awq', 'gptq', 'fp8', 'fp16', 'bf16', 'int4', 'int8',
]);

// Trailing space-separated routing words ("GPT-4o Free", "Model Extended").
// Deliberately narrower than ROUTING_SUFFIX_TOKENS: space-separated tier
// words like "Chat", "Instruct", "Base", "Preview" are legitimate parts of
// official display names (e.g. "GPT-5.2 Chat", "Llama 3.1 8B Instruct") and
// are preserved here; the colon-suffix form (":chat", ":instruct") still
// strips via ROUTING_SUFFIX_TOKENS above.
const TRAILING_ROUTING_WORDS = new Set([
  'free', 'batch', 'extended', 'thinking', 'exacto', 'nitro', 'floor', 'online',
  'stealth', 'zdr', 'tee', 'abliterated', 'uncensored', 'gguf', 'awq', 'gptq',
  'fp8', 'fp16', 'bf16', 'int4', 'int8', 'fast', 'snapshot',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDateBuildParenthetical(content: string): boolean {
  const text = content.trim().toLowerCase();
  if (!text) return true;
  if (/^(19|20)\d{2}[-/_](0?[1-9]|1[0-2])([-/_]([0-2]?\d|3[01]))?$/.test(text)) return true;
  if (/^(0?[1-9]|1[0-2])[-/_](19|20)\d{2}$/.test(text)) return true;
  if (/^(19|20)\d{2}$/.test(text)) return true;
  if (/^\d{6,8}$/.test(text)) return true;
  if (/^(v|ver|version|build|snapshot|snap|dated|release)[-_\s]?\d/.test(text)) return true;
  return /(free|batch|extended|thinking|snapshot|build|quant|abliterated|uncensored|stealth|zdr|tee|gguf|awq|gptq|fp8|fp16|bf16|int4|int8|exacto|nitro|floor|online|via\s)/.test(text);
}

function stripGatewayPrefixes(input: string): string {
  let text = input;
  let changed = true;
  while (changed && text) {
    changed = false;
    const slashIdx = text.indexOf('/');
    if (slashIdx > 0) {
      const segment = text.slice(0, slashIdx).trim().toLowerCase();
      const rest = text.slice(slashIdx + 1).trim();
      if (rest && (GATEWAY_PHRASES.includes(segment) || CREATOR_SLASH_PREFIXES.has(segment))) {
        text = rest;
        changed = true;
        continue;
      }
    }
    const lower = text.toLowerCase();
    for (const phrase of GATEWAY_PHRASES) {
      if (!lower.startsWith(phrase)) continue;
      const restRaw = text.slice(phrase.length);
      const separator = /^[\s:\/\-|–—]+/.exec(restRaw);
      if (!separator) continue;
      const rest = restRaw.slice(separator[0].length).trim();
      if (rest) {
        text = rest;
        changed = true;
        break;
      }
    }
  }
  return text;
}

function stripTrailingNoise(input: string): string {
  let text = input;
  let changed = true;
  while (changed && text) {
    const before = text;
    text = text.replace(/\s*\(([^()]*)\)\s*$/, (whole, inner: string) =>
      isDateBuildParenthetical(inner) ? '' : whole,
    );
    text = text.replace(/\s*:\s*([A-Za-z0-9_-]+)\s*$/, (whole, token: string) =>
      ROUTING_SUFFIX_TOKENS.has(token.toLowerCase()) ? '' : whole,
    );
    for (const phrase of GATEWAY_PHRASES) {
      text = text.replace(
        new RegExp(`\\s+(?:via|through|on)\\s+${escapeRegExp(phrase)}\\s*$`, 'i'),
        '',
      );
      text = text.replace(new RegExp(`\\s*[-–—]\\s*${escapeRegExp(phrase)}\\s*$`, 'i'), '');
    }
    text = text.replace(
      /\s*(?:[-–—_]\s*|\s+)(?:snapshot|build|dated|release)(?:[\s_-]*\d{4,8})?\s*$/i,
      '',
    );
    text = text.replace(/\s*[-\s–—_]\d{4}[-._]\d{1,2}(?:[-._]\d{1,2})?\s*$/, '');
    text = text.replace(/\s*[-\s–—_]\d{1,2}[-._]\d{4}\s*$/, '');
    text = text.replace(/\s*[-\s–—_]\d{8}\s*$/, '');
    text = text.replace(/\s*[-\s–—_]\d{6}\s*$/, (whole) => {
      const token = whole.trim();
      const asYymmdd = /^(\d{2})(\d{2})(\d{2})$/.exec(token);
      const asYyyymm = /^(19|20)(\d{2})(\d{2})$/.exec(token);
      const valid =
        (asYymmdd !== null &&
          Number(asYymmdd[2]) >= 1 && Number(asYymmdd[2]) <= 12 &&
          Number(asYymmdd[3]) >= 1 && Number(asYymmdd[3]) <= 31) ||
        (asYyyymm !== null && Number(asYyyymm[3]) >= 1 && Number(asYyyymm[3]) <= 12);
      return valid ? '' : whole;
    });
    text = text.replace(/\s+(?:19|20)\d{2}\s*$/, '');
    text = text.replace(/\s*[-\s–—_](?:19|20)\d{2}\s*$/, '');
    text = text.replace(/\s+([A-Za-z][A-Za-z0-9-]*)\s*$/, (whole, word: string) =>
      TRAILING_ROUTING_WORDS.has(word.toLowerCase()) ? '' : whole,
    );
    changed = text !== before;
  }
  return text;
}

/**
 * Deterministic official-name cleanup. Falls back to the raw input when
 * cleanup would empty the string, so a name is never blanked out.
 */
export function cleanOfficialModelName(raw: unknown): string {
  const original = typeof raw === 'string' ? raw.trim() : '';
  if (!original) return '';
  let text = original;
  text = text.replace(/^[\s•·\-–—*#>\u0000-\u001f]+/, '');
  text = text.replace(/^~+/, '');
  text = text.replace(/\s+/g, ' ').trim();
  text = stripGatewayPrefixes(text);
  text = stripTrailingNoise(text);
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/^[\s:\/\-|–—]+/, '').replace(/[\s:\/\-|–—]+$/, '');
  return text || original;
}

export interface AiCleanedNameResult {
  name: string;
  rawName: string;
  source: 'ai' | 'deterministic';
}

/**
 * Validate an AI-proposed cleaned name against the raw title. Rejects
 * empty/whitespace-only results, results that invent or drop digit runs
 * (versions/sizes must survive verbatim), and results identical to the raw
 * title (no-op). Returns the cleaned name only when it passes.
 */
export function acceptAiCleanedName(rawName: unknown, candidate: unknown): string | null {
  const raw = typeof rawName === 'string' ? rawName.trim() : '';
  const cleaned = typeof candidate === 'string' ? candidate.trim().replace(/\s+/g, ' ') : '';
  if (!raw || !cleaned) return null;
  if (cleaned.length > 120) return null;
  if (cleaned === raw) return null;
  const rawDigits = (raw.match(/\d+/g) ?? []).sort().join(' ');
  const cleanDigits = (cleaned.match(/\d+/g) ?? []).sort().join(' ');
  if (rawDigits !== cleanDigits) return null;
  return cleaned;
}

/** Extract textual content from an OpenRouter-style completion (mirrors dedupeVerdict shapes). */
export function extractCompletionText(content: unknown): string | null {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const part of content) {
      if (typeof part === 'string') {
        parts.push(part);
      } else if (isRecord(part)) {
        const direct = part.text ?? part.content ?? part.value;
        if (typeof direct === 'string') parts.push(direct);
        else if (isRecord(part.text)) {
          const nested = part.text.value ?? part.text.text;
          if (typeof nested === 'string') parts.push(nested);
        } else if (Array.isArray(part.content)) {
          const nested = extractCompletionText(part.content);
          if (nested) parts.push(nested);
        }
      }
    }
    return parts.length > 0 ? parts.join('') : null;
  }
  if (isRecord(content)) {
    const direct = content.text ?? content.content ?? content.value;
    if (typeof direct === 'string') return direct;
  }
  return null;
}

/**
 * Parse an AI name-cleanup completion. Accepts the structured
 * `{"cleanedName": "..."}` shape, fenced JSON, prose-wrapped JSON, a bare
 * quoted string, or a single-line bare name. Returns null when nothing
 * usable can be recovered.
 */
export function parseAiCleanedName(content: unknown): string | null {
  const text = extractCompletionText(content);
  if (!text || !text.trim()) return null;
  const trimmed = text.trim();

  const candidates: string[] = [trimmed];
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fence && fence[1]) candidates.push(fence[1].trim());

  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        candidates.push(trimmed.slice(start, i + 1));
        start = -1;
      }
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (typeof parsed === 'string' && parsed.trim()) return parsed.trim();
      if (isRecord(parsed)) {
        for (const key of ['cleanedName', 'cleanName', 'name', 'displayName', 'officialName', 'result', 'value']) {
          const value = parsed[key];
          if (typeof value === 'string' && value.trim()) return value.trim();
        }
      }
    } catch {
      continue;
    }
  }

  const quoted = /^["']([^"'\n]{2,120})["']$/.exec(trimmed);
  if (quoted) return quoted[1].trim();
  const lines = trimmed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 1 && lines[0].length <= 120) return lines[0];
  return null;
}
