import { WorkspaceFrame } from '@/components/workspace/WorkspaceFrame';
import { WorkspaceAlerts } from '@/components/WorkspaceAlerts';
import { getIncludedCatalogModels, getModelLifecycleKey, isActivelyTrackedModel } from '@/lib/catalog';
import { buildCatalogAlternativeChanges, getSuccessorAlertSlugs } from '@/lib/catalogAlternativeAlerts';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { buildCatalogPriceChanges } from '@/lib/catalogPriceAlerts';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Model alerts',
  description: 'Opt in to in-app alerts for model deprecations, successor changes, price changes and workload budget crossings.',
  path: '/alerts',
  robotsIndex: false,
});

export default function Page() {
  const models = getIncludedCatalogModels();
  const deprecatedSlugs = models.filter(model => {
    const status = getModelLifecycleKey(model);
    return status === 'deprecated' || status === 'retired';
  }).map(model => model.slug);
  const events = buildCatalogTimeline(models).filter(event => event.category === 'deprecation');

  return <WorkspaceFrame page="alerts" title="Model alerts"
    description="Manage browser-local preferences for changes to your watched models and saved workloads.">
    <WorkspaceAlerts events={events} deprecatedSlugs={deprecatedSlugs}
      emailSlugs={models.filter(isActivelyTrackedModel).map(model => model.slug)} successorAlertSlugs={getSuccessorAlertSlugs(models)}
      priceChanges={buildCatalogPriceChanges(models)} alternativeChanges={buildCatalogAlternativeChanges(models)} />
  </WorkspaceFrame>;
}
