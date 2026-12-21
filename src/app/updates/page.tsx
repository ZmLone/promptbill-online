import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title: 'Changes to your watched models', description: 'Track your models, saved workloads and changes to catalog pricing.', path: '/updates'});
export default function Page(){
 const models=getIncludedCatalogModels().filter(m=>m.modality==='text'&&m.pricingUnit==='per_1m_tokens');
 return <SiteShell title="Changes to your watched models" subtitle="YOUR WORKSPACE" currentPath="/updates"><PersonalWorkspace models={buildToolModelData(models)} view="updates"/></SiteShell>;
}
