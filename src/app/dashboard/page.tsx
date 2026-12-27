import '@/components/tools/workbench.css';
import Link from 'next/link';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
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
  robotsIndex: false,
});

export default function Page() {
  const models = getIncludedCatalogModels();
  const releases = buildCatalogTimeline(models).filter(event => event.category === 'launch');
  const alternativeChanges = buildCatalogAlternativeChanges(models);
  return (
    <ProductionAppShell
      currentPath="/dashboard"
      pageTitle="Your PromptBill dashboard"
      pageSubtitle="Review saved workloads, budget warnings and watched models from this browser."
      pageActions={
        <>
          <Link prefetch={false} href="/models" className="pb-btn-secondary pb-btn-sm">
            Browse Models
          </Link>
          <Link prefetch={false} href="/compare" className="pb-btn-primary pb-btn-sm">
            Compare Models
          </Link>
        </>
      }
    >
      <div className="pb-workbench">
        <PersonalWorkspace
          models={buildWorkspaceModelData(models)}
          view="dashboard"
          releases={releases}
          alternativeChanges={alternativeChanges}
        />
      </div>
    </ProductionAppShell>
  );
}
