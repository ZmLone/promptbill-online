// JS mirror of src/lib/modelNameCleanup.ts, used by scripts/sync-registry.mjs.
// Keep the deterministic rules in sync with the TypeScript original.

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

const CREATOR_SLASH_PREFIXES = new Set([
  'openai', 'anthropic', 'google', 'qwen', 'alibaba', 'deepseek', 'deepseek-ai',
  'meta-llama', 'meta', 'mistralai', 'mistral', 'cohere', 'x-ai', 'xai',
  'z-ai', 'moonshotai', 'moonshot', 'minimax', 'amazon', 'nvidia', 'microsoft',
]);

const ROUTING_SUFFIX_TOKENS = new Set([
  'free', 'batch', 'extended', 'thinking', 'beta', 'exacto', 'nitro', 'floor',
  'online', 'preview', 'latest', 'exp', 'experimental', 'instruct', 'chat',
  'base', 'stealth', 'zdr', 'tee', 'abliterated', 'uncensored', 'reasoning',
  'reasoner', 'gguf', 'awq', 'gptq', 'fp8', 'fp16', 'bf16', 'int4', 'int8',
]);

// Narrower than ROUTING_SUFFIX_TOKENS: space-separated tier words like
// "Chat"/"Instruct" are legitimate official-name parts and are preserved.
const TRAILING_ROUTING_WORDS = new Set([
  'free', 'batch', 'extended', 'thinking', 'exacto', 'nitro', 'floor', 'online',
  'stealth', 'zdr', 'tee', 'abliterated', 'uncensored', 'gguf', 'awq', 'gptq',
  'fp8', 'fp16', 'bf16', 'int4', 'int8', 'fast', 'snapshot',
]);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDateBuildParenthetical(content) {
  const text = content.trim().toLowerCase();
  if (!text) return true;
  if (/^(19|20)\d{2}[-/_](0?[1-9]|1[0-2])([-/_]([0-2]?\d|3[01]))?$/.test(text)) return true;
  if (/^(0?[1-9]|1[0-2])[-/_](19|20)\d{2}$/.test(text)) return true;
  if (/^(19|20)\d{2}$/.test(text)) return true;
  if (/^\d{6,8}$/.test(text)) return true;
  if (/^(v|ver|version|build|snapshot|snap|dated|release)[-_\s]?\d/.test(text)) return true;
  return /(free|batch|extended|thinking|snapshot|build|quant|abliterated|uncensored|stealth|zdr|tee|gguf|awq|gptq|fp8|fp16|bf16|int4|int8|exacto|nitro|floor|online|via\s)/.test(text);
}

function stripGatewayPrefixes(input) {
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

function stripTrailingNoise(input) {
  let text = input;
  let changed = true;
  while (changed && text) {
    const before = text;
    text = text.replace(/\s*\(([^()]*)\)\s*$/, (whole, inner) =>
      isDateBuildParenthetical(inner) ? '' : whole,
    );
    text = text.replace(/\s*:\s*([A-Za-z0-9_-]+)\s*$/, (whole, token) =>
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
    text = text.replace(/\s+([A-Za-z][A-Za-z0-9-]*)\s*$/, (whole, word) =>
      TRAILING_ROUTING_WORDS.has(word.toLowerCase()) ? '' : whole,
    );
    changed = text !== before;
  }
  return text;
}

export function cleanOfficialModelName(raw) {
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

export function acceptAiCleanedName(rawName, candidate) {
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

export function extractCompletionText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = [];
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

export function parseAiCleanedName(content) {
  const text = extractCompletionText(content);
  if (!text || !text.trim()) return null;
  const trimmed = text.trim();

  const candidates = [trimmed];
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
      const parsed = JSON.parse(candidate);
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

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const UPSTREAM_TIMEOUT_MS = 15000;

// AI official-name cleanup for the sync script. Prompt-only by design (no
// `response_format` key at all) so free upstreams that reject structured
// output cannot break the sync; the reply is validated with
// acceptAiCleanedName before use and any failure falls back to the
// deterministic cleanup. Never throws. No-op when no API key is configured.
export async function cleanModelNameWithAi(rawName, options = {}) {
  const deterministic = cleanOfficialModelName(rawName) || String(rawName || '').trim();
  const apiKey = (options.apiKey ?? process.env.OPENROUTER_API_KEY ?? '').trim();
  if (!apiKey) {
    return { name: deterministic, rawName: String(rawName || '').trim(), source: 'deterministic' };
  }
  const requestedModel =
    (options.model ||
      process.env.OPENROUTER_NAME_CLEAN_MODEL ||
      process.env.OPENROUTER_DEDUPE_MODEL ||
      'openrouter/free').trim() || 'openrouter/free';
  const systemPrompt =
    'You clean LLM model display names for a model registry. ' +
    'Given a raw gateway-listed title, return only the official product display name as a JSON object: {"cleanedName": "..."}. ' +
    'Strip gateway/router prefixes (OpenRouter:, Kilo Gateway:, Vercel AI Gateway, Together AI, ...), routing suffixes (:free, (free), :extended, :thinking, -free, snapshot/build/date noise), and trailing dates. ' +
    'Preserve the legitimate official product name, tiers, sizes, and version numbers exactly (for example "GPT-4o", "Qwen 3.7 Flash", "Claude Sonnet 4.6", "Flint v1.1"). ' +
    'Do not invent, translate, or reformat version numbers. Return only the JSON object.';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(OPENROUTER_CHAT_URL, {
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
          { role: 'user', content: JSON.stringify({ rawName, deterministicCleanup: deterministic }) },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { name: deterministic, rawName: String(rawName || '').trim(), source: 'deterministic' };
    }
    const payload = await response.json().catch(() => null);
    const choice = payload && Array.isArray(payload.choices) ? payload.choices[0] : null;
    const aiName = parseAiCleanedName(choice?.message?.content ?? null);
    const accepted = acceptAiCleanedName(String(rawName || ''), aiName);
    if (accepted) {
      return { name: accepted, rawName: String(rawName || '').trim(), source: 'ai' };
    }
    return { name: deterministic, rawName: String(rawName || '').trim(), source: 'deterministic' };
  } catch {
    return { name: deterministic, rawName: String(rawName || '').trim(), source: 'deterministic' };
  } finally {
    clearTimeout(timer);
  }
}
