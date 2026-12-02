import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ALL_MODELS,
  getAutoComparisonPairs,
  parseComparisonSlug,
  type CatalogModel,
} from '../../../lib/catalog';
import { SiteShell } from '../../../components/SiteShell';
import { CompareSlugInteractive } from '../../../components/CompareSlugInteractive';
import { formatCurrency } from '../../../lib/pricingEngine';
import { normalizeProvider } from '../../../lib/taxonomy';
import { clampMetaDescription } from '../../../lib/seo';

export function generateStaticParams() {
  return getAutoComparisonPairs(60).map((pair) => ({ slug: pair.slug }));
}

function resolvePair(slug: string): { slug: string; modelA: CatalogModel; modelB: CatalogModel } | null {
  const parsed = parseComparisonSlug(slug);
  if (parsed) return parsed;
  if (ALL_MODELS.length >= 2) {
    const a = ALL_MODELS[0];
    const b = ALL_MODELS[1];
    return { slug: `${a.slug}-vs-${b.slug}`, modelA: a, modelB: b };
  }
  return null;
}

function fmtScore(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(1) : 'N/A';
}

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

function fmtSpeed(val: number | null, isNonGen?: boolean): string {
  if (isNonGen) return 'Single-pass';
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? `${val} tok/s` : 'N/A';
}

function fmtBlended3to1(m: CatalogModel): string {
  if (
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M)
  ) {
    return formatCurrency((3 * m.inputPer1M + m.outputPer1M) / 4);
  }
  return 'N/A';
}

function buildSearchTitle(modelA: CatalogModel, modelB: CatalogModel): string {
  const combinedText = `${modelA.slug} ${modelA.name} ${modelB.slug} ${modelB.name}`.toLowerCase();
  const hasHighTier =
    combinedText.includes('high') ||
    combinedText.includes('sol') ||
    combinedText.includes('hydrogen');
  const tierHint = hasHighTier
    ? ' (High / API Price & Speed)'
    : ' — API Pricing, Speed & Benchmarks';
  return `${modelA.name} vs ${modelB.name}${tierHint}`;
}

function buildSearchDescription(modelA: CatalogModel, modelB: CatalogModel): string {
  const aIn = fmtRate(modelA.inputPer1M);
  const aOut = fmtRate(modelA.outputPer1M);
  const aSpeed = fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative);
  const aScore = fmtScore(modelA.score);

  const bIn = fmtRate(modelB.inputPer1M);
  const bOut = fmtRate(modelB.outputPer1M);
  const bSpeed = fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative);
  const bScore = fmtScore(modelB.score);

  const aBlend = fmtBlended3to1(modelA);
  const bBlend = fmtBlended3to1(modelB);

  const raw = `${modelA.name} (${aIn}/${aOut} per 1M, ${aBlend} 3:1 blended, ${aSpeed}, score ${aScore}) vs ${modelB.name} (${bIn}/${bOut} per 1M, ${bBlend} 3:1 blended, ${bSpeed}, score ${bScore}). Compare API token cost, latency & benchmarks.`;
  return clampMetaDescription(raw);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pair = resolvePair(slug);
  if (!pair) {
    return {
      title: 'Model Comparison',
      description: 'Side-by-side LLM comparison on PromptBill.',
    };
  }
  const { modelA, modelB } = pair;
  const title = buildSearchTitle(modelA, modelB);
  const description = buildSearchDescription(modelA, modelB);
  const canonicalUrl = `https://promptbill.online/compare/${modelA.slug}-vs-${modelB.slug}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonicalUrl,
      siteName: 'PromptBill',
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
    },
  };
}

export default async function ComparePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const pair = resolvePair(slug);

  if (!pair) {
    return (
      <SiteShell title="Model Comparison" subtitle="promptbill.online/compare">
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Model comparison data is currently unavailable. Visit{' '}
          <Link href="/compare" className="font-semibold text-emerald-800 underline">
            /compare
          </Link>{' '}
          to browse available matchups.
        </div>
      </SiteShell>
    );
  }

  const { modelA, modelB } = pair;
  const provA = normalizeProvider(modelA.provider);
  const provB = normalizeProvider(modelB.provider);
  const canonicalUrl = `https://promptbill.online/compare/${modelA.slug}-vs-${modelB.slug}`;

  const faqItems = [
    {
      q: `How does ${modelA.name} compare to ${modelB.name} in API pricing?`,
      a: `${modelA.name} (${provA.name}) lists ${fmtRate(modelA.inputPer1M)} input and ${fmtRate(modelA.outputPer1M)} output per 1M tokens (${fmtBlended3to1(modelA)} 3:1 blended), while ${modelB.name} (${provB.name}) lists ${fmtRate(modelB.inputPer1M)} input and ${fmtRate(modelB.outputPer1M)} output per 1M tokens (${fmtBlended3to1(modelB)} 3:1 blended).`,
    },
    {
      q: `Which is faster, ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} has a throughput of ${fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative)} compared to ${fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)} for ${modelB.name}.`,
    },
    {
      q: `Which has a higher benchmark score, ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} has a composite score of ${fmtScore(modelA.score)} (Coding: ${modelA.co ?? 'N/A'}, Reasoning: ${modelA.re ?? 'N/A'}) versus ${fmtScore(modelB.score)} for ${modelB.name} (Coding: ${modelB.co ?? 'N/A'}, Reasoning: ${modelB.re ?? 'N/A'}).`,
    },
    {
      q: `What are the context windows for ${modelA.name} and ${modelB.name}?`,
      a: `${modelA.name} supports a ${modelA.contextWindow ?? 'N/A'} context window, compared to ${modelB.contextWindow ?? 'N/A'} for ${modelB.name}.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: `${buildSearchTitle(modelA, modelB)} | PromptBill`,
        description: buildSearchDescription(modelA, modelB),
        inLanguage: 'en-US',
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
            { '@type': 'ListItem', position: 2, name: 'Compare', item: 'https://promptbill.online/compare' },
            {
              '@type': 'ListItem',
              position: 3,
              name: `${modelA.name} vs ${modelB.name}`,
              item: canonicalUrl,
            },
          ],
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <SiteShell
      title={`${modelA.name} vs ${modelB.name} — Pricing, Speed & Benchmarks`}
      subtitle={`promptbill.online/compare/${modelA.slug}-vs-${modelB.slug}`}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <article className="space-y-6">
        <CompareSlugInteractive
          modelA={modelA}
          modelB={modelB}
          allModels={ALL_MODELS}
        />

        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Quick Comparison FAQ
          </h2>
          <div className="divide-y divide-slate-200 text-xs sm:text-sm">
            {faqItems.map((item) => (
              <div key={item.q} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <h3 className="font-bold text-slate-900">{item.q}</h3>
                <p className="text-slate-700 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </article>
    </SiteShell>
  );
}
