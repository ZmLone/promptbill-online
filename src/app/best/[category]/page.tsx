import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  getActivelyTrackedCatalogModels,
  getModelEvidenceProfile,
  getModelUseCaseProfile,
  type CatalogModel,
} from '@/lib/catalog';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { formatTokenPrice } from '@/lib/formatPrice';
import { parseContextTokens } from '@/lib/pricingEngine';
import {
  compareNullableMetric,
  computeTokenBlended3to1,
  isVerifiedFreeTokenOffer,
} from '@/lib/discoveryFoundation';
import { clampMetaDescription, clampPageTitle } from '@/lib/seo';
import { EditorialShell, EditorialTable } from '@/components/editorial/EditorialShell';
import { JsonLd } from '@/components/JsonLd';

interface BestCategoryConfig {
  label: string;
  title: string;
  description: string;
  methodologyNote: string;
  filter: (m: CatalogModel) => boolean;
  compare: (a: CatalogModel, b: CatalogModel) => number;
}

const BEST_CATEGORIES: Record<string, BestCategoryConfig> = {
  'coding-llms': {
    label: 'Coding LLMs',
    title: 'Best Coding LLMs Ranked by Coding (CO) Benchmark & API Cost',
    description:
      'Active generative text models with recorded Coding (CO) benchmark scores, ordered strictly by CO score (missing CO scores excluded rather than substituted with composite scores).',
    methodologyNote:
      'Ranked strictly by measured Coding (CO) score among active generative text models. Models without a recorded CO score are excluded from this ranking rather than substituting composite scores or zero. Tie-broken by composite score, then slug.',
    filter: (m) => typeof m.co === 'number' && Number.isFinite(m.co),
    compare: (a, b) =>
      compareNullableMetric(a.co, b.co, 'desc') ||
      compareNullableMetric(a.score, b.score, 'desc') ||
      a.slug.localeCompare(b.slug),
  },
  'cheapest-rag-models': {
    label: 'Cheapest RAG Models',
    title: 'Lowest-Cost Text & RAG Models by 3:1 Blended Token Price',
    description:
      'Active generative text models with verified or recorded per-1M-token pricing, ordered by 3:1 blended input/output cost with verified $0 free offers clearly labeled.',
    methodologyNote:
      'Ranked by 3:1 blended token cost ((3 × input + output) / 4) among active generative text models with known per-1M-token rates. Missing prices are excluded rather than treated as $0; verified free offers are labeled explicitly. Canonical RAG suitability is badged where documented.',
    filter: (m) => computeTokenBlended3to1(m.pricingUnit, m.inputPer1M, m.outputPer1M) !== null,
    compare: (a, b) =>
      compareNullableMetric(
        computeTokenBlended3to1(a.pricingUnit, a.inputPer1M, a.outputPer1M),
        computeTokenBlended3to1(b.pricingUnit, b.inputPer1M, b.outputPer1M),
        'asc',
      ) ||
      compareNullableMetric(a.score, b.score, 'desc') ||
      a.slug.localeCompare(b.slug),
  },
  'high-context-models': {
    label: 'High-Context LLMs',
    title: 'High-Context LLMs (200K–2M+ Context Windows)',
    description:
      'Active generative text models with documented 200K+ token context windows, ordered strictly by context capacity then recorded composite score (missing scores sorted last, never substituted with zero).',
    methodologyNote:
      'Filtered to active generative text models with a documented context window of at least 200,000 tokens. Ordered strictly by context window descending, then measured composite score descending (missing scores sort after scored models, never treated as zero).',
    filter: (m) => (parseContextTokens(m.contextWindow) ?? 0) >= 200_000,
    compare: (a, b) =>
      compareNullableMetric(
        parseContextTokens(a.contextWindow),
        parseContextTokens(b.contextWindow),
        'desc',
      ) ||
      compareNullableMetric(a.score, b.score, 'desc') ||
      a.slug.localeCompare(b.slug),
  },
  'reasoning-llms': {
    label: 'Reasoning LLMs',
    title: 'Best Reasoning LLMs Ranked by Reasoning (RE) Benchmark',
    description:
      'Active generative text models with recorded Reasoning (RE) benchmark scores, ordered strictly by RE score alongside API token pricing and evidence status.',
    methodologyNote:
      'Ranked strictly by measured Reasoning (RE) score among active generative text models. Models without a recorded RE score are excluded rather than falling back to unrelated metrics or zero. Tie-broken by composite score, then slug.',
    filter: (m) => typeof m.re === 'number' && Number.isFinite(m.re),
    compare: (a, b) =>
      compareNullableMetric(a.re, b.re, 'desc') ||
      compareNullableMetric(a.score, b.score, 'desc') ||
      a.slug.localeCompare(b.slug),
  },
};

export function generateStaticParams() {
  return Object.keys(BEST_CATEGORIES).map((category) => ({ category }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const cfg = BEST_CATEGORIES[category];
  if (!cfg) {
    return {
      title: 'Category Not Found',
      robots: { index: false, follow: false },
    };
  }

  const canonicalUrl = `https://promptbill.online/best/${category}`;
  const description = clampMetaDescription(cfg.description);
  const ogImageUrl = 'https://promptbill.online/logo.png?v=2';
  const title = clampPageTitle(cfg.title);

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
      type: 'website',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: `${title} — PromptBill` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function BestWorkloadPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const cfg = BEST_CATEGORIES[category];
  if (!cfg) notFound();

  const models = getActivelyTrackedCatalogModels().filter(
    (m) => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens' && !m.isNonGenerative,
  );
  const ranked = [...models].filter(cfg.filter).sort(cfg.compare).slice(0, 25);

  const canonicalUrl = `https://promptbill.online/best/${category}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        url: canonicalUrl,
        name: `${cfg.title} | PromptBill`,
        description: cfg.description,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        mainEntity: { '@id': `${canonicalUrl}#itemlist` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-key-facts="true"]'],
        },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: cfg.title,
        numberOfItems: ranked.length,
        itemListElement: ranked.map((m, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Leaderboard', item: 'https://promptbill.online/leaderboard' },
          { '@type': 'ListItem', position: 3, name: cfg.label, item: canonicalUrl },
        ],
      },
    ],
  };

  return (
    <EditorialShell
      currentPath={`/best/${category}`}
      title={cfg.title}
      subtitle={`RANKINGS · ${cfg.label.toUpperCase()} · ACTIVE TEXT MODELS ONLY`}
    >
      <JsonLd data={jsonLd} />
      <div className="space-y-5">
        <div
          data-key-facts="true"
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm text-slate-700 space-y-1.5"
        >
          <p className="font-semibold text-slate-900">Ranking methodology &amp; caveats</p>
          <p>{cfg.methodologyNote}</p>
          <p className="text-xs text-slate-600">
            Non-text, non-generative, and deprecated/retired models are excluded. Check{' '}
            <Link prefetch={false} href="/methodology" className="font-semibold text-emerald-800 underline">
              Methodology
            </Link>{' '}
            or run your own workload in the{' '}
            <Link prefetch={false} href="/tools/llm-selector" className="font-semibold text-emerald-800 underline">
              Intelligent Model Finder
            </Link>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(BEST_CATEGORIES).map(([slug, item]) => (
            <Link prefetch={false}
              key={slug}
              href={`/best/${slug}`}
              className={`rounded-full px-3 py-1.5 font-semibold ${
                slug === category
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <EditorialTable label="Category rankings">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
            <caption className="sr-only">{cfg.title}</caption>
            <thead className="border-b border-slate-200 bg-slate-100/80 text-xs font-semibold text-slate-700">
              <tr>
                <th scope="col" className="py-3 px-3">#</th>
                <th scope="col" className="py-3 px-3">Model &amp; Evidence</th>
                <th scope="col" className="py-3 px-3">Score</th>
                <th scope="col" className="py-3 px-3">CO / RE</th>
                <th scope="col" className="py-3 px-3">Context</th>
                <th scope="col" className="py-3 px-3">3:1 Blended (/1M)</th>
                <th scope="col" className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {ranked.map((m, idx) => {
                const blended = computeTokenBlended3to1(m.pricingUnit, m.inputPer1M, m.outputPer1M);
                const ev = getModelEvidenceProfile(m);
                const useCases = getModelUseCaseProfile(m);
                const isFree = isVerifiedFreeTokenOffer({
                  pricingUnit: m.pricingUnit,
                  inputPer1M: m.inputPer1M,
                  outputPer1M: m.outputPer1M,
                  pricingStatus: ev.fields.pricing.verificationStatus,
                });
                return (
                  <tr key={m.slug} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="py-3 px-3 font-mono font-bold text-slate-500">{idx + 1}</td>
                    <th scope="row" className="py-3 px-3 font-normal">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="font-semibold text-slate-950 hover:underline"
                        >
                          {m.name}
                        </Link>
                        <ModelStatusBadge record={m} />
                        {category === 'cheapest-rag-models' && useCases.verifiedUseCases.includes('rag') ? (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            RAG verified
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        <Link prefetch={false} href={`/providers/${m.providerSlug}`} className="hover:underline">
                          {m.provider}
                        </Link>{' '}
                        · Pricing: {ev.fields.pricing.verificationStatus} · Benchmarks:{' '}
                        {ev.fields.benchmarks.verificationStatus}
                      </div>
                    </th>
                    <td className="py-3 px-3 font-mono font-bold text-slate-900">
                      {m.score !== null ? m.score.toFixed(1) : 'N/A'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">
                      {m.co !== null ? m.co : 'N/A'} / {m.re !== null ? m.re : 'N/A'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">
                      {m.contextWindow ?? 'Unknown'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-900">
                      {blended === null
                        ? 'Unknown'
                        : blended === 0 && isFree
                          ? '$0.00 (Free)'
                          : formatTokenPrice(blended)}
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-semibold whitespace-nowrap">
                      <Link prefetch={false}
                        href={`/alternatives/${m.slug}`}
                        className="text-emerald-800 hover:underline"
                      >
                        Alternatives
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </EditorialTable>
      </div>
    </EditorialShell>
  );
}
