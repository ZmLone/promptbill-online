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
  const activeCount = directoryModels.filter((m) => m.isActiveLifecycle).length;
  const labCount = new Set(directoryModels.map((m) => m.providerSlug)).size;
  const hostCount = new Set(
    directoryModels.flatMap((m) => m.servingHosts.map((h) => h.slug)),
  ).size;
  const verifiedCount = directoryModels.filter((m) => m.evidenceStatus === 'verified').length;
  const freeOfferCount = directoryModels.filter((m) => m.hasVerifiedFreeOffer).length;
  const lowestPaidOutput = activeModels.reduce<number | null>((lowest, model) => {
    const price = model.outputPer1M;
    return typeof price === 'number' && price > 0 && (lowest === null || price < lowest)
      ? price
      : lowest;
  }, null);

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
      <div className="min-w-0 space-y-5">
        <JsonLd data={jsonLd} />

        {/* Editorial Page Header */}
        <header className="flex flex-col gap-4 border-b border-[var(--pb-border)] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="pb-eyebrow">Model Intelligence Catalog</p>
            <h1
              data-hero-heading="true"
              className="mt-1.5 text-[clamp(1.625rem,2.6vw,2.125rem)] font-semibold leading-tight tracking-[-0.03em] text-[var(--pb-ink)]"
            >
              Model directory
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--pb-ink-muted)]">
              Browse {activeModels.length} canonical models across {labCount} creator labs. Filter
              by verified API pricing, context window, modalities, capabilities, and benchmarks, or
              select models to compare side by side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link prefetch={false} href="/tools/llm-selector" className="pb-btn-secondary pb-btn-sm">
              LLM Selector
            </Link>
            <Link prefetch={false} href="/compare" className="pb-btn-secondary pb-btn-sm">
              Compare
            </Link>
            <Link prefetch={false} href="/leaderboard" className="pb-btn-primary pb-btn-sm">
              Leaderboard →
            </Link>
          </div>
        </header>

        {/* Real Catalog Telemetry Strip */}
        <section aria-label="Catalog summary statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Tracked Models
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {directoryModels.length}
            </p>
            <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              {activeCount} active lifecycle
            </p>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Creator Labs
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {labCount}
            </p>
            <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              {hostCount} serving API hosts
            </p>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Verified Records
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-verified)]">
              {verifiedCount}
            </p>
            <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              {Math.round((verifiedCount / Math.max(1, directoryModels.length)) * 100)}% verified evidence
            </p>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Lowest Paid Output
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {lowestPaidOutput !== null ? formatCurrency(lowestPaidOutput) : '—'}
              <span className="ml-1 font-sans text-xs font-normal text-[var(--pb-ink-muted)]">
                /1M
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              {freeOfferCount > 0 ? `+ ${freeOfferCount} verified free offers` : 'USD per 1M output tokens'}
            </p>
          </div>
        </section>

        {/* Analytical Directory Workspace */}
        <ModelsDirectoryClient models={directoryModels} />

        {/* Methodology & Key Facts Footer */}
        <section
          data-key-facts="true"
          aria-labelledby="models-method-heading"
          className="pb-panel px-5 py-5 sm:px-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-3xl">
              <h2
                id="models-method-heading"
                className="text-sm font-semibold text-[var(--pb-ink)]"
              >
                How this directory is organized
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--pb-ink-muted)] sm:text-sm">
                PromptBill tracks each model under its canonical creator lab and model identity.
                Hosting providers and gateways are listed separately, so a route or API host does
                not replace the lab that created the model. Pricing is shown in USD per 1M tokens
                when available; context limits and supported input modalities are normalized for
                comparison.
              </p>
            </div>
            <Link prefetch={false} href="/methodology" className="pb-btn-secondary pb-btn-sm shrink-0 self-start sm:self-center">
              Methodology →
            </Link>
          </div>
          <nav
            aria-label="Curated rankings and price tiers"
            className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--pb-border)] pt-4 text-xs font-medium text-[var(--pb-ink-muted)]"
          >
            <Link prefetch={false} href="/best/coding-llms" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              Coding LLMs
            </Link>
            <Link prefetch={false} href="/best/reasoning-llms" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              Reasoning LLMs
            </Link>
            <Link prefetch={false} href="/best/high-context-models" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              High-context models
            </Link>
            <Link prefetch={false} href="/best/cheapest-rag-models" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              Cheapest RAG models
            </Link>
            <Link prefetch={false} href="/tiers/flagship-reasoning" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              Flagship reasoning tier
            </Link>
            <Link prefetch={false} href="/tiers/high-throughput-speed" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              High-throughput speed tier
            </Link>
            <Link prefetch={false} href="/tiers/under-1-dollar-per-1m" className="hover:text-[var(--pb-ink)] underline underline-offset-2">
              Under $1/1M output tier
            </Link>
          </nav>
        </section>
      </div>
    </ProductionAppShell>
  );
}
