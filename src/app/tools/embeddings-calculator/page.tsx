import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getMultimodalCatalogModels } from '@/lib/multimodalToolData';
import EmbeddingsCalculatorClient from '@/components/EmbeddingsCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = getMultimodalCatalogModels('embeddings');
const PAGE_TITLE = 'Embeddings API Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Calculate one-time corpus indexing, recurring re-indexing, real-time query embedding costs, and verified Batch API discounts across OpenAI, Google, Mistral AI, and Voyage AI embedding models.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/embeddings-calculator',
});

export default function EmbeddingsCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/embeddings-calculator',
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
            item: 'https://promptbill.online/tools/embeddings-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/embeddings-calculator">
      <JsonLd data={jsonLd} />
      <EmbeddingsCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('embeddings-calculator')} />} />
    </ToolWorkspace>
  );
}
