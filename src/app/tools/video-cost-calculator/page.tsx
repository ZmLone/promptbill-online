import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getMultimodalCatalogModels } from '@/lib/multimodalToolData';
import VideoCostCalculatorClient from '@/components/VideoCostCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = getMultimodalCatalogModels('video');
const PAGE_TITLE = 'Video Generation Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Estimate AI video generation costs across Google Gemini Omni, Genie 4, FLUX.3 Video, and Runway Gen-4 models using verified per-second schedules, resolution tiers, and minimum duration rules.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/video-cost-calculator',
});

export default function VideoCostCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/video-cost-calculator',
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
            item: 'https://promptbill.online/tools/video-cost-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/video-cost-calculator">
      <JsonLd data={jsonLd} />
      <VideoCostCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('video-cost-calculator')} />} />
    </ToolWorkspace>
  );
}
