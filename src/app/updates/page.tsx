import { WorkspaceFrame } from '@/components/workspace/WorkspaceFrame';
import { WorkspaceWatchlist } from '@/components/WorkspaceWatchlist';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { buildWorkspaceWatchData } from '@/lib/toolModelData';
import { JsonLd } from '@/components/JsonLd';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({
  title: 'Catalog updates',
  description: 'Browse model launches, price moves, endpoint additions and other catalog changes. Filter updates for the models you follow.',
  path: '/updates',
});

const updatesJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': 'https://promptbill.online/updates#webpage',
  url: 'https://promptbill.online/updates',
  name: 'Catalog updates | PromptBill',
  description: 'Browse model launches, price moves, endpoint additions and other catalog changes.',
  isPartOf: { '@id': 'https://promptbill.online/#website' },
};

export default function Page() {
  const models = getIncludedCatalogModels();
  return <WorkspaceFrame page="updates" title="Catalog updates"
    description="Browse dated changes to models, prices and endpoints, with links to the underlying evidence.">
    <JsonLd data={updatesJsonLd} />
    <WorkspaceWatchlist models={buildWorkspaceWatchData(models)} view="updates" events={buildCatalogTimeline(models)} />
  </WorkspaceFrame>;
}
