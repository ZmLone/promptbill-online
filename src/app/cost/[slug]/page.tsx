import { getIncludedCatalogModels } from '@/lib/catalog';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  getModelBySlug,
  getSuccessorModel,
  isActivelyTrackedModel,
} from '@/lib/catalog';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { formatTokenPrice } from '@/lib/formatPrice';
import { normalizeProvider } from '@/lib/taxonomy';
import { clampMetaDescription, canonicalUrl } from '@/lib/seo';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import {
  MULTIMODAL_CALCULATOR_ROUTES,
  TEXT_CALCULATOR_ROUTES,
  buildCrossToolUrl,
} from '@/lib/calculatorShare';
import { getReadyMultimodalCategoriesForModel } from '@/lib/multimodalToolData';

export const dynamicParams = false;

export function generateStaticParams() {
  return getIncludedCatalogModels().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const model = getModelBySlug(slug);
  if (!model) {
    return {
      title: 'Model Cost Calculator Not Found',
      robots: { index: false, follow: false },
    };
  }

  const prov = normalizeProvider(model.provider).name;
  const inStr = formatTokenPrice(model.inputPer1M);
  const outStr = formatTokenPrice(model.outputPer1M);
  const title = `${model.name} API Cost Calculator`;
  const description = clampMetaDescription(
    `Calculate ${model.name} (${prov}) API spend for 1M, 10M, and 100M tokens. Current rates: ${inStr} input / ${outStr} output per 1M tokens with caching & batch discounts.`
  );
  const canonical = canonicalUrl(`/cost/${model.slug}`);
  const ogImageUrl = `https://promptbill.online/api/og/race?model=${model.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonical,
      siteName: 'PromptBill',
      type: 'article',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: `${model.name} API Cost — PromptBill` }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SingleModelCostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const model = getModelBySlug(slug);
  if (!model) notFound();

  if (model.slug !== slug) {
    permanentRedirect(`/cost/${model.slug}`);
  }

  const prov = normalizeProvider(model.provider);
  const isNonGen = Boolean(model.isNonGenerative);
  const inRate = typeof model.inputPer1M === 'number' ? model.inputPer1M : null;
  const outRate = typeof model.outputPer1M === 'number' ? model.outputPer1M : null;
  const blendRate =
    isNonGen
      ? inRate
      : inRate !== null && outRate !== null
      ? (3 * inRate + outRate) / 4
      : null;
  const cachedRate = typeof model.cachedInputPer1M === 'number' ? model.cachedInputPer1M : null;

  const volumes = isNonGen
    ? [
        { label: '1M Input Tokens', inTok: 1_000_000, outTok: 0 },
        { label: '10M Input Tokens', inTok: 10_000_000, outTok: 0 },
        { label: '100M Input Tokens', inTok: 100_000_000, outTok: 0 },
      ]
    : [
        { label: '1M Tokens (3:1 mix)', inTok: 750_000, outTok: 250_000 },
        { label: '10M Tokens (3:1 mix)', inTok: 7_500_000, outTok: 2_500_000 },
        { label: '100M Tokens (3:1 mix)', inTok: 75_000_000, outTok: 25_000_000 },
      ];

  const successorModel = getSuccessorModel(model.slug);
  const successor =
    successorModel && successorModel.slug !== model.slug ? successorModel : null;
  const canonicalUrl = `https://promptbill.online/cost/${model.slug}`;
  const summaryText = isNonGen
    ? `${model.name} (${prov.name}) is a single-pass model billed at ${formatTokenPrice(inRate)} per 1M input tokens (${
        inRate !== null ? `${formatTokenPrice(inRate * 10)} for 10M tokens, ${formatTokenPrice(inRate * 100)} for 100M tokens` : 'N/A'
      }).`
    : `${model.name} (${prov.name}) costs ${formatTokenPrice(inRate)} per 1M input tokens and ${formatTokenPrice(
        outRate
      )} per 1M output tokens, equating to ${formatTokenPrice(blendRate)} per 1M tokens at a standard 3:1 input-to-output ratio${
        cachedRate !== null ? ` (${formatTokenPrice(cachedRate)}/1M for cached input reads)` : ''
      }.`;

  const faqItems = [
    {
      question: `How much does 10M tokens of ${model.name} cost?`,
      answer:
        blendRate !== null
          ? `At ${formatTokenPrice(blendRate)} per 1M ${
              isNonGen ? 'input' : '3:1 blended'
            } tokens, 10 million tokens of ${model.name} costs ${formatTokenPrice(blendRate * 10)}.`
          : `Pricing telemetry for ${model.name} is currently listed as N/A.`,
    },
    {
      question: `Does ${model.name} support prompt caching or batch discounts?`,
      answer: `${
        cachedRate !== null
          ? `Yes — cached input reads are billed at ${formatTokenPrice(cachedRate)} per 1M tokens.`
          : `${model.name} does not list a separate cached input rate in the current catalog.`
      } ${
        model.batchDiscount !== null
          ? `Asynchronous batch jobs receive a ${Math.round(model.batchDiscount * 100)}% discount.`
          : ''
      }`.trim(),
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: `${model.name} API Cost Calculator & Token Pricing`,
        description: summaryText,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        about: { '@id': `https://promptbill.online/models/${model.slug}#model` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-facts="true"]'],
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
          { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
          { '@type': 'ListItem', position: 3, name: model.name, item: `https://promptbill.online/models/${model.slug}` },
          { '@type': 'ListItem', position: 4, name: 'Cost Calculator', item: canonicalUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
      },
    ],
  };

  return (
    <SiteShell hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-4xl space-y-6 py-2 sm:py-3">

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <span>API Token Cost Calculator</span>
            <ModelStatusBadge record={model} />
          </div>
          <h1 data-hero-heading="true" className="text-2xl sm:text-4xl font-black tracking-tight text-slate-950">
            {model.name} API Pricing &amp; Token Cost
          </h1>
          {successor ? (
            <p className="text-sm text-slate-700">
              Replaced by{' '}
              <Link
                href={`/models/${successor.slug}`}
                className="font-bold text-slate-950 underline underline-offset-4 hover:text-emerald-900"
              >
                {successor.name}
              </Link>
              . Historical rates for {model.name} are shown below.
            </p>
          ) : null}
          <p data-geo-facts="true" className="text-sm text-slate-700 leading-relaxed">
            {summaryText}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Input / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-slate-950">
                {formatTokenPrice(inRate)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Output / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-slate-950">
                {isNonGen ? 'Single-pass' : formatTokenPrice(outRate)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                {isNonGen ? 'Effective / 1M' : '3:1 Blended / 1M'}
              </div>
              <div className="mt-1 font-mono text-base font-black text-emerald-900">
                {formatTokenPrice(blendRate)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Cached Input / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-slate-950">
                {formatTokenPrice(cachedRate)}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
          <h2 className="text-lg font-extrabold text-slate-950">
            {isNonGen
              ? 'Estimated Cost by Input Token Volume'
              : 'Estimated Cost by Token Volume (3:1 Input/Output Ratio)'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {volumes.map((v) => {
              const total =
                isNonGen
                  ? inRate !== null
                    ? (v.inTok * inRate) / 1_000_000
                    : null
                  : inRate !== null && outRate !== null
                  ? (v.inTok * inRate + v.outTok * outRate) / 1_000_000
                  : null;
              return (
                <div key={v.label} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
                  <div className="text-xs font-bold text-slate-700">{v.label}</div>
                  <div className="font-mono text-2xl font-black text-slate-950">
                    {formatTokenPrice(total)}
                  </div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {(v.inTok / 1_000_000).toFixed(2)}M in · {(v.outTok / 1_000_000).toFixed(2)}M out
                  </div>
                </div>
              );
            })}
          </div>

          {(() => {
            const isReadyText =
              isActivelyTrackedModel(model) &&
              model.modality === 'text' &&
              model.pricingUnit === 'per_1m_tokens' &&
              inRate !== null &&
              outRate !== null;
            const readyMultimodalCats = new Set(getReadyMultimodalCategoriesForModel(model));
            const compatibleRoutes = [
              ...(isReadyText ? TEXT_CALCULATOR_ROUTES : []),
              ...MULTIMODAL_CALCULATOR_ROUTES.filter((r) => readyMultimodalCats.has(r.category as never)),
            ];
            if (compatibleRoutes.length === 0) return null;
            return (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Open {model.name} in interactive calculators
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {compatibleRoutes.map((route) => (
                    <Link
                      key={route.id}
                      href={buildCrossToolUrl(route.path, model.slug)}
                      prefetch={false}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:border-teal-600 hover:bg-teal-50 hover:text-teal-900"
                    >
                      {route.shortLabel} →
                    </Link>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            <Link
              href={`/models/${model.slug}`}
              className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800"
            >
              Full {model.name} Benchmark &amp; Specs →
            </Link>
            <Link
              href="/tools/token-counter"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Interactive Token Counter
            </Link>
            <Link
              href={`/compare?a=${model.slug}`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Compare Models Side by Side
            </Link>
            <Link
              href="/leaderboard"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              View Leaderboard →
            </Link>
            <Link
              href="/models"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              All Models →
            </Link>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
