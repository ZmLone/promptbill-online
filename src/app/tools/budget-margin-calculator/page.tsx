import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import BudgetMarginCalculatorClient from '@/components/BudgetMarginCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'AI Budget, Break-Even & SaaS Margin Calculator';
const PAGE_DESC = clampMetaDescription(
  'Calculate 30-day LLM API budget capacity, API vs. subscription break-even volume, and per-seat SaaS gross margins across verified model rates.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/budget-margin-calculator',
});

export default function BudgetMarginCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/budget-margin-calculator',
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
            name: 'Budget & SaaS Margin Calculator',
            item: 'https://promptbill.online/tools/budget-margin-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/budget-margin-calculator">
      <JsonLd data={jsonLd} />
      <BudgetMarginCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('budget-margin-calculator')} />} />
    </ToolWorkspace>
  );
}
