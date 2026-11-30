import rawModels from '../data/models.json';
import { canonicalModelKey, mergeAndDeduplicateModels } from './modelNormalization';

export interface CatalogHostingEndpoint {
  host: string;
  providerType: 'Official API' | 'Router' | 'Inference Cloud' | string;
  inputPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  outputPer1M?: number | null;
  batchDiscount?: number | null;
  tokPerSec?: number | null;
  latencyMs?: number | null;
  notes?: string | null;
  currency?: string | null;
  pricingUnit?: string | null;
  sourceUrl?: string | null;
  lastVerified?: string | null;
  evidenceStatus?: string | null;
}

export interface CatalogModel {
  id?: string;
  slug: string;
  name: string;
  provider: string;
  family?: string | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedReadPer1M?: number | null;
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscountPct?: number | null;
  batchDiscount?: number | null;
  longContextMultiplierInput?: number | null;
  longContextMultiplierOutput?: number | null;
  longContextThresholdTokens?: number | null;
  score?: number | null;
  qualityScore?: number | null;
  elo?: number | null;
  tokPerSec?: number | null;
  speedTokensPerSec?: number | null;
  contextWindow?: number | string | null;
  rpmLimit?: number | null;
  license?: string | null;
  lifecycleStatus?: string;
  successorSlug?: string | null;
  bestFor?: string[] | string | null;
  subScores?: Record<string, number | null>;
  evidence?: string;
  archived?: boolean;
  notes?: string | null;
  hostingEndpoints?: CatalogHostingEndpoint[];
  pricingProvenance?: {
    status?: string;
    sourceUrl?: string | null;
    lastVerified?: string | null;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

// Backward-compatible alias for consumers expecting ModelEntry
export type ModelEntry = CatalogModel;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rawCatalogList = (Array.isArray(rawModels) ? rawModels : (rawModels as any)?.models || []) as CatalogModel[];

export const ALL_MODELS: CatalogModel[] = mergeAndDeduplicateModels(rawCatalogList);

export function getAllModels(): CatalogModel[] {
  return ALL_MODELS;
}

export function getActiveModels(): CatalogModel[] {
  return ALL_MODELS.filter((m) => !m.archived);
}

export function getModelBySlug(slug: string): CatalogModel | undefined {
  if (!slug) return undefined;
  const target = slug.trim().toLowerCase();
  const exact = ALL_MODELS.find((m) => m.slug.toLowerCase() === target);
  if (exact) return exact;

  const targetKey = canonicalModelKey(slug);
  return ALL_MODELS.find(
    (m) =>
      canonicalModelKey(m.slug, m.provider) === targetKey ||
      canonicalModelKey(m.name || m.slug, m.provider) === targetKey
  );
}

export function findModelBySlugOrName(identifier: string, provider?: string): CatalogModel | undefined {
  if (!identifier) return undefined;
  const targetKey = identifier.trim().toLowerCase();
  const direct = ALL_MODELS.find(
    (m) =>
      m.slug.toLowerCase() === targetKey ||
      m.name.toLowerCase() === targetKey
  );
  if (direct) return direct;

  const normKey = canonicalModelKey(identifier, provider);
  return ALL_MODELS.find((m) => canonicalModelKey(m.name || m.slug, m.provider) === normKey);
}

export function providerToSlug(providerName: string): string {
  return providerName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface ProviderSummary {
  providerName: string;
  providerSlug: string;
}

export function getAllProviders(): ProviderSummary[] {
  const seen = new Map<string, string>();
  for (const m of ALL_MODELS) {
    if (typeof m.provider === 'string' && m.provider.trim()) {
      const name = m.provider.trim();
      const slug = providerToSlug(name);
      if (slug && !seen.has(slug)) {
        seen.set(slug, name);
      }
    }
  }
  return Array.from(seen.entries()).map(([providerSlug, providerName]) => ({
    providerSlug,
    providerName,
  }));
}

export function getAllProviderSlugs(): string[] {
  return getAllProviders().map((p) => p.providerSlug);
}

export function parseComparisonSlug(
  slug: string
): { slug: string; modelA: CatalogModel; modelB: CatalogModel; leftSlug: string; rightSlug: string } | null {
  if (!slug) return null;
  const cleaned = slug.trim().toLowerCase();
  const parts = cleaned.split('-vs-');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const leftSlug = parts[0].replace(/^-+|-+$/g, '');
  const rightSlug = parts[1].replace(/^-+|-+$/g, '');
  const modelA = getModelBySlug(leftSlug);
  const modelB = getModelBySlug(rightSlug);
  if (!modelA || !modelB) {
    return null;
  }
  return {
    slug: `${modelA.slug}-vs-${modelB.slug}`,
    modelA,
    modelB,
    leftSlug: modelA.slug,
    rightSlug: modelB.slug,
  };
}

export function getAutoComparisonPairs(
  limit = 24
): Array<{ slug: string; modelA: CatalogModel; modelB: CatalogModel; left: CatalogModel; right: CatalogModel }> {
  const ranked = getActiveModels()
    .filter((m) => typeof m.score === 'number' && Number.isFinite(m.score))
    .sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity));

  const pairs: Array<{
    slug: string;
    modelA: CatalogModel;
    modelB: CatalogModel;
    left: CatalogModel;
    right: CatalogModel;
  }> = [];
  const seen = new Set<string>();

  for (let i = 0; i < ranked.length && pairs.length < limit; i++) {
    for (let j = i + 1; j < ranked.length && pairs.length < limit; j++) {
      const a = ranked[i];
      const b = ranked[j];
      const key = [a.slug, b.slug].sort().join('::');
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({
        slug: `${a.slug}-vs-${b.slug}`,
        modelA: a,
        modelB: b,
        left: a,
        right: b,
      });
    }
  }

  return pairs;
}
