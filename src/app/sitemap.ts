import type { MetadataRoute } from 'next';
import { getAllNewsArticles } from '@/lib/news';
import { ALL_MODELS, getAutoComparisonPairs, getProviderMatchups } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';

const SITE_URL = 'https://promptbill.online';

type CatalogModelEntry = {
  slug?: string;
  providerSlug?: string;
  archived?: boolean;
  pricingProvenance?: { lastVerified?: string };
  benchmarkProvenance?: { lastVerified?: string };
};

function resolveModelLastModified(model: CatalogModelEntry): Date | undefined {
  const candidates = [
    model.pricingProvenance?.lastVerified,
    model.benchmarkProvenance?.lastVerified,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .sort();

  if (candidates.length > 0) {
    const parsed = new Date(candidates[candidates.length - 1]);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return undefined;
}

function parseDateSafe(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const freshness = getRegistryFreshnessSummary();
  const catalogLastModified =
    parseDateSafe(freshness.latestVerifiedDate) || new Date();

  const articles = getAllNewsArticles();
  const latestArticleDate =
    parseDateSafe(articles[0]?.updatedAt) ||
    parseDateSafe(articles[0]?.publishedAt) ||
    catalogLastModified;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/models`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.95 },
    { url: `${SITE_URL}/pricing`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.92 },
    { url: `${SITE_URL}/pricing/cheapest-models`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.85 },
    { url: `${SITE_URL}/pricing/price-history`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.84 },
    { url: `${SITE_URL}/pricing/ai-subscriptions`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/image-models`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/video-models`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/leaderboard`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/compare`, lastModified: catalogLastModified, changeFrequency: 'daily', priority: 0.86 },
    { url: `${SITE_URL}/calculator`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/tools/llm-selector`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/tools/token-counter`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/routing-simulator`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/best-llms-for-coding`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/best-open-weight-llms`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/cheapest-llms-for-classification`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/fastest-llms-tokens-per-second`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/deals`, lastModified: catalogLastModified, changeFrequency: 'weekly', priority: 0.72 },
    {
      url: `${SITE_URL}/news`,
      lastModified: latestArticleDate,
      changeFrequency: 'daily',
      priority: 0.86,
    },
    { url: `${SITE_URL}/methodology`, lastModified: catalogLastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/about`, lastModified: catalogLastModified, changeFrequency: 'monthly', priority: 0.55 },
    { url: `${SITE_URL}/contact`, lastModified: catalogLastModified, changeFrequency: 'monthly', priority: 0.45 },
    { url: `${SITE_URL}/privacy-policy`, lastModified: catalogLastModified, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, lastModified: catalogLastModified, changeFrequency: 'yearly', priority: 0.3 },
  ];

  const activeModels = (Array.isArray(ALL_MODELS) ? (ALL_MODELS as CatalogModelEntry[]) : []).filter(
    (model) => !model.archived && typeof model.slug === 'string' && model.slug.trim().length > 0
  );

  const uniqueProviderSlugs = Array.from(
    new Set(
      activeModels
        .map((m) => (typeof m.providerSlug === 'string' ? m.providerSlug.trim() : ''))
        .filter((slug) => slug.length > 0)
    )
  ).sort();

  const providerRoutes: MetadataRoute.Sitemap = uniqueProviderSlugs.map((providerSlug) => ({
    url: `${SITE_URL}/providers/${encodeURIComponent(providerSlug)}`,
    lastModified: catalogLastModified,
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const modelRoutes: MetadataRoute.Sitemap = activeModels.map((model) => ({
    url: `${SITE_URL}/models/${encodeURIComponent(model.slug!.trim())}`,
    lastModified: resolveModelLastModified(model) ?? catalogLastModified,
    changeFrequency: 'daily',
    priority: 0.78,
  }));

  const costRoutes: MetadataRoute.Sitemap = activeModels.map((model) => ({
    url: `${SITE_URL}/cost/${encodeURIComponent(model.slug!.trim())}`,
    lastModified: resolveModelLastModified(model) ?? catalogLastModified,
    changeFrequency: 'weekly',
    priority: 0.75,
  }));

  const bestRoutes: MetadataRoute.Sitemap = [
    'coding-llms',
    'cheapest-rag-models',
    'high-context-models',
    'reasoning-llms',
  ].map((cat) => ({
    url: `${SITE_URL}/best/${cat}`,
    lastModified: catalogLastModified,
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const providerCompareRoutes: MetadataRoute.Sitemap = getProviderMatchups().map((m) => ({
    url: `${SITE_URL}/compare/providers/${encodeURIComponent(m.slug)}`,
    lastModified: catalogLastModified,
    changeFrequency: 'weekly',
    priority: 0.76,
  }));

  const compareRoutes: MetadataRoute.Sitemap = getAutoComparisonPairs(260).map((pair) => {
    const modA = resolveModelLastModified(pair.modelA as unknown as CatalogModelEntry);
    const modB = resolveModelLastModified(pair.modelB as unknown as CatalogModelEntry);
    const latest =
      modA && modB ? (modA > modB ? modA : modB) : modA ?? modB ?? catalogLastModified;
    return {
      url: `${SITE_URL}/compare/${encodeURIComponent(pair.slug)}`,
      lastModified: latest,
      changeFrequency: 'weekly',
      priority: 0.74,
    };
  });

  const newsRoutes: MetadataRoute.Sitemap = articles
    .filter((article) => typeof article.slug === 'string' && article.slug.trim().length > 0)
    .map((article) => ({
      url: `${SITE_URL}/news/${encodeURIComponent(article.slug.trim())}`,
      lastModified:
        parseDateSafe(article.updatedAt) ||
        parseDateSafe(article.publishedAt) ||
        catalogLastModified,
      changeFrequency: 'weekly',
      priority: 0.76,
    }));

  const combined = [
    ...staticRoutes,
    ...providerRoutes,
    ...modelRoutes,
    ...costRoutes,
    ...bestRoutes,
    ...providerCompareRoutes,
    ...compareRoutes,
    ...newsRoutes,
  ];

  const seenUrls = new Set<string>();
  return combined.filter((entry) => {
    if (seenUrls.has(entry.url)) return false;
    seenUrls.add(entry.url);
    return true;
  });
}
