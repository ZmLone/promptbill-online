import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { ALL_MODELS } from '../../lib/catalog';
import { formatCurrency } from '../../lib/pricingEngine';

const activeModels = ALL_MODELS.filter((model) => !model.archived);

export async function generateMetadata(): Promise<Metadata> {
  const lowestOutputPrice = activeModels
    .map((model) => model.outputPer1M)
    .filter((price): price is number => typeof price === 'number' && price > 0)
    .sort((a, b) => a - b)[0];
  const description = `Browse ${activeModels.length} AI models by creator lab, input modality, capability, context, and API pricing per 1M tokens${
    lowestOutputPrice === undefined ? '.' : `, from ${formatCurrency(lowestOutputPrice)} output.`
  }`;

  return {
    title: `AI Models Directory (${activeModels.length} Models)`,
    description,
    alternates: { canonical: 'https://promptbill.online/models' },
    openGraph: {
      title: 'AI Models Directory | PromptBill',
      description,
      url: 'https://promptbill.online/models',
      siteName: 'PromptBill',
      type: 'website',
    },
  };
}

export default function ModelsPage() {
  return (
    <SiteShell hidePageHeader fullBleed>
      <div className="min-h-screen">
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

        <ModelsDirectoryClient models={activeModels} />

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
