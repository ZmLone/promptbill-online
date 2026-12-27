import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildSelfHostingToolModelData } from '@/lib/toolModelData';
import SelfHostingCalculatorClient from '@/components/SelfHostingCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = buildSelfHostingToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Self-Hosting vs. API Cost & Break-Even Calculator';
const PAGE_DESC = clampMetaDescription(
  'Compare verified 30-day LLM API spend against self-hosted GPU cluster and ops costs, find break-even request volume, and check peak throughput headroom and model licenses.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/self-hosting-calculator',
});

export default function SelfHostingCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/self-hosting-calculator',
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
            name: PAGE_TITLE,
            item: 'https://promptbill.online/tools/self-hosting-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/self-hosting-calculator">
      <JsonLd data={jsonLd} />
      <SelfHostingCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('self-hosting-calculator')} />} />
    </ToolWorkspace>
  );
}
