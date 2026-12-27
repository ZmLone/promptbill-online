import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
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
const PAGE_DESC = clampMetaDescription('Count prompt tokens instantly and estimate per-request and monthly LLM API costs across model families with live per-1M pricing on PromptBill.');

export const metadata: Metadata = pageMetadata({ title: 'Live LLM Prompt Token Counter & Cost Estimator', description: PAGE_DESC, path: '/tools/token-counter' });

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
        publisher: { '@id': 'https://promptbill.online/#organization' },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Tools', item: 'https://promptbill.online/tools' },
          { '@type': 'ListItem', position: 3, name: 'Token Counter', item: 'https://promptbill.online/tools/token-counter' },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace
      path="/tools/token-counter"
      title="Estimated LLM Token Counter & Input Cost Estimator"
      description="Count prompt tokens locally and estimate input cost at your chosen volume."
    >
      <JsonLd data={jsonLd} />
      <LazyTokenCounterClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('token-counter')} />} />
    </ToolWorkspace>
  );
}
