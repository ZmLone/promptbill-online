import { WorkspaceFrame } from '@/components/workspace/WorkspaceFrame';
import { WorkspaceWatchlist } from '@/components/WorkspaceWatchlist';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildWorkspaceWatchData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title: 'Your model watchlist', description: 'Track your models, saved workloads and changes to catalog pricing.', path: '/watchlist', robotsIndex: false});
export default function Page(){
 const models=getIncludedCatalogModels();
 return <WorkspaceFrame page="watchlist" title="Your model watchlist"
    description="Follow model rates and compare catalog prices with your saved snapshots."><WorkspaceWatchlist models={buildWorkspaceWatchData(models)} view="watchlist"/></WorkspaceFrame>;
}
