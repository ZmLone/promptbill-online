import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '../../../components/SiteShell';
import { ProviderHubClient, type HubModelItem } from '../../../components/ProviderHubClient';
import {
  getIncludedCatalogModels,
  getModelCanonicalArchitecture,
  getModelEvidenceProfile,
  isActivelyTrackedModel,
  type CatalogModel,
} from '../../../lib/catalog';
import { getUniqueProviders, slugifyProvider } from '../../../lib/hubs';
import { REGISTRY_SNAPSHOT } from '../../../lib/modelRegistry';
import { workloadValue } from '../../../lib/ranking';
import {
  compareNullableMetric,
  formatLicenseCategoryLabel,
  isVerifiedFreeTokenOffer,
} from '../../../lib/discoveryFoundation';
import { formatTokenPrice } from '../../../lib/formatPrice';
import { clampMetaDescription, clampPageTitle, canonicalUrl } from '../../../lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return getUniqueProviders(getIncludedCatalogModels())
    .map((p) => p.slug)
    .filter((slug): slug is string => Boolean(slug))
    .map((provider) => ({ provider }));
}

type ProviderSummary = ReturnType<typeof getUniqueProviders>[number];

interface ThirdPartyHostedRow {
  slug: string;
  name: string;
  developerName: string;
  developerSlug: string;
  providerType: string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  isFreeOffer: boolean;
  lifecycleStatus: string | null;
}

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

function toSlimHubModelItem(m: CatalogModel): HubModelItem {
  const arch = getModelCanonicalArchitecture(m);
  const ev = getModelEvidenceProfile(m);
  const hasFree = isVerifiedFreeTokenOffer({
    pricingUnit: m.pricingUnit,
    inputPer1M: m.inputPer1M,
    outputPer1M: m.outputPer1M,
    isFreeOfferTier: arch.pricingTier.isFreeOffer,
    freeOfferEndpointCount: arch.relationships.freeOfferEndpointCount,
    pricingStatus: ev.fields.pricing.verificationStatus,
  });
  return {
    slug: m.slug,
    name: m.name,
    provider: arch.developer.name,
    modality: m.modality,
    modalities: [...m.modalities],
    pricingUnit: m.pricingUnit,
    bestFor: m.bestFor ?? undefined,
    notes: m.notes ?? undefined,
    score: m.score,
    inputPer1M: m.inputPer1M,
    outputPer1M: m.outputPer1M,
    tokPerSec: !m.isNonGenerative ? m.tokPerSec : null,
    contextWindow: m.contextWindow,
    lifecycleStatus: m.lifecycleStatus,
    successorSlug: m.successorSlug ?? null,
    licenseCategoryLabel: formatLicenseCategoryLabel(m.licenseInfo.category),
    evidenceStatus: ev.overallStatus,
    hasVerifiedFreeOffer: hasFree,
  };
}

function getProviderCatalogModels(providerSlug: string): CatalogModel[] {
  if (!providerSlug) return [];
  try {
    return getIncludedCatalogModels()
      .filter((m) => m && slugifyProvider(String(m.provider || '')) === providerSlug)
      .sort(
        (a, b) =>
          compareNullableMetric(a.score, b.score, 'desc') || a.slug.localeCompare(b.slug),
      );
  } catch {
    return [];
  }
}

function getThirdPartyHostedModels(providerSlug: string): ThirdPartyHostedRow[] {
  if (!providerSlug) return [];
  const rows: ThirdPartyHostedRow[] = [];
  for (const m of getIncludedCatalogModels()) {
    if (slugifyProvider(String(m.provider || '')) === providerSlug) continue;
    const ep = m.hostingEndpoints.find((e) => slugifyProvider(e.host) === providerSlug);
    if (!ep) continue;
    const isFree =
      m.pricingUnit === 'per_1m_tokens' &&
      ep.inputPer1M === 0 &&
      ep.outputPer1M === 0 &&
      ep.evidenceStatus !== 'Unavailable';
    rows.push({
      slug: m.slug,
      name: m.name,
      developerName: m.provider,
      developerSlug: m.providerSlug,
      providerType: ep.providerType,
      inputPer1M: ep.inputPer1M,
      outputPer1M: ep.outputPer1M,
      isFreeOffer: isFree,
      lifecycleStatus: m.lifecycleStatus,
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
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

  const rawModels = getProviderCatalogModels(providerSlug);
  const activeModels = rawModels.filter(isActivelyTrackedModel);
  const pricedInputs = activeModels
    .filter((m) => m.pricingUnit === 'per_1m_tokens')
    .map((m) => m.inputPer1M)
    .filter(isFiniteNum);
  const minInput = pricedInputs.length > 0 ? Math.min(...pricedInputs) : null;

  const title = clampPageTitle(
    `${prov.name} LLM API Pricing, Models & Benchmarks (${REGISTRY_SNAPSHOT.generatedMonthYear})`,
  );
  const description = clampMetaDescription(
    minInput !== null
      ? `Compare all ${rawModels.length} ${prov.name} API models (${activeModels.length} currently active) starting at ${fmtUsd(minInput)}/1M input tokens. Check output pricing, context windows, tok/s speed, benchmark scores, and monthly spend.`
      : `Compare all ${rawModels.length} tracked ${prov.name} models on PromptBill — per-1M-token input/output rates, context windows, benchmark scores, and throughput (tok/s).`,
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
  if (!currentProv) notFound();

  let providers: ProviderSummary[] = [];
  try {
    providers = getUniqueProviders(getIncludedCatalogModels());
  } catch {
    providers = [currentProv];
  }

  const rawMatchingModels = getProviderCatalogModels(providerSlug);
  const rawActiveModels = rawMatchingModels.filter(isActivelyTrackedModel);
  const matchingModels: HubModelItem[] = rawMatchingModels.map(toSlimHubModelItem);
  const activeMatchingModels: HubModelItem[] = rawActiveModels.map(toSlimHubModelItem);
  const thirdPartyHosted = getThirdPartyHostedModels(providerSlug);

  const cheapestModel =
    [...rawActiveModels]
      .filter((m) => m.pricingUnit === 'per_1m_tokens' && isFiniteNum(m.inputPer1M))
      .sort(
        (a, b) =>
          compareNullableMetric(a.inputPer1M, b.inputPer1M, 'asc') || a.slug.localeCompare(b.slug),
      )[0] ?? null;

  const topScoreModel =
    [...rawActiveModels]
      .filter((m) => m.modality === 'text' && isFiniteNum(m.score))
      .sort(
        (a, b) => compareNullableMetric(a.score, b.score, 'desc') || a.slug.localeCompare(b.slug),
      )[0] ?? null;

  const fastestModel =
    [...rawActiveModels]
      .filter((m) => !m.isNonGenerative && isFiniteNum(m.tokPerSec) && m.tokPerSec > 0)
      .sort(
        (a, b) =>
          compareNullableMetric(a.tokPerSec, b.tokPerSec, 'desc') || a.slug.localeCompare(b.slug),
      )[0] ?? null;

  const topValueModel =
    [...rawActiveModels]
      .filter((m) => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens')
      .map((m) => ({
        model: m,
        value: workloadValue(m.score ?? null, m.inputPer1M ?? null, m.outputPer1M ?? null),
      }))
      .filter((entry): entry is { model: CatalogModel; value: number } => entry.value !== null)
      .sort((a, b) => b.value - a.value || a.model.slug.localeCompare(b.model.slug))[0]?.model ??
    null;

  const inputs = rawActiveModels
    .filter((m) => m.pricingUnit === 'per_1m_tokens')
    .map((m) => m.inputPer1M)
    .filter(isFiniteNum);
  const outputs = rawActiveModels
    .filter((m) => m.pricingUnit === 'per_1m_tokens')
    .map((m) => m.outputPer1M)
    .filter(isFiniteNum);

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

        {thirdPartyHosted.length > 0 ? (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Third-Party Hosted Models (Serving Provider)
              </p>
              <h2 className="text-sm font-extrabold text-slate-950">
                {thirdPartyHosted.length} external model
                {thirdPartyHosted.length === 1 ? '' : 's'} hosted by {currentProv.name}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                These models are developed by other labs and served through {currentProv.name} endpoints.
                Developer attribution stays with the original model creator.
              </p>
            </div>
            <div className="overflow-x-auto table-scroll-x rounded-lg border border-slate-200">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-3 py-2">Model</th>
                    <th scope="col" className="px-3 py-2">Developer (Creator Lab)</th>
                    <th scope="col" className="px-3 py-2">Endpoint Type</th>
                    <th scope="col" className="px-3 py-2 text-right">Hosted In / Out ($/1M)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {thirdPartyHosted.slice(0, 30).map((row) => (
                    <tr key={row.slug} className="bg-white">
                      <th scope="row" className="px-3 py-2 font-semibold text-slate-900">
                        <Link href={`/models/${row.slug}`} className="hover:underline">
                          {row.name}
                        </Link>
                      </th>
                      <td className="px-3 py-2 text-slate-700">
                        <Link href={`/providers/${row.developerSlug}`} className="hover:underline">
                          {row.developerName}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.providerType}</td>
                      <td className="px-3 py-2 text-right font-mono text-slate-800">
                        {row.inputPer1M !== null && row.outputPer1M !== null
                          ? row.isFreeOffer
                            ? '$0.00 / $0.00 (Free)'
                            : `${formatTokenPrice(row.inputPer1M)} / ${formatTokenPrice(row.outputPer1M)}`
                          : 'Unknown'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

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
