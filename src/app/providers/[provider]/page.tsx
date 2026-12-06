import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '../../../components/SiteShell';
import { ProviderHubClient, type HubModelItem } from '../../../components/ProviderHubClient';
import { ALL_MODELS } from '../../../lib/catalog';
import { getUniqueProviders, slugifyProvider } from '../../../lib/hubs';
import { computeDerivedMetrics, REGISTRY_SNAPSHOT } from '../../../lib/modelRegistry';

export const dynamicParams = false;

type RawCatalogModel = HubModelItem & {
  archived?: boolean;
};

export function generateStaticParams() {
  return getUniqueProviders(ALL_MODELS).map((p) => ({ provider: p.slug }));
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function fmtUsd(v: unknown): string {
  return isFiniteNum(v) ? `$${v.toFixed(2)}` : 'N/A';
}

function getProviderModels(providerSlug: string): HubModelItem[] {
  return (ALL_MODELS as RawCatalogModel[])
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

  const title = `${prov.name} LLM API Pricing, Models & Benchmarks (${REGISTRY_SNAPSHOT.generatedMonthYear}) | PromptBill`;
  const description =
    minInput !== null
      ? `Compare all ${models.length} ${prov.name} API models starting at ${fmtUsd(minInput)}/1M input tokens. Check output pricing, context windows, tok/s speed, benchmark scores, and monthly spend.`
      : `Compare all ${models.length} tracked ${prov.name} models on PromptBill—per-1M-token input/output rates, context windows, benchmark scores, and throughput (tok/s).`;

  return {
    title,
    description,
    keywords: [
      `${prov.name} API pricing`,
      `${prov.name} LLM models`,
      `${prov.name} token cost calculator`,
      `${prov.name} benchmarks`,
      'LLM API pricing comparison',
    ],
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

  const cheapestModel =
    [...matchingModels]
      .filter((m) => isFiniteNum(m.inputPer1M))
      .sort((a, b) => (a.inputPer1M as number) - (b.inputPer1M as number))[0] ?? null;

  const topScoreModel =
    [...matchingModels]
      .filter((m) => isFiniteNum(m.score))
      .sort((a, b) => (b.score as number) - (a.score as number))[0] ?? null;

  const fastestModel =
    [...matchingModels]
      .filter((m) => isFiniteNum(m.tokPerSec))
      .sort((a, b) => (b.tokPerSec as number) - (a.tokPerSec as number))[0] ?? null;

  const topValueModel =
    [...matchingModels]
      .filter(
        (m) =>
          isFiniteNum(m.score) &&
          isFiniteNum(m.outputPer1M) &&
          (m.outputPer1M as number) > 0
      )
      .sort(
        (a, b) =>
          (b.score as number) / (b.outputPer1M as number) -
          (a.score as number) / (a.outputPer1M as number)
      )[0] ?? null;

  const blendedList = matchingModels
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
    blendedList.length > 0
      ? blendedList.reduce((acc, v) => acc + v, 0) / blendedList.length
      : null;

  const inputs = matchingModels.map((m) => m.inputPer1M).filter(isFiniteNum);
  const outputs = matchingModels.map((m) => m.outputPer1M).filter(isFiniteNum);

  const minIn = inputs.length > 0 ? Math.min(...inputs) : null;
  const maxIn = inputs.length > 0 ? Math.max(...inputs) : null;
  const minOut = outputs.length > 0 ? Math.min(...outputs) : null;
  const maxOut = outputs.length > 0 ? Math.max(...outputs) : null;

  const priceRangeText =
    minIn !== null && maxIn !== null && minOut !== null && maxOut !== null
      ? `Input spans ${fmtUsd(minIn)} to ${fmtUsd(maxIn)} per 1M tokens; output spans ${fmtUsd(minOut)} to ${fmtUsd(maxOut)} per 1M tokens.`
      : `Token pricing varies across ${currentProv.name} model tiers on PromptBill.`;

  const faqs = [
    {
      question: `How many ${currentProv.name} models are tracked on PromptBill?`,
      answer: `PromptBill tracks ${matchingModels.length} active ${currentProv.name} models as of ${REGISTRY_SNAPSHOT.generatedMonthYear}, including per-1M-token input and output rates, context windows, throughput (tok/s), benchmark scores, and a monthly spend estimator.`,
    },
    {
      question: `What is the lowest-cost ${currentProv.name} API model by input token rate?`,
      answer: cheapestModel
        ? `${cheapestModel.name} offers the lowest listed input price at ${fmtUsd(cheapestModel.inputPer1M)} per 1M input tokens and ${fmtUsd(cheapestModel.outputPer1M)} per 1M output tokens.`
        : `Input pricing for ${currentProv.name} is updated directly from catalog entries on PromptBill.`,
    },
    {
      question: `Which ${currentProv.name} model has the highest benchmark score?`,
      answer:
        topScoreModel && isFiniteNum(topScoreModel.score)
          ? `${topScoreModel.name} leads tracked ${currentProv.name} models with a benchmark score of ${topScoreModel.score.toFixed(1)} (${fmtUsd(topScoreModel.inputPer1M)} input / ${fmtUsd(topScoreModel.outputPer1M)} output per 1M tokens).`
          : `Benchmark scores are listed for each ${currentProv.name} model where published.`,
    },
    {
      question: `Which ${currentProv.name} model has the fastest output speed (tok/s)?`,
      answer:
        fastestModel && isFiniteNum(fastestModel.tokPerSec)
          ? `${fastestModel.name} records the highest throughput in the ${currentProv.name} catalog at ${fastestModel.tokPerSec} tokens per second.`
          : `Throughput metrics in tokens per second (tok/s) are shown alongside each model when verified.`,
    },
    {
      question: `How can I estimate monthly API spend for ${currentProv.name}?`,
      answer: `Use the Monthly Token Spend Calculator on this page to set monthly input and output token volume (in millions) and compare Standard Pay-As-You-Go, Batch Queue (50% off), or Prompt Caching rates across ${currentProv.name} models.`,
    },
  ];

  const pageUrl = `https://promptbill.online/providers/${currentProv.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${currentProv.name} LLM Models, API Pricing & Benchmarks`,
        description: `Catalog, token pricing, benchmark comparison, and monthly cost calculator for ${currentProv.name} models on PromptBill.`,
        dateModified: REGISTRY_SNAPSHOT.lastModifiedIso ?? undefined,
        inLanguage: 'en',
        isPartOf: {
          '@type': 'WebSite',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        about: {
          '@type': 'Organization',
          name: currentProv.name,
        },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
            { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
            { '@type': 'ListItem', position: 3, name: currentProv.name, item: pageUrl },
          ],
        },
      },
      {
        '@type': 'Dataset',
        '@id': `${pageUrl}#dataset`,
        name: `${currentProv.name} LLM API Pricing & Benchmark Dataset (${REGISTRY_SNAPSHOT.generatedMonthYear})`,
        description: `Structured per-1M-token input/output API pricing, throughput (tok/s), and benchmark scores for ${matchingModels.length} ${currentProv.name} models.`,
        url: pageUrl,
        version: REGISTRY_SNAPSHOT.version,
        dateModified: REGISTRY_SNAPSHOT.lastModifiedIso ?? undefined,
        creator: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        variableMeasured: [
          'Input Price per 1M Tokens (USD)',
          'Output Price per 1M Tokens (USD)',
          'Blended 3:1 Price per 1M Tokens (USD)',
          'Output Throughput (tokens per second)',
          'Benchmark Intelligence Score',
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${pageUrl}#itemlist`,
        name: `${currentProv.name} Tracked Models`,
        numberOfItems: matchingModels.length,
        itemListElement: matchingModels.slice(0, 50).map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'SoftwareApplication',
            name: m.name,
            applicationCategory: 'AI Language Model',
            url: `https://promptbill.online/models/${m.slug}`,
            ...(isFiniteNum(m.inputPer1M)
              ? {
                  offers: {
                    '@type': 'Offer',
                    price: m.inputPer1M.toFixed(2),
                    priceCurrency: 'USD',
                    description: `${fmtUsd(m.inputPer1M)} input / ${fmtUsd(m.outputPer1M)} output per 1M tokens`,
                  },
                }
              : {}),
          },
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

      {/* Negative top margin pulls content right under the SiteShell heading */}
      <div className="-mt-7 sm:-mt-9 space-y-3.5">
        {/* Top Compact Overview & 4-Stat Strip */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">{currentProv.name} Overview</h2>
              <span className="rounded border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Provider Directory &amp; API Rates
              </span>
            </div>

            <nav aria-label="Quick directory links" className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <Link href="/models" className="text-slate-600 hover:text-slate-900">
                All Models
              </Link>
              <span className="text-slate-300">·</span>
              <Link href="/leaderboard" className="text-slate-600 hover:text-slate-900">
                Leaderboard
              </Link>
              <span className="text-slate-300">·</span>
              <Link href="/compare" className="text-emerald-800 hover:underline">
                Compare Side-by-Side
              </Link>
            </nav>
          </div>

          <p className="text-xs text-slate-700 leading-relaxed">
            PromptBill tracks <strong>{matchingModels.length}</strong> active{' '}
            <strong>{currentProv.name}</strong> models with per-1M-token input and output rates,
            context window sizes, throughput (<span className="font-mono">tok/s</span>), and
            benchmark scores. {priceRangeText}
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-emerald-400/80 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Lowest Input Rate
              </div>
              <div className="font-mono text-sm font-extrabold text-slate-900">
                {cheapestModel ? `${fmtUsd(cheapestModel.inputPer1M)} / 1M` : 'N/A'}
              </div>
              <div className="truncate text-[11px] text-slate-600">
                {cheapestModel ? cheapestModel.name : 'No pricing listed'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Top Benchmark
              </div>
              <div className="font-mono text-sm font-extrabold text-slate-900">
                {topScoreModel && isFiniteNum(topScoreModel.score)
                  ? topScoreModel.score.toFixed(1)
                  : 'N/A'}
              </div>
              <div className="truncate text-[11px] text-slate-600">
                {topScoreModel ? topScoreModel.name : 'No score listed'}
              </div>
            </div>

            <div className="rounded-lg border border-sky-300/80 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Fastest Throughput
              </div>
              <div className="font-mono text-sm font-extrabold text-slate-900">
                {fastestModel && isFiniteNum(fastestModel.tokPerSec)
                  ? `${fastestModel.tokPerSec} t/s`
                  : 'N/A'}
              </div>
              <div className="truncate text-[11px] text-slate-600">
                {fastestModel ? fastestModel.name : 'Speed not listed'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Avg. Blended (3:1)
              </div>
              <div className="font-mono text-sm font-extrabold text-slate-900">
                {avgBlended !== null ? `${fmtUsd(avgBlended)} / 1M` : 'N/A'}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                Across {blendedList.length} priced models
              </div>
            </div>
          </div>

          {/* Provider Switcher Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
            {providers.map((p) => (
              <Link
                key={p.slug}
                href={`/providers/${p.slug}`}
                className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                  p.slug === currentProv.slug
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.name} ({p.count})
              </Link>
            ))}
          </div>
        </section>

        {/* Interactive Search, Tier Cards, Calculator & Intelligence vs Cost Chart */}
        <ProviderHubClient
          providerName={currentProv.name}
          providerSlug={currentProv.slug}
          models={matchingModels}
          snapshotLabel={REGISTRY_SNAPSHOT.generatedMonthYear}
          priceRangeText={priceRangeText}
          topValueModelName={topValueModel?.name ?? null}
          fastestModelName={fastestModel?.name ?? null}
        />

        {/* Compact GEO FAQ Section */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            Frequently Asked Questions — {currentProv.name} API &amp; Pricing
          </h2>
          <div className="divide-y divide-slate-100">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                <h3 className="text-xs font-bold text-slate-900">{faq.question}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
