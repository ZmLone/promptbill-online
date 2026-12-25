import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductionAppShell } from '../../../components/shell/ProductionAppShell';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { ProviderHubClient, type HubModelItem } from '../../../components/ProviderHubClient';
import {
  getIncludedCatalogModels,
  getModelCanonicalArchitecture,
  getModelEvidenceProfile,
  getProviderMatchups,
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

  const verifiedModelsCount = matchingModels.filter(
    (m) => (m.evidenceStatus ?? '').toLowerCase() === 'verified',
  ).length;
  const pricingTiers = rawMatchingModels.map(
    (m) => getModelEvidenceProfile(m).fields.pricing.sourceTier,
  );
  const primaryPricingCount = pricingTiers.filter((t) => t === 'primary').length;
  const secondaryPricingCount = pricingTiers.filter((t) => t === 'secondary').length;
  const nonActiveCount = rawMatchingModels.length - rawActiveModels.length;
  const providerMatchups = getProviderMatchups().filter(
    (m) => m.providerASlug === currentProv.slug || m.providerBSlug === currentProv.slug,
  );

  return (
    <ProductionAppShell
      currentPath={`/providers/${currentProv.slug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'AI Models', href: '/models' },
        { label: currentProv.name },
      ]}
    >
      <div className="min-w-0 space-y-5">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        {/* Provider Identity Header */}
        <header className="pb-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="mt-0.5 shrink-0">
                <ProviderLogo
                  provider={currentProv.name}
                  providerSlug={currentProv.slug}
                  size="lg"
                />
              </div>
              <div className="min-w-0">
                <p className="pb-eyebrow">
                  Provider Intelligence Hub · {REGISTRY_SNAPSHOT.generatedMonthYear}
                </p>
                <h1
                  data-hero-heading="true"
                  className="mt-1 text-[clamp(1.5rem,2.6vw,2.125rem)] font-semibold leading-tight tracking-[-0.03em] text-[var(--pb-ink)]"
                >
                  {currentProv.name} Models, Pricing &amp; Benchmarks
                </h1>
                <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--pb-ink-secondary)]">
                  PromptBill tracks{' '}
                  <strong className="pb-mono font-semibold text-[var(--pb-ink)]">
                    {matchingModels.length}
                  </strong>{' '}
                  <strong className="font-semibold text-[var(--pb-ink)]">
                    {currentProv.name}
                  </strong>{' '}
                  models ({activeMatchingModels.length} active; preview, deprecated, retired, and
                  superseded models keep their own reference pages) with per-1M-token rates, context
                  windows, throughput (<span className="pb-mono">tok/s</span>), and benchmark
                  scores. {priceRangeText}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                prefetch={false}
                href={`/models?lab=${encodeURIComponent(currentProv.slug)}`}
                className="pb-btn-secondary pb-btn-sm"
              >
                Filter in Catalog
              </Link>
              <Link prefetch={false} href="/compare" className="pb-btn-primary pb-btn-sm">
                Compare Models →
              </Link>
            </div>
          </div>

          {/* Compact Single-Row Scrollable Provider Switcher */}
          <nav
            aria-label="Switch AI model provider"
            className="flex items-center gap-2 border-t border-[var(--pb-border)] pt-3.5"
          >
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Labs ({providers.length})
            </span>
            <div className="pb-scroll-x flex flex-nowrap items-center gap-1.5 pb-1">
              {providers.map((p) => {
                const isCurrent = p.slug === currentProv.slug;
                return (
                  <Link
                    key={p.slug}
                    href={`/providers/${p.slug}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isCurrent
                        ? 'border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)] font-semibold text-[var(--pb-accent-text)]'
                        : 'border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[var(--pb-ink-secondary)] hover:border-[var(--pb-border-strong)] hover:text-[var(--pb-ink)]'
                    }`}
                  >
                    {p.name}{' '}
                    <span className="pb-mono text-[11px] opacity-75">({p.count})</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </header>

        {/* Real Provider Portfolio KPI Strip */}
        <section
          aria-label={`${currentProv.name} portfolio summary`}
          className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        >
          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Model Portfolio
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {matchingModels.length}
            </p>
            <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              {activeMatchingModels.length} active
              {nonActiveCount > 0 ? ` · ${nonActiveCount} historical` : ''} · {primaryPricingCount}{' '}
              official / {secondaryPricingCount} feed
            </p>
            <span className="sr-only">{verifiedModelsCount} models with cited evidence</span>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Active Input Range
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {minIn !== null && maxIn !== null ? `${fmtUsd(minIn)}–${fmtUsd(maxIn)}` : '—'}
            </p>
            <p className="mt-0.5 truncate text-xs text-[var(--pb-ink-muted)]">
              {minOut !== null && maxOut !== null
                ? `Output ${fmtUsd(minOut)}–${fmtUsd(maxOut)} /1M`
                : 'Per 1M tokens where priced'}
            </p>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Top Benchmarked
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {topScoreModel && isFiniteNum(topScoreModel.score)
                ? topScoreModel.score.toFixed(1)
                : '—'}
            </p>
            <p className="mt-0.5 truncate text-xs text-[var(--pb-ink-muted)]">
              {topScoreModel ? topScoreModel.name : 'No scored models yet'}
            </p>
          </div>

          <div className="pb-card px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
              Peak Throughput
            </p>
            <p className="pb-mono mt-1 text-xl font-semibold tracking-tight text-[var(--pb-ink)]">
              {fastestModel && isFiniteNum(fastestModel.tokPerSec)
                ? `${fastestModel.tokPerSec} t/s`
                : '—'}
            </p>
            <p className="mt-0.5 truncate text-xs text-[var(--pb-ink-muted)]">
              {fastestModel ? fastestModel.name : 'Throughput not listed'}
            </p>
          </div>
        </section>

        {/* Interactive Provider Workbench */}
        <ProviderHubClient
          providerName={currentProv.name}
          providerSlug={currentProv.slug}
          models={matchingModels}
          snapshotLabel={REGISTRY_SNAPSHOT.generatedMonthYear}
          priceRangeText={priceRangeText}
          topValueModelName={topValueModel?.name ?? null}
          fastestModelName={fastestModel?.name ?? null}
        />

        {/* Third-Party Hosted Models (when provider also acts as serving host) */}
        {thirdPartyHosted.length > 0 ? (
          <section className="pb-card p-5 sm:p-6 space-y-4">
            <div>
              <p className="pb-eyebrow" style={{ color: 'var(--pb-verified)' }}>
                Serving Provider Endpoints
              </p>
              <h2 className="pb-h3 mt-1 text-lg">
                {thirdPartyHosted.length} external model
                {thirdPartyHosted.length === 1 ? '' : 's'} hosted by {currentProv.name}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--pb-ink-muted)]">
                These models are developed by other labs and served through {currentProv.name}{' '}
                endpoints. Developer attribution stays with the original model creator.
              </p>
            </div>
            <div className="overflow-hidden rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
              <div className="pb-scroll-x">
                <table className="pb-table min-w-[600px]">
                  <thead className="bg-[var(--pb-surface-subtle)]">
                    <tr>
                      <th scope="col">Model</th>
                      <th scope="col">Developer (Creator Lab)</th>
                      <th scope="col">Endpoint Type</th>
                      <th scope="col" className="!text-right">
                        Hosted In / Out ($/1M)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {thirdPartyHosted.slice(0, 30).map((row) => (
                      <tr key={row.slug}>
                        <td className="font-semibold text-[var(--pb-ink)]">
                          <Link
                            href={`/models/${row.slug}`}
                            className="hover:text-[var(--pb-accent-text)] hover:underline"
                          >
                            {row.name}
                          </Link>
                        </td>
                        <td>
                          <Link
                            href={`/providers/${row.developerSlug}`}
                            className="text-[var(--pb-ink-secondary)] hover:text-[var(--pb-accent-text)] hover:underline"
                          >
                            {row.developerName}
                          </Link>
                        </td>
                        <td className="text-xs text-[var(--pb-ink-muted)]">{row.providerType}</td>
                        <td className="pb-mono text-right text-xs font-medium text-[var(--pb-ink)]">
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
            </div>
          </section>
        ) : null}

        {/* Provider-vs-Provider Comparisons */}
        {providerMatchups.length > 0 ? (
          <section className="pb-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="pb-eyebrow">Head-to-Head Labs</p>
                <h2 className="pb-h3 mt-1 text-lg">
                  Compare {currentProv.name} vs. Other Labs
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--pb-ink-muted)]">
                  Explore portfolio-level API pricing, active model coverage, and benchmark ranges
                  against competing labs.
                </p>
              </div>
              <Link href="/compare#provider-matchups" className="pb-link text-xs">
                All lab matchups →
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {providerMatchups.map((m) => (
                <Link
                  key={m.slug}
                  href={`/compare/providers/${m.slug}`}
                  className="rounded-full border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 font-medium text-[var(--pb-ink-secondary)] transition-colors hover:border-[var(--pb-accent-border)] hover:text-[var(--pb-accent-text)]"
                >
                  {m.providerAName} vs. {m.providerBName}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {/* Provider FAQ */}
        <section className="pb-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="pb-eyebrow">Reference &amp; Methodology</p>
              <h2 className="pb-h3 mt-1 text-lg">
                Frequently Asked Questions — {currentProv.name} API &amp; Pricing
              </h2>
            </div>
            <Link href="/methodology" className="pb-link text-xs">
              Data methodology →
            </Link>
          </div>
          <div className="divide-y divide-[var(--pb-border-hairline)]">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <h3 className="text-sm font-semibold text-[var(--pb-ink)]">{faq.question}</h3>
                <p className="text-xs leading-relaxed text-[var(--pb-ink-secondary)] sm:text-sm">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ProductionAppShell>
  );
}
