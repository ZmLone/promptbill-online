// Shared schema-parity, chunking, and merge helpers for the admin dashboard.
// Used by the admin client (chunked downloads/uploads) and the admin API
// routes (chunk merge + publish normalization) so every exported or
// published record carries the full field set in one consistent shape.
// Pure functions only: no imports, no I/O, no React. Erasable TypeScript
// (no enums / parameter properties) so it can be verified headlessly
// under Node's --experimental-strip-types.

export const ADMIN_CHUNK_SIZE_OPTIONS = [15, 25, 40] as const;
export type AdminChunkSizeOption = (typeof ADMIN_CHUNK_SIZE_OPTIONS)[number];
export type AdminChunkSizeSelection = AdminChunkSizeOption | 'all';

type AnyRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toNumOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return null;
  const n = typeof value === 'number' ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
}

function clampScore(value: unknown): number | null {
  const n = toNumOrNull(value);
  if (n === null) return null;
  return Math.min(100, Math.max(0, n));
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

function slugKeyOf(value: unknown): string {
  return asString(value)
    .toLowerCase()
    .replace(/[._\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function round6(value: number | null): number | null {
  if (value === null) return null;
  return Math.round(value * 1e6) / 1e6;
}

function isOpenWeightLicense(license: string): boolean {
  const text = license.toLowerCase();
  if (!text) return false;
  if (text.includes('proprietary') || text.includes('terms of use') || text.includes('license agreement')) {
    return false;
  }
  return /open weights|open-weight|apache|mit|modified mit|cc-by|cc by|mpl|bsd/.test(text);
}

function resolveLastVerified(
  raw: AnyRecord,
  pricingProvenance: AnyRecord,
  benchmarkProvenance: AnyRecord,
  speedProvenance: AnyRecord,
  endpoints: AnyRecord[]
): string | null {
  const candidates: string[] = [];
  const push = (value: unknown) => {
    const text = asString(value);
    if (text) candidates.push(text);
  };
  push(raw.lastVerified);
  push(pricingProvenance.lastVerified);
  push(benchmarkProvenance.lastVerified);
  push(speedProvenance.lastVerified);
  for (const endpoint of endpoints) push(endpoint.lastVerified);
  if (candidates.length === 0) return null;
  candidates.sort();
  return candidates[candidates.length - 1];
}

export interface AdminCapabilities {
  reasoning: boolean;
  toolCall: boolean;
  structuredOutput: boolean;
  vision: boolean;
  openWeight: boolean;
}

export interface AdminBlogPost {
  title: string;
  summary: string;
  content: string;
  published: boolean;
}

function normalizeBlogPost(value: unknown): AdminBlogPost | null {
  if (!isRecord(value)) return null;
  const title = asString(value.title);
  const summary = asString(value.summary);
  const content = typeof value.content === 'string' ? value.content : '';
  const published = value.published === true;
  if (!title && !summary && !content.trim()) return null;
  return { title, summary, content, published };
}

export interface AdminSiteUpdate {
  id: string;
  title: string;
  message: string;
  badgeLabel: string;
  linkText: string;
  linkUrl: string;
  displayStyle: 'top-bar' | 'sticky-note';
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export function normalizeSiteUpdate(value: unknown): AdminSiteUpdate | null {
  if (!isRecord(value)) return null;
  const now = new Date().toISOString();
  return {
    id: firstString(value.id) || `update-${Date.now()}`,
    title: asString(value.title),
    message: asString(value.message),
    badgeLabel: asString(value.badgeLabel) || 'Update',
    linkText: asString(value.linkText),
    linkUrl: asString(value.linkUrl),
    displayStyle: value.displayStyle === 'sticky-note' ? 'sticky-note' : 'top-bar',
    active: value.active === true,
    createdAt: firstString(value.createdAt) || now,
    updatedAt: firstString(value.updatedAt) || now,
  };
}

function deriveCapabilities(raw: AnyRecord, modalities: string[]): AdminCapabilities {
  const existing = isRecord(raw.capabilities) ? raw.capabilities : {};
  const vision =
    typeof existing.vision === 'boolean'
      ? existing.vision
      : modalities.includes('image') || modalities.includes('video');
  const openWeight =
    typeof existing.openWeight === 'boolean'
      ? existing.openWeight
      : isOpenWeightLicense(asString(raw.license));
  const reasoningScore = clampScore(raw.re);
  const toolScore = clampScore(raw.ag ?? raw.ma);
  return {
    reasoning:
      typeof existing.reasoning === 'boolean'
        ? existing.reasoning
        : typeof raw.reasoning === 'boolean'
          ? raw.reasoning
          : reasoningScore !== null
            ? reasoningScore >= 60
            : false,
    toolCall:
      typeof existing.toolCall === 'boolean'
        ? existing.toolCall
        : typeof raw.toolCall === 'boolean'
          ? raw.toolCall
          : toolScore !== null
            ? toolScore >= 60
            : false,
    structuredOutput:
      typeof existing.structuredOutput === 'boolean'
        ? existing.structuredOutput
        : typeof raw.structuredOutput === 'boolean'
          ? raw.structuredOutput
          : false,
    vision,
    openWeight,
  };
}

function normalizeEndpoint(
  endpoint: AnyRecord,
  fallbackBatchDiscount: number | null
): AnyRecord {
  const input = toNumOrNull(endpoint.inputPer1M ?? endpoint.inputPricePer1M);
  const output = toNumOrNull(endpoint.outputPer1M ?? endpoint.outputPricePer1M);
  const cached = toNumOrNull(endpoint.cachedInputPer1M ?? endpoint.cachedInputPricePer1M);
  const batchDiscount = toNumOrNull(endpoint.batchDiscount) ?? fallbackBatchDiscount;
  const batchInput =
    toNumOrNull(endpoint.batchInputPricePer1M) ??
    (input !== null && batchDiscount !== null ? round6(input * batchDiscount) : null);
  const batchOutput =
    toNumOrNull(endpoint.batchOutputPricePer1M) ??
    (output !== null && batchDiscount !== null ? round6(output * batchDiscount) : null);
  return {
    ...endpoint,
    inputPricePer1M: input,
    outputPricePer1M: output,
    cachedInputPricePer1M: cached,
    batchInputPricePer1M: batchInput,
    batchOutputPricePer1M: batchOutput,
    throughputTokPerSec: toNumOrNull(endpoint.throughputTokPerSec ?? endpoint.tokPerSec),
    lastVerified: asString(endpoint.lastVerified) || null,
  };
}

function endpointSummary(endpoint: AnyRecord): AnyRecord {
  return {
    host: endpoint.host ?? null,
    providerType: endpoint.providerType ?? null,
    inputPricePer1M: endpoint.inputPricePer1M ?? null,
    outputPricePer1M: endpoint.outputPricePer1M ?? null,
    cachedInputPricePer1M: endpoint.cachedInputPricePer1M ?? null,
    batchInputPricePer1M: endpoint.batchInputPricePer1M ?? null,
    batchOutputPricePer1M: endpoint.batchOutputPricePer1M ?? null,
    throughputTokPerSec: endpoint.throughputTokPerSec ?? null,
    lastVerified: endpoint.lastVerified ?? null,
  };
}

// Compact official/router/other view (full endpoint objects stay in
// `hostingEndpoints`); keeps chunk files small without losing any field.
function buildEndpointsView(endpoints: AnyRecord[]): {
  official: AnyRecord | null;
  router: AnyRecord | null;
  other: AnyRecord[];
} {
  let official: AnyRecord | null = null;
  let router: AnyRecord | null = null;
  const other: AnyRecord[] = [];
  for (const endpoint of endpoints) {
    const type = asString(endpoint.providerType).toLowerCase();
    const host = asString(endpoint.host).toLowerCase();
    if (!official && (type.includes('official') || host.includes('official'))) {
      official = endpointSummary(endpoint);
    } else if (!router && (type.includes('router') || host.includes('router') || host.includes('openrouter'))) {
      router = endpointSummary(endpoint);
    } else {
      other.push(endpointSummary(endpoint));
    }
  }
  return { official, router, other };
}

/**
 * Full-parity record: every original field is preserved verbatim, then the
 * canonical admin fields are added or refreshed so live and pending exports
 * (and published files) share one complete schema. Canonical price fields
 * echo the catalog's per-1M values (`inputPer1M` etc.); batch prices are
 * explicit endpoints or derived from the batch discount factor (0.5 = 50% of
 * standard). Sub-scores are clamped to 0-100. `lastVerified` is the latest
 * provenance/endpoint date already recorded (never minted). `blogPost` is
 * preserved when present, otherwise null.
 */
export function toAdminParityRecord(rawInput: unknown): AnyRecord {
  const raw: AnyRecord = isRecord(rawInput) ? rawInput : {};
  const pricingProvenance: AnyRecord = isRecord(raw.pricingProvenance) ? raw.pricingProvenance : {};
  const benchmarkProvenance: AnyRecord = isRecord(raw.benchmarkProvenance)
    ? raw.benchmarkProvenance
    : {};
  const speedProvenance: AnyRecord = isRecord(raw.speedProvenance) ? raw.speedProvenance : {};

  const rawModalities = Array.isArray(raw.modalities)
    ? raw.modalities.map((item) => asString(item).toLowerCase()).filter(Boolean)
    : [];
  const modalities =
    rawModalities.length > 0
      ? rawModalities
      : [asString(raw.modality).toLowerCase() || 'text'];

  const input = toNumOrNull(raw.inputPer1M ?? raw.inputPricePer1M);
  const output = toNumOrNull(raw.outputPer1M ?? raw.outputPricePer1M);
  const cached = toNumOrNull(raw.cachedInputPer1M ?? raw.cachedInputPricePer1M);
  const cacheWrite = toNumOrNull(raw.cacheWritePer1M ?? raw.cacheWritePricePer1M);
  const batchDiscount = toNumOrNull(raw.batchDiscount);
  const throughput = toNumOrNull(
    raw.throughputTokPerSec ?? raw.tokPerSec ?? raw.tokensPerSecond ?? raw.speedTokensPerSecond
  );
  const inputPrice = toNumOrNull(raw.inputPricePer1M) ?? input;
  const outputPrice = toNumOrNull(raw.outputPricePer1M) ?? output;
  const batchInput =
    toNumOrNull(raw.batchInputPricePer1M) ??
    (inputPrice !== null && batchDiscount !== null ? round6(inputPrice * batchDiscount) : null);
  const batchOutput =
    toNumOrNull(raw.batchOutputPricePer1M) ??
    (outputPrice !== null && batchDiscount !== null ? round6(outputPrice * batchDiscount) : null);

  const name = firstString(raw.name, raw.modelName, raw.slug, raw.id, 'Unnamed Model');
  const slug = firstString(raw.slug, raw.id) || slugKeyOf(name);
  const provider = firstString(raw.provider, 'Unknown');
  const status = firstString(raw.status, raw.lifecycleStatus, 'Active');
  const subBenchmarks = isRecord(raw.subBenchmarks)
    ? Object.fromEntries(
        Object.entries(raw.subBenchmarks).map(([key, value]) => [key, toNumOrNull(value)])
      )
    : raw.subBenchmarks ?? null;

  const rawEndpoints = Array.isArray(raw.hostingEndpoints)
    ? raw.hostingEndpoints
    : Array.isArray(raw.endpoints)
      ? raw.endpoints
      : [];
  const hostingEndpoints = rawEndpoints
    .filter((endpoint) => isRecord(endpoint))
    .map((endpoint) => normalizeEndpoint(endpoint, batchDiscount));

  return {
    ...raw,
    name,
    slug,
    provider,
    status,
    lifecycleStatus: status,
    modality: firstString(raw.modality, modalities[0], 'text'),
    modalities,
    contextWindow: raw.contextWindow === '' || raw.contextWindow === undefined ? null : raw.contextWindow,
    maxOutputTokens: toNumOrNull(raw.maxOutputTokens),
    inputPer1M: input,
    outputPer1M: output,
    cachedInputPer1M: cached,
    cacheWritePer1M: cacheWrite,
    inputPricePer1M: inputPrice,
    outputPricePer1M: outputPrice,
    cachedInputPricePer1M: cached,
    batchInputPricePer1M: batchInput,
    batchOutputPricePer1M: batchOutput,
    batchDiscount,
    ag: clampScore(raw.ag),
    co: clampScore(raw.co),
    re: clampScore(raw.re),
    mm: clampScore(raw.mm),
    kn: clampScore(raw.kn),
    ml: clampScore(raw.ml),
    if: clampScore(raw.if),
    ma: clampScore(raw.ma),
    throughputTokPerSec: throughput,
    tokPerSec: throughput,
    capabilities: deriveCapabilities(raw, modalities),
    license: raw.license ?? null,
    releaseDate: asString(raw.releaseDate) || null,
    lastVerified: resolveLastVerified(raw, pricingProvenance, benchmarkProvenance, speedProvenance, hostingEndpoints),
    blogPost: normalizeBlogPost(raw.blogPost),
    hostingEndpoints,
    endpoints: buildEndpointsView(hostingEndpoints),
  };
}

export interface AdminChunkMeta {
  dataset: 'models' | 'pending';
  chunkIndex: number;
  chunkCount: number;
  chunkSize: number;
  totalRecords: number;
  exportedAt: string;
}

export interface AdminChunkFile {
  filename: string;
  meta: AdminChunkMeta;
  payload: AnyRecord;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function chunkCountFor(total: number, size: number): number {
  if (total <= 0) return 1;
  return Math.max(1, Math.ceil(total / Math.max(1, size)));
}

export function chunkFilename(
  dataset: 'models' | 'pending',
  chunkIndex: number,
  chunkCount: number
): string {
  const prefix = dataset === 'models' ? 'models' : 'pending';
  return `${prefix}-chunk-${pad2(chunkIndex)}-of-${pad2(chunkCount)}.json`;
}

export function sliceChunk<T>(records: T[], chunkIndex: number, size: number): T[] {
  const start = (chunkIndex - 1) * size;
  return records.slice(start, start + size);
}


/** One numbered chunk wrapper file for the live catalog (dataset: models). */
export function buildModelsChunkFile(
  records: AnyRecord[],
  chunkIndex: number,
  size: number
): AdminChunkFile {
  const chunkCount = chunkCountFor(records.length, size);
  const exportedAt = new Date().toISOString();
  return {
    filename: chunkFilename('models', chunkIndex, chunkCount),
    meta: {
      dataset: 'models',
      chunkIndex,
      chunkCount,
      chunkSize: size,
      totalRecords: records.length,
      exportedAt,
    },
    payload: {
      dataset: 'models',
      kind: 'models-chunk',
      chunkIndex,
      chunkCount,
      chunkSize: size,
      totalRecords: records.length,
      exportedAt,
      models: sliceChunk(records, chunkIndex, size),
    },
  };
}

/** One numbered chunk wrapper file for the pending queue (dataset: pending). */
export function buildPendingChunkFile(
  items: AnyRecord[],
  chunkIndex: number,
  size: number
): AdminChunkFile {
  const chunkCount = chunkCountFor(items.length, size);
  const exportedAt = new Date().toISOString();
  return {
    filename: chunkFilename('pending', chunkIndex, chunkCount),
    meta: {
      dataset: 'pending',
      chunkIndex,
      chunkCount,
      chunkSize: size,
      totalRecords: items.length,
      exportedAt,
    },
    payload: {
      dataset: 'pending',
      kind: 'pending-chunk',
      chunkIndex,
      chunkCount,
      chunkSize: size,
      totalRecords: items.length,
      exportedAt,
      items: sliceChunk(items, chunkIndex, size),
    },
  };
}

export type ParsedAdminChunk =
  | { dataset: 'models'; records: AnyRecord[] }
  | { dataset: 'pending'; records: AnyRecord[] };

/**
 * Accepts plain arrays, legacy queue wrappers (`{ items }`), `{ models }`,
 * and numbered chunk wrappers. Returns the record list plus which dataset
 * the file belongs to. Records are returned un-normalized; callers
 * parity-normalize each one in isolation.
 */
export function parseAdminChunkPayload(parsed: unknown): ParsedAdminChunk | null {
  if (Array.isArray(parsed)) {
    return { dataset: 'models', records: parsed.filter((item) => isRecord(item)) as AnyRecord[] };
  }
  if (!isRecord(parsed)) return null;
  if (Array.isArray(parsed.models)) {
    return { dataset: 'models', records: parsed.models.filter((item) => isRecord(item)) as AnyRecord[] };
  }
  if (Array.isArray(parsed.items)) {
    const items = parsed.items.filter((item) => isRecord(item)) as AnyRecord[];
    const isQueue = items.some((item) => 'queueId' in item || 'draftModel' in item);
    return { dataset: isQueue ? 'pending' : 'models', records: items };
  }
  return null;
}


export interface SlugMergeResult {
  merged: AnyRecord[];
  updated: number;
  added: number;
  skipped: number;
}

function modelSlugKey(record: AnyRecord): string {
  return slugKeyOf(firstString(record.slug, record.id, record.modelSlug, record.modelId));
}

/**
 * Merge normalized records into the live catalog by slug. Existing slugs
 * are replaced in place (position kept); new slugs are appended. Only the
 * single chunk being merged is normalized by the caller, so no duplicate
 * full-catalog copies are held.
 */
export function mergeModelsBySlug(
  current: AnyRecord[],
  incoming: AnyRecord[]
): SlugMergeResult {
  const merged = [...current];
  const indexBySlug = new Map<string, number>();
  merged.forEach((record, index) => {
    const key = modelSlugKey(record);
    if (key && !indexBySlug.has(key)) indexBySlug.set(key, index);
  });
  let updated = 0;
  let added = 0;
  let skipped = 0;
  for (const record of incoming) {
    const key = modelSlugKey(record);
    if (!key) {
      skipped += 1;
      continue;
    }
    const existingIndex = indexBySlug.get(key);
    if (existingIndex !== undefined) {
      merged[existingIndex] = record;
      updated += 1;
    } else {
      indexBySlug.set(key, merged.length);
      merged.push(record);
      added += 1;
    }
  }
  return { merged, updated, added, skipped };
}

export interface PendingMergeResult {
  merged: AnyRecord[];
  updated: number;
  added: number;
  skipped: number;
}

function pendingQueueKey(record: AnyRecord): string {
  const queueId = asString(record.queueId);
  if (queueId) return queueId;
  const slug = modelSlugKey(record);
  return slug ? `slug:${slug}` : '';
}

/**
 * Merge pending queue items by queueId (falling back to model slug), so
 * re-uploading the same chunk updates in place instead of duplicating.
 */
export function mergePendingByQueueId(
  current: AnyRecord[],
  incoming: AnyRecord[]
): PendingMergeResult {
  const merged = [...current];
  const indexByKey = new Map<string, number>();
  merged.forEach((record, index) => {
    const key = pendingQueueKey(record);
    if (key && !indexByKey.has(key)) indexByKey.set(key, index);
  });
  let updated = 0;
  let added = 0;
  let skipped = 0;
  for (const record of incoming) {
    const key = pendingQueueKey(record);
    if (!key) {
      skipped += 1;
      continue;
    }
    const existingIndex = indexByKey.get(key);
    if (existingIndex !== undefined) {
      merged[existingIndex] = record;
      updated += 1;
    } else {
      indexByKey.set(key, merged.length);
      merged.push(record);
      added += 1;
    }
  }
  return { merged, updated, added, skipped };
}

