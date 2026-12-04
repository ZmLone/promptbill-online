import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';
import { ALL_MODELS } from '../../lib/catalog';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Compare LLM API Pricing, Benchmarks & Speed Side by Side';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare 200+ LLMs side by side across benchmark accuracy scores, official vs. cheapest API token pricing (USD/1M), 3:1 blended cost, latency (ms), and throughput (tok/s).'
);

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const hasQueryParams = Boolean(resolved?.models || resolved?.a || resolved?.b);

  return {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    keywords: [
      'compare LLM API pricing',
      'side by side AI model comparison',
      'LLM benchmark and token cost comparison',
      'cheapest LLM API endpoints',
      'GPT vs Claude vs Gemini API pricing',
      'PromptBill compare',
    ],
    alternates: {
      canonical: 'https://promptbill.online/compare',
    },
    openGraph: {
      title: FULL_TITLE,
      description: PAGE_DESC,
      url: 'https://promptbill.online/compare',
      siteName: 'PromptBill',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: FULL_TITLE,
      description: PAGE_DESC,
    },
    robots: hasQueryParams
      ? {
          index: false,
          follow: true,
          'max-snippet': -1,
          'max-image-preview': 'large',
        }
      : {
          index: true,
          follow: true,
          'max-snippet': -1,
          'max-image-preview': 'large',
        },
  };
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolved = await searchParams;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeModels = (ALL_MODELS as any[]).filter((m) => !m.archived);

  const rawModels = Array.isArray(resolved?.models)
    ? resolved.models.join(',')
    : resolved?.models || '';
  const rawA = Array.isArray(resolved?.a) ? resolved.a[0] : resolved?.a || '';
  const rawB = Array.isArray(resolved?.b) ? resolved.b[0] : resolved?.b || '';

  const requestedSlugs = Array.from(
    new Set(
      [
        ...rawModels
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        rawA.trim(),
        rawB.trim(),
      ].filter(Boolean)
    )
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': 'https://promptbill.online/compare#webpage',
        url: 'https://promptbill.online/compare',
        name: FULL_TITLE,
        description: PAGE_DESC,
        inLanguage: 'en-US',
        isPartOf: {
          '@type': 'WebSite',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: 'https://promptbill.online',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Compare LLMs',
              item: 'https://promptbill.online/compare',
            },
          ],
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': 'https://promptbill.online/compare#app',
        name: 'PromptBill Side-by-Side LLM API Pricing & Benchmark Comparator',
        url: 'https://promptbill.online/compare',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        description: PAGE_DESC,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'Dataset',
        '@id': 'https://promptbill.online/compare#dataset',
        name: 'PromptBill Normalized LLM API Pricing & Benchmark Dataset',
        description:
          'Normalized per-1M token input/output API rates, 3:1 blended pricing, benchmark accuracy scores, latency (ms), and throughput (tokens/sec) across first-party and third-party inference providers.',
        url: 'https://promptbill.online/compare',
        creator: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        variableMeasured: [
          'Benchmark Accuracy Score',
          'Input API Cost per 1M Tokens (USD)',
          'Output API Cost per 1M Tokens (USD)',
          'Average Latency (ms)',
          'Output Throughput (tokens/sec)',
          'Context Window Size',
        ],
      },
      {
        '@type': 'FAQPage',
        '@id': 'https://promptbill.online/compare#faq',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How does PromptBill calculate LLM API pricing comparisons?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill normalizes all model rates to USD per 1,000,000 input and output tokens, computes a standardized 3:1 input-to-output blended cost, and lets you switch between First-Party API rates and the Cheapest Endpoint across inference clouds and routers.',
            },
          },
          {
            '@type': 'Question',
            name: 'Where can I view full category winners and cost simulations for two models?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Select any two models in the comparator and click Detailed Comparison below the metrics table to open the dedicated head-to-head page featuring category winners, workload cost simulators, latency races, and full benchmark breakdowns.',
            },
          },
        ],
      },
    ],
  };

  return (
    <SiteShell hidePageHeader>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DynamicCompareClient
        models={activeModels}
        initialSlugs={requestedSlugs}
        initialA={rawA.trim()}
        initialB={rawB.trim()}
      />
    </SiteShell>
  );
}
