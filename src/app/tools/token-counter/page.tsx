import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import { LazyTokenCounterClient } from '../../../components/LazyTokenCounterClient';
import { JsonLd } from '../../../components/JsonLd';
import { clampMetaDescription } from '../../../lib/seo';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Live LLM Prompt Token Counter & Cost Estimator';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription('Count prompt tokens instantly and estimate per-request and monthly LLM API costs across 189 model families with live per-1M pricing on PromptBill.');

export const metadata: Metadata = pageMetadata({ title: 'Live LLM Prompt Token Counter & Cost Estimator', description: 'Count prompt tokens instantly and estimate per-request and monthly LLM API costs across 189 model families with live per-1M pricing on PromptBill.', path: '/tools/token-counter' });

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
