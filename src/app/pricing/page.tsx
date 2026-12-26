import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels, getModelEvidenceProfile } from '../../lib/catalog';
import { ProductionAppShell } from '../../components/shell/ProductionAppShell';
import { PricingSectionNav } from '../../components/PricingSectionNav';
import { LlmPricingTableClient } from '../../components/LlmPricingTableClient';
import { buildPricingTableModels } from '../../lib/pricingTableData';
import { PricingHighlights } from '../../components/PricingHighlights';
import { JsonLd } from '../../components/JsonLd';
import { formatTokenPrice } from '../../lib/formatPrice';
import { modelSupportsModality } from '../../lib/modelTypes';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'LLM API Token Pricing — Input & Output per 1M';
const DESCRIPTION =
  'Compare LLM APIs by input, cached, output, and blended cost per 1M: live USD rates, providers, throughput, and benchmark scores on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'LLM API Token Pricing — Input & Output per 1M', description: DESCRIPTION, path: '/pricing', ogImage: 'https://promptbill.online/api/og/race?view=home' });

function fmtRate(val: number | null): string {
  return formatTokenPrice(val);
}

function resolvePricingLastModified(): string {
  const dates: string[] = [];
  for (const m of getIncludedCatalogModels().filter(
    (model) =>
      modelSupportsModality(model, 'text') &&
      model.pricingUnit === 'per_1m_tokens'
  )) {
    if (m.pricingProvenance?.lastVerified) {
      dates.push(String(m.pricingProvenance.lastVerified));
    }
  }
  dates.sort();
  return dates.length > 0 ? dates[dates.length - 1] : '2026-12-10';
}

export default function Page() {
  const activeModels = getIncludedCatalogModels().filter(
    (m) => modelSupportsModality(m, 'text') && m.pricingUnit === 'per_1m_tokens'
  );
  const lastModified = resolvePricingLastModified();

  const providerCount = new Set(
    activeModels.map((m) => m.provider).filter((p): p is string => Boolean(p))
  ).size;

  const endpointCount = activeModels.reduce(
    (sum, m) => sum + (Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints.length : 1),
    0
  );

  const verifiedCount = activeModels.filter(
    (m) => getModelEvidenceProfile(m).fields.pricing.verificationStatus === 'verified'
  ).length;
  const primaryPricingCount = activeModels.filter((m) => {
    const p = getModelEvidenceProfile(m).fields.pricing;
    return p.verificationStatus === 'verified' && p.sourceTier === 'primary';
  }).length;
  const secondaryPricingCount = Math.max(0, verifiedCount - primaryPricingCount);

  const faqAnswer =
    'All LLM API token prices are normalized to USD per 1,000,000 input, cached input, output, and workload-blended tokens across official APIs and third-party inference hosts.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${BASE_URL}/pricing#webpage`,
        url: `${BASE_URL}/pricing`,
        name: TITLE,
        description: DESCRIPTION,
        dateModified: lastModified,
        isPartOf: { '@id': `${BASE_URL}/#website` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-page-summary="true"]'],
        },
      },
      {
        '@type': 'Dataset',
        '@id': `${BASE_URL}/pricing#dataset`,
        name: 'PromptBill LLM API Token Pricing Dataset',
        description: DESCRIPTION,
        url: `${BASE_URL}/pricing`,
        dateModified: lastModified,
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@id': `${BASE_URL}/#organization` },
        publisher: { '@id': `${BASE_URL}/#organization` },
        variableMeasured: [
          { '@type': 'PropertyValue', name: 'Input Token Price', unitText: 'USD per 1,000,000 tokens' },
          { '@type': 'PropertyValue', name: 'Cached Input Token Price', unitText: 'USD per 1,000,000 tokens' },
          { '@type': 'PropertyValue', name: 'Output Token Price', unitText: 'USD per 1,000,000 tokens' },
          { '@type': 'PropertyValue', name: 'Blended Token Price', unitText: 'USD per 1,000,000 tokens' },
        ],
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'LLM API Token Pricing Directory',
        numberOfItems: activeModels.length,
        itemListElement: activeModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)} per 1M`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How are LLM API token prices normalized on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: faqAnswer,
            },
          },
        ],
      },
    ],
  };

  return (
    <ProductionAppShell currentPath="/pricing">
      <div className="w-full space-y-8 pb-8">
        <JsonLd data={jsonLd} />

        <PricingSectionNav active="llm-pricing" />
        <header data-pricing-hero="true" className="text-center mx-auto space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600">
            PromptBill · LLM API Token Rates
          </p>
          <h1 data-hero-heading="true" className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950">
            LLM API Token Pricing
          </h1>
          <p
            data-page-summary="true"
            className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto"
          >
            Normalized per-1M input, cached read, output, and blended token rates across official APIs and router/cloud inference endpoints.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-800 tabular-nums">
            <span>{activeModels.length} Models</span>
            <span>
              {verifiedCount} Pricing Cited ({primaryPricingCount} official · {secondaryPricingCount} router/feed)
            </span>
            <span>{providerCount} Providers</span>
            <span>{endpointCount} Endpoints</span>
          </div>
        </header>

        <PricingHighlights models={activeModels} />

        <div className="min-w-0">
          <LlmPricingTableClient models={buildPricingTableModels(activeModels)} defaultTier="all" />
        </div>

        <footer className="border-t border-slate-200 pt-6 text-center max-w-2xl mx-auto space-y-3 text-xs text-slate-600">
          <h2 className="text-sm font-semibold text-slate-950">
            Blended LLM Token Pricing Methodology
          </h2>
          <p className="leading-relaxed">
            {faqAnswer} Primary rates reflect Official API pricing separately from router/inference endpoints; blended cost per 1M tokens combines input tokens (adjusted by prompt cache hit share) with output tokens. Cited pricing distinguishes official provider docs ({primaryPricingCount}) from secondary router/aggregator feeds ({secondaryPricingCount}); missing metrics show N/A.{' '}
            <Link prefetch={false} href="/methodology" className="underline underline-offset-2 text-slate-900 font-medium">
              Methodology
            </Link>
            .
          </p>
          <nav aria-label="Related pricing views" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 font-medium text-slate-800">
            <Link prefetch={false} href="/tiers/under-1-dollar-per-1m" className="underline underline-offset-2 hover:text-emerald-800">
              Models under $1/1M output
            </Link>
            <Link prefetch={false} href="/tiers/flagship-reasoning" className="underline underline-offset-2 hover:text-emerald-800">
              Flagship reasoning tier
            </Link>
            <Link prefetch={false} href="/tiers/high-throughput-speed" className="underline underline-offset-2 hover:text-emerald-800">
              High-throughput speed tier
            </Link>
            <Link prefetch={false} href="/pricing/price-history" className="underline underline-offset-2 hover:text-emerald-800">
              Price history
            </Link>
          </nav>
        </footer>
      </div>
    </ProductionAppShell>
  );
}
