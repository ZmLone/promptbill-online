import type { ModelModality, ModelModalities, ModelPricingUnit } from './modelTypes';

/**
 * Slim catalog entry served from public/data/models-index.json (and the
 * modality/category slices). Browser-safe: no fs, no bundled JSON imports.
 */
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
