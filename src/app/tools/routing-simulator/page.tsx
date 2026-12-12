import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import { LazyRoutingSimulatorClient } from '../../../components/LazyRoutingSimulatorClient';
import { JsonLd } from '../../../components/JsonLd';
import { clampMetaDescription } from '../../../lib/seo';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Hybrid LLM Routing Simulator & Spend Optimizer';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Simulate traffic splits between economy and frontier LLMs to lower monthly API token spend on PromptBill.'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: 'https://promptbill.online/tools/routing-simulator',
  },
  openGraph: {
    title: FULL_TITLE,
    description: PAGE_DESC,
    url: 'https://promptbill.online/tools/routing-simulator',
    siteName: 'PromptBill',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: PAGE_DESC,
  },
};

export default function RoutingSimulatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: 'PromptBill Hybrid LLM Routing Simulator',
        url: 'https://promptbill.online/tools/routing-simulator',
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
          { '@type': 'ListItem', position: 2, name: 'Routing Simulator', item: 'https://promptbill.online/tools/routing-simulator' },
        ],
      },
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <LazyRoutingSimulatorClient models={models} />
    </>
  );
}
