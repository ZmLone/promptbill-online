import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  getAllProviderSlugs,
  getModelEvidenceProfile,
  getModelsByProvider,
  getProviderMatchups,
  isActivelyTrackedModel,
} from '@/lib/catalog';
import { normalizeProvider } from '@/lib/taxonomy';
import { formatTokenPrice } from '@/lib/formatPrice';
import { clampMetaDescription, clampPageTitle } from '@/lib/seo';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { JsonLd } from '@/components/JsonLd';
import { ProviderDeployments } from '@/components/compare/ProviderDeployments';
import { buildCompareModelProjection } from '@/lib/compareModelData';
import { classifyModelTask } from '@/lib/comparisonModality';

export function generateStaticParams() {
  return getProviderMatchups().map((m) => ({ slug: m.slug }));
}

function blended3to1(inRate: number | null, outRate: number | null): number | null {
  if (typeof inRate !== 'number' || typeof outRate !== 'number') return null;
  return (3 * inRate + outRate) / 4;
}

function resolveProviders(slug: string) {
  const clean = String(slug || '').toLowerCase();
  const idx = clean.indexOf('-vs-');
  if (idx <= 0) return null;

  const provASlug = normalizeProvider(clean.slice(0, idx)).slug;
  const provBSlug = normalizeProvider(clean.slice(idx + 4)).slug;
  if (!provASlug || !provBSlug || provASlug === provBSlug) return null;

  const modelsA = getModelsByProvider(provASlug).filter((m) => !m.isNonGenerative);
  const modelsB = getModelsByProvider(provBSlug).filter((m) => !m.isNonGenerative);
  if (modelsA.length === 0 && modelsB.length === 0) return null;

  const allProvs = getAllProviderSlugs();
  const nameA = allProvs.find((p) => p.providerSlug === provASlug)?.providerName || provASlug;
  const nameB = allProvs.find((p) => p.providerSlug === provBSlug)?.providerName || provBSlug;

  return {
    canonicalSlug: `${provASlug}-vs-${provBSlug}`,
    provASlug,
    provBSlug,
    nameA,
    nameB,
    modelsA,
    modelsB,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolved = resolveProviders(slug);
  if (!resolved) {
    return {
      title: 'Provider Comparison Not Found',
      robots: { index: false, follow: false },
    };
  }

  const { canonicalSlug, nameA, nameB, modelsA, modelsB } = resolved;
  const title = clampPageTitle(`${nameA} vs ${nameB} API Pricing, Models & Benchmarks`);
  const description = clampMetaDescription(
    `Compare ${nameA} (${modelsA.length} models) vs ${nameB} (${modelsB.length} models) across official API token pricing per 1M tokens, 3:1 blended cost, context limits, and benchmark scores.`
  );
  const canonicalUrl = `https://promptbill.online/compare/providers/${canonicalSlug}`;
  const raceParams = new URLSearchParams();
  if (modelsA[0]?.slug) raceParams.set('model', modelsA[0].slug);
  if (modelsB[0]?.slug) raceParams.set('rival', modelsB[0].slug);
  const raceQuery = raceParams.toString();
  const ogImageUrl = `https://promptbill.online/api/og/race${raceQuery ? `?${raceQuery}` : ''}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonicalUrl,
      siteName: 'PromptBill',
      type: 'article',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: `${nameA} vs ${nameB} — PromptBill` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ProviderComparisonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolved = resolveProviders(slug);
  if (!resolved) notFound();

  const { canonicalSlug, provASlug, provBSlug, nameA, nameB, modelsA, modelsB } = resolved;
  if (slug.toLowerCase() !== canonicalSlug) {
    permanentRedirect(`/compare/providers/${canonicalSlug}`);
  }

  const topA = [...modelsA].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 8);
  const topB = [...modelsB].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 8);

  const avgBlendA = (() => {
    const vals = modelsA
      .map((m) => blended3to1(m.inputPer1M, m.outputPer1M))
      .filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
  })();

  const avgBlendB = (() => {
    const vals = modelsB
      .map((m) => blended3to1(m.inputPer1M, m.outputPer1M))
      .filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
  })();

  const otherMatchups = getProviderMatchups()
    .filter((m) => m.slug !== canonicalSlug)
    .slice(0, 8);

  const canonicalUrl = `https://promptbill.online/compare/providers/${canonicalSlug}`;
  const summaryText = `${nameA} offers ${modelsA.length} active generative models (top benchmark score ${
    typeof topA[0]?.score === 'number' ? topA[0].score.toFixed(1) : 'N/A'
  }, average 3:1 blended price ${
    avgBlendA !== null ? `${formatTokenPrice(avgBlendA)}/1M` : 'N/A'
  }), while ${nameB} offers ${modelsB.length} active generative models (top score ${
    typeof topB[0]?.score === 'number' ? topB[0].score.toFixed(1) : 'N/A'
  }, average 3:1 blended price ${
    avgBlendB !== null ? `${formatTokenPrice(avgBlendB)}/1M` : 'N/A'
  }).`;

  const faqItems = [
    {
      q: `Which provider has higher benchmark scores, ${nameA} or ${nameB}?`,
      a: `${nameA}'s top-ranked model is ${topA[0]?.name ?? 'N/A'} (${
        typeof topA[0]?.score === 'number' ? topA[0].score.toFixed(1) : 'N/A'
      } composite score), compared to ${topB[0]?.name ?? 'N/A'} (${
        typeof topB[0]?.score === 'number' ? topB[0].score.toFixed(1) : 'N/A'
      }) for ${nameB}.`,
    },
    {
      q: `How do ${nameA} and ${nameB} compare on API token pricing?`,
      a: `Across active generative models, ${nameA} averages ${
        avgBlendA !== null ? `${formatTokenPrice(avgBlendA)}/1M` : 'N/A'
      } at a 3:1 input-to-output ratio versus ${
        avgBlendB !== null ? `${formatTokenPrice(avgBlendB)}/1M` : 'N/A'
      } for ${nameB}.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${canonicalUrl}#article`,
        url: canonicalUrl,
        mainEntityOfPage: canonicalUrl,
        headline: `${nameA} vs ${nameB} API Pricing & Benchmarks`,
        description: summaryText,
        inLanguage: 'en-US',
        author: { '@id': 'https://promptbill.online/#organization' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-key-facts="true"]'],
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
          { '@type': 'ListItem', position: 2, name: 'Compare', item: 'https://promptbill.online/compare' },
          { '@type': 'ListItem', position: 3, name: `${nameA} vs ${nameB}`, item: canonicalUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  return (
    <ProductionAppShell
      currentPath={`/compare/providers/${canonicalSlug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Compare', href: '/compare' },
        { label: `${nameA} vs ${nameB}` },
      ]}
    >
      <div className="pb-intelligence">
      <JsonLd data={jsonLd} />
      <div className="space-y-6">

        <section className="pb-intelligence-header">
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--pb-ink)]">
            {nameA} vs {nameB} API Pricing &amp; Benchmarks
          </h1>
          <p data-key-facts="true" className="text-sm text-[var(--pb-ink-muted)] leading-relaxed">
            {summaryText}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
              <div className="text-xs font-semibold text-[var(--pb-ink-muted)]">Top {nameA} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-[var(--pb-ink)]">
                {typeof topA[0]?.score === 'number' ? topA[0].score.toFixed(1) : 'N/A'}
              </div>
              <div className="text-xs text-[var(--pb-ink-muted)]">{topA[0]?.name ?? '—'}</div>
            </div>
            <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
              <div className="text-xs font-semibold text-[var(--pb-ink-muted)]">Top {nameB} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-[var(--pb-ink)]">
                {typeof topB[0]?.score === 'number' ? topB[0].score.toFixed(1) : 'N/A'}
              </div>
              <div className="text-xs text-[var(--pb-ink-muted)]">{topB[0]?.name ?? '—'}</div>
            </div>
            <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4">
              <div className="text-xs font-semibold text-[var(--pb-ink-muted)]">Avg 3:1 Blended / 1M</div>
              <div className="mt-1 font-mono text-sm font-extrabold text-[var(--pb-accent-text)]">
                {avgBlendA !== null ? formatTokenPrice(avgBlendA) : 'N/A'} vs{' '}
                {avgBlendB !== null ? formatTokenPrice(avgBlendB) : 'N/A'}
              </div>
              <div className="text-xs text-[var(--pb-ink-muted)]">
                {nameA} vs {nameB}
              </div>
            </div>
          </div>
        </section>

        <ProviderDeployments
          providers={[
            { name: nameA, models: topA.filter((model) => classifyModelTask(model) === 'text').map(buildCompareModelProjection) },
            { name: nameB, models: topB.filter((model) => classifyModelTask(model) === 'text').map(buildCompareModelProjection) },
          ]}
        />

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="pb-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--pb-ink)]">{nameA} Lineup</h2>
              <Link prefetch={false} href={`/providers/${provASlug}`} className="text-xs font-semibold text-[var(--pb-accent-text)] hover:underline">
                All {nameA} models →
              </Link>
            </div>
            <div className="divide-y divide-[var(--pb-border)]">
              {topA.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link prefetch={false} href={`/models/${m.slug}`} className="font-bold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)]">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-[var(--pb-ink-muted)]">
                        Score {typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'} · {m.contextWindow ?? 'N/A'}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-[var(--pb-ink)]">
                        {b !== null ? `${formatTokenPrice(b)}/1M` : 'N/A'}
                      </div>
                      <Link prefetch={false} href={`/cost/${m.slug}`} className="text-[11px] text-[var(--pb-accent-text)] hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pb-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--pb-ink)]">{nameB} Lineup</h2>
              <Link prefetch={false} href={`/providers/${provBSlug}`} className="text-xs font-semibold text-[var(--pb-accent-text)] hover:underline">
                All {nameB} models →
              </Link>
            </div>
            <div className="divide-y divide-[var(--pb-border)]">
              {topB.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link prefetch={false} href={`/models/${m.slug}`} className="font-bold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)]">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-[var(--pb-ink-muted)]">
                        Score {typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'} · {m.contextWindow ?? 'N/A'}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-[var(--pb-ink)]">
                        {b !== null ? `${formatTokenPrice(b)}/1M` : 'N/A'}
                      </div>
                      <Link prefetch={false} href={`/cost/${m.slug}`} className="text-[11px] text-[var(--pb-accent-text)] hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {(() => {
          const summarize = (list: typeof modelsA) => {
            const active = list.filter(isActivelyTrackedModel).length;
            const historical = list.length - active;
            const tiers = list.map((m) => getModelEvidenceProfile(m).fields.pricing.sourceTier);
            const primary = tiers.filter((t) => t === 'primary').length;
            const secondary = tiers.filter((t) => t === 'secondary').length;
            const modalities = Array.from(new Set(list.map((m) => m.modality).filter(Boolean))).sort();
            return { active, historical, primary, secondary, modalities };
          };
          const sA = summarize(modelsA);
          const sB = summarize(modelsB);
          return (
            <section className="pb-card p-6 space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                  Provenance &amp; Comparability
                </div>
                <h2 className="text-lg font-extrabold text-[var(--pb-ink)]">
                  Lineup Scope, Provenance &amp; Trade-Offs
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[var(--pb-ink-muted)]">
                  Portfolio averages depend on how many budget vs. flagship or historical models each lab lists. Compare individual task-fit models rather than picking a universal provider winner.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-1.5">
                  <h3 className="font-bold text-[var(--pb-ink)]">{nameA} Snapshot</h3>
                  <p className="text-[var(--pb-ink-muted)]">
                    Lifecycle: <strong>{sA.active} active</strong>
                    {sA.historical > 0 ? ` · ${sA.historical} historical` : ''}
                  </p>
                  <p className="text-[var(--pb-ink-muted)]">
                    Pricing sources: <strong>{sA.primary} primary official docs</strong> ·{' '}
                    <strong>{sA.secondary} secondary router/feed</strong>
                  </p>
                  <p className="text-[var(--pb-ink-muted)]">
                    Tracked modalities: {sA.modalities.length > 0 ? sA.modalities.join(', ') : 'text'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-1.5">
                  <h3 className="font-bold text-[var(--pb-ink)]">{nameB} Snapshot</h3>
                  <p className="text-[var(--pb-ink-muted)]">
                    Lifecycle: <strong>{sB.active} active</strong>
                    {sB.historical > 0 ? ` · ${sB.historical} historical` : ''}
                  </p>
                  <p className="text-[var(--pb-ink-muted)]">
                    Pricing sources: <strong>{sB.primary} primary official docs</strong> ·{' '}
                    <strong>{sB.secondary} secondary router/feed</strong>
                  </p>
                  <p className="text-[var(--pb-ink-muted)]">
                    Tracked modalities: {sB.modalities.length > 0 ? sB.modalities.join(', ') : 'text'}
                  </p>
                </div>
              </div>
            </section>
          );
        })()}

        <section className="pb-card p-6 space-y-3">
          <h2 className="text-base font-extrabold text-[var(--pb-ink)]">More Provider Matchups</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {otherMatchups.map((item) => (
              <Link prefetch={false}
                key={item.slug}
                href={`/compare/providers/${item.slug}`}
                className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3.5 py-2 font-semibold text-[var(--pb-ink)] hover:border-[var(--pb-accent)]"
              >
                {item.providerAName} vs {item.providerBName}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
    </ProductionAppShell>
  );
}
