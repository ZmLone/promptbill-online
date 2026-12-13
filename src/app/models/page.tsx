import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { JsonLd } from '../../components/JsonLd';
import Link from 'next/link';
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
    <SiteShell currentPath="/models" hidePageHeader fullBleed>
      <div className="min-h-screen">
        <JsonLd data={jsonLd} />
        <header className="border-b border-slate-200 bg-white px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
          <div className="mx-auto w-full max-w-[1800px]">
            <nav aria-label="Breadcrumb" className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <Link href="/" className="inline-flex min-h-[40px] items-center hover:text-slate-900">Home</Link>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900" aria-current="page">Models</span>
            </nav>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              PromptBill / Models · {activeModels.length} actively-tracked models
            </p>
            <h1 className="mt-2 text-[28px] font-semibold tracking-tight text-slate-950 sm:text-[36px]">
              Model directory
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Explore {activeModels.length} actively-tracked models across creator labs — compare
              hosting, capabilities, input modalities, context limits, and per-token pricing.
              Deprecated or superseded models redirect to their successor.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <Link href="/leaderboard" className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50">Leaderboard →</Link>
              <Link href="/compare" className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50">Compare Models →</Link>
              <Link href="/pricing" className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50">API Pricing →</Link>
              <Link href="/#community-playground" className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50">Try Model Playground →</Link>
            </div>
          </div>
        </header>

        <ModelsDirectoryClient models={directoryModels} />

        <section
          data-geo-facts="true"
          className="border-t border-slate-200 bg-white px-4 py-8 sm:px-8 sm:py-10 lg:px-12"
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
