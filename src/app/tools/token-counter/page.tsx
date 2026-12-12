import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import { LazyTokenCounterClient } from '../../../components/LazyTokenCounterClient';
import { JsonLd } from '../../../components/JsonLd';
import { clampMetaDescription } from '../../../lib/seo';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Live LLM Prompt Token Counter & Cost Estimator';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Count tokens and estimate per-request and monthly LLM API costs across model families on PromptBill.'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: 'https://promptbill.online/tools/token-counter',
  },
  openGraph: {
    title: FULL_TITLE,
    description: PAGE_DESC,
    url: 'https://promptbill.online/tools/token-counter',
    siteName: 'PromptBill',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: PAGE_DESC,
  },
};

export default function TokenCounterPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: 'PromptBill Live Prompt Token Counter',
        url: 'https://promptbill.online/tools/token-counter',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        description: PAGE_DESC,
        provider: { '@id': 'https://promptbill.online/#organization' },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Token Counter', item: 'https://promptbill.online/tools/token-counter' },
        ],
      },
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <LazyTokenCounterClient models={models} />
    </>
  );
}
