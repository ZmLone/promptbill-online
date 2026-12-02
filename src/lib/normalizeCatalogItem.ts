import { normalizeProvider, parseAndFormatTags, humanizeInlineTagsInText } from "@/lib/taxonomy";

export function normalizeCatalogModel<T extends { provider?: string | null; providerSlug?: string | null; tags?: unknown; bestFor?: string | null; notes?: string | null }>(
  model: T
): T & {
  provider: string;
  providerSlug: string;
  tags: string[];
  bestFor: string | null;
  notes: string | null;
} {
  const canon = normalizeProvider(model.provider);
  const rawTags = Array.isArray(model.tags) || typeof model.tags === "string"
    ? (model.tags as string[] | string)
    : null;

  return {
    ...model,
    provider: canon.name,
    providerSlug: canon.slug,
    tags: parseAndFormatTags(rawTags),
    bestFor: model.bestFor ? humanizeInlineTagsInText(model.bestFor) : null,
    notes: model.notes ? humanizeInlineTagsInText(model.notes) : null,
  };
}
