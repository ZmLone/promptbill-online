const SITE_URL = 'https://promptbill.online';
const SITE_NAME = 'PromptBill';

const PUBLISHER_ORG = {
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: {
    '@type': 'ImageObject',
    '@id': `${SITE_URL}/#logo`,
    url: `${SITE_URL}/icon-512.png?v=2`,
    contentUrl: `${SITE_URL}/icon-512.png?v=2`,
    width: 512,
    height: 512,
    caption: SITE_NAME,
  },
};

export function buildPricingDatasetSchema(params: {
  pagePath: '/pricing' | '/leaderboard' | '/models';
  name: string;
  description: string;
  dateModified: string;
  modelCount?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    '@id': `${SITE_URL}${params.pagePath}#dataset`,
    name: params.name,
    description: params.description,
    url: `${SITE_URL}${params.pagePath}`,
    inLanguage: 'en-US',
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

export function buildModelSoftwareSchema(params: {
  slug: string;
  name: string;
  provider: string;
  description: string;
  inputPricePer1M?: number | null;
  outputPricePer1M?: number | null;
  blendedPricePer1M?: number | null;
  contextWindow?: number | string | null;
  license?: string | null;
  dateModified?: string;
}) {
  const url = `${SITE_URL}/models/${encodeURIComponent(params.slug)}`;

  const numericPrice =
    typeof params.blendedPricePer1M === 'number'
      ? params.blendedPricePer1M
      : typeof params.inputPricePer1M === 'number'
        ? params.inputPricePer1M
        : null;

  const hasBothRates =
    typeof params.inputPricePer1M === 'number' && typeof params.outputPricePer1M === 'number';
  const offerDescription = hasBothRates
    ? `$${params.inputPricePer1M!.toFixed(2)} input / $${params.outputPricePer1M!.toFixed(2)} output per 1M tokens`
    : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'WebAPI',
    '@id': `${url}#model`,
    name: params.name,
    description: params.description,
    url,
    category: 'AI Language Model API',
    serviceType: 'Large Language Model API',
    provider: {
      '@type': 'Organization',
      name: params.provider,
    },
    ...(numericPrice !== null
      ? {
          offers: {
            '@type': 'Offer',
            price: Number(numericPrice.toFixed(4)),
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock',
            url,
            ...(offerDescription ? { description: offerDescription } : {}),
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price: Number(numericPrice.toFixed(4)),
              priceCurrency: 'USD',
              unitText: '1,000,000 tokens (3:1 blended)',
            },
          },
        }
      : {}),
  };
}

export function buildTechArticleSchema(params: {
  path: string;
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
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
    inLanguage: 'en-US',
    isAccessibleForFree: true,
    datePublished: params.datePublished,
    dateModified: params.dateModified || params.datePublished,
    author: {
      '@type': 'Organization',
      name: params.authorName || 'PromptBill Editorial',
      url: `${SITE_URL}/methodology`,
    },
    publisher: PUBLISHER_ORG,
    image: params.imageUrl || `${SITE_URL}/logo.png?v=2`,
    ...(params.aboutModels && params.aboutModels.length > 0
      ? {
          about: params.aboutModels.map((m) => ({
            '@type': 'WebAPI',
            '@id': `${SITE_URL}/models/${encodeURIComponent(m.slug)}#model`,
            name: m.name,
            url: `${SITE_URL}/models/${encodeURIComponent(m.slug)}`,
          })),
        }
      : {}),
  };
}
