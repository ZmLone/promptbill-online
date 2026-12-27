import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { buildToolModelData } from '../../../lib/toolModelData';
import { LazyRoutingSimulatorClient } from '../../../components/LazyRoutingSimulatorClient';
import { JsonLd } from '../../../components/JsonLd';
import { clampMetaDescription } from '../../../lib/seo';

const models = buildToolModelData(getIncludedCatalogModels());
const PAGE_TITLE = 'Hybrid LLM Routing Simulator & Spend Optimizer';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription('Simulate traffic splits between economy and frontier LLMs to lower monthly API token spend, with live per-1M pricing across the PromptBill catalog.');

export const metadata: Metadata = pageMetadata({ title: 'Hybrid LLM Routing Simulator & Spend Optimizer', description: PAGE_DESC, path: '/tools/routing-simulator' });

export default function RoutingSimulatorPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: 'PromptBill Hybrid LLM Routing Simulator',
        url: 'https://promptbill.online/tools/routing-simulator',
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
          { '@type': 'ListItem', position: 3, name: 'Routing Simulator', item: 'https://promptbill.online/tools/routing-simulator' },
        ],
      },
    ],
  };

  return (
    <ToolWorkspace
      path="/tools/routing-simulator"
      title="Hybrid LLM Routing Simulator"
      description="Compare monthly costs when you route simple calls to a secondary model."
    >
      <JsonLd data={jsonLd} />
      <LazyRoutingSimulatorClient models={models} guideSlot={<CalculatorGuideSection guide={getCalculatorGuide('routing-simulator')} />} />
    </ToolWorkspace>
  );
}
