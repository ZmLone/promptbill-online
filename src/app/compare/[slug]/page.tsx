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
    ? `${modelA.name} vs ${modelB.name} (High / API Price, Speed & Winner)`
    : `${modelA.name} vs ${modelB.name}: Which Is Better? (API Price & Benchmarks)`;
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
      q: `Which is better, ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} (${provA.name}) posts a composite score of ${fmtScore(modelA.score)} at ${fmtBlended3to1(
        modelA
      )}/1M 3:1 blended pricing, while ${modelB.name} (${provB.name}) scores ${fmtScore(
        modelB.score
      )} at ${fmtBlended3to1(modelB)}/1M 3:1 blended pricing. Choose ${
        (modelA.score ?? 0) >= (modelB.score ?? 0) ? modelA.name : modelB.name
      } for higher benchmark capability, or the lower-cost option when optimizing high-volume API spend.`,
    },
    {
      q: `How does ${modelA.name} compare to ${modelB.name} in API pricing?`,
      a: `${modelA.name} lists ${fmtRate(modelA.inputPer1M)} input and ${fmtRate(
        modelA.outputPer1M
      )} output per 1M tokens (${fmtBlended3to1(modelA)} 3:1 blended), while ${modelB.name} lists ${fmtRate(
        modelB.inputPer1M
      )} input and ${fmtRate(modelB.outputPer1M)} output per 1M tokens (${fmtBlended3to1(modelB)} 3:1 blended).`,
    },
    {
      q: `Which is faster, ${modelA.name} or ${modelB.name}?`,
      a: `${modelA.name} generates ${fmtSpeed(
        modelA.tokPerSec,
        modelA.isNonGenerative
      )} compared to ${fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative)} for ${modelB.name}.`,
    },
    {
      q: `Which has a higher coding and reasoning benchmark score?`,
      a: `${modelA.name} scores ${modelA.co ?? 'N/A'} in Coding (CO) and ${
        modelA.re ?? 'N/A'
      } in Reasoning (RE), versus ${modelB.co ?? 'N/A'} (CO) and ${modelB.re ?? 'N/A'} (RE) for ${modelB.name}.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${canonicalUrl}#article`,
        url: canonicalUrl,
        headline: `${modelA.name} vs ${modelB.name}: Which Is Better? API Pricing, Speed & Benchmarks`,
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
        '@type': 'SoftwareApplication',
        '@id': `${canonicalUrl}#simulator`,
        name: `${modelA.name} vs ${modelB.name} API Cost & Throughput Simulator`,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        url: canonicalUrl,
        description: `Interactive 30-day API cost calculator and live throughput simulator comparing ${modelA.name} and ${modelB.name}.`,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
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

      <div className="bg-[#fffbf5] pb-14 px-4 sm:px-8 lg:pl-[268px] lg:pr-8">
        <section className="mx-auto max-w-5xl rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 shadow-2xs space-y-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Structured Answers
            </div>
            <h2 className="text-xl font-extrabold text-stone-950">
              Frequently Asked Questions: {modelA.name} vs {modelB.name}
            </h2>
          </div>
          <div className="divide-y divide-stone-200/80 text-xs sm:text-sm">
            {faqItems.map((item) => (
              <div key={item.q} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <h3 className="font-bold text-stone-950">{item.q}</h3>
                <p className="text-stone-700 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ModelDetailShell>
  );
}
