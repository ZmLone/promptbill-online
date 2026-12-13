import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getAllProviderSlugs, getModelsByProvider, getProviderMatchups } from '@/lib/catalog';
import { normalizeProvider } from '@/lib/taxonomy';
import { formatTokenPrice } from '@/lib/formatPrice';
import { clampMetaDescription, clampPageTitle } from '@/lib/seo';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';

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
          cssSelector: ['[data-geo-facts="true"]'],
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
    <SiteShell hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-5xl space-y-8 py-4 sm:py-6">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
          <Link href="/" className="hover:text-slate-900">Home</Link>
          <span>/</span>
          <Link href="/compare" className="hover:text-slate-900">Compare</Link>
          <span>/</span>
          <span className="font-medium text-slate-900">{nameA} vs {nameB}</span>
        </nav>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Provider vs. Provider API Comparison
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-950">
            {nameA} vs {nameB} API Pricing &amp; Benchmarks
          </h1>
          <p data-geo-facts="true" className="text-sm text-slate-700 leading-relaxed">
            {summaryText}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold text-slate-500">Top {nameA} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-slate-950">
                {typeof topA[0]?.score === 'number' ? topA[0].score.toFixed(1) : 'N/A'}
              </div>
              <div className="text-xs text-slate-600">{topA[0]?.name ?? '—'}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold text-slate-500">Top {nameB} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-slate-950">
                {typeof topB[0]?.score === 'number' ? topB[0].score.toFixed(1) : 'N/A'}
              </div>
              <div className="text-xs text-slate-600">{topB[0]?.name ?? '—'}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold text-slate-500">Avg 3:1 Blended / 1M</div>
              <div className="mt-1 font-mono text-sm font-extrabold text-emerald-900">
                {avgBlendA !== null ? formatTokenPrice(avgBlendA) : 'N/A'} vs{' '}
                {avgBlendB !== null ? formatTokenPrice(avgBlendB) : 'N/A'}
              </div>
              <div className="text-xs text-slate-600">
                {nameA} vs {nameB}
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950">{nameA} Lineup</h2>
              <Link href={`/providers/${provASlug}`} className="text-xs font-semibold text-emerald-800 hover:underline">
                All {nameA} models →
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {topA.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link href={`/models/${m.slug}`} className="font-bold text-slate-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-slate-500">
                        Score {typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'} · {m.contextWindow ?? 'N/A'}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-slate-900">
                        {b !== null ? `${formatTokenPrice(b)}/1M` : 'N/A'}
                      </div>
                      <Link href={`/cost/${m.slug}`} className="text-[11px] text-emerald-800 hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-950">{nameB} Lineup</h2>
              <Link href={`/providers/${provBSlug}`} className="text-xs font-semibold text-emerald-800 hover:underline">
                All {nameB} models →
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {topB.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link href={`/models/${m.slug}`} className="font-bold text-slate-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-slate-500">
                        Score {typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'} · {m.contextWindow ?? 'N/A'}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-slate-900">
                        {b !== null ? `${formatTokenPrice(b)}/1M` : 'N/A'}
                      </div>
                      <Link href={`/cost/${m.slug}`} className="text-[11px] text-emerald-800 hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-3">
          <h2 className="text-base font-extrabold text-slate-950">More Provider Matchups</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {otherMatchups.map((item) => (
              <Link
                key={item.slug}
                href={`/compare/providers/${item.slug}`}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 font-semibold text-slate-800 hover:border-emerald-700"
              >
                {item.providerAName} vs {item.providerBName}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
