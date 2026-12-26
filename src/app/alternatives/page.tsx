import React from 'react';
import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../lib/catalog';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { AlternativesHubClient, type AlternativesHubItem } from '../../components/AlternativesHubClient';
import { JsonLd } from '../../components/JsonLd';
import { canonicalUrl, clampMetaDescription, pageMetadata, SITE_URL } from '../../lib/seo';

const PAGE_DESC = clampMetaDescription(
  'Explore verified alternatives and hosting deployments for all tracked AI models with explicit cost, benchmark, speed, context, license, and capability trade-offs.',
);

export const metadata: Metadata = pageMetadata({
  title: 'AI Model Alternatives — Cost, Speed & Capability Trade-Offs',
  description: PAGE_DESC,
  path: '/alternatives',
});

export default function AlternativesIndexPage() {
  const models = getIncludedCatalogModels();
  const items: AlternativesHubItem[] = models.map((m) => ({
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    modality: m.modality,
    lifecycleStatus: m.lifecycleStatus,
    successorSlug: m.successorSlug ?? null,
    score: m.score,
    hostingCount: m.hostingEndpoints.length,
  }));

  const url = canonicalUrl('/alternatives');
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#collection`,
        url,
        name: 'AI Model Alternatives | PromptBill',
        description: PAGE_DESC,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Alternatives', item: url },
        ],
      },
    ],
  };

  return (
    <ProductionAppShell currentPath="/alternatives">
      <div className="pb-intelligence">
        <header className="pb-intelligence-header"><h1 data-hero-heading="true">{"AI Model Alternatives & Deployment Trade-Offs"}</h1></header>
      <JsonLd data={jsonLd} />
      <div className="space-y-4">
        <p className="text-sm text-[var(--pb-ink-muted)] leading-relaxed max-w-3xl">
          Choose any tracked model to inspect compatible active alternatives, reviewed direct
          successors, and same-model hosting deployments evaluated on the same workload. Lower
          price or similar benchmark scores never guarantee equivalent task success without
          testing your own prompts.
        </p>
        <AlternativesHubClient items={items} />
      </div>
    </div>
    </ProductionAppShell>
  );
}
