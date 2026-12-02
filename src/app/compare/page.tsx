import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';
import { ALL_MODELS } from '../../lib/catalog';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Compare LLMs Side by Side — Pricing & Benchmarks';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare LLMs side by side across benchmark scores, Score/$ value, API token pricing (USD/1M), latency (TTFT), and speed (tok/s).'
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
      'LLM comparison A vs B',
      'head to head AI model comparison',
      'LLM API pricing comparison',
      'benchmark score vs API price',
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
        name: 'PromptBill Head-to-Head LLM Comparator',
        url: 'https://promptbill.online/compare',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  };

  return (
    <SiteShell
      title="Head-to-Head LLM Comparisons (A vs B)"
      subtitle="promptbill.online/compare · Official API Pricing, Benchmarks & Speed"
    >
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
