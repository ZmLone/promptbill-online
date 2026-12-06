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

function getProviderModels(providerSlug: string): ProviderModel[] {
  return (ALL_MODELS as ProviderModel[])
    .filter((m) => !m.archived && slugifyProvider(String(m.provider || '')) === providerSlug)
    .sort((a, b) => (isFiniteNum(b.score) ? b.score : -1) - (isFiniteNum(a.score) ? a.score : -1));
}

function getEfficiencyMeta(
  blendedPrice: number | null,
  minBlended: number | null,
  maxBlended: number | null
): {
  label: string;
  percent: number;
  badgeClass: string;
  barClass: string;
} {
  if (blendedPrice === null || minBlended === null || maxBlended === null) {
    return {
      label: 'Standard',
      percent: 50,
      badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
      barClass: 'bg-slate-400',
    };
  }

  if (maxBlended === minBlended) {
    return {
      label: 'Balanced',
      percent: 65,
      badgeClass: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      barClass: 'bg-emerald-600',
    };
  }

  // Lower blended price = higher cost efficiency
  const rawEfficiency = 1 - (blendedPrice - minBlended) / (maxBlended - minBlended);
  const clamped = Math.max(0.12, Math.min(1, rawEfficiency));
  const percent = Math.round(clamped * 100);

  if (percent >= 75) {
    return {
      label: 'High Efficiency',
      percent,
      badgeClass: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      barClass: 'bg-emerald-600',
    };
  }
  if (percent >= 45) {
    return {
      label: 'Medium Efficiency',
      percent,
      badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
      barClass: 'bg-amber-500',
    };
  }
  return {
    label: 'Premium Tier',
    percent,
    badgeClass: 'bg-rose-50 text-rose-800 ring-rose-200',
    barClass: 'bg-rose-500',
  };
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

  const cheapestInputModel =
    [...matchingModels]
      .filter((m) => isFiniteNum(m.inputPer1M))
      .sort((a, b) => (a.inputPer1M as number) - (b.inputPer1M as number))[0] ?? null;

  const fastestModel =
    [...matchingModels]
      .filter((m) => isFiniteNum(m.tokPerSec))
      .sort((a, b) => (b.tokPerSec as number) - (a.tokPerSec as number))[0] ?? null;

  const modelDerivedMap = new Map<
    string,
    { blendedPricePer1M: number | null; valueRatio: number | null; speedValueRatio: number | null }
  >();

  for (const m of matchingModels) {
    modelDerivedMap.set(
      m.slug,
      computeDerivedMetrics(
        isFiniteNum(m.score) ? m.score : null,
        isFiniteNum(m.inputPer1M) ? m.inputPer1M : null,
        isFiniteNum(m.outputPer1M) ? m.outputPer1M : null,
        isFiniteNum(m.tokPerSec) ? m.tokPerSec : null
      )
    );
  }

  const blendedValues = Array.from(modelDerivedMap.values())
    .map((d) => d.blendedPricePer1M)
    .filter(isFiniteNum);

  const avgBlended =
    blendedValues.length > 0
      ? blendedValues.reduce((sum, v) => sum + v, 0) / blendedValues.length
      : null;

  const minBlended = blendedValues.length > 0 ? Math.min(...blendedValues) : null;
  const maxBlended = blendedValues.length > 0 ? Math.max(...blendedValues) : null;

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
      answer:
        topModel && isFiniteNum(topModel.score)
          ? `${topModel.name} leads the ${currentProv.name} catalog with a benchmark score of ${topModel.score.toFixed(1)} at ${fmtPrice(topModel.inputPer1M)} / ${fmtPrice(topModel.outputPer1M)} per 1M tokens.`
          : `Benchmark scores for ${currentProv.name} models are displayed on each model row when published.`,
    },
    {
      question: `What is the typical API token price range for ${currentProv.name}?`,
      answer:
        minInput !== null && maxInput !== null && minOutput !== null && maxOutput !== null
          ? `${currentProv.name} input rates range from ${fmtPrice(minInput)} to ${fmtPrice(maxInput)} per 1M tokens, and output rates range from ${fmtPrice(minOutput)} to ${fmtPrice(maxOutput)} per 1M tokens.`
          : `Token pricing varies by ${currentProv.name} model tier and modality; see the tier overview table below for per-model rates.`,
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
      subtitle={`PROMPTBILL.ONLINE/PROVIDERS/${currentProv.slug.toUpperCase()} · ${matchingModels.length} TRACKED MODELS · SNAPSHOT: ${REGISTRY_SNAPSHOT.generatedMonthYear.toUpperCase()}`}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="space-y-6 pb-16">
        {/* Provider Overview & Leader Cards */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900">
                {currentProv.name} Overview
              </h2>
              <span className="rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Provider Directory &amp; API Rates
              </span>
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
          </div>

          {/* 4 Leader / Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {/* Lowest Cost Leader */}
            <div className="rounded-xl border border-emerald-400 bg-white p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  Lowest Cost Leader
                </div>
                <div className="truncate text-xs text-slate-600 mt-0.5">
                  {cheapestInputModel ? cheapestInputModel.name : 'No pricing listed'}
                </div>
                <div className="mt-2 font-mono text-base font-extrabold text-slate-900">
                  {cheapestInputModel ? `${fmtPrice(cheapestInputModel.inputPer1M)} / 1M` : 'N/A'}
                </div>
              </div>
              <svg
                viewBox="0 0 64 28"
                className="h-7 w-16 shrink-0 text-emerald-500"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 8L16 14L30 11L44 20L62 17"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Top Benchmark Leader */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  Top Benchmark Leader
                </div>
                <div className="truncate text-xs text-slate-600 mt-0.5">
                  {topModel ? topModel.name : 'No score listed'}
                </div>
                <div className="mt-2 font-mono text-base font-extrabold text-slate-900">
                  {topModel && isFiniteNum(topModel.score) ? topModel.score.toFixed(1) : 'N/A'}
                </div>
              </div>
              <div className="h-9 w-9 shrink-0 rounded-full border-4 border-sky-500 flex items-center justify-center">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
              </div>
            </div>

            {/* Speed Leader */}
            <div className="rounded-xl border border-sky-300 bg-white p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800">
                  Speed Leader
                </div>
                <div className="truncate text-xs text-slate-600 mt-0.5">
                  {fastestModel ? fastestModel.name : 'Speed not listed'}
                </div>
                <div className="mt-2 font-mono text-base font-extrabold text-slate-900">
                  {fastestModel && isFiniteNum(fastestModel.tokPerSec)
                    ? `${fastestModel.tokPerSec} t/s`
                    : 'N/A'}
                </div>
              </div>
              <svg
                viewBox="0 0 64 28"
                className="h-7 w-16 shrink-0 text-sky-500"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 22L18 17L32 19L46 9L62 6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Avg. Blended (3:1) */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-800">
                Avg. Blended (3:1)
              </div>
              <div className="mt-1 font-mono text-base font-extrabold text-slate-900">
                {avgBlended !== null ? `${fmtPrice(avgBlended)} / 1M` : 'N/A'}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                Across {blendedValues.length} priced models
              </div>
            </div>
          </div>

          {/* Switch Provider Pills */}
          <div className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-slate-600">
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

        {/* Active Models & Tier Overview Table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              {currentProv.name} Active Models &amp; Tier Overview
            </h2>
            <span className="text-xs text-slate-500">
              {matchingModels.length} models · Sorted by benchmark score
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-700">
                  <th className="py-3 px-3 font-semibold">Model</th>
                  <th className="py-3 px-3 font-semibold">Price per 1M Input</th>
                  <th className="py-3 px-3 font-semibold">Price per 1M Output</th>
                  <th className="py-3 px-3 font-semibold">Top Benchmark Score</th>
                  <th className="py-3 px-3 font-semibold">Speed / Throughput</th>
                  <th className="py-3 px-3 font-semibold">Relative Cost Efficiency</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matchingModels.map((m) => {
                  const derived = modelDerivedMap.get(m.slug);
                  const eff = getEfficiencyMeta(
                    derived?.blendedPricePer1M ?? null,
                    minBlended,
                    maxBlended
                  );

                  return (
                    <tr key={m.slug} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        <Link
                          href={`/models/${m.slug}`}
                          className="hover:text-emerald-800 hover:underline underline-offset-2"
                        >
                          {m.name}
                        </Link>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {fmtPrice(m.inputPer1M)}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {fmtPrice(m.outputPer1M)}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {isFiniteNum(m.score) ? m.score.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800 whitespace-nowrap">
                        {isFiniteNum(m.tokPerSec) ? `${m.tokPerSec} t/s` : '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ${eff.badgeClass}`}
                          >
                            {eff.label}
                          </span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full ${eff.barClass}`}
                              style={{ width: `${eff.percent}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-xs font-medium">
                          <Link
                            href={`/compare?models=${encodeURIComponent(m.slug)}`}
                            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                          >
                            <span aria-hidden="true">⇄</span>
                            <span>Compare</span>
                          </Link>
                          <Link
                            href={`/models/${m.slug}`}
                            className="text-slate-600 hover:text-emerald-800"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* GEO FAQ Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Frequently Asked Questions — {currentProv.name} API &amp; Pricing
          </h2>
          <div className="divide-y divide-slate-100">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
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
