import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getMultimodalCatalogModels } from '@/lib/multimodalToolData';
import ImageCostCalculatorClient from '@/components/ImageCostCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = getMultimodalCatalogModels('image');
const PAGE_TITLE = 'Image Generation Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Estimate AI image generation and image editing costs across Google Gemini Image, OpenAI GPT Image, and Black Forest Labs FLUX models using verified per-image, per-megapixel, and token schedules.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/image-cost-calculator',
});

export default function ImageCostCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/image-cost-calculator',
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
            item: 'https://promptbill.online/tools/image-cost-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/image-cost-calculator">
      <JsonLd data={jsonLd} />
      <ImageCostCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('image-cost-calculator')} />} />
    </ToolWorkspace>
  );
}
