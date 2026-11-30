// Canonical slug and display-name normalization utilities for PromptBill catalog & ingestion

export function normalizeModelSpacing(value: string): string {
  return value
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalModelSlug(nameOrSlug: string, provider?: string): string {
  const spaced = normalizeModelSpacing(nameOrSlug).toLowerCase();
  const baseSlug = spaced
    .replace(/[^a-z0-9.\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/\.+$/g, '')
    .replace(/^-+|-+$/g, '');

  if (!provider) {
    return baseSlug;
  }

  const providerSlug = normalizeModelSpacing(provider)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!providerSlug || baseSlug.startsWith(`${providerSlug}-`)) {
    return baseSlug;
  }

  return `${providerSlug}-${baseSlug}`;
}

export function canonicalModelKey(nameOrSlug: string, provider?: string): string {
  const slug = canonicalModelSlug(nameOrSlug, provider);
  if (!provider) {
    return slug.replace(/[^a-z0-9]/g, '');
  }
  const providerSlug = normalizeModelSpacing(provider)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '');
  const stripped = providerSlug && slug.startsWith(`${providerSlug}-`)
    ? slug.slice(providerSlug.length + 1)
    : slug;
  return `${providerSlug}::${stripped.replace(/[^a-z0-9]/g, '')}`;
}

export function formatCanonicalModelName(rawName: string): string {
  return normalizeModelSpacing(rawName)
    .split(' ')
    .filter(Boolean)
    .map((token) => {
      if (/^v?\d+(\.\d+)*$/i.test(token)) {
        return token.toLowerCase().startsWith('v') ? token.toUpperCase() : token;
      }
      if (/^(gpt|glm|llm|api|ai|moe|fp8|bf16|int4|int8|qwen|deepseek|kimi)$/i.test(token)) {
        const upperMap: Record<string, string> = {
          gpt: 'GPT',
          glm: 'GLM',
          llm: 'LLM',
          api: 'API',
          ai: 'AI',
          moe: 'MoE',
          fp8: 'FP8',
          bf16: 'BF16',
          int4: 'INT4',
          int8: 'INT8',
        };
        if (upperMap[token.toLowerCase()]) {
          return upperMap[token.toLowerCase()];
        }
      }
      return token.charAt(0).toUpperCase() + token.slice(1);
    })
    .join(' ');
}

function isPresentNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function completenessScore(entry: Record<string, unknown>): number {
  let points = 0;
  if (isPresentNumber(entry.score)) points += 20;
  if (isPresentNumber(entry.inputPer1M)) points += 5;
  if (isPresentNumber(entry.outputPer1M)) points += 5;
  if (isPresentNumber(entry.cachedReadPer1M)) points += 3;
  if (isPresentNumber(entry.cacheWritePer1M)) points += 3;
  if (isPresentNumber(entry.batchDiscountPct)) points += 2;
  if (isPresentNumber(entry.tokPerSec)) points += 4;
  if (isPresentNumber(entry.contextWindow)) points += 4;
  if (isPresentNumber(entry.rpmLimit)) points += 2;
  if (typeof entry.notes === 'string' && entry.notes.trim().length > 0) points += 2;
  if (Array.isArray(entry.bestFor) && entry.bestFor.length > 0) points += 2;
  if (entry.subScores && typeof entry.subScores === 'object') {
    const subValues = Object.values(entry.subScores as Record<string, unknown>).filter(isPresentNumber);
    points += subValues.length * 2;
  }
  if (String(entry.evidence || entry.provenanceStatus || '').toLowerCase() === 'verified') {
    points += 10;
  }
  return points;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mergeAndDeduplicateModels<T extends Record<string, any>>(models: T[]): T[] {
  const mergedByKey = new Map<string, T>();
  const order: string[] = [];

  for (const raw of models) {
    const provider = typeof raw.provider === 'string' ? raw.provider.trim() : '';
    const displayName =
      typeof raw.name === 'string' && raw.name.trim()
        ? formatCanonicalModelName(raw.name)
        : formatCanonicalModelName(String(raw.slug || ''));

    const normalizedSlug = canonicalModelSlug(
      typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug : displayName,
      provider || undefined
    );
    const key = canonicalModelKey(displayName || normalizedSlug, provider || undefined);

    const existing = mergedByKey.get(key);
    if (!existing) {
      mergedByKey.set(key, {
        ...raw,
        name: displayName || raw.name,
        slug: normalizedSlug || raw.slug,
      });
      order.push(key);
      continue;
    }

    const existingCompleteness = completenessScore(existing);
    const incomingCompleteness = completenessScore(raw);
    const primary = incomingCompleteness > existingCompleteness ? raw : existing;
    const secondary = incomingCompleteness > existingCompleteness ? existing : raw;

    const mergedSubScores = {
      ...(secondary.subScores && typeof secondary.subScores === 'object' ? secondary.subScores : {}),
      ...(primary.subScores && typeof primary.subScores === 'object' ? primary.subScores : {}),
    };

    const mergedBestFor = Array.from(
      new Set([
        ...(Array.isArray(primary.bestFor) ? primary.bestFor : []),
        ...(Array.isArray(secondary.bestFor) ? secondary.bestFor : []),
      ])
    );

    const combined: T = {
      ...secondary,
      ...primary,
      name:
        typeof primary.name === 'string' && primary.name.trim()
          ? formatCanonicalModelName(primary.name)
          : formatCanonicalModelName(String(secondary.name || displayName)),
      slug:
        canonicalModelSlug(
          typeof primary.slug === 'string' && primary.slug.trim()
            ? primary.slug
            : typeof secondary.slug === 'string' && secondary.slug.trim()
            ? secondary.slug
            : displayName,
          provider || undefined
        ) || normalizedSlug,
      score: isPresentNumber(primary.score)
        ? primary.score
        : isPresentNumber(secondary.score)
        ? secondary.score
        : primary.score ?? secondary.score ?? null,
      inputPer1M: isPresentNumber(primary.inputPer1M)
        ? primary.inputPer1M
        : isPresentNumber(secondary.inputPer1M)
        ? secondary.inputPer1M
        : primary.inputPer1M ?? secondary.inputPer1M ?? null,
      outputPer1M: isPresentNumber(primary.outputPer1M)
        ? primary.outputPer1M
        : isPresentNumber(secondary.outputPer1M)
        ? secondary.outputPer1M
        : primary.outputPer1M ?? secondary.outputPer1M ?? null,
      tokPerSec: isPresentNumber(primary.tokPerSec)
        ? primary.tokPerSec
        : isPresentNumber(secondary.tokPerSec)
        ? secondary.tokPerSec
        : primary.tokPerSec ?? secondary.tokPerSec ?? null,
      contextWindow: isPresentNumber(primary.contextWindow)
        ? primary.contextWindow
        : isPresentNumber(secondary.contextWindow)
        ? secondary.contextWindow
        : primary.contextWindow ?? secondary.contextWindow ?? null,
      subScores: Object.keys(mergedSubScores).length > 0 ? mergedSubScores : undefined,
      bestFor: mergedBestFor.length > 0 ? mergedBestFor : primary.bestFor ?? secondary.bestFor,
    };

    mergedByKey.set(key, combined);
  }

  return order.map((k) => mergedByKey.get(k)!).filter(Boolean);
}
