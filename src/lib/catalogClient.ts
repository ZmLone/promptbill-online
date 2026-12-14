import type { ModelModality, ModelModalities, ModelPricingUnit } from './modelTypes';

/**
 * Slim catalog entry served from public/data/models-index.json (and the
 * modality/category slices). Browser-safe: no fs, no bundled JSON imports.
 */
/**
 * Compact canonical-alias entry attached to a keeper (actively-tracked)
 * model. Aliases are the non-active records whose `successorSlug` chain
 * resolves to that keeper — older/deprecated/retired/superseded listings and
 * gateway endpoint variants of the same model. Built by
 * scripts/build-split-data.mjs (models-index.json) and mirrored server-side
 * in src/lib/catalog.ts (ALL_MODELS).
 */
export interface ModelAlias {
  slug: string;
  name: string | null;
  provider: string | null;
  inputPrice: number | null;
  outputPrice: number | null;
  openrouterId: string | null;
}

export interface CatalogIndexEntry {
  id: string;
  slug: string;
  name: string | null;
  provider: string | null;
  providerSlug: string | null;
  modality: ModelModality | string;
  modalities: ModelModalities | string[];
  pricingUnit: ModelPricingUnit | string;
  category: string;
  tier: string | null;
  license: string | null;
  evidence: 'Verified' | 'Estimated' | 'Unavailable' | string | null;
  lifecycleStatus: string | null;
  successorSlug: string | null;
  rank: number | null;
  elo: number | null;
  score: number | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  cacheWritePer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  contextWindow: string | null;
  longContextMultiplierInput: number | null;
  longContextMultiplierOutput: number | null;
  longContextThresholdTokens: number | null;
  ag: number | null;
  co: number | null;
  re: number | null;
  mm: number | null;
  kn: number | null;
  ml: number | null;
  if: number | null;
  ma: number | null;
  bestFor: string | null;
  notes: string | null;
  family: string | null;
  isNonGenerative: boolean;
  // Legacy aliases emitted by scripts/build-split-data.mjs.
  inputPrice: number | null;
  outputPrice: number | null;
  speed: number | null;
  context: string | null;
  openWeight: boolean;
  featured: boolean;
  /** Canonical aliases (see ModelAlias). Absent on older index builds. */
  aliases?: ModelAlias[];
}

/**
 * Single source of truth for catalog visibility and lifecycle status.
 *
 * Every record in `src/data/models.json` is publicly visible: Active,
 * Preview, Deprecated, Retired, Superseded and Legacy models all render
 * their full detail page, appear in the directory, provider pages and
 * search, and are listed in the sitemap. Non-active models carry a clear
 * status badge and link to their successor when one is recorded.
 *
 * `isActivelyTrackedModel` is narrower: it identifies the currently-active
 * subset used for rankings and recommendation pools (leaderboard, tools).
 * These helpers mirror scripts/build-split-data.mjs (which produces
 * models-index.json) and src/lib/catalog.ts (getIncludedCatalogModels).
 * Browser-safe: pure functions over plain records, no fs, no bundled JSON.
 */
export const EXCLUDED_LIFECYCLE_STATUSES = new Set([
  'archived',
  'deprecated',
  'retired',
  'superseded',
]);

export interface CatalogLifecycleRecord {
  archived?: boolean | null;
  active?: boolean | null;
  deprecated?: boolean | null;
  lifecycleStatus?: string | null;
  lifecycle?: string | null;
  status?: string | null;
  modelStatus?: string | null;
  availability?: string | null;
  tier?: string | null;
  successorSlug?: string | null;
}

export function catalogLifecycleStatus(
  model: CatalogLifecycleRecord | null | undefined,
): string | null {
  if (!model) return null;
  const candidates = [
    model.lifecycleStatus,
    model.lifecycle,
    model.status,
    model.modelStatus,
    model.availability,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return typeof model.tier === 'string' && model.tier.trim().toLowerCase() === 'legacy'
    ? 'Legacy'
    : null;
}

/**
 * True when a record is in the currently-active subset used for rankings
 * and recommendation pools: not Archived / Deprecated / Retired /
 * Superseded (Preview and Legacy stay included). Inactive records are
 * still fully visible on their own pages — see isVisibleCatalogModel.
 */
export function isActivelyTrackedModel(model: CatalogLifecycleRecord): boolean {
  if (model.archived === true) return false;
  if (model.active === false) return false;
  if (model.deprecated === true) return false;
  const status = catalogLifecycleStatus(model);
  return !(status && EXCLUDED_LIFECYCLE_STATUSES.has(status.trim().toLowerCase()));
}

/** The currently-active subset used for rankings and recommendation pools. */
export function getActivelyTrackedModels<T extends CatalogLifecycleRecord>(models: readonly T[]): T[] {
  return models.filter(isActivelyTrackedModel);
}

/**
 * Every catalog record is publicly visible, whatever its lifecycle status.
 * Active, Preview, Deprecated, Retired, Superseded and Legacy models all
 * render full pages, appear in directories/search, and are in the sitemap.
 */
export function isVisibleCatalogModel(_model: CatalogLifecycleRecord): boolean {
  void _model;
  return true;
}

export type ModelLifecycleKey =
  | 'active'
  | 'preview'
  | 'deprecated'
  | 'retired'
  | 'superseded'
  | 'legacy'
  | 'archived';

const LIFECYCLE_KEY_MAP: Record<string, ModelLifecycleKey> = {
  active: 'active',
  current: 'active',
  preview: 'preview',
  beta: 'preview',
  experimental: 'preview',
  deprecated: 'deprecated',
  deprecating: 'deprecated',
  retired: 'retired',
  superseded: 'superseded',
  legacy: 'legacy',
  archived: 'archived',
};

export function normalizeLifecycleKey(
  raw: string | null | undefined,
): ModelLifecycleKey | null {
  if (typeof raw !== 'string') return null;
  return LIFECYCLE_KEY_MAP[raw.trim().toLowerCase()] ?? null;
}

/** Normalized lifecycle key for a record, with flag fallbacks. */
export function getModelLifecycleKey(
  model: CatalogLifecycleRecord | null | undefined,
): ModelLifecycleKey | null {
  if (!model || typeof model !== 'object') return null;
  const key = normalizeLifecycleKey(catalogLifecycleStatus(model));
  if (key) return key;
  if (model.archived === true) return 'archived';
  if (model.deprecated === true) return 'deprecated';
  return null;
}

export interface ModelStatusBadgeInfo {
  key: Exclude<ModelLifecycleKey, 'active'>;
  label: string;
  className: string;
}

const MODEL_STATUS_BADGES: Record<
  Exclude<ModelLifecycleKey, 'active'>,
  Omit<ModelStatusBadgeInfo, 'key'>
> = {
  preview: {
    label: 'Preview',
    className: 'bg-sky-100 text-sky-900 ring-sky-300',
  },
  deprecated: {
    label: 'Deprecated',
    className: 'bg-amber-100 text-amber-900 ring-amber-300',
  },
  retired: {
    label: 'Retired',
    className: 'bg-rose-100 text-rose-900 ring-rose-300',
  },
  superseded: {
    label: 'Superseded',
    className: 'bg-violet-100 text-violet-900 ring-violet-300',
  },
  legacy: {
    label: 'Legacy',
    className: 'bg-stone-200 text-stone-800 ring-stone-300',
  },
  archived: {
    label: 'Archived',
    className: 'bg-stone-200 text-stone-700 ring-stone-300',
  },
};

/**
 * Status badge for a record or raw status string. Returns null for active
 * models (no badge needed) and for records with no recorded status.
 */
export function getModelStatusBadge(
  input: CatalogLifecycleRecord | string | null | undefined,
): ModelStatusBadgeInfo | null {
  const key =
    typeof input === 'string' || input == null
      ? normalizeLifecycleKey(input ?? null)
      : getModelLifecycleKey(input);
  if (!key || key === 'active') return null;
  const badge = MODEL_STATUS_BADGES[key];
  return badge ? { key, ...badge } : null;
}

/**
 * Return the alias that a query matched when the match came *only* from the
 * model's canonical aliases (not its own name/slug/id). Returns null when
 * the query hits the primary identity, matches nothing, or is empty — so
 * callers only badge a keeper card when the user actually searched by an
 * alias name/slug/openrouterId.
 */
export function findMatchedAlias(
  entry: { name?: string | null; slug: string; id?: string | null; aliases?: ModelAlias[] | null },
  query: string,
): ModelAlias | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const primaryHit =
    (entry.name ?? '').toLowerCase().includes(q) ||
    entry.slug.toLowerCase().includes(q) ||
    (entry.id ?? '').toLowerCase().includes(q);
  if (primaryHit) return null;
  for (const alias of entry.aliases ?? []) {
    if (
      (alias.name ?? '').toLowerCase().includes(q) ||
      alias.slug.toLowerCase().includes(q) ||
      (alias.openrouterId ?? '').toLowerCase().includes(q)
    ) {
      return alias;
    }
  }
  return null;
}

function slugifySegment(value: string): string {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function fetchJson<T>(url: string): Promise<T> {
  return fetch(url, { credentials: 'same-origin' }).then((res) => {
    if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
    return res.json() as Promise<T>;
  });
}

let catalogIndexCache: Promise<CatalogIndexEntry[]> | null = null;

/** Slim catalog index from /data/models-index.json (cached after first load). */
export function loadCatalogIndex(): Promise<CatalogIndexEntry[]> {
  if (!catalogIndexCache) {
    catalogIndexCache = fetchJson<CatalogIndexEntry[]>('/data/models-index.json').catch((err) => {
      catalogIndexCache = null;
      throw err;
    });
  }
  return catalogIndexCache;
}

/** Full source record for one model from /data/models/[slug].json (on demand). */
export function loadModelDetail<T = Record<string, unknown>>(slug: string): Promise<T> {
  const fileSlug = slugifySegment(String(slug).replace(/[/\\]+/g, '-'));
  return fetchJson<T>(`/data/models/${encodeURIComponent(fileSlug)}.json`);
}

/** Slim entries for one modality from /data/modality/[modality].json. */
export function loadModalitySlice(modality: string): Promise<CatalogIndexEntry[]> {
  const segment = slugifySegment(modality) || 'text';
  return fetchJson<CatalogIndexEntry[]>(`/data/modality/${encodeURIComponent(segment)}.json`);
}

/** Slim entries for one category from /data/category/[category].json. */
export function loadCategorySlice(category: string): Promise<CatalogIndexEntry[]> {
  const segment = slugifySegment(category) || 'general';
  return fetchJson<CatalogIndexEntry[]>(`/data/category/${encodeURIComponent(segment)}.json`);
}
