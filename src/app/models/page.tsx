import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { JsonLd } from '../../components/JsonLd';
import { getIncludedCatalogModels } from '../../lib/catalog';
import type { DirectoryModel } from '../../lib/modelDirectory';
import { normalizeModelModalities } from '../../lib/modelTypes';
import { formatCurrency } from '../../lib/pricingEngine';

// Same inclusion rule as the slim index + homepage, so /models, the
// homepage hero, and search all report one consistent model count.
const activeModels = getIncludedCatalogModels();
const directoryModels: DirectoryModel[] = activeModels.map((model) => {
  const description = [model.name, model.family, model.bestFor, model.notes]
    .filter((value): value is string => Boolean(value))
    .join(' ')
    .toLowerCase();

  return {
    id: model.id,
    slug: model.slug,
    name: model.name,
    provider: model.provider,
    providerSlug: model.providerSlug,
    modalities: normalizeModelModalities(model.modalities, model.modality),
    contextWindow: model.contextWindow,
    maxOutputTokens: model.maxOutputTokens,
    pricingUnit: model.pricingUnit,
    inputPer1M: model.inputPer1M,
    outputPer1M: model.outputPer1M,
    hostingProviderCount: model.hostingEndpoints.length,
    reasoning:
      model.re !== null || /\b(reason(?:ing)?|thinking)\b/.test(description),
    toolCall:
      /\b(tool[- ]?(?:call|use|calling)|function[- ]?call|agentic)\b/.test(description),
    structuredOutput:
      /\b(structured[- ]output|json[- ]mode|json[- ]schema)\b/.test(description),
  };
});

export async function generateMetadata(): Promise<Metadata> {
  const lowestOutputPrice = activeModels.reduce<number | null>((lowest, model) => {
    const price = model.outputPer1M;
    return typeof price === 'number' && price > 0 && (lowest === null || price < lowest)
      ? price
      : lowest;
  }, null);
  const title = `AI Models Directory (${activeModels.length} Models)`;
  const description = `Browse ${activeModels.length} AI models by creator lab, input modality, capability, context, and API pricing per 1M tokens${
    lowestOutputPrice === null ? '.' : `, from ${formatCurrency(lowestOutputPrice)} output.`
  }`;

  return {
    title,
    description,
    alternates: { canonical: 'https://promptbill.online/models' },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: 'https://promptbill.online/models',
      siteName: 'PromptBill',
      type: 'website',
      images: [
        {
          url: 'https://promptbill.online/api/og/race?view=models',
          width: 1200,
          height: 630,
          alt: 'PromptBill AI Models Directory',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: ['https://promptbill.online/api/og/race?view=models'],
    },
  };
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
        description: `Browse ${activeModels.length} AI models by creator lab, input modality, capability, context, and API pricing per 1M tokens.`,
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
    <SiteShell hidePageHeader fullBleed>
      <div className="min-h-screen">
        <JsonLd data={jsonLd} />
        <header className="border-b border-slate-200/80 bg-white/70 px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
          <div className="mx-auto w-full max-w-[1800px]">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              PromptBill / Models
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-slate-950 sm:text-5xl">
              Model directory
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Explore canonical models across creator labs and compare their hosting, capabilities,
              input modalities, context limits, and per-token pricing.
            </p>
          </div>
        </header>

        <ModelsDirectoryClient models={directoryModels} />

        <section
          data-geo-facts="true"
          aria-labelledby="models-method-heading"
          className="border-t border-slate-200/80 bg-white/55 px-4 py-10 sm:px-8 lg:px-12"
        >
          <div className="mx-auto max-w-[1800px]">
            <h2 id="models-method-heading" className="text-sm font-semibold text-slate-900">
              How this directory is organized
            </h2>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">
              PromptBill tracks each model under its canonical creator lab and model identity.
              Hosting providers and gateways are listed separately, so a route or API host does not
              replace the lab that created the model. Pricing is shown in USD per 1M tokens when
              available; context limits and supported input modalities are normalized for comparison.
            </p>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
