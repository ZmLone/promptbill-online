import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  getAllProviderSlugs,
  getPublishedComparisonPairs,
  getIncludedCatalogModels,
  getModelBySlug,
  getModelEvidenceProfile,
  getModelStructuredPricing,
  getSuccessorModel,
  isActivelyTrackedModel,
  type CatalogModel,
} from '@/lib/catalog';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { formatTokenPrice } from '@/lib/formatPrice';
import { normalizeProvider } from '@/lib/taxonomy';
import { clampMetaDescription, canonicalUrl as buildCanonicalUrl } from '@/lib/seo';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import {
  MULTIMODAL_CALCULATOR_ROUTES,
  TEXT_CALCULATOR_ROUTES,
  buildCrossToolUrl,
} from '@/lib/calculatorShare';
import { getReadyMultimodalCategoriesForModel } from '@/lib/multimodalToolData';
import { comparisonLink } from '@/lib/comparisonLinks';
import {
  analyzeModelCost,
  buildAlternativeCostComparisons,
  COMPARISON_STANDARD_WORKLOAD,
} from '@/lib/modelCostAnalysis';

export const dynamicParams = false;

export function generateStaticParams() {
  return getIncludedCatalogModels().map(({ slug }) => ({ slug }));
}

function getComparisonSlugSet(): Set<string> {
  return new Set(getPublishedComparisonPairs().map((p) => p.slug));
}

function getValidProviderSlugSet(): Set<string> {
  return new Set(getAllProviderSlugs().map((p) => p.providerSlug));
}

function formatUnitLabel(rawUnit: string): string {
  return rawUnit.replace(/^per_/, '/ ').replace(/_/g, ' ');
}

function selectAlternativeModels(target: CatalogModel, allModels: CatalogModel[], limit = 4): CatalogModel[] {
  const isNonGen = Boolean(target.isNonGenerative);
  const targetBlend =
    typeof target.inputPer1M === 'number' && typeof target.outputPer1M === 'number'
      ? (3 * target.inputPer1M + target.outputPer1M) / 4
      : null;

  const sameModality = allModels.filter(
    (m) =>
      m.slug !== target.slug &&
      Boolean(m.isNonGenerative) === isNonGen &&
      m.modality === target.modality &&
      !m.archived &&
      isActivelyTrackedModel(m)
  );

  const pool = sameModality.length >= 2 ? sameModality : allModels.filter((m) => m.slug !== target.slug && !m.archived);

  // Prefer peers with closest pricing when target has token rates, plus one same-provider sibling if available.
  const scored = pool.map((cand) => {
    const candBlend =
      typeof cand.inputPer1M === 'number' && typeof cand.outputPer1M === 'number'
        ? (3 * cand.inputPer1M + cand.outputPer1M) / 4
        : null;
    const sameProv = normalizeProvider(cand.provider).slug === normalizeProvider(target.provider).slug;

    let dist = 100;
    if (targetBlend !== null && candBlend !== null) {
      if (targetBlend === 0 && candBlend === 0) {
        dist = 0.05;
      } else if (targetBlend > 0 && candBlend > 0) {
        dist = Math.abs(Math.log10(candBlend) - Math.log10(targetBlend));
      } else {
        dist = 10;
      }
    } else if (sameProv) {
      dist = 0.5;
    }

    // Slight boost for same-provider alternatives so family migrations surface naturally.
    const scorePenalty = cand.score != null && target.score != null ? Math.abs(cand.score - target.score) * 0.01 : 0.25;
    return {
      cand,
      rank: dist + scorePenalty - (sameProv ? 0.12 : 0),
    };
  });

  scored.sort((a, b) => a.rank - b.rank || a.cand.slug.localeCompare(b.cand.slug));
  return scored.slice(0, limit).map((s) => s.cand);
}

function countIdenticalRateSiblings(target: CatalogModel, allModels: CatalogModel[]): number {
  if (typeof target.inputPer1M !== 'number' || typeof target.outputPer1M !== 'number') return 0;
  const provSlug = normalizeProvider(target.provider).slug;
  return allModels.filter(
    (m) =>
      m.slug !== target.slug &&
      normalizeProvider(m.provider).slug === provSlug &&
      typeof m.inputPer1M === 'number' &&
      typeof m.outputPer1M === 'number' &&
      Math.abs(m.inputPer1M - target.inputPer1M!) < 1e-9 &&
      Math.abs(m.outputPer1M - target.outputPer1M!) < 1e-9
  ).length;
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
  const schedule = getModelStructuredPricing(model);
  const analysis = analyzeModelCost({
    ...model,
    structuredRates: schedule.rates,
  });

  const title =
    `${model.name} API Cost & Pricing Breakdown`.length <= 52
      ? `${model.name} API Cost & Pricing Breakdown`
      : `${model.name} API Cost & Pricing`.length <= 52
      ? `${model.name} API Cost & Pricing`
      : `${model.name} API Cost`;
  let desc: string;
  if (analysis.pricingMode === 'structured_multimodal' && analysis.structuredExamples.length > 0) {
    const first = analysis.structuredExamples[0];
    desc = `Estimate ${model.name} (${prov}) API costs by unit volume. Recorded rate starts at ${formatTokenPrice(
      first.amountUsd
    )} ${formatUnitLabel(first.unit)} (${first.metric}). Includes conditions, sources & limitations.`;
  } else if (analysis.pricingMode === 'token_single_pass') {
    desc = `Calculate ${model.name} (${prov}) single-pass API spend for 10M, 100M, and 1B input tokens. Current rate: ${formatTokenPrice(
      model.inputPer1M
    )} / 1M input tokens with source verification & limits.`;
  } else if (analysis.pricingMode === 'token_free') {
    desc = `Check ${model.name} (${prov}) free-tier ($0.00/1M) API pricing, quota caveats, workload estimates, and paid alternative comparisons.`;
  } else if (analysis.pricingMode === 'token_generative') {
    desc = `Calculate ${model.name} (${prov}) API spend across chat, cached RAG, code-gen, and batch workloads. Rates: ${formatTokenPrice(
      model.inputPer1M
    )} in / ${formatTokenPrice(model.outputPer1M)} out per 1M tokens.`;
  } else {
    desc = `Pricing status, source verification, and alternative comparisons for ${model.name} (${prov}).`;
  }

  const description = clampMetaDescription(desc);
  const canonical = buildCanonicalUrl(`/cost/${model.slug}`);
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

  const allModels = getIncludedCatalogModels();
  const prov = normalizeProvider(model.provider);
  const validProviderSlugs = getValidProviderSlugSet();
  const canLinkProvider = validProviderSlugs.has(prov.slug);
  const reportSlugSet = getComparisonSlugSet();

  const structuredSchedule = getModelStructuredPricing(model);
  const evidenceProfile = getModelEvidenceProfile(model);
  const pricingEvidence = evidenceProfile.fields.pricing;
  const benchmarkEvidence = evidenceProfile.fields.benchmarks;
  const speedEvidence = evidenceProfile.fields.speed;

  const identicalSiblings = countIdenticalRateSiblings(model, allModels);
  const analysis = analyzeModelCost(
    {
      ...model,
      structuredRates: structuredSchedule.rates,
    },
    { identicalRateSiblingCount: identicalSiblings }
  );

  const isNonGen = analysis.pricingMode === 'token_single_pass';
  const isFree = analysis.pricingMode === 'token_free';
  const isStructured = analysis.pricingMode === 'structured_multimodal';
  const isTokenGen = analysis.pricingMode === 'token_generative';
  const lifecycleLabel = String(model.lifecycleStatus ?? 'Active');
  const isNonActiveFreeOffer =
    isFree &&
    Boolean(
      model.archived ||
        ['deprecated', 'retired', 'superseded', 'legacy'].includes(lifecycleLabel.toLowerCase()),
    );

  const inRate = typeof model.inputPer1M === 'number' ? model.inputPer1M : null;
  const outRate = typeof model.outputPer1M === 'number' ? model.outputPer1M : null;
  const cachedRate = typeof model.cachedInputPer1M === 'number' ? model.cachedInputPer1M : null;
  const cacheWriteRate = typeof model.cacheWritePer1M === 'number' ? model.cacheWritePer1M : null;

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

  const altModels = selectAlternativeModels(model, allModels, 4);
  const altComparisons = buildAlternativeCostComparisons(
    { ...model, structuredRates: structuredSchedule.rates },
    altModels.map((m) => ({ ...m, structuredRates: getModelStructuredPricing(m).rates })),
    4
  );

  const successorModel = getSuccessorModel(model.slug);
  const successor =
    successorModel && successorModel.slug !== model.slug ? successorModel : null;

  const canonical = buildCanonicalUrl(`/cost/${model.slug}`);
  const sourceTierLabel =
    pricingEvidence.sourceTier === 'primary'
      ? 'Primary official provider documentation'
      : pricingEvidence.sourceTier === 'secondary'
      ? 'Secondary router / aggregator feed'
      : 'Unclassified source';

  let summaryText: string;
  if (isStructured && analysis.structuredExamples.length > 0) {
    const first = analysis.structuredExamples[0];
    summaryText = `${model.name} (${prov.name}) uses unit-based ${first.category} pricing rather than standard text input/output tokens. Recorded rates include ${formatTokenPrice(
      first.amountUsd
    )} ${formatUnitLabel(first.unit)} for ${first.metric} (${analysis.structuredExamples.length} structured rate ${
      analysis.structuredExamples.length === 1 ? 'row' : 'rows'
    } tracked).`;
  } else if (isNonGen) {
    summaryText = `${model.name} (${prov.name}) is a single-pass model billed at ${formatTokenPrice(
      inRate
    )} per 1M input tokens (${
      inRate !== null
        ? `${formatTokenPrice(inRate * 10)} for 10M tokens, ${formatTokenPrice(inRate * 100)} for 100M tokens`
        : 'N/A'
    }). There is no separate output token billing.`;
  } else if (isNonActiveFreeOffer) {
    summaryText = `${model.name} (${prov.name}) is a historical (${lifecycleLabel}) listing previously recorded at $0.00 / 1M tokens. This free offer is no longer actively tracked as currently available—review active models or successors before planning production use.`;
  } else if (isFree) {
    summaryText = `${model.name} (${prov.name}) is listed at $0.00 / 1M input and $0.00 / 1M output tokens in the catalog. Free-tier API routes typically enforce rate limits, daily quotas, or different data-handling policies than paid production tiers.`;
  } else if (isTokenGen) {
    summaryText = `${model.name} (${prov.name}) costs ${formatTokenPrice(inRate)} per 1M input tokens and ${formatTokenPrice(
      outRate
    )} per 1M output tokens (${formatTokenPrice(analysis.blended3to1)} / 1M at a 3:1 input-to-output mix${
      analysis.outputToInputRatio !== null ? `; output costs ${analysis.outputToInputRatio}× input` : ''
    }${cachedRate !== null ? `; cached reads ${formatTokenPrice(cachedRate)} / 1M` : ''}).`;
  } else {
    summaryText = `Public per-token or structured unit pricing is not currently available for ${model.name} (${prov.name}) in the PromptBill catalog.`;
  }

  const faqItems: Array<{ question: string; answer: string }> = [];
  if (isStructured && analysis.structuredExamples.length > 0) {
    const first = analysis.structuredExamples[0];
    faqItems.push({
      question: `How is ${model.name} API usage billed?`,
      answer: `${model.name} uses structured ${first.category} billing starting at ${formatTokenPrice(
        first.amountUsd
      )} ${formatUnitLabel(first.unit)} (${first.metric}). At 1,000 units, that equals ${formatTokenPrice(
        first.cost1KUnits
      )}.`,
    });
  } else {
    faqItems.push({
      question: `How much does 10M tokens of ${model.name} cost?`,
      answer:
        analysis.blended3to1 !== null
          ? `At ${formatTokenPrice(analysis.blended3to1)} per 1M ${
              isNonGen ? 'input' : '3:1 blended'
            } tokens, 10 million tokens of ${model.name} costs ${formatTokenPrice(analysis.blended3to1 * 10)}.`
          : `Pricing telemetry for ${model.name} is currently unavailable.`,
    });
  }

  if (isTokenGen || isFree) {
    faqItems.push({
      question: `Does ${model.name} support prompt caching or batch discounts?`,
      answer: `${
        cachedRate !== null
          ? `Yes — cached input reads are billed at ${formatTokenPrice(cachedRate)} per 1M tokens${
              analysis.cacheReadDiscountPercent !== null ? ` (~${analysis.cacheReadDiscountPercent}% below standard input)` : ''
            }.`
          : `${model.name} does not have a separate cached input rate recorded in the catalog.`
      } ${
        analysis.batchDiscountPercent !== null
          ? `Asynchronous batch jobs reflect a ${analysis.batchDiscountPercent}% discount.`
          : 'No asynchronous Batch API discount is recorded.'
      }`.trim(),
    });
    if (analysis.generativeScenarios[0]?.monthlyTotalCost !== null && analysis.generativeScenarios[0]) {
      const chat = analysis.generativeScenarios[0];
      faqItems.push({
        question: `What is an estimated 30-day bill for ${model.name} in production chat?`,
        answer: `For 1,000 calls/day (30,000 monthly calls) at 1,500 input and 500 output tokens with no caching, ${model.name} costs approximately ${formatTokenPrice(
          chat.monthlyTotalCost
        )} per 30 days (${formatTokenPrice(chat.costPer1KCalls)} per 1,000 requests).`,
      });
    }
  } else {
    faqItems.push({
      question: `Where do ${model.name}'s pricing numbers come from?`,
      answer: `Source tier: ${sourceTierLabel}.${
        pricingEvidence.verificationDate ? ` Last checked: ${pricingEvidence.verificationDate}.` : ''
      }${pricingEvidence.sourceUrl ? ` Reference: ${pricingEvidence.sourceUrl}` : ''}`,
    });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: `${model.name} API Cost & Pricing Breakdown`,
        description: summaryText,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        about: { '@id': `https://promptbill.online/models/${model.slug}#model` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-key-facts="true"]'],
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
          { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
          { '@type': 'ListItem', position: 3, name: model.name, item: `https://promptbill.online/models/${model.slug}` },
          { '@type': 'ListItem', position: 4, name: 'Cost Analysis', item: canonical },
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

  const pricingVerificationStatusLabel =
    pricingEvidence.verificationStatus === 'verified'
      ? pricingEvidence.sourceTier === 'primary'
        ? 'Cited — Primary Official Source'
        : 'Cited — Secondary Feed'
      : pricingEvidence.verificationStatus === 'estimated'
      ? 'Estimated'
      : 'Unavailable';

  return (
    <SiteShell hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-5xl space-y-6 py-2 sm:py-3">
        {/* Hero */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <span>API Cost Analysis</span>
            <span className="text-slate-300">·</span>
            {canLinkProvider ? (
              <Link prefetch={false}
                href={`/providers/${prov.slug}`}
                className="text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-emerald-900"
              >
                {prov.name}
              </Link>
            ) : (
              <span className="text-slate-700">{prov.name}</span>
            )}
            <ModelStatusBadge record={model} />
          </div>

          <h1 data-hero-heading="true" className="text-2xl sm:text-4xl font-black tracking-tight text-slate-950">
            {model.name} API Pricing &amp; Cost Analysis
          </h1>

          {isNonActiveFreeOffer ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <strong>Historical free offer ({lifecycleLabel}):</strong> {model.name} is no longer listed as an active free tier. Historical $0.00 pricing is preserved for reference only—verify current provider availability or choose an active alternative below.
            </div>
          ) : null}

          {successor ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-950">
              This model has a newer tracked successor:{' '}
              <Link prefetch={false}
                href={`/models/${successor.slug}`}
                className="font-bold underline underline-offset-4 hover:text-emerald-900"
              >
                {successor.name}
              </Link>{' '}
              (
              <Link prefetch={false}
                href={`/cost/${successor.slug}`}
                className="font-semibold underline underline-offset-4 hover:text-emerald-900"
              >
                compare cost page
              </Link>
              ). Historical rates for {model.name} remain documented below.
            </div>
          ) : null}

          <p data-key-facts="true" className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
            {summaryText}
          </p>

          {isStructured ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">Billing Model</div>
                <div className="mt-1 text-base font-black text-slate-950 capitalize">
                  {analysis.structuredExamples[0]?.category ?? model.modality}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">Tracked Rate Rows</div>
                <div className="mt-1 font-mono text-base font-black text-slate-950">
                  {analysis.structuredExamples.length}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">Starting Unit Rate</div>
                <div className="mt-1 font-mono text-base font-black text-emerald-900">
                  {analysis.structuredExamples[0]
                    ? `${formatTokenPrice(analysis.structuredExamples[0].amountUsd)}`
                    : 'N/A'}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">Pricing Source Tier</div>
                <div className="mt-1 text-sm font-black text-slate-950">
                  {pricingEvidence.sourceTier === 'primary'
                    ? 'Primary Official'
                    : pricingEvidence.sourceTier === 'secondary'
                    ? 'Secondary Feed'
                    : 'Unclassified'}
                </div>
              </div>
            </div>
          ) : (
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
                  {formatTokenPrice(analysis.blended3to1)}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-[11px] font-semibold text-slate-500">
                  {isTokenGen && analysis.scorePerDollar !== null
                    ? 'Score/$ (1K std reqs)'
                    : 'Cached Input / 1M'}
                </div>
                <div className="mt-1 font-mono text-base font-black text-slate-950">
                  {isTokenGen && analysis.scorePerDollar !== null
                    ? analysis.scorePerDollar.toFixed(1)
                    : formatTokenPrice(cachedRate)}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Practical Workload Scenarios / Structured Unit Table */}
        {isStructured && analysis.structuredExamples.length > 0 ? (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                Unit-Based Cost Schedule &amp; Volume Examples
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Scaled directly from recorded structured unit rates (100, 1,000, and 10,000 billed units). Check condition rows before comparing providers.
              </p>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Metric / Tier</th>
                    <th className="px-4 py-3">Unit Rate</th>
                    <th className="px-4 py-3 text-right">100 Units</th>
                    <th className="px-4 py-3 text-right">1,000 Units</th>
                    <th className="px-4 py-3 text-right">10,000 Units</th>
                    <th className="px-4 py-3">Status &amp; Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analysis.structuredExamples.map((row, idx) => (
                    <tr key={`${row.category}-${row.metric}-${idx}`} className="align-top">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{row.metric}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.pricingTier} · {row.providerHost} ({row.providerType})
                        </div>
                        {row.conditions.length > 0 ? (
                          <div className="mt-1 text-[11px] text-slate-600">
                            Conditions: {row.conditions.join('; ')}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {formatTokenPrice(row.amountUsd)}
                        <div className="font-sans text-[11px] font-normal text-slate-500">
                          {formatUnitLabel(row.unit)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        {formatTokenPrice(row.cost100Units)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                        {formatTokenPrice(row.cost1KUnits)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        {formatTokenPrice(row.cost10KUnits)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        <div className="capitalize font-semibold text-slate-800">{row.status}</div>
                        {row.effectiveDate ? <div>Effective {row.effectiveDate}</div> : null}
                        {row.sourceUrl ? (
                          <a
                            href={row.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                          >
                            Source ↗
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {(isTokenGen || isFree) && analysis.generativeScenarios.length > 0 ? (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                30-Day Production Workload Cost Scenarios
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Calculated via PromptBill&apos;s shared pricing engine across four representative traffic profiles (30 days/month). Caching and batch discounts apply only when recorded for this model.
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Workload Profile</th>
                    <th className="px-4 py-3">Shape / Call</th>
                    <th className="px-4 py-3">Volume (30d)</th>
                    <th className="px-4 py-3">Discounts</th>
                    <th className="px-4 py-3 text-right">Cost / 1K Calls</th>
                    <th className="px-4 py-3 text-right">Est. 30-Day Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {analysis.generativeScenarios.map((s) => (
                    <tr key={s.id} className="align-top">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{s.label}</div>
                        <div className="mt-0.5 text-[11px] text-slate-600">{s.description}</div>
                        {s.exceedsContextWindow ? (
                          <div className="mt-1 text-[11px] font-semibold text-amber-800">
                            Exceeds documented context window
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {s.inputTokensPerCall.toLocaleString('en-US')} in /{' '}
                        {s.outputTokensPerCall.toLocaleString('en-US')} out
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {s.monthlyCalls.toLocaleString('en-US')} calls
                        <div className="font-sans text-[11px] text-slate-500">
                          {s.callsPerDay.toLocaleString('en-US')}/day
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-700">
                        {s.cacheApplied ? (
                          <div>{s.cacheHitPercent}% cache hit</div>
                        ) : s.batchApplied ? (
                          <div>{s.batchPercent}% batch</div>
                        ) : (
                          <span className="text-slate-500">Standard rate</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 whitespace-nowrap">
                        {formatTokenPrice(s.costPer1KCalls)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-black text-emerald-900 whitespace-nowrap">
                        {formatTokenPrice(s.monthlyTotalCost, { compactLarge: true })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2">
              <h3 className="text-sm font-extrabold text-slate-900 mb-3">
                Reference Spend by Total Token Volume (3:1 Input/Output Ratio)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {volumes.map((v) => {
                  const total =
                    inRate !== null && outRate !== null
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
            </div>
          </section>
        ) : null}

        {isNonGen && analysis.singlePassScenarios.length > 0 ? (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-lg font-extrabold text-slate-950">
              Single-Pass Corpus Volume Cost Estimates
            </h2>
            <p className="text-sm text-slate-600">
              Single-pass models (embeddings, rerankers, or input-only processors) bill strictly on input tokens with no generation charge.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {analysis.singlePassScenarios.map((item) => (
                <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
                  <div className="text-xs font-bold text-slate-700">{item.label}</div>
                  <div className="font-mono text-2xl font-black text-slate-950">
                    {formatTokenPrice(item.standardCost)}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {item.batchCost !== null
                      ? `Batch API est.: ${formatTokenPrice(item.batchCost)} (${analysis.batchDiscountPercent}% off)`
                      : 'No batch discount recorded'}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Pricing Mechanics: Output/Input ratio, Caching, Batch, Long-Context, Multi-host */}
        {(isTokenGen || isFree || analysis.endpointSpread.endpointCount > 1) ? (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-lg font-extrabold text-slate-950">
              Pricing Mechanics &amp; Cost Levers
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Input vs. Output Cost Balance
                </div>
                {analysis.outputToInputRatio !== null ? (
                  <p className="text-slate-700 leading-relaxed">
                    Output tokens are priced at{' '}
                    <span className="font-mono font-bold text-slate-950">{analysis.outputToInputRatio}×</span> the input
                    rate ({formatTokenPrice(outRate)} vs. {formatTokenPrice(inRate)} / 1M). Output-heavy tasks such as
                    code generation, chain-of-thought reasoning, and long summaries amplify total bill variance compared
                    with the 3:1 blended headline figure.
                  </p>
                ) : (
                  <p className="text-slate-700 leading-relaxed">
                    Standard token multiplier ratio is not applicable when input or output rate is $0.00 or unavailable.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Prompt Caching
                </div>
                {cachedRate !== null ? (
                  <p className="text-slate-700 leading-relaxed">
                    Cached input reads bill at{' '}
                    <span className="font-mono font-bold text-slate-950">{formatTokenPrice(cachedRate)} / 1M</span>
                    {analysis.cacheReadDiscountPercent !== null
                      ? ` (${analysis.cacheReadDiscountPercent}% below standard input)`
                      : ''}
                    {cacheWriteRate !== null ? `; cache writes bill at ${formatTokenPrice(cacheWriteRate)} / 1M.` : '.'}{' '}
                    {analysis.cacheSavings30dExample
                      ? `In the 4K/600 RAG scenario at 70% cache hits (2,000 calls/day), read savings reduce monthly spend from ${formatTokenPrice(
                          analysis.cacheSavings30dExample.baselineMonthly
                        )} to ${formatTokenPrice(analysis.cacheSavings30dExample.cachedMonthly)} (-${
                          analysis.cacheSavings30dExample.savingsPercent
                        }%).`
                      : ''}
                  </p>
                ) : (
                  <p className="text-slate-700 leading-relaxed">
                    No separate prompt-cache read rate is recorded for {model.name} in the current catalog. Repeated
                    system prompts are modeled at full standard input pricing.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Asynchronous Batch API
                </div>
                {analysis.batchDiscountPercent !== null ? (
                  <p className="text-slate-700 leading-relaxed">
                    Batch processing carries a recorded{' '}
                    <span className="font-mono font-bold text-slate-950">{analysis.batchDiscountPercent}% discount</span>.{' '}
                    {analysis.batchSavings30dExample
                      ? `At 5,000 offline calls/day (2K in / 500 out), switching to 100% batch drops monthly cost from ${formatTokenPrice(
                          analysis.batchSavings30dExample.baselineMonthly
                        )} to ${formatTokenPrice(analysis.batchSavings30dExample.batchMonthly)} (saving ${formatTokenPrice(
                          analysis.batchSavings30dExample.savingsUsd
                        )}/mo).`
                      : ''}
                  </p>
                ) : (
                  <p className="text-slate-700 leading-relaxed">
                    No Batch API discount percentage is recorded for {model.name}. Verify directly with the provider if
                    your workload can tolerate asynchronous 24-hour completion queues.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Long-Context Tier Rules
                </div>
                {analysis.longContext ? (
                  <p className="text-slate-700 leading-relaxed">
                    Prompts exceeding{' '}
                    <span className="font-mono font-bold text-slate-950">{analysis.longContext.thresholdLabel}</span>{' '}
                    trigger a{' '}
                    <span className="font-mono font-bold text-slate-950">{analysis.longContext.inputMultiplier}×</span>{' '}
                    input and{' '}
                    <span className="font-mono font-bold text-slate-950">{analysis.longContext.outputMultiplier}×</span>{' '}
                    output multiplier. A single{' '}
                    {analysis.longContext.exampleInputTokens.toLocaleString('en-US')}-in /{' '}
                    {analysis.longContext.exampleOutputTokens.toLocaleString('en-US')}-out call costs{' '}
                    <span className="font-mono font-bold text-slate-950">
                      {formatTokenPrice(analysis.longContext.exampleSingleCallCost)}
                    </span>{' '}
                    instead of {formatTokenPrice(analysis.longContext.exampleStandardEquivalentCost)} at base tier.
                  </p>
                ) : (
                  <p className="text-slate-700 leading-relaxed">
                    {model.contextWindow
                      ? `Documented context window: ${model.contextWindow}. No tiered long-context surcharge multiplier is recorded in the catalog.`
                      : 'No tiered long-context surcharge multiplier or context-window cap is recorded in the catalog.'}
                  </p>
                )}
              </div>
            </div>

            {analysis.endpointSpread.endpointCount > 1 && analysis.endpointSpread.cheapestHost ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-950">
                <span className="font-bold">Multi-host pricing spread ({analysis.endpointSpread.endpointCount} endpoints):</span>{' '}
                Lowest recorded 3:1 blended endpoint is{' '}
                <span className="font-mono font-bold">{analysis.endpointSpread.cheapestHost}</span> (
                {analysis.endpointSpread.cheapestType}) at{' '}
                <span className="font-mono font-bold">
                  {formatTokenPrice(analysis.endpointSpread.cheapestBlended3to1)} / 1M
                </span>
                {analysis.endpointSpread.officialHost &&
                analysis.endpointSpread.officialBlended3to1 !== null &&
                analysis.endpointSpread.savingsPercentVsOfficial !== null &&
                analysis.endpointSpread.savingsPercentVsOfficial > 0
                  ? ` — ${analysis.endpointSpread.savingsPercentVsOfficial}% below ${analysis.endpointSpread.officialHost} (${formatTokenPrice(
                      analysis.endpointSpread.officialBlended3to1
                    )} / 1M). Verify latency, privacy, and quantization specs before switching hosts.`
                  : '.'}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Alternative Comparisons */}
        {altComparisons.length > 0 ? (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                Compare {model.name} Against Alternative Models
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Side-by-side pricing using the same uncached 30-day baseline (
                {COMPARISON_STANDARD_WORKLOAD.callsPerDay.toLocaleString('en-US')} calls/day ·{' '}
                {COMPARISON_STANDARD_WORKLOAD.inputTokensPerCall.toLocaleString('en-US')} in /{' '}
                {COMPARISON_STANDARD_WORKLOAD.outputTokensPerCall.toLocaleString('en-US')} out). Score/$ reflects the
                canonical 1,000-call workload efficiency metric.
              </p>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[660px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Alternative Model</th>
                    <th className="px-4 py-3">Context</th>
                    <th className="px-4 py-3 text-right">3:1 Blended / 1M</th>
                    <th className="px-4 py-3 text-right">Est. 30-Day Bill</th>
                    <th className="px-4 py-3 text-right">Score/$</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {altComparisons.map((alt) => (
                    <tr key={alt.slug} className="align-middle">
                      <td className="px-4 py-3">
                        <Link prefetch={false}
                          href={`/cost/${alt.slug}`}
                          className="font-bold text-slate-950 hover:text-emerald-900 underline decoration-slate-300 underline-offset-2"
                        >
                          {alt.name}
                        </Link>
                        <div className="text-[11px] text-slate-500">
                          {normalizeProvider(alt.provider).name}
                          {alt.hasCache ? ' · Cache' : ''}
                          {alt.hasBatch ? ' · Batch' : ''}
                          {alt.samePricingAsTarget ? ' · Same headline rate' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                        {alt.contextWindow ?? 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-900 whitespace-nowrap">
                        {formatTokenPrice(alt.blended3to1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                        {formatTokenPrice(alt.standardMonthlyCost, { compactLarge: true })}
                        {alt.deltaPercent !== null ? (
                          <div className="text-[10px] font-semibold text-slate-500">
                            {alt.deltaPercent === 0
                              ? 'Same cost'
                              : `${alt.deltaPercent > 0 ? '+' : ''}${alt.deltaPercent}% vs target`}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 whitespace-nowrap">
                        {alt.scorePerDollar !== null ? alt.scorePerDollar.toFixed(1) : 'N/A'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link prefetch={false}
                          href={comparisonLink(reportSlugSet, model.slug, alt.slug)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:border-emerald-700 hover:text-emerald-900"
                        >
                          Compare →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* Sources, Provenance & Limitations */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
          <h2 className="text-lg font-extrabold text-slate-950">
            Pricing Sources, Verification &amp; Limitations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="font-bold uppercase tracking-wider text-slate-600">
                Pricing Provenance
              </div>
              <div className="text-slate-800">
                <span className="font-semibold">Status:</span> {pricingVerificationStatusLabel}
              </div>
              <div className="text-slate-800">
                <span className="font-semibold">Source tier:</span> {sourceTierLabel}
              </div>
              <div className="text-slate-800">
                <span className="font-semibold">Last checked:</span>{' '}
                {pricingEvidence.verificationDate ?? 'Not recorded'}
              </div>
              {pricingEvidence.sourceUrl ? (
                <div className="break-all">
                  <span className="font-semibold text-slate-800">Source URL:</span>{' '}
                  <a
                    href={pricingEvidence.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                  >
                    {pricingEvidence.sourceUrl} ↗
                  </a>
                </div>
              ) : (
                <div className="text-slate-600">No external pricing source URL recorded.</div>
              )}
              {pricingEvidence.notes ? (
                <div className="text-slate-600">Note: {pricingEvidence.notes}</div>
              ) : null}
              <div className="pt-1 border-t border-slate-200/80 text-[11px] text-slate-600">
                Benchmark status:{' '}
                <span className="font-semibold capitalize">{benchmarkEvidence.verificationStatus}</span>
                {!benchmarkEvidence.sourceUrl && benchmarkEvidence.verificationStatus === 'estimated'
                  ? ' (no external citation URL)'
                  : ''}
                {' · '}Speed status:{' '}
                <span className="font-semibold capitalize">{speedEvidence.verificationStatus}</span>
                {!speedEvidence.sourceUrl && speedEvidence.verificationStatus === 'estimated'
                  ? ' (no external citation URL)'
                  : ''}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="font-bold uppercase tracking-wider text-slate-600">
                Key Assumptions &amp; Limitations
              </div>
              <ul className="list-disc pl-4 space-y-1.5 text-slate-700 leading-relaxed">
                {analysis.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
              <div className="pt-1 text-[11px] text-slate-600">
                See our{' '}
                <Link prefetch={false} href="/methodology" className="font-semibold text-emerald-900 underline underline-offset-2">
                  Methodology &amp; Verification Policy
                </Link>{' '}
                for exact formula definitions and source tier rules.
              </div>
            </div>
          </div>
        </section>

        {/* Calculators & Navigation */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-4">
          {compatibleRoutes.length > 0 ? (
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
          ) : null}

          <div className="flex flex-wrap gap-2 text-xs">
            <Link prefetch={false}
              href={`/models/${model.slug}`}
              className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800"
            >
              Full {model.name} Benchmark &amp; Specs →
            </Link>
            <Link prefetch={false}
              href={`/alternatives/${model.slug}`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              {model.name} Alternatives
            </Link>
            <Link prefetch={false}
              href="/tools/token-counter"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Interactive Token Counter
            </Link>
            <Link prefetch={false}
              href={`/compare?a=${encodeURIComponent(model.slug)}`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Compare Models Side by Side
            </Link>
            <Link prefetch={false}
              href="/leaderboard"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              View Leaderboard →
            </Link>
            <Link prefetch={false}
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
