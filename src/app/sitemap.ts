import type { MetadataRoute } from 'next';
import {
  ALL_MODELS,
  getPublishedComparisonPairs,
  getProviderMatchups,
  getModelLifecycleKey,
} from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { TIER_HUBS, slugifyProvider } from '@/lib/hubs';

const SITE_URL = 'https://promptbill.online';

type CatalogModelEntry = {
  slug?: string;
  providerSlug?: string;
  provider?: string;
  archived?: boolean;
  lifecycleStatus?: string | null;
  status?: string | null;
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
    undefined;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 1.0 },
    { url: `${SITE_URL}/models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.95 },
    { url: `${SITE_URL}/pricing`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.92 },
    { url: `${SITE_URL}/pricing/cheapest-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.85 },
    { url: `${SITE_URL}/pricing/price-history`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.84 },
    { url: `${SITE_URL}/pricing/ai-subscriptions`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/image-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/pricing/video-models`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/playground`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.88 },
    { url: `${SITE_URL}/leaderboard`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/compare`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.86 },
    { url: `${SITE_URL}/alternatives`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.84 },
    { url: `${SITE_URL}/tools`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/tools/llm-selector`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/tools/token-counter`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/cache-batch-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/budget-margin-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/agent-rag-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/rate-limit-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/self-hosting-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/embeddings-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/image-cost-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/video-cost-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/audio-voice-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/fine-tuning-calculator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/tools/routing-simulator`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/best-llms-for-coding`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/best-open-weight-llms`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.82 },
    { url: `${SITE_URL}/cheapest-llms-for-classification`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/fastest-llms-tokens-per-second`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/advertise`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/updates`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'daily', priority: 0.72 },
    { url: `${SITE_URL}/methodology`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/about`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.55 },
    { url: `${SITE_URL}/contact`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'monthly', priority: 0.45 },
    { url: `${SITE_URL}/privacy-policy`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, ...(catalogLastModified ? { lastModified: catalogLastModified } : {}), changeFrequency: 'yearly', priority: 0.3 },
  ];

  // Every model across all lifecycle statuses (active, preview,
  // deprecated, retired, superseded, legacy) is listed — each renders a
  // full indexable page; none redirect to a successor.
  const activeModels = ALL_MODELS.filter(
    (model) => typeof model.slug === 'string' && model.slug.trim().length > 0
  ) as unknown as CatalogModelEntry[];

  const uniqueProviderSlugs = Array.from(
    new Set(
      activeModels
        .map((m) =>
          typeof m.providerSlug === 'string' && m.providerSlug.trim().length > 0
            ? m.providerSlug.trim()
            : typeof (m as CatalogModelEntry & { provider?: string }).provider === 'string'
              ? slugifyProvider((m as CatalogModelEntry & { provider: string }).provider)
              : ''
        )
        .filter((slug) => slug.length > 0)
    )
  ).sort();

  const providerRoutes: MetadataRoute.Sitemap = uniqueProviderSlugs.map((providerSlug) => ({
    url: `${SITE_URL}/providers/${encodeURIComponent(providerSlug)}`,
    ...(catalogLastModified ? { lastModified: catalogLastModified } : {}),
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

  const modelPriority = (model: CatalogModelEntry): number => {
    const key = getModelLifecycleKey({
      lifecycleStatus: model.lifecycleStatus ?? null,
      status: model.status ?? null,
    });
    if (key === 'deprecated' || key === 'retired' || key === 'superseded') return 0.6;
    if (key === 'preview' || key === 'legacy' || key === 'archived') return 0.65;
    return 0.78;
  };

  const modelRoutes: MetadataRoute.Sitemap = activeModels.map((model) => {
    const modDate = resolveModelLastModified(model) ?? catalogLastModified;
    return {
      url: `${SITE_URL}/models/${encodeURIComponent(model.slug!.trim())}`,
      ...(modDate ? { lastModified: modDate } : {}),
      changeFrequency: 'daily',
      priority: modelPriority(model),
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

  const tierRoutes: MetadataRoute.Sitemap = TIER_HUBS.map((hub) => ({
    url: `${SITE_URL}/tiers/${encodeURIComponent(hub.slug)}`,
    ...(catalogLastModified ? { lastModified: catalogLastModified } : {}),
    changeFrequency: 'weekly',
    priority: 0.78,
  }));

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

  const compareRoutes: MetadataRoute.Sitemap = getPublishedComparisonPairs().map((pair) => {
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

  const alternativeRoutes: MetadataRoute.Sitemap = activeModels.map((model) => {
    const modDate = resolveModelLastModified(model) ?? catalogLastModified;
    return {
      url: `${SITE_URL}/alternatives/${encodeURIComponent(model.slug!.trim())}`,
      ...(modDate ? { lastModified: modDate } : {}),
      changeFrequency: 'weekly',
      priority: 0.72,
    };
  });

  const combined = [
    ...staticRoutes,
    ...providerRoutes,
    ...modelRoutes,
    ...costRoutes,
    ...alternativeRoutes,
    ...tierRoutes,
    ...bestRoutes,
    ...providerCompareRoutes,
    ...compareRoutes,
  ];

  const seenUrls = new Set<string>();
  return combined.filter((entry) => {
    if (seenUrls.has(entry.url)) return false;
    seenUrls.add(entry.url);
    return true;
  });
}

export const dynamic = 'force-static';
