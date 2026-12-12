import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { clampMetaDescription } from '../../../lib/seo';
import { SiteShell } from '../../../components/SiteShell';
import { PricingSectionNav } from '../../../components/PricingSectionNav';
import { LazyLlmPricingTableClient } from '../../../components/LazyLlmPricingTableClient';
import { PricingHighlights } from '../../../components/PricingHighlights';
import { modelSupportsModality } from '../../../lib/modelTypes';

const BASE_URL = 'https://promptbill.online';
const PAGE_TITLE = 'Cheapest LLM APIs — Lowest Cost per 1M Tokens';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const DESCRIPTION = clampMetaDescription(
  'Compare the cheapest LLM APIs under $0.50 per 1M input tokens (USD), ranked by blended cost, cached read rate, and output price.'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${BASE_URL}/pricing/cheapest-models` },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
  openGraph: {
    type: 'website',
    url: `${BASE_URL}/pricing/cheapest-models`,
    siteName: 'PromptBill',
    title: FULL_TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: DESCRIPTION,
  },
};

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

export default function Page() {
  const economyModels = getIncludedCatalogModels().filter(
    (m) =>
      modelSupportsModality(m, 'text') &&
      m.pricingUnit === 'per_1m_tokens' &&
      typeof m.inputPer1M === 'number' &&
      Number.isFinite(m.inputPer1M) &&
      m.inputPer1M < 0.5
  );

  const faqItems = [
    {
      question: 'Which LLM APIs have the lowest cost per 1 million tokens?',
      answer:
        'Economy and lightweight models priced below $0.50 per 1M input tokens in USD deliver the lowest blended cost for high-volume classification, extraction, routing, and summarization.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing/cheapest-models`,
        name: FULL_TITLE,
        description: DESCRIPTION,
        inLanguage: 'en-US',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Cheapest Models',
            item: `${BASE_URL}/pricing/cheapest-models`,
          },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'Lowest-Cost LLM API Models',
        numberOfItems: economyModels.length,
        itemListElement: economyModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)} per 1M`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };

  return (
    <SiteShell currentPath="/pricing" hidePageHeader>
      <div className="max-w-6xl mx-auto space-y-8 pb-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <PricingSectionNav active="cheapest-models" />
        <PricingHighlights models={economyModels} />

        <header data-pricing-hero="true" className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600">
            PromptBill · Economy Tier (&lt;$0.50 / 1M Input USD)
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950">
            Cheapest LLM API Models
          </h1>
          <p data-geo-summary="true" className="text-sm sm:text-base text-slate-600 leading-relaxed">
            High-efficiency API models under $0.50 per 1M input tokens ranked by blended cost, cached read rate, and output price in USD.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-800 tabular-nums">
            <span>{economyModels.length} Economy Models</span>
            <span>Sorted by Blended / 1M</span>
            <span>USD / 1M Standard</span>
          </div>
        </header>

        <LazyLlmPricingTableClient models={economyModels} defaultTier="economy" hideTierPills />

        <section className="border-t border-slate-200 pt-6 max-w-3xl mx-auto space-y-3">
          <h2 className="text-base font-bold text-slate-950">Frequently Asked Questions</h2>
          <dl className="space-y-2 text-xs sm:text-sm">
            {faqItems.map((item) => (
              <div key={item.question} className="space-y-1">
                <dt className="font-semibold text-slate-900">{item.question}</dt>
                <dd className="text-slate-600 leading-relaxed">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <footer className="border-t border-slate-200 pt-6 text-center max-w-2xl mx-auto space-y-2 text-xs text-slate-600">
          <h2 className="text-sm font-semibold text-slate-950">
            Evaluating Low-Cost Models for Production
          </h2>
          <p className="leading-relaxed">
            Compare economy model costs against quality scores on the{' '}
            <Link href="/leaderboard" className="underline underline-offset-2 text-slate-900 font-medium">
              Leaderboard
            </Link>{' '}
            or review rate provenance in{' '}
            <Link href="/methodology" className="underline underline-offset-2 text-slate-900 font-medium">
              Methodology
            </Link>
            .
          </p>
        </footer>
      </div>
    </SiteShell>
  );
}
