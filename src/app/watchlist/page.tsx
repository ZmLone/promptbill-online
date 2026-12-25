import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildWorkspaceModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title: 'Your model watchlist', description: 'Track your models, saved workloads and changes to catalog pricing.', path: '/watchlist', robotsIndex: false});
export default function Page(){
 const models=getIncludedCatalogModels();
 return <SiteShell title="Your model watchlist" subtitle="YOUR WORKSPACE" currentPath="/watchlist"><PersonalWorkspace models={buildWorkspaceModelData(models)} view="watchlist"/></SiteShell>;
}
