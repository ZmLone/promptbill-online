import type { Metadata } from 'next';
import { ProductionAppShell } from '../../components/shell/ProductionAppShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { JsonLd } from '../../components/JsonLd';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../lib/catalog';
import { buildDirectoryModel } from '../../lib/discoveryProjections';
import type { DirectoryModel } from '../../lib/modelDirectory';
import { formatCurrency } from '../../lib/pricingEngine';
import { pageMetadata } from '@/lib/seo';

// Same inclusion rule as the slim index + homepage, so /models, the
// homepage hero, and search all report one consistent model count.
const activeModels = getIncludedCatalogModels();
const directoryModels: DirectoryModel[] = activeModels.map(buildDirectoryModel);

export async function generateMetadata(): Promise<Metadata> {
  const lowestOutputPrice = activeModels.reduce<number | null>((lowest, model) => {
    const price = model.outputPer1M;
    return typeof price === 'number' && price > 0 && (lowest === null || price < lowest)
      ? price
      : lowest;
  }, null);
  const description = `Browse all ${activeModels.length} AI models by provider, modality, status, and capability, with live API pricing per 1M tokens${
    lowestOutputPrice === null ? '.' : ` from ${formatCurrency(lowestOutputPrice)} output, context windows, and benchmark scores.`
  }`;

  return pageMetadata({
    title: 'AI Models Directory — LLMs & API Prices',
    description,
    path: '/models',
    ogImage: 'https://promptbill.online/api/og/race?view=models',
  });
}

export default function ModelsPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': 'https://promptbill.online/models#collection',
        url: 'https://promptbill.online/models',
        name: `AI Models Directory (${activeModels.length} Models) | PromptBill`,
        description: `Browse ${activeModels.length} AI models by creator lab, input modality, lifecycle status, capability, context, and API pricing per 1M tokens — including active, preview, deprecated, retired and superseded models.`,
        inLanguage: 'en-US',
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        mainEntity: { '@id': 'https://promptbill.online/models#itemlist' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/models#itemlist',
        name: 'Tracked AI Models Directory',
        numberOfItems: activeModels.length,
        itemListElement: activeModels.slice(0, 100).map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
    ],
  };

  return (
    <ProductionAppShell currentPath="/models">
      <div className="min-w-0">
        <JsonLd data={jsonLd} />
        <header className="catalog-heading">
          <div>
            <h1 data-hero-heading="true">Model directory</h1>
            <p>Browse {activeModels.length} models. Select two to compare prices and capabilities.</p>
          </div>
          <Link prefetch={false} href="/leaderboard">View leaderboard →</Link>
        </header>

        <ModelsDirectoryClient models={directoryModels} />

        <section
          data-geo-facts="true"
          className="border-t border-slate-200 px-2 py-8 sm:px-4 sm:py-10"
        >
          <div className="mx-auto max-w-3xl text-center">
            <h2 id="models-method-heading" className="text-sm font-semibold text-slate-900">
              How this directory is organized
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              PromptBill tracks each model under its canonical creator lab and model identity.
              Hosting providers and gateways are listed separately, so a route or API host does not
              replace the lab that created the model. Pricing is shown in USD per 1M tokens when
              available; context limits and supported input modalities are normalized for comparison.
            </p>
          </div>
        </section>
      </div>
    </ProductionAppShell>
  );
}
