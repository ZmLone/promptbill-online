import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getActivelyTrackedCatalogModels } from '../../../lib/catalog';
import { LlmPricingTableClient } from '../../../components/LlmPricingTableClient';
import { buildPricingTableModels } from '../../../lib/pricingTableData';
import { PricingHighlights } from '../../../components/PricingHighlights';
import { PricingFrame } from '../../../components/pricing/PricingFrame';
import { PricingMethodologySection } from '../../../components/pricing/PricingPrimitives';
import { modelSupportsModality } from '../../../lib/modelTypes';

const BASE_URL = 'https://promptbill.online';
const PAGE_TITLE = 'Cheapest LLM APIs — Lowest Cost per 1M Tokens';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const DESCRIPTION = clampMetaDescription('Compare the cheapest LLM APIs under $0.50 per 1M input tokens (USD), ranked by blended cost, cached read rate, output price, and benchmark score.');

export const metadata: Metadata = pageMetadata({ title: 'Cheapest LLM APIs — Lowest Cost per 1M Tokens', description: 'Compare the cheapest LLM APIs under $0.50 per 1M input tokens (USD), ranked by blended cost, cached read rate, output price, and benchmark score.', path: '/pricing/cheapest-models' });

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

export default function Page() {
  const economyModels = getActivelyTrackedCatalogModels().filter(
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
    <PricingFrame
      currentPath="/pricing/cheapest-models"
      active="cheapest-models"
      eyebrow="Economy Tier · Under $0.50 / 1M Input USD"
      title="Cheapest LLM API Models"
      description="High-efficiency active text-token API models strictly below $0.50 per 1M input tokens (USD), ranked by blended cost, cached read rate, and output price."
      metaItems={[
        `${economyModels.length} Economy Models`,
        'Sorted by Blended / 1M',
        'USD / 1M Tokens Standard',
      ]}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <p className="pb-pricing-callout">
        <strong className="font-semibold text-[var(--pb-ink)]">Eligibility scope:</strong>{' '}
        Active text-token models priced strictly below $0.50 per 1M input tokens in USD.
        Models at or above $0.50/1M, deprecated/retired models, and non-token billing units
        (per-image, per-second, per-minute) are excluded to avoid incomparable rankings.
        Missing rates are shown as Unavailable and never treated as $0.
      </p>

      <PricingHighlights models={economyModels} />

      <div className="min-w-0">
        <LlmPricingTableClient
          models={buildPricingTableModels(economyModels)}
          defaultTier="economy"
          hideTierPills
        />
      </div>

      <section aria-labelledby="cheapest-faq-heading" className="pb-pricing-methodology space-y-3 max-w-3xl">
        <h2 id="cheapest-faq-heading" className="text-sm font-semibold text-[var(--pb-ink)]">
          Frequently Asked Questions
        </h2>
        <dl className="space-y-2 text-sm">
          {faqItems.map((item) => (
            <div key={item.question} className="space-y-1">
              <dt className="font-semibold text-[var(--pb-ink)]">{item.question}</dt>
              <dd className="text-[var(--pb-ink-secondary)] leading-relaxed">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <PricingMethodologySection title="Evaluating Low-Cost Models for Production">
        <p>
          Compare economy model costs against quality scores on the{' '}
          <Link prefetch={false} href="/leaderboard" className="pb-pricing-link">
            Leaderboard
          </Link>
          , browse the full{' '}
          <Link prefetch={false} href="/tiers/under-1-dollar-per-1m" className="pb-pricing-link">
            Under $1 / 1M Output tier
          </Link>
          , or review rate provenance in{' '}
          <Link prefetch={false} href="/methodology" className="pb-pricing-link">
            Methodology
          </Link>
          .
        </p>
      </PricingMethodologySection>
    </PricingFrame>
  );
}
