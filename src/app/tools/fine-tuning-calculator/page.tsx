import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getMultimodalCatalogModels } from '@/lib/multimodalToolData';
import FineTuningCalculatorClient from '@/components/FineTuningCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = getMultimodalCatalogModels('fine_tuning', { includeNonActive: true });
const PAGE_TITLE = 'Fine-Tuning Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Estimate one-time fine-tuning training costs, recurring hosting fees, fine-tuned inference spend, and total project costs for catalog models with verified end-to-end fine-tuning pricing.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/fine-tuning-calculator',
});

export default function FineTuningCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/fine-tuning-calculator',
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
            item: 'https://promptbill.online/tools/fine-tuning-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/fine-tuning-calculator">
      <JsonLd data={jsonLd} />
      <FineTuningCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('fine-tuning-calculator')} />} />
    </ToolWorkspace>
  );
}
