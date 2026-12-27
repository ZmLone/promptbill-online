import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import CacheBatchCalculatorClient from '@/components/CacheBatchCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Prompt Cache, Batch API & Context-Fit Calculator';
const PAGE_DESC = clampMetaDescription(
  'Estimate 30-day LLM API savings from prompt caching and Batch API discounts, check context-window fit, and detect long-context pricing tiers.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/cache-batch-calculator',
});

export default function CacheBatchCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/cache-batch-calculator',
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
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Cache & Batch Calculator',
            item: 'https://promptbill.online/tools/cache-batch-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace
      path="/tools/cache-batch-calculator"
      title="Prompt Cache, Batch API & Context-Fit Calculator"
      description="Estimate how caching, batch pricing and context limits affect 30-day API spend."
    >
      <JsonLd data={jsonLd} />
      <CacheBatchCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('cache-batch-calculator')} />} />
    </ToolWorkspace>
  );
}
