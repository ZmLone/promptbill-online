import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GeneratedPageShell } from '../../../components/shell/GeneratedPageShell';
import {
  PricingMethodologySection,
  PricingTableRegion,
} from '../../../components/pricing/PricingPrimitives';
import { ModelStatusBadge } from '../../../components/ModelStatusBadge';
import {
  getActivelyTrackedCatalogModels,
  getAllProviderSlugs,
  type CatalogModel,
} from '../../../lib/catalog';
import { TIER_HUBS } from '../../../lib/hubs';
import { formatPricingRate } from '../../../lib/pricingDisplay';
import { normalizeProvider } from '../../../lib/taxonomy';

export const dynamicParams = false;

export function generateStaticParams() {
  return TIER_HUBS.map((t) => ({ tier: t.slug }));
}

const TIER_CRITERIA: Record<string, { badge: string; methodology: string }> = {
  'under-1-dollar-per-1m': {
    badge: 'Output < $1.00 / 1M tokens · text models',
    methodology:
      'Includes actively tracked text models billed per 1M tokens whose recorded output rate is strictly below $1.00 / 1M tokens. Sub-cent rates retain full precision and verified $0.00 offers are marked Free. Missing rates are never treated as $0. List is ordered by recorded composite score (highest first; unscored models last).',
  },
  'flagship-reasoning': {
    badge: 'Composite benchmark score >= 84',
    methodology:
      'Includes actively tracked models with a recorded composite benchmark score of at least 84. Unscored models are excluded rather than estimated or treated as zero. Scores reflect catalog records and may include secondary or estimated benchmarks—verify citations on each model page before procurement. List is ordered by recorded composite score (highest first).',
  },
  'high-throughput-speed': {
    badge: 'Output speed >= 150 tok/s',
    methodology:
      'Includes actively tracked models with recorded output throughput of at least 150 tokens/second. Throughput varies across hosting providers, prompt lengths, and load, and does not measure time-to-first-token latency. Missing speed measurements are never treated as zero. List is ordered by recorded composite score (highest first; unscored models last).',
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tier: string }>;
}): Promise<Metadata> {
  const { tier: tierSlug } = await params;
  const hub = TIER_HUBS.find((t) => t.slug === tierSlug);
  if (!hub) {
    return { title: 'Tier Not Found | PromptBill' };
  }

  return {
    title: hub.title,
    description: hub.description,
    alternates: {
      canonical: `https://promptbill.online/tiers/${hub.slug}`,
    },
    openGraph: {
      title: hub.title.endsWith('PromptBill') ? hub.title : `${hub.title} | PromptBill`,
      description: hub.description,
      url: `https://promptbill.online/tiers/${hub.slug}`,
      siteName: 'PromptBill',
      type: 'website',
      images: [
        {
          url: 'https://promptbill.online/api/og/race?view=home',
          width: 1200,
          height: 630,
          alt: `${hub.title} | PromptBill`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: hub.title.endsWith('PromptBill') ? hub.title : `${hub.title} | PromptBill`,
      description: hub.description,
      images: ['https://promptbill.online/api/og/race?view=home'],
    },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
  };
}

export default async function TierHubPage({
  params,
}: {
  params: Promise<{ tier: string }>;
}) {
  const { tier: tierSlug } = await params;
  const hub = TIER_HUBS.find((t) => t.slug === tierSlug);
  if (!hub) notFound();

  const validProviderSlugs = new Set(getAllProviderSlugs().map((p) => p.providerSlug));
  const matchingModels: CatalogModel[] = (
    getActivelyTrackedCatalogModels() as CatalogModel[]
  )
    .filter((m) => hub.predicate(m))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));

  const criteria = TIER_CRITERIA[hub.slug] ?? {
    badge: 'Active qualifying models',
    methodology:
      'Includes actively tracked models matching this tier predicate, ordered by recorded composite score (highest first).',
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `https://promptbill.online/tiers/${hub.slug}#webpage`,
        url: `https://promptbill.online/tiers/${hub.slug}`,
        name: hub.headline,
        description: hub.description,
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
              name: hub.shortTitle,
              item: `https://promptbill.online/tiers/${hub.slug}`,
            },
          ],
        },
      },
      {
        '@type': 'ItemList',
        '@id': `https://promptbill.online/tiers/${hub.slug}#itemlist`,
        name: hub.headline,
        numberOfItems: matchingModels.length,
        itemListElement: matchingModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
    ],
  };

  return (
    <GeneratedPageShell
      currentPath={`/tiers/${hub.slug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Models', href: '/models' },
        { label: hub.shortTitle },
      ]}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="pb-pricing-header space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 space-y-2">
            <p className="pb-pricing-eyebrow">Pricing &amp; Performance Tier</p>
            <h1
              data-hero-heading="true"
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pb-ink)]"
            >
              {hub.headline}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--pb-ink-secondary)]">
              {hub.summary}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link prefetch={false} href="/models" className="pb-gen-btn-secondary">
              ← All Models
            </Link>
            <Link prefetch={false} href="/leaderboard" className="pb-gen-btn-primary">
              Full Leaderboard
            </Link>
          </div>
        </div>

        <div className="pb-pricing-meta">
          <span>{matchingModels.length} Active Qualifying Models</span>
          <span>{criteria.badge}</span>
          <span>Ordered by composite score (highest first)</span>
        </div>
      </header>

      <nav aria-label="Model tiers" className="pb-gen-tier-nav">
        {TIER_HUBS.map((t) => (
          <Link
            key={t.slug}
            href={`/tiers/${t.slug}`}
            prefetch={false}
            aria-current={t.slug === hub.slug ? 'page' : undefined}
          >
            {t.shortTitle}
          </Link>
        ))}
      </nav>

      <div className="pb-pricing-callout">
        <strong className="font-semibold text-[var(--pb-ink)]">Selection methodology:</strong>{' '}
        {criteria.methodology}
      </div>

      <section aria-labelledby="tier-models-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="tier-models-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Qualifying Models ({matchingModels.length})
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            All rates shown in USD / 1M tokens with full sub-cent precision.
          </p>
        </div>

        {matchingModels.length === 0 ? (
          <div className="pb-pricing-panel p-8 text-center text-sm text-[var(--pb-ink-muted)]">
            No actively tracked models currently match this tier threshold.
          </div>
        ) : (
          <PricingTableRegion label={`${hub.shortTitle} qualifying models table`}>
            <table className="pb-pricing-table">
              <thead>
                <tr>
                  <th scope="col" className="w-10 text-right">#</th>
                  <th scope="col" className="min-w-[230px]">Model &amp; Provider</th>
                  <th scope="col" className="text-right whitespace-nowrap">
                    Input
                    <div className="text-[10px] font-normal text-[var(--pb-ink-muted)]">USD / 1M</div>
                  </th>
                  <th scope="col" className="text-right whitespace-nowrap">
                    Output
                    <div className="text-[10px] font-normal text-[var(--pb-ink-muted)]">USD / 1M</div>
                  </th>
                  <th scope="col" className="text-right whitespace-nowrap">Score</th>
                  <th scope="col" className="text-right whitespace-nowrap">Speed</th>
                  <th scope="col" className="whitespace-nowrap">Context</th>
                  <th scope="col" className="text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody>
                {matchingModels.map((m, idx) => {
                  const prov = normalizeProvider(m.provider);
                  const canLinkProv = validProviderSlugs.has(prov.slug);
                  const inMissing = typeof m.inputPer1M !== 'number' || !Number.isFinite(m.inputPer1M);
                  const outMissing = typeof m.outputPer1M !== 'number' || !Number.isFinite(m.outputPer1M);
                  const hasScore = typeof m.score === 'number' && Number.isFinite(m.score);
                  const hasSpeed = typeof m.tokPerSec === 'number' && Number.isFinite(m.tokPerSec);
                  return (
                    <tr key={m.slug}>
                      <td className="text-right font-mono text-xs tabular-nums text-[var(--pb-ink-muted)]">
                        {idx + 1}
                      </td>
                      <th scope="row" className="text-left font-normal">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              prefetch={false}
                              href={`/models/${m.slug}`}
                              className="pb-pricing-link inline-flex min-h-6 items-center font-semibold"
                            >
                              {m.name}
                            </Link>
                            <ModelStatusBadge record={m} />
                          </div>
                          <div className="mt-1 text-[11px] text-[var(--pb-ink-muted)]">
                            {canLinkProv ? (
                              <Link
                                prefetch={false}
                                href={`/providers/${prov.slug}`}
                                className="inline-flex min-h-6 items-center hover:text-[var(--pb-ink)] hover:underline underline-offset-2"
                              >
                                {prov.name}
                              </Link>
                            ) : (
                              prov.name
                            )}
                            {m.bestFor ? ` · ${m.bestFor}` : ''}
                          </div>
                        </div>
                      </th>
                      <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={inMissing ? 'text-[var(--pb-ink-muted)]' : 'text-[var(--pb-ink)]'}>
                          {formatPricingRate(m.inputPer1M)}
                        </span>
                        {m.inputPer1M === 0 ? (
                          <span className="ml-1 font-sans text-[10px] font-medium text-[var(--pb-accent-text)]">
                            Free
                          </span>
                        ) : null}
                      </td>
                      <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={outMissing ? 'text-[var(--pb-ink-muted)]' : 'font-semibold text-[var(--pb-ink)]'}>
                          {formatPricingRate(m.outputPer1M)}
                        </span>
                        {m.outputPer1M === 0 ? (
                          <span className="ml-1 font-sans text-[10px] font-medium text-[var(--pb-accent-text)]">
                            Free
                          </span>
                        ) : null}
                      </td>
                      <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {hasScore ? (
                          <span className="font-semibold text-[var(--pb-verified)]">
                            {m.score!.toFixed(1)}
                          </span>
                        ) : (
                          <span className="font-sans text-[11px] text-[var(--pb-ink-muted)]">
                            Unavailable
                          </span>
                        )}
                      </td>
                      <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {hasSpeed ? (
                          <span className="text-[var(--pb-ink)]">{m.tokPerSec} t/s</span>
                        ) : (
                          <span className="font-sans text-[11px] text-[var(--pb-ink-muted)]">
                            Unavailable
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                        {m.contextWindow ?? 'Unavailable'}
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <Link
                          prefetch={false}
                          href={`/cost/${m.slug}`}
                          className="pb-pricing-link text-xs font-medium"
                        >
                          Cost →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </PricingTableRegion>
        )}
      </section>

      <PricingMethodologySection title="Related Pricing &amp; Evaluation Resources">
        <p>
          Explore full token pricing tables on{' '}
          <Link prefetch={false} href="/pricing" className="pb-pricing-link">
            LLM Pricing
          </Link>
          , budget options under $0.50/1M input on{' '}
          <Link prefetch={false} href="/pricing/cheapest-models" className="pb-pricing-link">
            Cheapest Models
          </Link>
          , saved workload comparisons in{' '}
          <Link prefetch={false} href="/workloads" className="pb-pricing-link">
            Saved Workloads
          </Link>
          , and benchmark/evidence policies in{' '}
          <Link prefetch={false} href="/methodology" className="pb-pricing-link">
            Methodology
          </Link>
          .
        </p>
      </PricingMethodologySection>
    </GeneratedPageShell>
  );
}
