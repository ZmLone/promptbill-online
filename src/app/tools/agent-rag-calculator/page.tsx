import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import type { Metadata } from 'next';
import { pageMetadata, clampMetaDescription } from '@/lib/seo';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import AgentRagCalculatorClient from '@/components/AgentRagCalculatorClient';
import { JsonLd } from '@/components/JsonLd';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Agent, Chatbot & RAG Cost Calculator';
const PAGE_DESC = clampMetaDescription(
  'Estimate multi-turn chatbot, RAG retrieval, and tool-using AI agent API costs with growing conversation history, prefix caching, and peak context-window fit.'
);

export const metadata: Metadata = pageMetadata({
  title: PAGE_TITLE,
  description: PAGE_DESC,
  path: '/tools/agent-rag-calculator',
});

export default function AgentRagCalculatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `PromptBill ${PAGE_TITLE}`,
        url: 'https://promptbill.online/tools/agent-rag-calculator',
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
            item: 'https://promptbill.online/tools/agent-rag-calculator',
          },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/agent-rag-calculator">
      <JsonLd data={jsonLd} />
      <AgentRagCalculatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('agent-rag-calculator')} />} />
    </ToolWorkspace>
  );
}
