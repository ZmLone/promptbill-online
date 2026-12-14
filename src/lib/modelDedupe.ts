// Deterministic duplicate / near-duplicate detection for catalog models.
//
// Pure functions only: no imports, no I/O, no React. Erasable TypeScript
// (no enums / parameter properties) so it can be verified headlessly under
// Node's --experimental-strip-types, mirroring adminModelSchema.ts.
//
// Two consumers share this module:
//  - the admin UI (pending-card badges, manual-add / bulk-import guards,
//    the catalog "Duplicates & Aliases" audit tab), and
//  - POST /api/admin/dedupe (server-side Stage-1 recomputation before any
//    optional OpenRouter disambiguation call).
//
// Verdict tiers (strongest first):
//  exact_duplicate     slug/id/identity/endpoint-modelId collision
//  probable_duplicate  variant+date-stripped base-key equality, same
//                      provider, identical price+context fingerprint
//  possible_variant    base-key equality but fingerprint or a
//                      discriminating token (pro/mini/size/...) differs
//  near_candidate      same-provider token/Levenshtein similarity only

export type DuplicateTier =
  | 'exact_duplicate'
  | 'probable_duplicate'
  | 'possible_variant'
  | 'near_candidate';

export const DUPLICATE_TIER_RANK: Record<DuplicateTier, number> = {
  exact_duplicate: 0,
  probable_duplicate: 1,
  possible_variant: 2,
  near_candidate: 3,
};

export interface DedupeFingerprint {
  inputPer1M: number | null;
  outputPer1M: number | null;
  contextWindow: string | null;
}

export interface NormalizedDedupeRecord {
  slug: string;
  id: string;
  name: string;
  /** Raw upstream title retained for dedupe when the display name was AI-cleaned; '' when absent. */
  rawName: string;
  provider: string;
  providerKey: string;
  slugKey: string;
  idKey: string;
  identityKey: string;
  nameBase: string;
  slugBase: string;
  identityBase: string;
  compactName: string;
  compactSlug: string;
  compactIdentity: string;
  endpointModelIds: string[];
  tokens: string[];
  discriminatingTokens: string[];
  fingerprint: DedupeFingerprint;
  archived: boolean;
  completeness: number;
  source: Record<string, unknown>;
}

export interface ModelDuplicateMatch {
  tier: DuplicateTier;
  slug: string;
  id: string;
  name: string;
  provider: string;
  providerKey: string;
  reasons: string[];
  scores: {
    jaccard: number;
    levenshteinRatio: number;
    fingerprintMatch: boolean;
  };
  record: NormalizedDedupeRecord;
}

export interface DuplicateCluster {
  id: string;
  tier: DuplicateTier;
  records: NormalizedDedupeRecord[];
  edges: Array<{ a: string; b: string; tier: DuplicateTier; reasons: string[] }>;
  recommendedKeeperSlug: string | null;
  rationale: string;
}

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    const text = asString(value);
    if (text) return text;
  }
  return '';
}

function toNumOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const n = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
}

/** Lowercase slug key: punctuation/underscores/dots collapse to hyphens. */
export function slugKeyOf(value: unknown): string {
  return asString(value)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---------------------------------------------------------------------------
// Normalization primitives
// ---------------------------------------------------------------------------

/**
 * Tokens dropped for BASE-key comparison only (never for identity keys).
 * Covers the brief's variant suffixes (-preview, -latest, -exp, -instruct,
 * -chat, -reasoning, ...) plus the wrapper words the admin client already
 * strips (quantizers, abliterated, ...) and OpenRouter colon variants
 * (:free, :batch, :thinking, :nitro, ...) which tokenize to the same words.
 * Discriminating tokens (pro, mini, sizes, version numbers...) are NEVER
 * in this set — see DISCRIMINATING_TOKENS.
 */
export const VARIANT_TOKENS: ReadonlySet<string> = new Set([
  'preview',
  'latest',
  'exp',
  'experimental',
  'instruct',
  'chat',
  'reasoning',
  'thinking',
  'beta',
  'free',
  'batch',
  'extended',
  'nitro',
  'floor',
  'online',
  'exacto',
  'vision',
  'audio',
  'stealth',
  'abliterated',
  'uncensored',
  'non',
  'zdr',
  'tee',
  'gguf',
  'awq',
  'gptq',
  'fp8',
  'fp16',
  'bf16',
  'int4',
  'int8',
]);

/**
 * Tokens that distinguish genuinely different models. If two records with
 * the same base key differ in these tokens, the match is downgraded to
 * possible_variant. Number tokens never need listing (all compared).
 */
export const DISCRIMINATING_TOKENS: ReadonlySet<string> = new Set([
  'pro',
  'plus',
  'max',
  'mini',
  'nano',
  'lite',
  'flash',
  'codex',
  'image',
  'vl',
  'coder',
  'embed',
  'embedding',
  'rerank',
  'omni',
  'turbo',
  'ultra',
  'prime',
  'spark',
  'air',
  'edge',
  'xl',
  'xs',
  'm',
  'l',
  'b',
  't',
]);

const GATEWAY_PREFIX_TOKENS = new Set([
  'openrouter',
  'vercel',
  'kilo',
  'kilogateway',
  'venice',
  'veniceai',
  'nanogpt',
  'nano',
  'opencode',
  'opencodego',
  'llmgateway',
  'aimlapi',
  'chutes',
  'morph',
  'astorias',
  'providers',
  'provider',
]);

const GATEWAY_PHRASES = ['llm gateway', 'open code', 'nano gpt', 'ai gateway'];


const PROVIDER_ALIASES: Record<string, string> = {
  moonshotopenrouter: 'moonshot-ai',
  moonshotai: 'moonshot-ai',
  moonshot: 'moonshot-ai',
  deepseekai: 'deepseek',
  googlegemini: 'google',
  googledeepmind: 'google',
  googlevertexai: 'google',
  vertexai: 'google',
  amazonbedrock: 'amazon',
  aws: 'amazon',
  amazonwebservices: 'amazon',
  qwen: 'alibaba',
  alibabacloud: 'alibaba',
  dashscope: 'alibaba',
  zhipu: 'z-ai',
  zhipuai: 'z-ai',
  zai: 'z-ai',
  metaai: 'meta',
  metallama: 'meta',
  mistralai: 'mistral',
  grok: 'xai',
  cohereai: 'cohere',
  stepfunai: 'stepfun',
  subq: 'subquadratic',
  independentstealth: 'independent-stealth',
  independent: 'independent-stealth',
};

function isDateToken(token: string): boolean {
  if (/^\d{4}-\d{2}-\d{2}$/.test(token)) return true;
  if (/^\d{4}-\d{2}$/.test(token)) return true;
  if (/^\d{4}$/.test(token)) {
    const year = Number(token);
    if (year >= 2015 && year <= 2035) return true;
  }
  if (/^\d{8}$/.test(token)) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(token);
    if (m) {
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return true;
    }
  }
  return false;
}

/** True when a raw slug/name carries a date stamp (YYYY-MM-DD, MM-YYYY,
 *  YYYYMMDD, trailing bare year 2015-2035). Used for keeper ranking. */
export function slugHasDateStamp(value: unknown): boolean {
  const text = asString(value).toLowerCase();
  if (!text) return false;
  if (/\d{4}-\d{2}(-\d{2})?(?![0-9])/.test(text)) return true;
  if (/-\d{2}-\d{4}(?![0-9])/.test(text)) return true;
  if (/(^|[^0-9])\d{8}(?![0-9])/.test(text)) {
    const m = /(\d{4})(\d{2})(\d{2})/.exec(text);
    if (m) {
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return true;
    }
  }
  const tail = /-(20\d{2}|201\d|203\d)$/.exec(text);
  if (tail) return true;
  return false;
}

/**
 * Tokenize a name/id/slug for comparison:
 * - NFKD + diacritic strip, lowercase
 * - "+" becomes the word "plus" (Command R+ -> command r plus) so tiers
 *   never collapse into their base models
 * - dates (2024-11-20, 2026-04-20, 20260420) removed
 * - parenthetical content removed (its tokens are kept separately as an
 *   alias key by the caller where needed)
 * - leading gateway prefixes ("openrouter/", "venice-...", "Kilo Gateway")
 *   removed repeatedly
 */
export function dedupeTokens(value: unknown): string[] {
  let text = asString(value)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  text = text.replace(/\(.*?\)/g, ' ');
  text = text.replace(/\+/g, ' plus ');
  text = text.replace(/&/g, ' and ');
  text = text.replace(/@/g, ' at ');
  let tokens = text.split(/[^a-z0-9]+/).filter(Boolean);
  // Collapse hyphenated date fragments that tokenization split apart:
  // "2024-11-20" -> [2024, 11, 20], "12-2024" -> [12, 2024],
  // "2026-04-20" -> [2026, 04, 20]. A bare year (2015-2035) immediately
  // followed by 1-2 short numeric fragments (<=2 digits) is a date stamp.
  const collapsed: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const year = /^\d{4}$/.test(token) ? Number(token) : NaN;
    const isYearFragment =
      Number.isFinite(year) && year >= 2015 && year <= 2035;
    const next = tokens[i + 1];
    const afterNext = tokens[i + 2];
    const isShortNumber = (value: string | undefined): boolean =>
      value !== undefined && /^\d{1,2}$/.test(value);
    if (isYearFragment && isShortNumber(next) && isShortNumber(afterNext)) {
      i += 2;
      continue;
    }
    if (isYearFragment && isShortNumber(next)) {
      i += 1;
      continue;
    }
    collapsed.push(token);
  }
  tokens = collapsed.filter((token) => !isDateToken(token));
  let stripped = true;
  while (stripped && tokens.length > 1) {
    stripped = false;
    const head2 = tokens.slice(0, 2).join(' ');
    for (const phrase of GATEWAY_PHRASES) {
      if (head2 === phrase) {
        tokens = tokens.slice(2);
        stripped = true;
        break;
      }
    }
    if (!stripped && GATEWAY_PREFIX_TOKENS.has(tokens[0])) {
      tokens = tokens.slice(1);
      stripped = true;
    }
  }
  return tokens;
}

/** Base key: variant tokens removed (dates already removed upstream). */
export function baseKeyOf(value: unknown): string {
  return dedupeTokens(value)
    .filter((token) => !VARIANT_TOKENS.has(token))
    .join('-');
}

/** Compact key: tokens joined with no separator (qwen3-7 == qwen-3-7). */
export function compactKeyOf(value: unknown): string {
  return dedupeTokens(value).join('');
}

/**
 * Canonical provider key. Uses the record's providerSlug when present,
 * then alias mapping (moonshot-openrouter -> moonshot-ai, qwen -> alibaba,
 * independent-stealth/stealth unified), then the slugified provider name.
 */
export function canonicalProviderKey(input: {
  provider?: unknown;
  providerSlug?: unknown;
  providersSlug?: unknown;
}): string {
  const raw = firstString(input.providerSlug, input.providersSlug, input.provider);
  if (!raw) return '';
  const compact = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (PROVIDER_ALIASES[compact]) return PROVIDER_ALIASES[compact];
  const slug = slugKeyOf(raw);
  const alias = PROVIDER_ALIASES[slug.replace(/-/g, '')];
  return alias || slug;
}

function parseContextWindow(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const text = asString(value);
  return text ? text.toLowerCase().replace(/\s+/g, '') : null;
}

function contextMatches(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  if (a === b) return true;
  const num = (s: string): number | null => {
    const text = s.toLowerCase();
    const m = /^(\d+(?:\.\d+)?)(k|m|b)?$/.exec(text);
    if (!m) return null;
    const base = Number(m[1]);
    const mult = m[2] === 'm' ? 1000000 : m[2] === 'k' ? 1000 : m[2] === 'b' ? 1000000000 : 1;
    return base * mult;
  };
  const na = num(a);
  const nb = num(b);
  if (na !== null && nb !== null) {
    // 1% tolerance covers rounding representations but NOT 0.9M vs 1.0M
    // (10% apart) or 400K vs 128K. Bare numbers >= 1000 (e.g. "128000",
    // "1048576") are already token counts.
    return Math.abs(na - nb) <= Math.max(1, Math.abs(na) * 0.01);
  }
  return false;
}


function completenessScore(record: AnyRecord): number {
  let score = 0;
  const has = (v: unknown): boolean => v !== null && v !== undefined && v !== '';
  if (has(record.name)) score += 1;
  if (has(record.slug)) score += 1;
  if (has(record.provider)) score += 1;
  if (toNumOrNull(record.inputPer1M ?? record.inputPricePer1M ?? record.inputPrice) !== null) score += 2;
  if (toNumOrNull(record.outputPer1M ?? record.outputPricePer1M ?? record.outputPrice) !== null) score += 2;
  if (has(record.contextWindow ?? record.context)) score += 1;
  if (has(record.score ?? record.qualityScore)) score += 1;
  if (Array.isArray(record.hostingEndpoints) && record.hostingEndpoints.length > 0) score += 1;
  if (Array.isArray(record.priceHistory) && record.priceHistory.length > 0) score += 2;
  if (has(record.modelId) || has(record.canonicalModelId)) score += 1;
  if (has(record.lastVerified)) score += 1;
  if (has(record.bestFor) || has(record.notes)) score += 1;
  return score;
}

function endpointModelIdKeys(record: AnyRecord): string[] {
  const keys = new Set<string>();
  const add = (value: unknown) => {
    const text = asString(value);
    if (!text) return;
    const base = baseKeyOf(text);
    if (base) keys.add(base);
    const compact = compactKeyOf(text);
    if (compact) keys.add(compact);
  };
  add(record.modelId);
  add(record.canonicalModelId);
  add(record.canonical_model_id);
  add(record.endpointModelId);
  const endpoints = Array.isArray(record.hostingEndpoints)
    ? record.hostingEndpoints
    : Array.isArray(record.endpoints)
      ? record.endpoints
      : [];
  for (const endpoint of endpoints) {
    if (isRecord(endpoint)) add(endpoint.modelId);
  }
  return Array.from(keys);
}

/**
 * Normalize one catalog/pending record into comparison keys. Accepts both
 * catalog records ({slug,id,name,provider,...}) and pending queue items
 * ({modelId,modelSlug,modelName,provider,type,draftModel}) — for pending
 * items the draftModel is merged underneath the queue fields.
 */
export function normalizeDedupeRecord(rawInput: unknown): NormalizedDedupeRecord {
  const raw: AnyRecord = isRecord(rawInput) ? rawInput : {};
  const draft = isRecord(raw.draftModel) ? raw.draftModel : {};
  const merged: AnyRecord = { ...draft, ...raw };

  const name = firstString(raw.modelName, merged.name, raw.modelSlug, merged.slug, 'Unnamed Model');
  // Raw upstream title (sync-registry keeps it when a display name is
  // AI/regix cleaned) so duplicate detection still sees the original
  // gateway listing alongside the clean official name.
  const rawName = firstString(merged.rawName, merged.raw_name, raw.rawName, raw.raw_name);
  const slug = firstString(merged.slug, raw.modelSlug, merged.id, raw.modelId, name);
  const id = firstString(merged.id, raw.modelId, merged.slug, raw.modelSlug, slug);
  const provider = firstString(merged.provider, 'Unknown');
  const providerKey = canonicalProviderKey({
    provider: merged.provider,
    providerSlug: merged.providerSlug,
    providersSlug: merged.providersSlug,
  });

  const nameTokens = dedupeTokens(name);
  const slugTokens = dedupeTokens(slug);
  const idTokens = dedupeTokens(id);
  const rawNameTokens = rawName && rawName !== name ? dedupeTokens(rawName) : [];
  const tokens = Array.from(new Set([...nameTokens, ...slugTokens, ...idTokens, ...rawNameTokens]));
  const discriminatingTokens = tokens.filter(
    (token) => DISCRIMINATING_TOKENS.has(token) || /^\d/.test(token),
  );

  return {
    slug,
    id,
    name,
    rawName,
    provider,
    providerKey,
    slugKey: slugKeyOf(slug),
    idKey: slugKeyOf(id),
    identityKey: slugKeyOf(firstString(merged.canonicalModelId, merged.canonical_model_id, slug, id)),
    nameBase: baseKeyOf(name),
    slugBase: baseKeyOf(slug),
    identityBase: baseKeyOf(firstString(merged.canonicalModelId, merged.canonical_model_id, slug, id)),
    compactName: compactKeyOf(name),
    compactSlug: compactKeyOf(slug),
    compactIdentity: compactKeyOf(firstString(merged.canonicalModelId, merged.canonical_model_id, slug, id)),
    endpointModelIds: endpointModelIdKeys(merged),
    tokens,
    discriminatingTokens,
    fingerprint: {
      inputPer1M: toNumOrNull(merged.inputPer1M ?? merged.inputPricePer1M ?? merged.inputPrice),
      outputPer1M: toNumOrNull(merged.outputPer1M ?? merged.outputPricePer1M ?? merged.outputPrice),
      contextWindow: parseContextWindow(merged.contextWindow ?? merged.context),
    },
    archived: merged.archived === true,
    completeness: completenessScore(merged),
    source: merged,
  };
}


// ---------------------------------------------------------------------------
// Similarity helpers + fingerprint
// ---------------------------------------------------------------------------

/** Token-set Jaccard similarity (0..1). */
export function tokenJaccard(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) if (setB.has(token)) intersection += 1;
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** Levenshtein ratio (0..1): 1 - distance / max length. */
export function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (m === 0 || n === 0) return 0;
  let prev: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    const curr: number[] = [i];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/**
 * Identical price+context fingerprint: both records must carry finite
 * input AND output prices that are exactly equal, and context windows
 * that match (600K ~ 0.6M tolerant). Missing data never matches.
 */
export function fingerprintMatches(a: DedupeFingerprint, b: DedupeFingerprint): boolean {
  if (a.inputPer1M === null || b.inputPer1M === null) return false;
  if (a.outputPer1M === null || b.outputPer1M === null) return false;
  if (a.inputPer1M !== b.inputPer1M || a.outputPer1M !== b.outputPer1M) return false;
  // Identical prices alone are a strong fingerprint signal; a missing
  // context window on either side is neutral rather than disqualifying
  // (image models commonly carry no contextWindow in this catalog).
  if (a.contextWindow === null && b.contextWindow === null) return true;
  if (a.contextWindow === null || b.contextWindow === null) return true;
  return contextMatches(a.contextWindow, b.contextWindow);
}

function providersCompatible(a: NormalizedDedupeRecord, b: NormalizedDedupeRecord): boolean {
  if (!a.providerKey || !b.providerKey) return true;
  return a.providerKey === b.providerKey;
}

/**
 * Digit-run signature: the multiset of numeric substrings across tokens,
 * e.g. "qwen3-7-flash" -> ["3","7"], "qwen-3-7-flash" -> ["3","7"],
 * "gpt-4o" -> ["4"], "gpt-4o-2024-11-20" has dates removed upstream.
 * Comparing signatures (rather than raw tokens) means spacing variants
 * like "Qwen3.7" vs "Qwen 3.7" count as the same model, while genuinely
 * different sizes/versions (3B vs 8B, 3.1 vs 3.5) still differ.
 */
export function digitRunSignature(tokens: string[]): string[] {
  const runs: string[] = [];
  for (const token of tokens) {
    const matches = token.match(/\d+/g);
    if (matches) runs.push(...matches);
  }
  return runs.sort();
}

function sameDiscriminatingTokens(a: NormalizedDedupeRecord, b: NormalizedDedupeRecord): boolean {
  // Named tier tokens (pro/mini/flash/...) must match as sets...
  const namedA = a.discriminatingTokens.filter((t) => !/^\d/.test(t)).sort();
  const namedB = b.discriminatingTokens.filter((t) => !/^\d/.test(t)).sort();
  if (namedA.join(' ') !== namedB.join(' ')) return false;
  // ...and the numeric signature (versions/sizes) must match as a multiset.
  const sigA = digitRunSignature(a.tokens);
  const sigB = digitRunSignature(b.tokens);
  return sigA.join(' ') === sigB.join(' ');
}

/**
 * A base key with fewer than 2 tokens (e.g. "gpt" from GPT-5.2 Chat after
 * variant stripping, or "command-r" style fragments) is too weak to call
 * duplicates on: require at least 2 tokens, or a single long token.
 */
export function isStrongBaseKey(base: string): boolean {
  if (!base) return false;
  const parts = base.split('-').filter(Boolean);
  if (parts.length >= 2) return true;
  return parts[0].length >= 5;
}

function baseKeys(record: NormalizedDedupeRecord): string[] {
  const keys = [record.nameBase, record.slugBase, record.identityBase];
  if (record.rawName) keys.push(baseKeyOf(record.rawName));
  return Array.from(new Set(keys.filter(Boolean)));
}

function compactKeys(record: NormalizedDedupeRecord): string[] {
  const keys = [record.compactName, record.compactSlug, record.compactIdentity];
  if (record.rawName) keys.push(compactKeyOf(record.rawName));
  return Array.from(new Set(keys.filter(Boolean)));
}

// ---------------------------------------------------------------------------
// Pairwise comparison
// ---------------------------------------------------------------------------

export interface DedupePairComparison {
  tier: DuplicateTier;
  reasons: string[];
  jaccard: number;
  levenshteinRatio: number;
  fingerprintMatch: boolean;
}

export interface CompareDedupeOptions {
  /** Minimum token Jaccard for a near_candidate (default 0.6). */
  nearJaccard?: number;
  /** Minimum Levenshtein ratio for a near_candidate (default 0.85). */
  nearLevenshtein?: number;
}

function intersect(a: string[], b: string[]): string[] {
  const setB = new Set(b);
  return a.filter((value) => setB.has(value));
}

/**
 * Compare two normalized records. Returns null when there is no suspected
 * relationship. Tier rules (strongest wins):
 *  - exact: slug/id/identity key equality, or shared endpoint model id
 *  - probable: base/compact equality + same provider + identical fingerprint
 *  - possible: base/compact equality with differing fingerprint, provider,
 *    or discriminating tokens
 *  - near: same provider, Jaccard + Levenshtein similarity above thresholds
 */
export function compareDedupeRecords(
  a: NormalizedDedupeRecord,
  b: NormalizedDedupeRecord,
  options: CompareDedupeOptions = {},
): DedupePairComparison | null {
  const reasons: string[] = [];
  const jaccard = tokenJaccard(a.tokens, b.tokens);
  const compactA = a.compactName || a.compactSlug || a.tokens.join('');
  const compactB = b.compactName || b.compactSlug || b.tokens.join('');
  const levRatio =
    compactA && compactB ? levenshteinRatio(compactA, compactB) : 0;
  const fp = fingerprintMatches(a.fingerprint, b.fingerprint);
  const base = { jaccard, levenshteinRatio: levRatio, fingerprintMatch: fp };

  // Exact collisions (provider-agnostic).
  if (a.slugKey && a.slugKey === b.slugKey) {
    reasons.push(`identical slug "${a.slugKey}"`);
    return { tier: 'exact_duplicate', reasons, ...base };
  }
  if (a.idKey && a.idKey === b.idKey) {
    reasons.push(`identical id "${a.idKey}"`);
    return { tier: 'exact_duplicate', reasons, ...base };
  }
  if (a.identityKey && a.identityKey === b.identityKey) {
    reasons.push(`identical canonical identity "${a.identityKey}"`);
    return { tier: 'exact_duplicate', reasons, ...base };
  }
  const sharedEndpoints = intersect(a.endpointModelIds, b.endpointModelIds);
  if (sharedEndpoints.length > 0) {
    reasons.push(`shared endpoint model id "${sharedEndpoints[0]}"`);
    return { tier: 'exact_duplicate', reasons, ...base };
  }

  const sameProvider = providersCompatible(a, b);
  const knownProviderConflict =
    a.providerKey !== '' && b.providerKey !== '' && a.providerKey !== b.providerKey;

  const sharedBase = intersect(baseKeys(a), baseKeys(b)).filter(isStrongBaseKey);
  const sharedCompact = intersect(compactKeys(a), compactKeys(b)).filter(
    (key) => key.length >= 5,
  );
  const sameDiscriminating = sameDiscriminatingTokens(a, b);

  if (sharedBase.length > 0 || sharedCompact.length > 0) {
    const matchedKey = sharedBase[0] || sharedCompact[0];
    if (sharedBase.length > 0) reasons.push(`same normalized base identity "${matchedKey}"`);
    else reasons.push(`same compact identity "${matchedKey}" (spacing/punctuation variant)`);
    if (fp) reasons.push('identical input/output price and context window');
    if (knownProviderConflict) {
      reasons.push(`listed under different providers (${a.providerKey} vs ${b.providerKey})`);
      return { tier: 'possible_variant', reasons, ...base };
    }
    if (!fp) {
      reasons.push('pricing or context window differs');
      return { tier: 'possible_variant', reasons, ...base };
    }
    if (!sameDiscriminating) {
      reasons.push('distinguishing size/tier tokens differ');
      return { tier: 'possible_variant', reasons, ...base };
    }
    if (!sameProvider) reasons.push('provider not fully specified on one side');
    return { tier: 'probable_duplicate', reasons, ...base };
  }

  // Near candidates: same provider only, similarity-gated.
  const nearJaccard = options.nearJaccard ?? 0.6;
  const nearLev = options.nearLevenshtein ?? 0.85;
  if (sameProvider && jaccard >= nearJaccard && levRatio >= nearLev) {
    reasons.push(
      `high name similarity (token Jaccard ${jaccard.toFixed(2)}, edit similarity ${levRatio.toFixed(2)})`,
    );
    if (fp) reasons.push('identical input/output price and context window');
    return { tier: 'near_candidate', reasons, ...base };
  }

  return null;
}



// ---------------------------------------------------------------------------
// Candidate lookup (inverted index over the catalog)
// ---------------------------------------------------------------------------

export interface DedupeIndex {
  bySlugKey: Map<string, NormalizedDedupeRecord[]>;
  byIdKey: Map<string, NormalizedDedupeRecord[]>;
  byIdentityKey: Map<string, NormalizedDedupeRecord[]>;
  byBaseKey: Map<string, NormalizedDedupeRecord[]>;
  byCompactKey: Map<string, NormalizedDedupeRecord[]>;
  byEndpointKey: Map<string, NormalizedDedupeRecord[]>;
  byProvider: Map<string, NormalizedDedupeRecord[]>;
}

function pushToMap(
  map: Map<string, NormalizedDedupeRecord[]>,
  key: string,
  record: NormalizedDedupeRecord,
): void {
  if (!key) return;
  const bucket = map.get(key);
  if (bucket) bucket.push(record);
  else map.set(key, [record]);
}

function asNormalizedRecord(raw: unknown): NormalizedDedupeRecord {
  return isRecord(raw) && 'slugKey' in raw && 'fingerprint' in raw && 'providerKey' in raw
    ? (raw as unknown as NormalizedDedupeRecord)
    : normalizeDedupeRecord(raw);
}

/**
 * Build an inverted index for fast candidate lookups. For a 309-record
 * catalog this is trivial, but the index keeps per-keystroke UI checks and
 * server-side dedupe calls cheap as the catalog grows.
 */
export function buildDedupeIndex(records: unknown[]): DedupeIndex {
  const index: DedupeIndex = {
    bySlugKey: new Map(),
    byIdKey: new Map(),
    byIdentityKey: new Map(),
    byBaseKey: new Map(),
    byCompactKey: new Map(),
    byEndpointKey: new Map(),
    byProvider: new Map(),
  };
  for (const raw of records) {
    const record = asNormalizedRecord(raw);
    pushToMap(index.bySlugKey, record.slugKey, record);
    pushToMap(index.byIdKey, record.idKey, record);
    pushToMap(index.byIdentityKey, record.identityKey, record);
    for (const key of baseKeys(record)) pushToMap(index.byBaseKey, key, record);
    for (const key of compactKeys(record)) pushToMap(index.byCompactKey, key, record);
    for (const key of record.endpointModelIds) pushToMap(index.byEndpointKey, key, record);
    pushToMap(index.byProvider, record.providerKey, record);
  }
  return index;
}

function recordKey(record: NormalizedDedupeRecord): string {
  return record.slugKey || record.idKey || record.identityKey || record.name.toLowerCase();
}

export interface FindDuplicatesOptions extends CompareDedupeOptions {
  excludeSlug?: string;
  /** When true, also compare against other records in the same provider
   *  bucket for near-candidate similarity (default true). */
  includeNear?: boolean;
  /** When true, ignore archived catalog records (default false). */
  excludeArchived?: boolean;
}


/**
 * Find suspected duplicates for one candidate against an existing catalog.
 * `candidateRaw` may be a raw catalog record, a pending queue item, or an
 * already-normalized NormalizedDedupeRecord. `existingRaw` may likewise be
 * raw records (a fresh index is built) or a prebuilt DedupeIndex.
 */
export function findDuplicatesForCandidate(
  candidateRaw: unknown,
  existingRaw: unknown[] | DedupeIndex,
  options: FindDuplicatesOptions = {},
): ModelDuplicateMatch[] {
  const candidate = asNormalizedRecord(candidateRaw);
  const index: DedupeIndex = Array.isArray(existingRaw)
    ? buildDedupeIndex(existingRaw)
    : (existingRaw as DedupeIndex);

  const pool = new Map<string, NormalizedDedupeRecord>();
  const addPool = (records: NormalizedDedupeRecord[] | undefined) => {
    if (!records) return;
    for (const record of records) {
      const key = recordKey(record);
      if (!pool.has(key)) pool.set(key, record);
    }
  };

  addPool(index.bySlugKey.get(candidate.slugKey));
  addPool(index.byIdKey.get(candidate.idKey));
  addPool(index.byIdentityKey.get(candidate.identityKey));
  for (const key of baseKeys(candidate)) addPool(index.byBaseKey.get(key));
  for (const key of compactKeys(candidate)) addPool(index.byCompactKey.get(key));
  for (const key of candidate.endpointModelIds) addPool(index.byEndpointKey.get(key));
  if (options.includeNear !== false) {
    addPool(index.byProvider.get(candidate.providerKey));
  }

  const excludeSlugKey = options.excludeSlug ? slugKeyOf(options.excludeSlug) : '';
  const candidateKey = recordKey(candidate);
  const matches: ModelDuplicateMatch[] = [];

  for (const other of pool.values()) {
    // Self-match suppression: an exact-key hit on the candidate's OWN slug
    // is the record itself (e.g. re-checking a catalog row, or a pending
    // item whose slug already exists live) — that IS the duplicate signal
    // when the candidate is a distinct object, so only suppress it when
    // the caller explicitly excluded that slug, or when the pool entry is
    // literally the same object reference.
    if ((other as unknown) === (candidate as unknown)) continue;
    void candidateKey;
    if (excludeSlugKey && other.slugKey === excludeSlugKey) continue;
    if (options.excludeArchived && other.archived) continue;
    const comparison = compareDedupeRecords(candidate, other, options);
    if (!comparison) continue;
    matches.push({
      tier: comparison.tier,
      slug: other.slug,
      id: other.id,
      name: other.name,
      provider: other.provider,
      providerKey: other.providerKey,
      reasons: comparison.reasons,
      scores: {
        jaccard: comparison.jaccard,
        levenshteinRatio: comparison.levenshteinRatio,
        fingerprintMatch: comparison.fingerprintMatch,
      },
      record: other,
    });
  }

  matches.sort((x, y) => {
    const rank = DUPLICATE_TIER_RANK[x.tier] - DUPLICATE_TIER_RANK[y.tier];
    if (rank !== 0) return rank;
    if (y.scores.levenshteinRatio !== x.scores.levenshteinRatio) {
      return y.scores.levenshteinRatio - x.scores.levenshteinRatio;
    }
    return y.scores.jaccard - x.scores.jaccard;
  });
  return matches;
}

/** Strongest tier present in a match list (null when empty). */
export function strongestTier(matches: ModelDuplicateMatch[]): DuplicateTier | null {
  if (matches.length === 0) return null;
  return matches.reduce<DuplicateTier>(
    (best, match) =>
      DUPLICATE_TIER_RANK[match.tier] < DUPLICATE_TIER_RANK[best] ? match.tier : best,
    matches[0].tier,
  );
}

/** True when the match list contains an exact or probable duplicate. */
export function hasBlockingDuplicate(matches: ModelDuplicateMatch[]): boolean {
  return matches.some(
    (match) => match.tier === 'exact_duplicate' || match.tier === 'probable_duplicate',
  );
}

/** Short human-readable badge label for a match list. */
export function describeDuplicateMatch(match: ModelDuplicateMatch): string {
  const target = match.name || match.slug;
  switch (match.tier) {
    case 'exact_duplicate':
      return `Exact duplicate of "${target}"`;
    case 'probable_duplicate':
      return `Probable duplicate of "${target}"`;
    case 'possible_variant':
      return `Possible variant of "${target}"`;
    case 'near_candidate':
      return `Similar to "${target}"`;
  }
}


// ---------------------------------------------------------------------------
// Catalog-wide audit (union-find clustering)
// ---------------------------------------------------------------------------

function isDatedOrPreviewSlug(record: NormalizedDedupeRecord): boolean {
  if (slugHasDateStamp(record.slug)) return true;
  const slugTokens = String(record.slug || '').toLowerCase().split(/[^a-z0-9]+/);
  return slugTokens.some((token) => token === 'preview' || token === 'latest');
}

/**
 * Score a record as the preferred merge keeper: live (non-archived),
 * undated/non-preview slug, then data completeness. Higher is better.
 */
export function keeperScore(record: NormalizedDedupeRecord): number {
  let score = record.completeness * 10;
  if (!record.archived) score += 100;
  if (!isDatedOrPreviewSlug(record)) score += 50;
  return score;
}

/** Rank a cluster's records by keeper preference (best first). */
export function rankClusterKeepers(
  records: NormalizedDedupeRecord[],
): NormalizedDedupeRecord[] {
  return [...records].sort((a, b) => keeperScore(b) - keeperScore(a));
}

/**
 * Audit a whole catalog for internal duplicate clusters. Pairs are formed
 * within provider buckets (plus exact-key buckets across providers) and
 * grouped with union-find so A~B and B~C land in one cluster. Only
 * exact/probable/possible tiers form clusters; near candidates are left
 * to the per-candidate lookup (too noisy for catalog-wide grouping).
 * Archived records are excluded by default.
 */
export function findDuplicateClusters(
  recordsRaw: unknown[],
  options: { includeNear?: boolean; excludeArchived?: boolean } = {},
): DuplicateCluster[] {
  const normalized = recordsRaw
    .map((raw) => asNormalizedRecord(raw))
    .filter((record) => !(options.excludeArchived ?? true) || !record.archived);

  const index = buildDedupeIndex(normalized);
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    let root = key;
    while (parent.get(root) && parent.get(root) !== root) root = parent.get(root) as string;
    let current = key;
    while (parent.get(current) && parent.get(current) !== current) {
      const next = parent.get(current) as string;
      parent.set(current, root);
      current = next;
    }
    return root;
  };
  const union = (x: string, y: string) => {
    const rx = find(x);
    const ry = find(y);
    if (rx !== ry) parent.set(ry, rx);
  };
  for (const record of normalized) parent.set(recordKey(record), recordKey(record));

  const edges: DuplicateCluster['edges'] = [];
  const seenPairs = new Set<string>();

  const considerPair = (a: NormalizedDedupeRecord, b: NormalizedDedupeRecord) => {
    if ((a as unknown) === (b as unknown)) return;
    const pairId = [recordKey(a), recordKey(b)].sort().join('::');
    if (seenPairs.has(pairId)) return;
    seenPairs.add(pairId);
    const comparison = compareDedupeRecords(a, b);
    if (!comparison) return;
    if (comparison.tier === 'near_candidate' && !options.includeNear) return;
    edges.push({ a: a.slug, b: b.slug, tier: comparison.tier, reasons: comparison.reasons });
    union(recordKey(a), recordKey(b));
  };

  // Pairs within each provider bucket (main path), then exact-key buckets
  // across providers (slug/id/identity/endpoint collisions).
  for (const bucket of index.byProvider.values()) {
    for (let i = 0; i < bucket.length; i += 1) {
      for (let j = i + 1; j < bucket.length; j += 1) considerPair(bucket[i], bucket[j]);
    }
  }
  const crossMaps = [
    index.bySlugKey,
    index.byIdKey,
    index.byIdentityKey,
    index.byEndpointKey,
  ];
  for (const map of crossMaps) {
    for (const bucket of map.values()) {
      if (bucket.length < 2) continue;
      for (let i = 0; i < bucket.length; i += 1) {
        for (let j = i + 1; j < bucket.length; j += 1) considerPair(bucket[i], bucket[j]);
      }
    }
  }

  const bySlug = new Map<string, NormalizedDedupeRecord>();
  for (const record of normalized) bySlug.set(record.slug, record);

  const groups = new Map<string, NormalizedDedupeRecord[]>();
  for (const record of normalized) {
    const root = find(recordKey(record));
    const group = groups.get(root);
    if (group) group.push(record);
    else groups.set(root, [record]);
  }

  const clusters: DuplicateCluster[] = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const memberSlugs = new Set(members.map((m) => m.slug));
    const clusterEdges = edges.filter(
      (edge) => memberSlugs.has(edge.a) && memberSlugs.has(edge.b),
    );
    if (clusterEdges.length === 0) continue;
    const tier = clusterEdges.reduce<DuplicateTier>(
      (best, edge) => (DUPLICATE_TIER_RANK[edge.tier] < DUPLICATE_TIER_RANK[best] ? edge.tier : best),
      clusterEdges[0].tier,
    );
    const ranked = rankClusterKeepers(members);
    const keeper = ranked[0] ?? null;
    clusters.push({
      id: [...memberSlugs].sort().join('::'),
      tier,
      records: members,
      edges: clusterEdges,
      recommendedKeeperSlug: keeper ? keeper.slug : null,
      rationale: keeper
        ? `Keep "${keeper.slug}" (undated canonical slug, most complete record); archive the rest with successorSlug pointing here.`
        : 'Review manually.',
    });
  }

  clusters.sort((x, y) => {
    const rank = DUPLICATE_TIER_RANK[x.tier] - DUPLICATE_TIER_RANK[y.tier];
    if (rank !== 0) return rank;
    return y.records.length - x.records.length;
  });
  // bySlug retained for potential future edge enrichment; silence unused.
  void bySlug;
  return clusters;
}

