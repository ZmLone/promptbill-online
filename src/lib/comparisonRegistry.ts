export type ComparisonRegistryStatus = 'published' | 'retired';

export type ComparisonRegistryOrigin = 'seed_existing_catalog' | 'restored_pair' | 'curated';

export interface ComparisonRegistryEntry {
  pairId: string;
  slug: string;
  modelA: string;
  modelB: string;
  status: ComparisonRegistryStatus;
  firstPublishedAt: string;
  registeredAt: string;
  origin: ComparisonRegistryOrigin | string;
  retirementReason?: string;
  redirectTo?: string;
}

export interface ComparisonRegistryFile {
  schemaVersion: number;
  registryCreatedAt: string;
  description?: string;
  pairs: ComparisonRegistryEntry[];
}

export interface ResolvedComparisonPair<T extends { slug: string }> {
  pairId: string;
  slug: string;
  modelA: T;
  modelB: T;
}

export interface ComparisonRegistryValidationResult {
  valid: boolean;
  publishedCount: number;
  retiredCount: number;
  errors: string[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function canonicalPairId(slugA: string, slugB: string): string {
  const a = String(slugA || '').trim().toLowerCase();
  const b = String(slugB || '').trim().toLowerCase();
  return [a, b].sort().join('::');
}

function isValidFirstPublishedDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return value === 'unknown' || ISO_DATE_RE.test(value);
}

export function validateComparisonRegistry(
  registry: ComparisonRegistryFile,
  availableModelSlugs?: ReadonlySet<string>,
): ComparisonRegistryValidationResult {
  const errors: string[] = [];
  let publishedCount = 0;
  let retiredCount = 0;

  if (!registry || typeof registry !== 'object') {
    return { valid: false, publishedCount: 0, retiredCount: 0, errors: ['Registry must be an object'] };
  }
  if (registry.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion: ${String(registry.schemaVersion)} (expected 1)`);
  }
  if (!Array.isArray(registry.pairs)) {
    return { valid: false, publishedCount: 0, retiredCount: 0, errors: [...errors, 'pairs must be an array'] };
  }

  const seenPairIds = new Set<string>();
  const seenSlugs = new Set<string>();

  for (let i = 0; i < registry.pairs.length; i += 1) {
    const entry = registry.pairs[i];
    const label = `pairs[${i}]`;
    if (!entry || typeof entry !== 'object') {
      errors.push(`${label}: entry must be an object`);
      continue;
    }

    const modelA = typeof entry.modelA === 'string' ? entry.modelA.trim().toLowerCase() : '';
    const modelB = typeof entry.modelB === 'string' ? entry.modelB.trim().toLowerCase() : '';
    const slug = typeof entry.slug === 'string' ? entry.slug.trim().toLowerCase() : '';
    const pairId = typeof entry.pairId === 'string' ? entry.pairId.trim().toLowerCase() : '';

    if (!modelA || !modelB) {
      errors.push(`${label}: modelA and modelB must be non-empty strings`);
      continue;
    }
    if (modelA === modelB) {
      errors.push(`${label}: self-comparison not allowed (${modelA})`);
    }

    const expectedPairId = canonicalPairId(modelA, modelB);
    if (pairId !== expectedPairId) {
      errors.push(`${label}: pairId "${pairId}" does not match canonical "${expectedPairId}"`);
    }

    const expectedSlug = `${modelA}-vs-${modelB}`;
    if (slug !== expectedSlug) {
      errors.push(`${label}: slug "${slug}" does not match "${expectedSlug}"`);
    }

    if (seenPairIds.has(expectedPairId)) {
      errors.push(`${label}: duplicate or reversed pairId "${expectedPairId}" (slug "${slug}")`);
    } else {
      seenPairIds.add(expectedPairId);
    }

    if (seenSlugs.has(slug)) {
      errors.push(`${label}: duplicate slug "${slug}"`);
    } else {
      seenSlugs.add(slug);
    }

    if (entry.status === 'published') {
      publishedCount += 1;
    } else if (entry.status === 'retired') {
      retiredCount += 1;
    } else {
      errors.push(`${label}: invalid status "${String(entry.status)}" (expected "published" or "retired")`);
    }

    if (!isValidFirstPublishedDate(entry.firstPublishedAt)) {
      errors.push(
        `${label}: invalid firstPublishedAt "${String(entry.firstPublishedAt)}" (expected "unknown" or YYYY-MM-DD)`,
      );
    }

    if (typeof entry.registeredAt !== 'string' || !ISO_DATE_RE.test(entry.registeredAt)) {
      errors.push(`${label}: invalid registeredAt "${String(entry.registeredAt)}" (expected YYYY-MM-DD)`);
    }

    if (entry.status === 'published' && availableModelSlugs) {
      if (!availableModelSlugs.has(modelA)) {
        errors.push(`${label}: published modelA "${modelA}" not found in catalog`);
      }
      if (!availableModelSlugs.has(modelB)) {
        errors.push(`${label}: published modelB "${modelB}" not found in catalog`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    publishedCount,
    retiredCount,
    errors,
  };
}

/**
 * Resolves all `status === "published"` entries from the persistent registry
 * against the supplied catalog models. Order, canonical slug, and inclusion
 * are locked to the registry and never change when catalog ordering, ranks,
 * scores, pricing, or successorSlug fields change.
 */
export function resolvePublishedComparisons<T extends { slug: string }>(
  registry: ComparisonRegistryFile,
  models: readonly T[],
  options?: { strict?: boolean },
): ResolvedComparisonPair<T>[] {
  const modelBySlug = new Map<string, T>();
  for (const model of models) {
    if (model && typeof model.slug === 'string' && model.slug.trim()) {
      const key = model.slug.trim().toLowerCase();
      if (!modelBySlug.has(key)) modelBySlug.set(key, model);
    }
  }

  if (options?.strict) {
    const validation = validateComparisonRegistry(registry, new Set(modelBySlug.keys()));
    if (!validation.valid) {
      throw new Error(
        `Published comparison registry integrity failure (${validation.errors.length} error(s)):\n- ${validation.errors.join('\n- ')}`,
      );
    }
  }

  const seenPairIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const resolved: ResolvedComparisonPair<T>[] = [];

  for (const entry of registry.pairs) {
    if (!entry || entry.status !== 'published') continue;
    const modelASlug = entry.modelA.trim().toLowerCase();
    const modelBSlug = entry.modelB.trim().toLowerCase();
    if (!modelASlug || !modelBSlug || modelASlug === modelBSlug) continue;

    const pairId = canonicalPairId(modelASlug, modelBSlug);
    const slug = `${modelASlug}-vs-${modelBSlug}`;
    if (seenPairIds.has(pairId) || seenSlugs.has(slug)) continue;

    const modelA = modelBySlug.get(modelASlug);
    const modelB = modelBySlug.get(modelBSlug);
    if (!modelA || !modelB) continue;

    seenPairIds.add(pairId);
    seenSlugs.add(slug);
    resolved.push({ pairId, slug, modelA, modelB });
  }

  return resolved;
}

/**
 * Looks up a published comparison pair by exact canonical slug, or by its
 * reversed slug (returning the locked canonical pair ordering so callers can
 * redirect reversed requests without renaming the published URL).
 */
export function resolvePublishedComparisonBySlug<T extends { slug: string }>(
  registry: ComparisonRegistryFile,
  models: readonly T[],
  rawSlug: string,
): ResolvedComparisonPair<T> | null {
  const clean = String(rawSlug || '').trim().toLowerCase();
  if (!clean) return null;

  const modelBySlug = new Map<string, T>();
  for (const model of models) {
    if (model && typeof model.slug === 'string' && model.slug.trim()) {
      const key = model.slug.trim().toLowerCase();
      if (!modelBySlug.has(key)) modelBySlug.set(key, model);
    }
  }

  for (const entry of registry.pairs) {
    if (!entry || entry.status !== 'published') continue;
    const modelASlug = entry.modelA.trim().toLowerCase();
    const modelBSlug = entry.modelB.trim().toLowerCase();
    const canonicalSlug = `${modelASlug}-vs-${modelBSlug}`;
    const reversedSlug = `${modelBSlug}-vs-${modelASlug}`;
    if (clean === canonicalSlug || clean === reversedSlug) {
      const modelA = modelBySlug.get(modelASlug);
      const modelB = modelBySlug.get(modelBSlug);
      if (!modelA || !modelB) return null;
      return {
        pairId: canonicalPairId(modelASlug, modelBSlug),
        slug: canonicalSlug,
        modelA,
        modelB,
      };
    }
  }

  return null;
}
