import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '../../../components/SiteShell';
import { ALL_MODELS } from '../../../lib/catalog';
import { getUniqueProviders, slugifyProvider } from '../../../lib/hubs';
import { computeDerivedMetrics, REGISTRY_SNAPSHOT } from '../../../lib/modelRegistry';

export const dynamicParams = false;

type ProviderModel = {
  slug: string;
  name: string;
  provider?: string;
  modality?: string;
  modalities?: string[];
  bestFor?: string;
  notes?: string;
  archived?: boolean;
  score?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  tokPerSec?: number | null;
  contextWindow?: string | number | null;
};

export function generateStaticParams() {
  return getUniqueProviders(ALL_MODELS).map((p) => ({ provider: p.slug }));
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function fmtPrice(val: unknown): string {
  return isFiniteNum(val) ? `$${val.toFixed(2)}` : 'N/A';
}

function fmtContext(ctx: unknown): string {
  if (typeof ctx === 'number' && Number.isFinite(ctx)) {
    return ctx >= 1_000_000 ? `${(ctx / 1_000_000).toFixed(2)}M` : `${Math.round(ctx / 1000)}K`;
  }
  if (typeof ctx === 'string' && ctx.trim().length > 0) {
    return ctx.trim();
  }
  return '—';
}

function getProviderModels(providerSlug: string): ProviderModel[] {
  return (ALL_MODELS as ProviderModel[])
    .filter((m) => !m.archived && slugifyProvider(String(m.provider || '')) === providerSlug)
    .sort((a, b) => (isFiniteNum(b.score) ? b.score : -1) - (isFiniteNum(a.score) ? a.score : -1));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ provider: string }>;
}): Promise<Metadata> {
  const { provider: providerSlug } = await params;
  const prov = getUniqueProviders(ALL_MODELS).find((p) => p.slug === providerSlug);
  if (!prov) {
    return { title: 'Provider Not Found | PromptBill' };
  }

  const models = getProviderModels(providerSlug);
  const pricedInputs = models.map((m) => m.inputPer1M).filter(isFiniteNum);
  const minInput = pricedInputs.length > 0 ? Math.min(...pricedInputs) : null;

  const title = `${prov.name} LLM API Pricing, Models & Benchmarks | PromptBill`;
  const description =
    minInput !== null
      ? `Compare all ${models.length} ${prov.name} models on PromptBill starting at ${fmtPrice(minInput)}/1M input tokens. View output pricing, context windows, tok/s speed, and benchmark scores.`
      : `Compare all ${models.length} tracked ${prov.name} models on PromptBill—input/output token rates per 1M tokens, context windows, benchmark scores, and throughput (tok/s).`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://promptbill.online/providers/${prov.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://promptbill.online/providers/${prov.slug}`,
      siteName: 'PromptBill',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
  };
}

export default async function ProviderHubPage({
  params,
}: {
  params: Promise<{ provider: string }>;
}) {
  const { provider: providerSlug } = await params;
  const providers = getUniqueProviders(ALL_MODELS);
  const currentProv = providers.find((p) => p.slug === providerSlug);
  if (!currentProv) notFound();

  const matchingModels = getProviderModels(providerSlug);

  const scoredModels = matchingModels.filter((m) => isFiniteNum(m.score));
  const topModel = scoredModels[0] ?? null;

  const inputPrices = matchingModels.map((m) => m.inputPer1M).filter(isFiniteNum);
  const outputPrices = matchingModels.map((m) => m.outputPer1M).filter(isFiniteNum);

  const cheapestInputModel = [...matchingModels]
    .filter((m) => isFiniteNum(m.inputPer1M))
    .sort((a, b) => (a.inputPer1M as number) - (b.inputPer1M as number))[0] ?? null;

  const fastestModel = [...matchingModels]
    .filter((m) => isFiniteNum(m.tokPerSec))
    .sort((a, b) => (b.tokPerSec as number) - (a.tokPerSec as number))[0] ?? null;

  const blendedValues = matchingModels
    .map((m) =>
      computeDerivedMetrics(
        isFiniteNum(m.score) ? m.score : null,
        isFiniteNum(m.inputPer1M) ? m.inputPer1M : null,
        isFiniteNum(m.outputPer1M) ? m.outputPer1M : null,
        isFiniteNum(m.tokPerSec) ? m.tokPerSec : null
      ).blendedPricePer1M
    )
    .filter(isFiniteNum);

  const avgBlended =
    blendedValues.length > 0
      ? blendedValues.reduce((sum, v) => sum + v, 0) / blendedValues.length
      : null;

  const minInput = inputPrices.length > 0 ? Math.min(...inputPrices) : null;
  const maxInput = inputPrices.length > 0 ? Math.max(...inputPrices) : null;
  const minOutput = outputPrices.length > 0 ? Math.min(...outputPrices) : null;
  const maxOutput = outputPrices.length > 0 ? Math.max(...outputPrices) : null;

  const faqs = [
    {
      question: `How many ${currentProv.name} models are tracked on PromptBill?`,
      answer: `PromptBill tracks ${matchingModels.length} active ${currentProv.name} models as of ${REGISTRY_SNAPSHOT.generatedMonthYear}, including per-1M-token pricing, context windows, throughput (tok/s), and benchmark scores where available.`,
    },
    {
      question: `What is the lowest-cost ${currentProv.name} API model by input token price?`,
      answer: cheapestInputModel
        ? `${cheapestInputModel.name} has the lowest listed input rate at ${fmtPrice(cheapestInputModel.inputPer1M)} per 1M tokens (${fmtPrice(cheapestInputModel.outputPer1M)} per 1M output tokens).`
        : `Input pricing for ${currentProv.name} models is updated directly from catalog entries on PromptBill.`,
    },
    {
      question: `Which ${currentProv.name} model has the highest benchmark score listed?`,
      answer: topModel && isFiniteNum(topModel.score)
        ? `${topModel.name} leads the ${currentProv.name} catalog with a benchmark score of ${topModel.score.toFixed(1)} at ${fmtPrice(topModel.inputPer1M)} / ${fmtPrice(topModel.outputPer1M)} per 1M tokens.`
        : `Benchmark scores for ${currentProv.name} models are displayed on each model card and comparison table when published.`,
    },
    {
      question: `What is the typical API token price range for ${currentProv.name}?`,
      answer:
        minInput !== null && maxInput !== null && minOutput !== null && maxOutput !== null
          ? `${currentProv.name} input rates range from ${fmtPrice(minInput)} to ${fmtPrice(maxInput)} per 1M tokens, and output rates range from ${fmtPrice(minOutput)} to ${fmtPrice(maxOutput)} per 1M tokens.`
          : `Token pricing varies by ${currentProv.name} model tier and modality; see the comparison table below for per-model rates.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `https://promptbill.online/providers/${currentProv.slug}#webpage`,
        url: `https://promptbill.online/providers/${currentProv.slug}`,
        name: `${currentProv.name} LLM Models, API Pricing & Benchmarks`,
        description: `Catalog, token pricing, and benchmark comparison for ${currentProv.name} models tracked on PromptBill.`,
        dateModified: REGISTRY_SNAPSHOT.lastModifiedIso ?? undefined,
        isPartOf: {
          '@type': 'WebSite',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
            { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
            {
              '@type': 'ListItem',
              position: 3,
              name: currentProv.name,
              item: `https://promptbill.online/providers/${currentProv.slug}`,
            },
          ],
        },
      },
      {
        '@type': 'ItemList',
        '@id': `https://promptbill.online/providers/${currentProv.slug}#itemlist`,
        name: `${currentProv.name} Models`,
        numberOfItems: matchingModels.length,
        itemListElement: matchingModels.slice(0, 50).map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };

  return (
    <SiteShell
      title={`${currentProv.name} Models, Pricing & Benchmarks`}
      subtitle={`promptbill.online/providers/${currentProv.slug} · ${matchingModels.length} Tracked Models · Snapshot: ${REGISTRY_SNAPSHOT.generatedMonthYear}`}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="space-y-8 pb-16">
        {/* Overview & Provider Switcher */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 ring-1 ring-emerald-200">
                Provider Directory &amp; API Rates
              </span>
              <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                {currentProv.name} Overview
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href="/models"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
              >
                ← All Models
              </Link>
              <Link
                href="/calculator"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
              >
                Cost Calculator
              </Link>
              <Link
                href="/compare"
                className="rounded-xl bg-emerald-800 px-3.5 py-2 font-semibold text-white hover:bg-emerald-900 transition-colors"
              >
                Compare Models
              </Link>
            </div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">
            PromptBill tracks <strong>{matchingModels.length}</strong> active{' '}
            <strong>{currentProv.name}</strong> models with per-1M-token input and output rates,
            context window sizes, throughput (<span className="font-mono text-xs">tok/s</span>),
            and benchmark scores.
            {minInput !== null && maxInput !== null
              ? ` Listed input pricing spans ${fmtPrice(minInput)} to ${fmtPrice(maxInput)} per 1M tokens`
              : ''}
            {minOutput !== null && maxOutput !== null
              ? `, and output pricing spans ${fmtPrice(minOutput)} to ${fmtPrice(maxOutput)} per 1M tokens.`
              : '.'}
          </p>

          {/* Key Provider Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Lowest Input Rate
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-slate-900">
                {cheapestInputModel ? fmtPrice(cheapestInputModel.inputPer1M) : 'N/A'}
                <span className="text-xs font-normal text-slate-500"> / 1M</span>
              </div>
              <div className="mt-1 truncate text-xs text-slate-600">
                {cheapestInputModel ? cheapestInputModel.name : 'No pricing listed'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Top Benchmark
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-emerald-800">
                {topModel && isFiniteNum(topModel.score) ? topModel.score.toFixed(1) : 'N/A'}
              </div>
              <div className="mt-1 truncate text-xs text-slate-600">
                {topModel ? topModel.name : 'No score listed'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Fastest Throughput
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-teal-800">
                {fastestModel && isFiniteNum(fastestModel.tokPerSec)
                  ? `${fastestModel.tokPerSec} t/s`
                  : 'N/A'}
              </div>
              <div className="mt-1 truncate text-xs text-slate-600">
                {fastestModel ? fastestModel.name : 'Speed not listed'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Avg. Blended (3:1)
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-slate-900">
                {avgBlended !== null ? `${fmtPrice(avgBlended)}` : 'N/A'}
                <span className="text-xs font-normal text-slate-500"> / 1M</span>
              </div>
              <div className="mt-1 truncate text-xs text-slate-600">
                Across {blendedValues.length} priced models
              </div>
            </div>
          </div>

          {/* All Providers Filter Pills */}
          <div className="pt-2 border-t border-slate-100">
            <div className="mb-2 text-xs font-semibold text-slate-500">
              Switch Provider ({providers.length} total):
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {providers.map((p) => (
                <Link
                  key={p.slug}
                  href={`/providers/${p.slug}`}
                  className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                    p.slug === currentProv.slug
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.name} ({p.count})
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Model Cards Grid */}
        <section aria-label={`${currentProv.name} model cards`} className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-lg font-extrabold text-slate-900">
              {currentProv.name} Models ({matchingModels.length})
            </h2>
            <span className="text-xs text-slate-500">
              Sorted by benchmark score · Click any model for full specs
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {matchingModels.map((m) => (
              <Link
                key={m.slug}
                href={`/models/${m.slug}`}
                className="group rounded-3xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-600 hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                      {m.name}
                    </h3>
                    {isFiniteNum(m.score) ? (
                      <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-900 ring-1 ring-emerald-200">
                        {m.score.toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {m.bestFor || m.notes || `${currentProv.name} model tracked on PromptBill.`}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 font-mono text-xs text-slate-700">
                  <span>
                    {fmtPrice(m.inputPer1M)} / {fmtPrice(m.outputPer1M)}
                  </span>
                  <span className="text-teal-800 font-semibold">
                    {fmtContext(m.contextWindow)} · {isFiniteNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Full Pricing & Specs Comparison Table (SEO + Fast Scanning) */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {currentProv.name} Pricing &amp; Specs Table
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Side-by-side per-1M-token input and output rates, context window, throughput, and score.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                  <th className="py-3 pr-4 font-semibold">Model</th>
                  <th className="py-3 px-3 font-semibold">Input / 1M</th>
                  <th className="py-3 px-3 font-semibold">Output / 1M</th>
                  <th className="py-3 px-3 font-semibold">Context</th>
                  <th className="py-3 px-3 font-semibold">Speed</th>
                  <th className="py-3 pl-3 font-semibold text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matchingModels.map((m) => (
                  <tr key={m.slug} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      <Link href={`/models/${m.slug}`} className="hover:text-emerald-800 underline-offset-2 hover:underline">
                        {m.name}
                      </Link>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {fmtPrice(m.inputPer1M)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {fmtPrice(m.outputPer1M)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {fmtContext(m.contextWindow)}
                    </td>
                    <td className="py-3 px-3 font-mono text-teal-800 whitespace-nowrap">
                      {isFiniteNum(m.tokPerSec) ? `${m.tokPerSec} tok/s` : '—'}
                    </td>
                    <td className="py-3 pl-3 font-mono font-bold text-slate-900 text-right whitespace-nowrap">
                      {isFiniteNum(m.score) ? m.score.toFixed(1) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* GEO FAQ Section */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900">
            Frequently Asked Questions — {currentProv.name} API &amp; Pricing
          </h2>
          <div className="divide-y divide-slate-100">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <h3 className="text-sm font-bold text-slate-900">{faq.question}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
