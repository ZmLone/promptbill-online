import type { MetadataRoute } from 'next';
import { getAllNewsArticles } from '@/lib/news';
import { ALL_MODELS, getAutoComparisonPairs, getProviderMatchups } from '@/lib/catalog';

const SITE_URL = 'https://promptbill.online';

type CatalogModelEntry = {
  slug?: string;
  archived?: boolean;
  pricingProvenance?: { lastVerified?: string };
  benchmarkProvenance?: { lastVerified?: string };
};

function resolveModelLastModified(model: CatalogModelEntry, fallback: Date): Date {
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
  return fallback;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const articles = getAllNewsArticles();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/models`, lastModified: now, changeFrequency: 'daily', priority: 0.95 },
    { url: `${SITE_URL}/pricing`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/leaderboard`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/calculator`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/compare`, lastModified: now, changeFrequency: 'daily', priority: 0.85 },
    { url: `${SITE_URL}/tools/llm-selector`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    {
      url: `${SITE_URL}/news`,
      lastModified: articles[0]?.updatedAt || articles[0]?.publishedAt || now,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    { url: `${SITE_URL}/methodology`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const activeModels = (Array.isArray(ALL_MODELS) ? (ALL_MODELS as CatalogModelEntry[]) : []).filter(
    (model) => !model.archived && typeof model.slug === 'string' && model.slug.trim().length > 0
  );

  const modelRoutes: MetadataRoute.Sitemap = activeModels.map((model) => ({
    url: `${SITE_URL}/models/${encodeURIComponent(model.slug!.trim())}`,
    lastModified: resolveModelLastModified(model, now),
    changeFrequency: 'daily',
    priority: 0.75,
  }));

  const costRoutes: MetadataRoute.Sitemap = activeModels.map((model) => ({
    url: `${SITE_URL}/cost/${encodeURIComponent(model.slug!.trim())}`,
    lastModified: resolveModelLastModified(model, now),
    changeFrequency: 'weekly',
    priority: 0.74,
  }));

  const bestRoutes: MetadataRoute.Sitemap = [
    'coding-llms',
    'cheapest-rag-models',
    'high-context-models',
    'reasoning-llms',
  ].map((cat) => ({
    url: `${SITE_URL}/best/${cat}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const providerCompareRoutes: MetadataRoute.Sitemap = getProviderMatchups().map((m) => ({
    url: `${SITE_URL}/compare/providers/${m.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.76,
  }));

  const compareRoutes: MetadataRoute.Sitemap = getAutoComparisonPairs(260).map((pair) => {
    const modA = resolveModelLastModified(pair.modelA as unknown as CatalogModelEntry, now);
    const modB = resolveModelLastModified(pair.modelB as unknown as CatalogModelEntry, now);
    const latest = modA > modB ? modA : modB;
    return {
      url: `${SITE_URL}/compare/${pair.slug}`,
      lastModified: latest,
      changeFrequency: 'weekly',
      priority: 0.72,
    };
  });

  const newsRoutes: MetadataRoute.Sitemap = articles
    .filter((article) => typeof article.slug === 'string' && article.slug.trim().length > 0)
    .map((article) => ({
      url: `${SITE_URL}/news/${encodeURIComponent(article.slug.trim())}`,
      lastModified: article.updatedAt || article.publishedAt || now,
      changeFrequency: 'weekly',
      priority: 0.75,
    }));

  return [
    ...staticRoutes,
    ...modelRoutes,
    ...costRoutes,
    ...bestRoutes,
    ...providerCompareRoutes,
    ...compareRoutes,
    ...newsRoutes,
  ];
}
