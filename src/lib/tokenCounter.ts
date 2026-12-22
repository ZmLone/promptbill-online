export type TokenCounterEncoding = 'estimate' | 'o200k_base' | 'cl100k_base';
export type TokenCounterProviderStyle = 'standard' | 'anthropic' | 'gemini';
export type TokenSamplePresetId = 'prose' | 'code' | 'json' | 'emoji' | 'non-english';

export interface TokenSamplePreset {
  id: TokenSamplePresetId;
  label: string;
  description: string;
  text: string;
}

export interface TextMeasurement {
  /** UTF-16 code units (`text.length`), matching JS string length. */
  utf16Length: number;
  /** Unicode scalar values (`Array.from(text).length`), so surrogate-pair emoji count as 1 code point. */
  codePoints: number;
  /** UTF-8 byte length; useful for seeing why non-ASCII and emoji tokenize into more tokens. */
  utf8Bytes: number;
  /** Whitespace-delimited word count. */
  words: number;
}

export const DEFAULT_SAMPLE_PROMPT =
  'Summarize the payload, extract key fields, and return a concise structured response.';

export const TOKEN_SAMPLE_PRESETS: readonly TokenSamplePreset[] = [
  {
    id: 'prose',
    label: 'Prose',
    description: 'Short English instruction prompt',
    text: DEFAULT_SAMPLE_PROMPT,
  },
  {
    id: 'code',
    label: 'Code',
    description: 'TypeScript function with types, punctuation, and indentation',
    text: `export async function fetchQuote<T>(endpoint: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(endpoint, { headers: { Accept: 'application/json' }, signal });
  if (!res.ok) throw new Error(\`HTTP \${res.status}: \${res.statusText}\`);
  return (await res.json()) as T;
}`,
  },
  {
    id: 'json',
    label: 'JSON',
    description: 'Structured API payload with keys, arrays, numbers, and timestamps',
    text: `{
  "request_id": "req_01J9X8K2M4",
  "model": "gpt-4o-mini",
  "usage": { "prompt_tokens": 1240, "cached_tokens": 800, "completion_tokens": 312 },
  "tags": ["billing", "rag", "prod"],
  "dry_run": false,
  "timestamp": "2026-12-22T09:30:00Z"
}`,
  },
  {
    id: 'emoji',
    label: 'Emoji',
    description: 'Surrogate pairs, ZWJ sequences, and regional flags',
    text: 'Ship status: 🚀 Ready! Team: 🧑‍💻👨‍👩‍👧‍👦 Regions: 🇺🇸🇯🇵🇪🇺 Checks: ✅⚠️❌',
  },
  {
    id: 'non-english',
    label: 'Non-English',
    description: 'Japanese, Chinese, Korean, Arabic, Devanagari, and accented Latin',
    text: '日本語のトークン数テスト。中文文本分词测试。한국어 토큰 계산. اختبار حساب الرموز بالعربية. हिंदी टोकन परीक्षण. Résumé café naïve.',
  },
];

const utf8Encoder = new TextEncoder();

export function measureTextStats(text: string): TextMeasurement {
  const utf16Length = text.length;
  if (utf16Length === 0) {
    return { utf16Length: 0, codePoints: 0, utf8Bytes: 0, words: 0 };
  }
  const codePoints = Array.from(text).length;
  const utf8Bytes = utf8Encoder.encode(text).length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return { utf16Length, codePoints, utf8Bytes, words };
}

export function getTokenCountLabel(encoding: TokenCounterEncoding): string {
  if (encoding === 'o200k_base') return 'o200k_base token count';
  if (encoding === 'cl100k_base') return 'cl100k_base token count';
  return 'Estimated token count';
}
