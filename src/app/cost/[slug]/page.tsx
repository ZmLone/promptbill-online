import React from 'react';
import type { Metadata } from 'next';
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
import { formatTokenPrice } from '@/lib/formatPrice';
import { normalizeProvider } from '@/lib/taxonomy';
import { clampMetaDescription, canonicalUrl as buildCanonicalUrl } from '@/lib/seo';
import { GeneratedPageShell } from '@/components/shell/GeneratedPageShell';
import { CostHeroHeader } from '@/components/cost/CostHeroHeader';
import { CostBreakdownTables } from '@/components/cost/CostBreakdownTables';
import { CostAlternativesSection } from '@/components/cost/CostAlternativesSection';
import { CostEvidenceAndActions } from '@/components/cost/CostEvidenceAndActions';
import { JsonLd } from '@/components/JsonLd';
import {
  MULTIMODAL_CALCULATOR_ROUTES,
  TEXT_CALCULATOR_ROUTES,
} from '@/lib/calculatorShare';
import { getReadyMultimodalCategoriesForModel } from '@/lib/multimodalToolData';
import {
  analyzeModelCost,
  buildAlternativeCostComparisons,
} from '@/lib/modelCostAnalysis';
import { getModelIntelligenceProfile } from '@/lib/modelProfileServer';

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

function selectAlternativeModels(
  target: CatalogModel,
  allModels: CatalogModel[],
  limit = 4,
): CatalogModel[] {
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
      isActivelyTrackedModel(m),
  );

  const pool =
    sameModality.length >= 2
      ? sameModality
      : allModels.filter((m) => m.slug !== target.slug && !m.archived);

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

    const scorePenalty =
      cand.score != null && target.score != null ? Math.abs(cand.score - target.score) * 0.01 : 0.25;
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
      Math.abs(m.outputPer1M - target.outputPer1M!) < 1e-9,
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
      first.amountUsd,
    )} ${formatUnitLabel(first.unit)} (${first.metric}). Includes conditions, sources & limitations.`;
  } else if (analysis.pricingMode === 'token_single_pass') {
    desc = `Calculate ${model.name} (${prov}) single-pass API spend for 10M, 100M, and 1B input tokens. Current rate: ${formatTokenPrice(
      model.inputPer1M,
    )} / 1M input tokens with source verification & limits.`;
  } else if (analysis.pricingMode === 'token_free') {
    desc = `Check ${model.name} (${prov}) free-tier ($0.00/1M) API pricing, quota caveats, workload estimates, and paid alternative comparisons.`;
  } else if (analysis.pricingMode === 'token_generative') {
    desc = `Calculate ${model.name} (${prov}) API spend across chat, cached RAG, code-gen, and batch workloads. Rates: ${formatTokenPrice(
      model.inputPer1M,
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
      images: [
        { url: ogImageUrl, width: 1200, height: 630, alt: `${model.name} API Cost — PromptBill` },
      ],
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
    { identicalRateSiblingCount: identicalSiblings },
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
    4,
  );

  const profile = getModelIntelligenceProfile(model.slug);
  const officialReplacementId =
    profile?.shutdown?.replacementId ?? profile?.redirect?.replacementId ?? null;
  const officialSuccessor = officialReplacementId ? getModelBySlug(officialReplacementId) : null;
  const successorModel =
    officialSuccessor && officialSuccessor.slug !== model.slug
      ? officialSuccessor
      : getSuccessorModel(model.slug);
  const successor =
    successorModel && successorModel.slug !== model.slug ? successorModel : null;

  const lifecycleNotice: { kind: 'confirmed_shutdown' | 'earliest_retirement'; date: string } | null =
    profile?.shutdown?.date
      ? { kind: 'confirmed_shutdown', date: profile.shutdown.date }
      : profile?.earliestShutdown?.date
      ? { kind: 'earliest_retirement', date: profile.earliestShutdown.date }
      : null;

  const directScheduled = profile?.direct?.quote?.scheduledQuotes ?? [];
  const futureStructured = structuredSchedule.rates
    .filter((r) => typeof r.effectiveDate === 'string' && r.effectiveDate > '2026-12-30')
    .sort((a, b) => String(a.effectiveDate).localeCompare(String(b.effectiveDate)));
  const scheduledPricingNotice: { effectiveDate: string; summary: string } | null =
    directScheduled.length > 0 && directScheduled[0].standard?.[0]
      ? {
          effectiveDate: directScheduled[0].effectiveFrom,
          summary: `Upcoming direct rate band: ${formatTokenPrice(directScheduled[0].standard[0].input)} in / ${formatTokenPrice(directScheduled[0].standard[0].output)} out per 1M tokens.`,
        }
      : futureStructured.length > 0 && typeof futureStructured[0].amountUsd === 'number'
      ? {
          effectiveDate: String(futureStructured[0].effectiveDate),
          summary: `${futureStructured.length} future-dated structured rate ${futureStructured.length === 1 ? 'row begins' : 'rows begin'} on ${futureStructured[0].effectiveDate} (e.g., ${formatTokenPrice(futureStructured[0].amountUsd)} ${formatUnitLabel(futureStructured[0].unit)}).`,
        }
      : null;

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
      first.amountUsd,
    )} ${formatUnitLabel(first.unit)} for ${first.metric} (${analysis.structuredExamples.length} structured rate ${
      analysis.structuredExamples.length === 1 ? 'row' : 'rows'
    } tracked).`;
  } else if (isNonGen) {
    summaryText = `${model.name} (${prov.name}) is a single-pass model billed at ${formatTokenPrice(
      inRate,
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
      outRate,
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
        first.amountUsd,
      )} ${formatUnitLabel(first.unit)} (${first.metric}). At 1,000 units, that equals ${formatTokenPrice(
        first.cost1KUnits,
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
              analysis.cacheReadDiscountPercent !== null
                ? ` (~${analysis.cacheReadDiscountPercent}% below standard input)`
                : ''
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
          chat.monthlyTotalCost,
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
          {
            '@type': 'ListItem',
            position: 3,
            name: model.name,
            item: `https://promptbill.online/models/${model.slug}`,
          },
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
    <GeneratedPageShell
      currentPath={`/cost/${model.slug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Models', href: '/models' },
        { label: model.name, href: `/models/${model.slug}` },
        { label: 'Cost Analysis' },
      ]}
    >
      <JsonLd data={jsonLd} />

      <CostHeroHeader
        model={model}
        providerName={prov.name}
        providerSlug={prov.slug}
        canLinkProvider={canLinkProvider}
        lifecycleLabel={lifecycleLabel}
        isNonActiveFreeOffer={isNonActiveFreeOffer}
        successor={successor}
        scheduledPricingNotice={scheduledPricingNotice}
        lifecycleNotice={lifecycleNotice}
        summaryText={summaryText}
        analysis={analysis}
        inRate={inRate}
        outRate={outRate}
        cachedRate={cachedRate}
        sourceTier={pricingEvidence.sourceTier}
      />

      <CostBreakdownTables
        modelName={model.name}
        contextWindow={model.contextWindow}
        analysis={analysis}
        inRate={inRate}
        outRate={outRate}
        cachedRate={cachedRate}
        cacheWriteRate={cacheWriteRate}
        volumes={volumes}
      />

      <CostAlternativesSection
        modelSlug={model.slug}
        modelName={model.name}
        altComparisons={altComparisons}
        reportSlugSet={reportSlugSet}
      />

      <CostEvidenceAndActions
        modelSlug={model.slug}
        modelName={model.name}
        pricingStatus={pricingEvidence.verificationStatus}
        pricingVerificationStatusLabel={pricingVerificationStatusLabel}
        sourceTierLabel={sourceTierLabel}
        verificationDate={pricingEvidence.verificationDate}
        sourceUrl={pricingEvidence.sourceUrl}
        notes={pricingEvidence.notes}
        benchmarkStatus={benchmarkEvidence.verificationStatus}
        benchmarkMissingCitation={
          !benchmarkEvidence.sourceUrl && benchmarkEvidence.verificationStatus === 'estimated'
        }
        speedStatus={speedEvidence.verificationStatus}
        speedMissingCitation={
          !speedEvidence.sourceUrl && speedEvidence.verificationStatus === 'estimated'
        }
        limitations={analysis.limitations}
        compatibleRoutes={compatibleRoutes}
      />
    </GeneratedPageShell>
  );
}
