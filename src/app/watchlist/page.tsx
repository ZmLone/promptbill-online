import { SiteShell } from '@/components/SiteShell';
import { PersonalWorkspace } from '@/components/PersonalWorkspace';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { buildToolModelData } from '@/lib/toolModelData';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title: 'Your model watchlist', description: 'Track your models, saved workloads and changes to catalog pricing.', path: '/watchlist'});
export default function Page(){
 const models=getIncludedCatalogModels().filter(m=>m.modality==='text'&&m.pricingUnit==='per_1m_tokens');
 return <SiteShell title="Your model watchlist" subtitle="YOUR WORKSPACE" currentPath="/watchlist"><PersonalWorkspace models={buildToolModelData(models)} view="watchlist"/></SiteShell>;
}
