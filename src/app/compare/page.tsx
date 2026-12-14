import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '../../components/SiteShell';
import { DynamicCompareClient } from '../../components/DynamicCompareClient';
import { JsonLd } from '../../components/JsonLd';
import { getAutoComparisonPairs, getIncludedCatalogModels } from '../../lib/catalog';
import { ModelStatusBadge } from '../../components/ModelStatusBadge';
import { clampMetaDescription, pageMetadata } from '../../lib/seo';

const PAGE_TITLE = 'Compare LLM API Pricing & Benchmarks';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare LLMs side by side across benchmark accuracy scores, official vs. cheapest API token pricing (USD/1M), 3:1 blended cost, latency (ms), and throughput (tok/s).'
);
const OG_DESC =
  'Compare LLMs side by side: benchmark scores, API pricing (USD/1M), 3:1 blended cost, latency, and tok/s.';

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
    ...pageMetadata({
      title: PAGE_TITLE,
      description: PAGE_DESC,
      path: '/compare',
      ogImage: ogImageUrl,
      robotsIndex: !hasQueryParams,
    }),
    keywords: [
      'compare LLM API pricing',
      'side by side AI model comparison',
      'LLM benchmark and token cost comparison',
      'cheapest LLM API endpoints',
      'LLM API rate comparison',
      'PromptBill compare',
    ],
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
      {/* The single server-rendered heading and summary for this route. The
          client comparator below must not render a second heading block. */}
      <div className="mx-auto max-w-3xl text-center">
        <h1 data-hero-heading="true" className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Compare LLM API Pricing, Benchmarks &amp; Speed Side by Side
        </h1>
        <p data-geo-summary="true" className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
          {activeModels.length} LLMs side by side: benchmark scores, prices per 1M tokens, blended
          cost, latency, and tok/s. Pick any two for a full head-to-head report.
        </p>
      </div>
      <DynamicCompareClient
        models={activeModels}
        initialSlugs={requestedSlugs}
        initialA={rawA.trim()}
        initialB={rawB.trim()}
      />

      <section className="mx-auto max-w-5xl px-4 pb-14 sm:px-8" aria-labelledby="popular-comparisons-heading">
        <h2 id="popular-comparisons-heading" className="text-lg font-extrabold text-stone-950">
          Popular head-to-head comparisons
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Pre-built comparisons between leading models, including older models measured against
          their successors.
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {getAutoComparisonPairs(36).map((pair) => (
            <li key={pair.slug}>
              <Link
                href={`/compare/${pair.slug}`}
                className="flex h-full flex-col gap-1.5 rounded-xl border border-stone-200 bg-white p-3.5 text-sm font-semibold text-stone-900 transition-colors hover:border-amber-400 hover:bg-amber-50/50"
              >
                <span>
                  {pair.modelA.name} vs {pair.modelB.name}
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <ModelStatusBadge record={pair.modelA} />
                  <ModelStatusBadge record={pair.modelB} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </SiteShell>
  );
}
