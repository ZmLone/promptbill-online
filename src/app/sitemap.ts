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
    parseDateSafe(freshness.latestVerifiedDate) ||
    parseDateSafe('2026-12-10') ||
    undefined;

  const articles = getAllNewsArticles();
  const latestArticleDate =
    parseDateSafe(articles[0]?.updatedAt) ||
    parseDateSafe(articles[0]?.publishedAt) ||
    catalogLastModified;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.95 },
    { url: `${SITE_URL}/pricing`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.92 },
    { url: `${SITE_URL}/pricing/cheapest-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.85 },
    { url: `${SITE_URL}/pricing/price-history`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.84 },
    { url: `${SITE_URL}/pricing/ai-subscriptions`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/image-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/video-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/leaderboard`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/compare`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.86 },
    { url: `${SITE_URL}/calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/tools/llm-selector`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/tools/token-counter`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/routing-simulator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/best-llms-for-coding`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/best-open-weight-llms`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/cheapest-llms-for-classification`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/fastest-llms-tokens-per-second`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/deals`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.72 },
    {
      url: `${SITE_URL}/news`,
      ...(latestArticleDate ? { lastModified: latestArticleDate } : {}),
      changeFrequency: 'daily',
      priority: 0.86,
    },
    { url: `${SITE_URL}/methodology`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/about`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.55 },
    { url: `${SITE_URL}/contact`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.45 },
    { url: `${SITE_URL}/privacy-policy`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'yearly', priority: 0.3 },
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
    ...(catalogLastModified ? { lastModified: catalogLastModified } : {}),
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const modelRoutes: MetadataRoute.Sitemap = activeModels.map((model) => {
    const modDate = resolveModelLastModified(model) ?? catalogLastModified;
    return {
      url: `${SITE_URL}/models/${encodeURIComponent(model.slug!.trim())}`,
      ...(modDate ? { lastModified: modDate } : {}),
      changeFrequency: 'daily',
      priority: 0.78,
    };
  });

  const costRoutes: MetadataRoute.Sitemap = activeModels.map((model) => {
    const modDate = resolveModelLastModified(model) ?? catalogLastModified;
    return {
      url: `${SITE_URL}/cost/${encodeURIComponent(model.slug!.trim())}`,
      ...(modDate ? { lastModified: modDate } : {}),
      changeFrequency: 'weekly',
      priority: 0.75,
    };
  });

  const bestRoutes: MetadataRoute.Sitemap = [
    'coding-llms',
    'cheapest-rag-models',
    'high-context-models',
    'reasoning-llms',
  ].map((cat) => ({
    url: `${SITE_URL}/best/${cat}`,
    ...(catalogLastModified ? { lastModified: catalogLastModified } : {}),
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const providerCompareRoutes: MetadataRoute.Sitemap = getProviderMatchups().map((m) => ({
    url: `${SITE_URL}/compare/providers/${encodeURIComponent(m.slug)}`,
    ...(catalogLastModified ? { lastModified: catalogLastModified } : {}),
    changeFrequency: 'weekly',
    priority: 0.76,
  }));

  const compareRoutes: MetadataRoute.Sitemap = getAutoComparisonPairs(120).map((pair) => {
    const modA = resolveModelLastModified(pair.modelA as unknown as CatalogModelEntry);
    const modB = resolveModelLastModified(pair.modelB as unknown as CatalogModelEntry);
    const latest =
      modA && modB ? (modA > modB ? modA : modB) : modA ?? modB ?? catalogLastModified;
    return {
      url: `${SITE_URL}/compare/${encodeURIComponent(pair.slug)}`,
      ...(latest ? { lastModified: latest } : {}),
      changeFrequency: 'weekly',
      priority: 0.74,
    };
  });

  const newsRoutes: MetadataRoute.Sitemap = articles
    .filter((article) => typeof article.slug === 'string' && article.slug.trim().length > 0)
    .map((article) => {
      const modDate =
        parseDateSafe(article.updatedAt) ||
        parseDateSafe(article.publishedAt) ||
        catalogLastModified;
      return {
        url: `${SITE_URL}/news/${encodeURIComponent(article.slug.trim())}`,
        ...(modDate ? { lastModified: modDate } : {}),
        changeFrequency: 'weekly',
        priority: 0.76,
      };
    });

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
