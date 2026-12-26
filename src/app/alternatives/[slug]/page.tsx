import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  getIncludedCatalogModels,
  getIncludedModelBySlug,
} from '../../../lib/catalog';
import { buildCompareModelProjection } from '../../../lib/compareModelData';
import { selectAlternativeCandidatePool } from '../../../lib/alternativesEngine';
import { getUniqueProviders } from '../../../lib/hubs';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { AlternativesDetailClient } from '../../../components/AlternativesDetailClient';
import { JsonLd } from '../../../components/JsonLd';
import { canonicalUrl, clampMetaDescription, SITE_URL } from '../../../lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return getIncludedCatalogModels().map((model) => ({ slug: model.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const model = getIncludedModelBySlug(slug);
  if (!model) {
    return {
      title: 'Alternatives Not Found',
      robots: { index: false, follow: false },
    };
  }
  const title =
    `${model.name} Alternatives — Cost & Trade-Offs`.length <= 52
      ? `${model.name} Alternatives — Cost & Trade-Offs`
      : `${model.name} Alternatives`;
  const description = clampMetaDescription(
    `Compare active alternatives and alternative deployments for ${model.name} (${model.provider}) by workload API cost, benchmark score, throughput, context window, license, and required capabilities.`,
  );
  const url = canonicalUrl(`/alternatives/${model.slug}`);
  const ogImageUrl = `${SITE_URL}/api/og/race?model=${model.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url,
      siteName: 'PromptBill',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${model.name} Alternatives — PromptBill`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ModelAlternativesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const rawModel = getIncludedModelBySlug(slug);
  if (!rawModel) notFound();

  const allProjected = getIncludedCatalogModels().map(buildCompareModelProjection);
  const target = allProjected.find((m) => m.slug === rawModel.slug);
  if (!target) notFound();

  const candidates = selectAlternativeCandidatePool(target, allProjected, 12);
  const url = canonicalUrl(`/alternatives/${target.slug}`);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#collection`,
        url,
        name: `${target.name} Alternatives & Trade-Offs | PromptBill`,
        description: `Compatible active model alternatives and hosting deployments for ${target.name} (${target.provider}).`,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Alternatives', item: `${SITE_URL}/alternatives` },
          { '@type': 'ListItem', position: 3, name: `${target.name} Alternatives`, item: url },
        ],
      },
      {
        '@type': 'ItemList',
        name: `Active Alternatives to ${target.name}`,
        numberOfItems: candidates.length,
        itemListElement: candidates.map((cand, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: cand.name,
          url: `${SITE_URL}/models/${cand.slug}`,
        })),
      },
    ],
  };

  return (
    <ProductionAppShell
      currentPath={`/alternatives/${target.slug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Alternatives', href: '/alternatives' },
        { label: target.name },
      ]}
    >
      <div className="pb-intelligence">
        <header className="pb-intelligence-header"><h1 data-hero-heading="true">{`${target.name} Alternatives`}</h1></header>
      <JsonLd data={jsonLd} />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[var(--pb-ink-muted)]">
          <Link href="/alternatives" className="hover:underline">
            ← All model alternatives
          </Link>
          <span>·</span>
          <Link href={`/models/${target.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
            {target.name} model page
          </Link>
          <span>·</span>
          <Link href={`/compare?a=${encodeURIComponent(target.slug)}`} className="text-[var(--pb-accent-text)] hover:underline">
            Open in 6-model comparator
          </Link>
        </div>

        <AlternativesDetailClient
          target={target}
          candidates={candidates}
          validProviderSlugs={getUniqueProviders(getIncludedCatalogModels()).map((p) => p.slug)}
        />
      </div>
    </div>
    </ProductionAppShell>
  );
}
