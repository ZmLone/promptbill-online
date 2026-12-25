import { SiteShell } from '@/components/SiteShell';
import { Workloads } from '@/components/Workloads';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({title: 'Saved AI Workloads', description: 'Save application usage assumptions and revisit estimated monthly API costs.', path: '/workloads', robotsIndex: false});
export default function Page() {
  const models = getIncludedCatalogModels().filter(m => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens');
  return <SiteShell title="Your AI workloads" subtitle="PLAN YOUR API SPEND" currentPath="/workloads">
    <Workloads models={buildToolModelData(models)} />
  </SiteShell>;
}
