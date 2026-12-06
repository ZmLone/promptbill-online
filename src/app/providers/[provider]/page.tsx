import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '../../../components/SiteShell';
import {
  ProviderHubClient,
  ProviderRightRail,
  type HubModelItem,
} from '../../../components/ProviderHubClient';
import { ALL_MODELS } from '../../../lib/catalog';
import { getUniqueProviders, slugifyProvider } from '../../../lib/hubs';
import { REGISTRY_SNAPSHOT } from '../../../lib/modelRegistry';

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
        itemListElement: matchingModels.slice(0, 65).map((m, idx) => ({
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

      {/* Radial green tint max at center, diminished outward + pulled up directly under heading */}
      <div
        className="-mt-8 sm:-mt-10 rounded-2xl px-1 py-1"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(16, 185, 129, 0.14) 0%, rgba(16, 185, 129, 0.05) 48%, rgba(255, 255, 255, 0) 100%)',
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Main Column (8 cols): Intro, Provider Pills, Search, Collapsible Category Rows */}
          <div className="lg:col-span-8 space-y-2.5">
            <p className="text-xs text-slate-700 leading-relaxed">
              PromptBill tracks <strong>{matchingModels.length}</strong> active{' '}
              <strong>{currentProv.name}</strong> models with per-1M-token input and output rates,
              context windows, throughput (<span className="font-mono">tok/s</span>), and benchmark
              scores. {priceRangeText}
            </p>

            {/* Provider Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {providers.map((p) => (
                <Link
                  key={p.slug}
                  href={`/providers/${p.slug}`}
                  className={`rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                    p.slug === currentProv.slug
                      ? 'bg-slate-900 text-white'
                      : 'bg-white/90 text-slate-700 border border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  {p.name} ({p.count})
                </Link>
              ))}
            </div>

            <ProviderHubClient
              providerName={currentProv.name}
              providerSlug={currentProv.slug}
              models={matchingModels}
              snapshotLabel={REGISTRY_SNAPSHOT.generatedMonthYear}
              priceRangeText={priceRangeText}
              topValueModelName={topValueModel?.name ?? null}
              fastestModelName={fastestModel?.name ?? null}
            />
          </div>

          {/* Right Sidebar Column (4 cols): Calculator, Intelligence vs Cost Chart, Key Takeaways */}
          <div className="lg:col-span-4">
            <ProviderRightRail
              providerName={currentProv.name}
              providerSlug={currentProv.slug}
              models={matchingModels}
              snapshotLabel={REGISTRY_SNAPSHOT.generatedMonthYear}
              priceRangeText={priceRangeText}
              topValueModelName={topValueModel?.name ?? null}
              fastestModelName={fastestModel?.name ?? null}
            />
          </div>
        </div>

        {/* Compact GEO FAQ Section */}
        <section className="mt-4 rounded-xl border border-slate-200/90 bg-white/95 p-4 shadow-2xs space-y-2">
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
