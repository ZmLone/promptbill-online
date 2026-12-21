import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { buildToolModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({
  title: 'Catalog updates',
  description: 'Browse model launches, price moves, endpoint additions and other catalog changes. Filter updates for the models you follow.',
  path: '/updates',
});

export default function Page() {
  const models = getIncludedCatalogModels();
  const watchable = models.filter(model => model.modality === 'text' && model.pricingUnit === 'per_1m_tokens');
  return <SiteShell title="Catalog updates" subtitle="YOUR WORKSPACE" currentPath="/updates">
    <PersonalWorkspace models={buildToolModelData(watchable)} view="updates" events={buildCatalogTimeline(models)} />
  </SiteShell>;
}
