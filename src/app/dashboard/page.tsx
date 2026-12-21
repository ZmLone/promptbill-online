import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildWorkspaceModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title: 'Your PromptBill dashboard', description: 'Track your models, saved workloads and changes to catalog pricing.', path: '/dashboard'});
export default function Page(){
 const models=getIncludedCatalogModels();
 return <SiteShell title="Your PromptBill dashboard" subtitle="YOUR WORKSPACE" currentPath="/dashboard"><PersonalWorkspace models={buildWorkspaceModelData(models)} view="dashboard"/></SiteShell>;
}
