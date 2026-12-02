import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ALL_MODELS,
  getAutoComparisonPairs,
  parseComparisonSlug,
  type CatalogModel,
} from '../../../lib/catalog';
import { ModelDetailShell } from '../../../components/ModelDetailShell';
import { CompareDetailWorkspace } from '../../../components/compare/CompareDetailWorkspace';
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
  const combined = `${modelA.slug} ${modelA.name} ${modelB.slug} ${modelB.name}`.toLowerCase();
  const hasHigh =
    combined.includes('high') ||
    combined.includes('sol') ||
    combined.includes('hydrogen');
  return hasHigh
    ? `${modelA.name} vs ${modelB.name} (High / API Price & Speed)`
    : `${modelA.name} vs ${modelB.name} — API Pricing, Speed & Benchmarks`;
}

function buildSearchDescription(modelA: CatalogModel, modelB: CatalogModel): string {
  const raw = `${modelA.name} (${fmtRate(modelA.inputPer1M)}/${fmtRate(modelA.outputPer1M)} per 1M, ${fmtBlended3to1(modelA)} 3:1 blended, ${fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative)}, score ${fmtScore(modelA.score)}) vs ${modelB.name} (${fmtRate(modelB.inputPer1M)}/${fmtRate(modelB.outputPer1M)} per 1M, ${fmtBlended3to1(modelB)} 3:1 blended, ${fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)}, score ${fmtScore(modelB.score)}).`;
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
      <ModelDetailShell>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-700">
            Comparison unavailable. Visit{' '}
            <Link href="/compare" className="font-bold text-emerald-800 underline">
              /compare
            </Link>
            .
          </div>
        </div>
      </ModelDetailShell>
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
      a: `${modelA.name} runs at ${fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative)} versus ${fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)} for ${modelB.name}.`,
    },
    {
      q: `Which has a higher benchmark score, ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} posts a composite score of ${fmtScore(modelA.score)} (Coding: ${modelA.co ?? 'N/A'}, Reasoning: ${modelA.re ?? 'N/A'}) versus ${fmtScore(modelB.score)} for ${modelB.name} (Coding: ${modelB.co ?? 'N/A'}, Reasoning: ${modelB.re ?? 'N/A'}).`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${canonicalUrl}#article`,
        url: canonicalUrl,
        headline: `${modelA.name} vs ${modelB.name}: API Pricing, Speed & Benchmark Comparison`,
        description: buildSearchDescription(modelA, modelB),
        inLanguage: 'en-US',
        author: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        publisher: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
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
          { '@type': 'ListItem', position: 3, name: `${modelA.name} vs ${modelB.name}`, item: canonicalUrl },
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
    <ModelDetailShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <CompareDetailWorkspace modelA={modelA} modelB={modelB} allModels={ALL_MODELS} />
    </ModelDetailShell>
  );
}
