import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildCatalogAlternativeChanges } from '@/lib/catalogAlternativeAlerts';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { buildWorkspaceModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Your PromptBill dashboard',
  description: 'Track your models, saved workloads, budget warnings, recent comparisons and catalog changes.',
  path: '/dashboard',
});

export default function Page() {
  const models = getIncludedCatalogModels();
  const releases = buildCatalogTimeline(models).filter(event => event.category === 'launch');
  const alternativeChanges = buildCatalogAlternativeChanges(models);
  return (
    <SiteShell title="Your PromptBill dashboard" subtitle="YOUR WORKSPACE" currentPath="/dashboard">
      <PersonalWorkspace
        models={buildWorkspaceModelData(models)}
        view="dashboard"
        releases={releases}
        alternativeChanges={alternativeChanges}
      />
    </SiteShell>
  );
}
