import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '../../../components/SiteShell';
import { ProviderHubClient, type HubModelItem } from '../../../components/ProviderHubClient';
import { getIncludedCatalogModels, isActivelyTrackedModel } from '../../../lib/catalog';
import { getUniqueProviders, slugifyProvider } from '../../../lib/hubs';
import { REGISTRY_SNAPSHOT } from '../../../lib/modelRegistry';
import { workloadValue } from '../../../lib/ranking';
import { clampMetaDescription, clampPageTitle, canonicalUrl } from '../../../lib/seo';

// dynamicParams must stay true: with `false`, any slug not returned by
// generateStaticParams (stale links, catalog churn between deploys, typos,
// bots probing /providers/<random>) makes Next.js throw an unhandled
// `Internal: NoFallbackError` instead of rendering notFound(). With `true`
// the page still prerenders every catalog provider at build time, and
// unknown slugs fall through to the safe notFound() handling below.
export const dynamicParams = false;

type RawCatalogModel = HubModelItem;

export function generateStaticParams() {
  return getUniqueProviders(getIncludedCatalogModels())
    .map((p) => p.slug)
    // Never emit an empty param: /providers/ would collide with the index
    // route and is another source of NoFallbackError-style failures.
    .filter((slug): slug is string => Boolean(slug))
    .map((provider) => ({ provider }));
}

type ProviderSummary = ReturnType<typeof getUniqueProviders>[number];

function resolveProvider(providerSlug: string): ProviderSummary | null {
  if (!providerSlug) return null;
  try {
    return (
      getUniqueProviders(getIncludedCatalogModels()).find((p) => p.slug === providerSlug) ??
      null
    );
  } catch {
    return null;
  }
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function fmtUsd(v: unknown): string {
  return isFiniteNum(v) ? `$${v.toFixed(2)}` : 'N/A';
}

function getProviderModels(providerSlug: string): HubModelItem[] {
  if (!providerSlug) return [];
  try {
    return (getIncludedCatalogModels() as unknown as RawCatalogModel[])
      .filter((m) => m && slugifyProvider(String(m.provider || '')) === providerSlug)
      .sort((a, b) => (isFiniteNum(b.score) ? b.score : -1) - (isFiniteNum(a.score) ? a.score : -1));
  } catch {
    return [];
  }
}

function getActiveProviderModels(providerSlug: string): HubModelItem[] {
  if (!providerSlug) return [];
  try {
    return (getIncludedCatalogModels() as unknown as RawCatalogModel[])
      .filter(
        (m) =>
          m &&
          isActivelyTrackedModel(m as never) &&
          slugifyProvider(String(m.provider || '')) === providerSlug,
      )
      .sort((a, b) => (isFiniteNum(b.score) ? b.score : -1) - (isFiniteNum(a.score) ? a.score : -1));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ provider: string }>;
}): Promise<Metadata> {
  const { provider: providerSlug } = await params;
  const prov = resolveProvider(providerSlug ?? '');
  if (!prov) {
    return {
      title: 'Provider Not Found | PromptBill',
      robots: { index: false, follow: false },
    };
  }

  const models = getProviderModels(providerSlug);
  const activeModels = getActiveProviderModels(providerSlug);
  const pricedInputs = activeModels.map((m) => m.inputPer1M).filter(isFiniteNum);
  const minInput = pricedInputs.length > 0 ? Math.min(...pricedInputs) : null;

  const title = clampPageTitle(
    `${prov.name} LLM API Pricing, Models & Benchmarks (${REGISTRY_SNAPSHOT.generatedMonthYear})`,
  );
  const description = clampMetaDescription(
    minInput !== null
      ? `Compare all ${models.length} ${prov.name} API models (${activeModels.length} currently active) starting at ${fmtUsd(minInput)}/1M input tokens. Check output pricing, context windows, tok/s speed, benchmark scores, and monthly spend.`
      : `Compare all ${models.length} tracked ${prov.name} models on PromptBill — per-1M-token input/output rates, context windows, benchmark scores, and throughput (tok/s).`,
  );
  const ogImage = `https://promptbill.online/api/og/race?view=models`;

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
      canonical: canonicalUrl(`/providers/${prov.slug}`),
    },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonicalUrl(`/providers/${prov.slug}`),
      siteName: 'PromptBill',
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${prov.name} LLM API Pricing — PromptBill` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImage],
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
  const currentProv = resolveProvider(providerSlug ?? '');
  // Unknown/unlisted slug (or unreadable catalog): clean 404, never an
  // unhandled NoFallbackError / 500.
  if (!currentProv) notFound();

  let providers: ProviderSummary[] = [];
  try {
    providers = getUniqueProviders(getIncludedCatalogModels());
  } catch {
    providers = [currentProv];
  }

  const matchingModels = getProviderModels(providerSlug);
  const activeMatchingModels = getActiveProviderModels(providerSlug);

  const cheapestModel =
    [...activeMatchingModels]
      .filter((m) => isFiniteNum(m.inputPer1M))
      .sort((a, b) => (a.inputPer1M as number) - (b.inputPer1M as number))[0] ?? null;

  const topScoreModel =
    [...activeMatchingModels]
      .filter((m) => isFiniteNum(m.score))
      .sort((a, b) => (b.score as number) - (a.score as number))[0] ?? null;

  const fastestModel =
    [...activeMatchingModels]
      .filter((m) => isFiniteNum(m.tokPerSec))
      .sort((a, b) => (b.tokPerSec as number) - (a.tokPerSec as number))[0] ?? null;

  const topValueModel =
    [...activeMatchingModels]
      .filter(
        (m) =>
          m.modality === 'text' &&
          (m as { pricingUnit?: string | null }).pricingUnit === 'per_1m_tokens'
      )
      .map((m) => ({
        model: m,
        value: workloadValue(m.score ?? null, m.inputPer1M ?? null, m.outputPer1M ?? null),
      }))
      .filter((entry): entry is { model: (typeof activeMatchingModels)[number]; value: number } => entry.value !== null)
      .sort((a, b) => b.value - a.value)[0]?.model ?? null;

  const inputs = activeMatchingModels.map((m) => m.inputPer1M).filter(isFiniteNum);
  const outputs = activeMatchingModels.map((m) => m.outputPer1M).filter(isFiniteNum);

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
      answer: `PromptBill tracks ${matchingModels.length} ${currentProv.name} models as of ${REGISTRY_SNAPSHOT.generatedMonthYear}, ${activeMatchingModels.length} of them currently active. Older deprecated, retired and superseded models keep their own pages with historical pricing, context windows, throughput (tok/s), and benchmark scores.`,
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
      subtitle={`PROMPTBILL.ONLINE/PROVIDERS/${currentProv.slug.toUpperCase()} · ${matchingModels.length} MODELS · ${activeMatchingModels.length} ACTIVE · SNAPSHOT: ${REGISTRY_SNAPSHOT.generatedMonthYear.toUpperCase()}`}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div
        className="-mt-8 sm:-mt-10 rounded-2xl px-1 sm:px-2 py-2 space-y-3.5 text-slate-900"
        style={{
          background:
            'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 55%, #f8fafc 100%)',
        }}
      >
        <div className="space-y-2.5">
          <p className="text-[13px] font-medium text-slate-800 leading-relaxed">
            PromptBill tracks <strong className="text-slate-950">{matchingModels.length}</strong>{' '}
            <strong className="text-slate-950">{currentProv.name}</strong> models (
            {activeMatchingModels.length} currently active; preview, deprecated, retired and superseded
            models keep their own pages) with per-1M-token input and output rates,
            context windows, throughput (<span className="font-mono font-semibold">tok/s</span>), and benchmark
            scores. {priceRangeText}
          </p>

          <div className="flex flex-nowrap overflow-x-auto chip-scroll-x pb-1 sm:pb-0 sm:flex-wrap items-center gap-1.5 text-xs">
            {providers.map((p) => (
              <Link
                key={p.slug}
                href={`/providers/${p.slug}`}
                className={`shrink-0 rounded-full px-3 py-1 font-bold transition-colors ${
                  p.slug === currentProv.slug
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-800 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {p.name} ({p.count})
              </Link>
            ))}
          </div>
        </div>

        <div className="min-h-[720px]">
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

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
          <h2 className="text-sm font-extrabold text-slate-950">
            Frequently Asked Questions — {currentProv.name} API &amp; Pricing
          </h2>
          <div className="divide-y divide-slate-100">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                <h3 className="text-[13px] font-bold text-slate-900">{faq.question}</h3>
                <p className="text-xs text-slate-700 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
