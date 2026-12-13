import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getIncludedCatalogModels } from '@/lib/catalog';
import { formatTokenPrice } from '@/lib/formatPrice';
import { clampMetaDescription, clampPageTitle } from '@/lib/seo';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';

function parseContextTokens(ctx: string | null | undefined): number {
  if (!ctx) return 0;
  const s = String(ctx).trim().toUpperCase().replace(/,/g, '');
  const m = s.match(/^([\d.]+)\s*([KM])?/);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num)) return 0;
  if (m[2] === 'M') return num * 1_000_000;
  if (m[2] === 'K') return num * 1_000;
  return num;
}

const BEST_CATEGORIES: Record<
  string,
  {
    label: string;
    title: string;
    description: string;
    filter?: (m: ReturnType<typeof getIncludedCatalogModels>[number]) => boolean;
    pickMetric: (m: ReturnType<typeof getIncludedCatalogModels>[number]) => number;
    sortAsc?: boolean;
  }
> = {
  'coding-llms': {
    label: 'Coding LLMs',
    title: 'Best Coding LLMs Ranked by Benchmark & 3:1 Blended Cost',
    description:
      'Top active models for software engineering, code generation, and debugging, ranked by Coding (CO), Agentic (AG), and composite benchmark performance.',
    pickMetric: (m) => m.co ?? m.score ?? -1,
  },
  'cheapest-rag-models': {
    label: 'Cheapest RAG Models',
    title: 'Best & Cheapest RAG Models by 3:1 Blended Token Cost',
    description:
      'Cost-efficient models for retrieval-augmented generation and high-context prompt workloads, sorted by lowest 3:1 blended cost per 1M tokens.',
    sortAsc: true,
    pickMetric: (m) =>
      typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
        ? (3 * m.inputPer1M + m.outputPer1M) / 4
        : Number.POSITIVE_INFINITY,
  },
  'high-context-models': {
    label: 'High-Context LLMs',
    title: 'Best High-Context LLMs (200K–2M+ Context Windows)',
    description:
      'Active models with 200K+ token context windows for long documents, multi-file repositories, and large RAG payloads, ranked by context capacity and benchmark score.',
    filter: (m) => parseContextTokens(m.contextWindow) >= 200_000,
    pickMetric: (m) => parseContextTokens(m.contextWindow) + (m.score ?? 0) * 100,
  },
  'reasoning-llms': {
    label: 'Reasoning LLMs',
    title: 'Best Reasoning & Agentic LLMs (RE & AG Scores)',
    description:
      'Models leading multi-step reasoning (RE), quantitative math (MA), and tool-calling workflows (AG), with per-1M API pricing.',
    pickMetric: (m) => m.re ?? m.score ?? -1,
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

  const models = getIncludedCatalogModels().filter((m) => !m.isNonGenerative);
  const ranked = [...models]
    .filter((m) => (cfg.filter ? cfg.filter(m) : true))
    .filter((m) => Number.isFinite(cfg.pickMetric(m)) && cfg.pickMetric(m) >= 0)
    .sort((a, b) =>
      cfg.sortAsc ? cfg.pickMetric(a) - cfg.pickMetric(b) : cfg.pickMetric(b) - cfg.pickMetric(a)
    )
    .slice(0, 25);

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
          cssSelector: ['[data-geo-facts="true"]'],
        },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#itemlist`,
        name: cfg.title,
        numberOfItems: ranked.length,
        itemListElement: ranked.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
          { '@type': 'ListItem', position: 2, name: cfg.label, item: canonicalUrl },
        ],
      },
    ],
  };

  return (
    <SiteShell hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-5xl space-y-6 py-4 sm:py-6">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
          <Link href="/" className="hover:text-slate-900">Home</Link>
          <span>/</span>
          <Link href="/leaderboard" className="hover:text-slate-900">Leaderboard</Link>
          <span>/</span>
          <span className="font-medium text-slate-900">{cfg.label}</span>
        </nav>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Workload Matchup
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-950">
            {cfg.title}
          </h1>
          <p data-geo-facts="true" className="text-sm text-slate-700 leading-relaxed">
            {cfg.description}
          </p>
          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            {Object.entries(BEST_CATEGORIES).map(([slug, item]) => (
              <Link
                key={slug}
                href={`/best/${slug}`}
                className={`rounded-full px-3.5 py-1.5 font-semibold ${
                  slug === category
                    ? 'bg-slate-950 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-2xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold text-slate-600">
                <th scope="col" className="py-3 px-3">#</th>
                <th scope="col" className="py-3 px-3">Model</th>
                <th scope="col" className="py-3 px-3">Score</th>
                <th scope="col" className="py-3 px-3">CO / AG / RE</th>
                <th scope="col" className="py-3 px-3">Input / Output</th>
                <th scope="col" className="py-3 px-3">3:1 Blended</th>
                <th scope="col" className="py-3 px-3">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ranked.map((m, i) => {
                const blend =
                  typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
                    ? (3 * m.inputPer1M + m.outputPer1M) / 4
                    : null;
                return (
                  <tr key={m.slug}>
                    <td className="py-3 px-3 font-mono text-slate-500">{i + 1}</td>
                    <td className="py-3 px-3">
                      <Link href={`/models/${m.slug}`} className="font-bold text-slate-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="text-[11px] text-slate-500">{m.provider}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">
                      {typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-700">
                      {m.co ?? '–'} / {m.ag ?? '–'} / {m.re ?? '–'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">
                      {formatTokenPrice(m.inputPer1M)} / {formatTokenPrice(m.outputPer1M)}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-900">
                      {blend !== null ? `${formatTokenPrice(blend)}/1M` : 'N/A'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">{m.contextWindow ?? 'N/A'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </SiteShell>
  );
}
