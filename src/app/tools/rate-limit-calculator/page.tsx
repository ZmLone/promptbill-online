import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildRateLimitToolModelData } from '@/lib/toolModelData';
import RateLimitCalculatorClient from '@/components/RateLimitCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = buildRateLimitToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'LLM Rate-Limit, Throughput & Concurrency Calculator';
const PAGE_DESC = clampMetaDescription(
  'Calculate peak RPM, TPM, daily RPD utilization, end-to-end latency, Little Law concurrency, worker slots, and API spend across AI models.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/rate-limit-calculator',
});

export default function RateLimitCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/rate-limit-calculator',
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
            item: 'https://promptbill.online/tools/rate-limit-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/rate-limit-calculator">
      <JsonLd data={jsonLd} />
      <RateLimitCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('rate-limit-calculator')} />} />
    </ToolWorkspace>
  );
}
