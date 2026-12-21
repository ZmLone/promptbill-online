import { SiteShell } from '@/components/SiteShell';
import { WorkspaceAlerts } from '@/components/WorkspaceAlerts';
import { getIncludedCatalogModels, getModelLifecycleKey } from '@/lib/catalog';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Model alerts',
  description: 'Opt in to in-app alerts for catalog deprecations affecting watched models.',
  path: '/alerts',
});

export default function Page() {
  const models = getIncludedCatalogModels();
  const deprecatedSlugs = models.filter(model => {
    const status = getModelLifecycleKey(model);
    return status === 'deprecated' || status === 'retired';
  }).map(model => model.slug);
  const events = buildCatalogTimeline(models).filter(event => event.category === 'deprecation');

  return <SiteShell title="Model alerts" currentPath="/alerts" subtitle="YOUR WORKSPACE">
    <WorkspaceAlerts events={events} deprecatedSlugs={deprecatedSlugs} />
  </SiteShell>;
}
