import {
  canonicalModelKey,
  canonicalModelSlug,
  formatCanonicalModelName,
  mergeAndDeduplicateModels,
} from '@/lib/modelNormalization';

export interface IngestionCandidate {
  slug?: string;
  name: string;
  provider?: string;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  [key: string]: unknown;
}

export interface DuplicateMatchResult<T = IngestionCandidate> {
  isDuplicate: boolean;
  canonicalKey: string;
  canonicalSlug: string;
  canonicalName: string;
  matchedExisting: T[];
  mergedRecord: T;
}

export function normalizeIngestionCandidate<T extends IngestionCandidate>(
  candidate: T,
  existingCatalog: T[]
): DuplicateMatchResult<T> {
  const provider = typeof candidate.provider === 'string' ? candidate.provider.trim() : undefined;
  const canonicalName = formatCanonicalModelName(candidate.name || candidate.slug || '');
  const canonicalSlug = canonicalModelSlug(
    candidate.slug || candidate.name || '',
    provider
  );
  const key = canonicalModelKey(canonicalName || canonicalSlug, provider);

  const matchedExisting = existingCatalog.filter(
    (item) =>
      canonicalModelKey(
        typeof item.name === 'string' && item.name.trim() ? item.name : String(item.slug || ''),
        typeof item.provider === 'string' ? item.provider : undefined
      ) === key
  );

  const normalizedCandidate: T = {
    ...candidate,
    name: canonicalName,
    slug: canonicalSlug,
  };

  const merged = mergeAndDeduplicateModels<T>([...matchedExisting, normalizedCandidate]);
  const mergedRecord = merged.find(
    (m) =>
      canonicalModelKey(
        typeof m.name === 'string' && m.name.trim() ? m.name : String(m.slug || ''),
        typeof m.provider === 'string' ? m.provider : undefined
      ) === key
  ) || normalizedCandidate;

  return {
    isDuplicate: matchedExisting.length > 0,
    canonicalKey: key,
    canonicalSlug,
    canonicalName,
    matchedExisting,
    mergedRecord,
  };
}
