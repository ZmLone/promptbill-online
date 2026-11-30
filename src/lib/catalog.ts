import rawModels from '../data/models.json';
import { mergeAndDeduplicateModels } from './modelNormalization';

export interface CatalogModel {
  slug: string;
  name: string;
  provider: string;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  cachedReadPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscountPct?: number | null;
  score?: number | null;
  tokPerSec?: number | null;
  contextWindow?: number | null;
  rpmLimit?: number | null;
  license?: string;
  lifecycleStatus?: string;
  successorSlug?: string | null;
  bestFor?: string[];
  subScores?: Record<string, number | null>;
  evidence?: string;
  archived?: boolean;
  notes?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rawCatalogList = (Array.isArray(rawModels) ? rawModels : (rawModels as any)?.models || []) as CatalogModel[];

export const ALL_MODELS: CatalogModel[] = mergeAndDeduplicateModels(rawCatalogList);

export function findModelBySlugOrName(identifier: string, provider?: string): CatalogModel | undefined {
  if (!identifier) return undefined;
  const targetKey = identifier.trim().toLowerCase();
  const direct = ALL_MODELS.find(
    (m) =>
      m.slug.toLowerCase() === targetKey ||
      m.name.toLowerCase() === targetKey
  );
  if (direct) return direct;

  const { canonicalModelKey } = require('./modelNormalization');
  const normKey = canonicalModelKey(identifier, provider);
  return ALL_MODELS.find((m) => canonicalModelKey(m.name || m.slug, m.provider) === normKey);
}
