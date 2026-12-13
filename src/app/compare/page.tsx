import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';
import Link from 'next/link';
import { JsonLd } from '../../components/JsonLd';
import { getIncludedCatalogModels } from '../../lib/catalog';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Compare LLM API Pricing & Benchmarks Side by Side';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare active LLMs side by side across benchmark accuracy scores, official vs. cheapest API token pricing (USD/1M), 3:1 blended cost, latency (ms), and throughput (tok/s).'
);
const OG_DESC =
  'Compare active LLMs side by side: benchmark scores, API pricing (USD/1M), 3:1 blended cost, latency, and tok/s.';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const hasQueryParams = Boolean(resolved?.models || resolved?.a || resolved?.b);

  const rawModelsParam = Array.isArray(resolved?.models)
    ? resolved.models.join(',')
    : resolved?.models || '';
  const rawAParam = Array.isArray(resolved?.a) ? resolved.a[0] || '' : resolved?.a || '';
  const rawBParam = Array.isArray(resolved?.b) ? resolved.b[0] || '' : resolved?.b || '';
  const raceSlugs = Array.from(
    new Set(
      [
        ...rawModelsParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        rawAParam.trim(),
        rawBParam.trim(),
      ].filter(Boolean)
    )
  );
  const raceParams = new URLSearchParams();
  if (raceSlugs[0]) raceParams.set('model', raceSlugs[0]);
  if (raceSlugs[1]) raceParams.set('rival', raceSlugs[1]);
  const raceQuery = raceParams.toString();
  const ogImageUrl = `https://promptbill.online/api/og/race${raceQuery ? `?${raceQuery}` : ''}`;

  return {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    keywords: [
      'compare LLM API pricing',
      'side by side AI model comparison',
      'LLM benchmark and token cost comparison',
      'cheapest LLM API endpoints',
      'LLM API rate comparison',
      'PromptBill compare',
    ],
    alternates: {
      canonical: 'https://promptbill.online/compare',
    },
    openGraph: {
      title: PAGE_TITLE,
      description: OG_DESC,
      url: 'https://promptbill.online/compare',
      siteName: 'PromptBill',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: 'PromptBill — Compare LLM API Pricing, Benchmarks & Speed',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: PAGE_TITLE,
      description: OG_DESC,
      images: [ogImageUrl],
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
  const activeModels = getIncludedCatalogModels() as any[];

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
        isPartOf: { '@id': 'https://promptbill.online/#website' },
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
        '@type': 'Dataset',
        '@id': 'https://promptbill.online/compare#dataset',
        name: 'PromptBill Normalized LLM API Pricing & Benchmark Dataset',
        description:
          'Normalized per-1M token input, cached-input, and output API rates with batch discounts, 3:1 blended pricing, benchmark accuracy scores, latency (ms), and throughput (tokens/sec) across first-party and third-party inference providers.',
        url: 'https://promptbill.online/compare',
        creator: { '@id': 'https://promptbill.online/#organization' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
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
    <SiteShell currentPath="/compare" hidePageHeader>
      <JsonLd data={jsonLd} />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Link href="/" className="inline-flex min-h-[40px] items-center rounded hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="inline-flex min-h-[40px] items-center font-semibold text-slate-950">Compare LLMs</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex min-h-[40px] items-center">{activeModels.length} actively-tracked models</span>
      </nav>
      {/* The single server-rendered heading and summary for this route. The
          client comparator below must not render a second heading block. */}
      <div>
        <h1 className="text-[26px] font-extrabold tracking-tight text-slate-950 leading-[1.15] sm:text-[32px]">
          Compare LLM API Pricing, Benchmarks &amp; Speed Side by Side
        </h1>
        <p data-geo-summary="true" className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-700">
          Compare {activeModels.length} actively-tracked LLMs side by side: benchmark accuracy
          scores, official vs. cheapest-endpoint API token pricing (USD per 1M tokens), 3:1 blended
          cost, latency in milliseconds, and throughput in tokens per second (tok/s). Missing
          metrics display as N/A rather than zero. Select any two models for a dedicated
          head-to-head page with category winners and cost simulators.
        </p>
      </div>
      <DynamicCompareClient
        models={activeModels}
        initialSlugs={requestedSlugs}
        initialA={rawA.trim()}
        initialB={rawB.trim()}
      />
    </SiteShell>
  );
}
