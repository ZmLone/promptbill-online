const SITE_URL = 'https://promptbill.online';
const SITE_NAME = 'PromptBill';

const PUBLISHER_ORG = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: {
    '@type': 'ImageObject',
    url: `${SITE_URL}/icon.png`,
  },
};

/**
 * 1. Dataset Schema — Use on /pricing, /leaderboard, and /models
 * Describes PromptBill's structured token pricing & benchmark tables.
 */
export function buildPricingDatasetSchema(params: {
  pagePath: '/pricing' | '/leaderboard' | '/models';
  name: string;
  description: string;
  dateModified: string; // ISO 8601 string, e.g. "2026-12-05T00:00:00Z"
  modelCount?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': `${SITE_URL}${params.pagePath}#dataset`,
    name: params.name,
    description: params.description,
    url: `${SITE_URL}${params.pagePath}`,
    inLanguage: 'en',
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    creator: PUBLISHER_ORG,
    publisher: PUBLISHER_ORG,
    dateModified: params.dateModified,
    keywords: [
      'LLM API pricing',
      'AI token cost per 1M tokens',
      'LLM benchmark leaderboard',
      'inference endpoint latency',
      'PromptBill',
    ],
    measurementTechnique:
      'Verified against primary AI provider documentation and official API pricing tables with timestamped provenance.',
    variableMeasured: [
      {
        '@type': 'PropertyValue',
        name: 'Input Token Price',
        unitText: 'USD per 1,000,000 tokens',
      },
      {
        '@type': 'PropertyValue',
        name: 'Output Token Price',
        unitText: 'USD per 1,000,000 tokens',
      },
      {
        '@type': 'PropertyValue',
        name: '3:1 Blended Token Price',
        unitText: 'USD per 1,000,000 tokens',
      },
      {
        '@type': 'PropertyValue',
        name: 'Context Window',
        unitText: 'tokens',
      },
      {
        '@type': 'PropertyValue',
        name: 'Generation Throughput',
        unitText: 'tokens per second',
      },
      {
        '@type': 'PropertyValue',
        name: 'Composite Benchmark Score',
        unitText: 'points (0-100 scale)',
      },
    ],
    ...(typeof params.modelCount === 'number'
      ? { size: `${params.modelCount} tracked LLM models` }
      : {}),
  };
}

/**
 * 2. SoftwareApplication Schema — Use on /models/[slug] and /cost/[slug]
 * Maps an individual LLM model, its provider, context window, and verified API token offer.
 */
export function buildModelSoftwareSchema(params: {
  slug: string;
  name: string;
  provider: string;
  description: string;
  inputPricePer1M?: number | null;
  outputPricePer1M?: number | null;
  blendedPricePer1M?: number | null;
  contextWindow?: number | null;
  license?: string | null;
  dateModified?: string;
}) {
  const url = `${SITE_URL}/models/${encodeURIComponent(params.slug)}`;

  // Use blended or input rate as the primary numeric Offer price when available
  const numericPrice =
    typeof params.blendedPricePer1M === 'number'
      ? params.blendedPricePer1M
      : typeof params.inputPricePer1M === 'number'
        ? params.inputPricePer1M
        : null;

  const additionalProperty: Array<Record<string, unknown>> = [];

  if (typeof params.inputPricePer1M === 'number') {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Input Token Cost (per 1M)',
      value: params.inputPricePer1M,
      unitText: 'USD',
    });
  }
  if (typeof params.outputPricePer1M === 'number') {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Output Token Cost (per 1M)',
      value: params.outputPricePer1M,
      unitText: 'USD',
    });
  }
  if (typeof params.contextWindow === 'number') {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'Context Window',
      value: params.contextWindow,
      unitText: 'tokens',
    });
  }
  if (params.license) {
    additionalProperty.push({
      '@type': 'PropertyValue',
      name: 'License',
      value: params.license,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${url}#software`,
    name: params.name,
    description: params.description,
    url,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Large Language Model API',
    operatingSystem: 'Cloud API',
    author: {
      '@type': 'Organization',
      name: params.provider,
    },
    ...(params.dateModified ? { dateModified: params.dateModified } : {}),
    ...(numericPrice !== null
      ? {
          offers: {
            '@type': 'Offer',
            price: Number(numericPrice.toFixed(4)),
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock',
            url,
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price: Number(numericPrice.toFixed(4)),
              priceCurrency: 'USD',
              unitText: '1,000,000 tokens (3:1 blended)',
            },
          },
        }
      : {}),
    ...(additionalProperty.length > 0 ? { additionalProperty } : {}),
  };
}

/**
 * 3. TechArticle Schema — Use on /news/[slug] and /methodology
 * Marks up API pricing announcements, launch guides, and technical breakdowns.
 */
export function buildTechArticleSchema(params: {
  path: string; // e.g. `/news/${article.slug}`
  headline: string;
  description: string;
  datePublished: string; // ISO 8601
  dateModified?: string; // ISO 8601
  authorName?: string;
  imageUrl?: string;
  aboutModels?: Array<{ name: string; slug: string }>;
}) {
  const url = `${SITE_URL}${params.path}`;

  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    '@id': `${url}#article`,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: params.headline,
    description: params.description,
    url,
    inLanguage: 'en',
    isAccessibleForFree: true,
    datePublished: params.datePublished,
    dateModified: params.dateModified || params.datePublished,
    author: {
      '@type': 'Person',
      name: params.authorName || 'Zeeshan Mushtaq Lone',
      url: `${SITE_URL}/about`,
    },
    publisher: PUBLISHER_ORG,
    image: params.imageUrl || `${SITE_URL}/og-default.png`,
    ...(params.aboutModels && params.aboutModels.length > 0
      ? {
          about: params.aboutModels.map((m) => ({
            '@type': 'SoftwareApplication',
            name: m.name,
            url: `${SITE_URL}/models/${encodeURIComponent(m.slug)}`,
          })),
        }
      : {}),
  };
}
