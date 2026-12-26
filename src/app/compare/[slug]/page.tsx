import { workloadValue } from '@/lib/ranking';
import {
  getPublishedComparisonBySlug,
  getPublishedComparisonPairs,
} from '@/lib/catalog';
import { comparisonLink } from '@/lib/comparisonLinks';
import { buildCompareModelProjection } from '@/lib/compareModelData';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  getActivelyTrackedCatalogModels,
  getModelEvidenceProfile,
  getModelStatusBadge,
  getModelStructuredRates,
  type CatalogModel,
} from '../../../lib/catalog';
import {
  evaluateComparisonCompatibility,
  formatVerifiedModelPricing,
  isInputOnlyTokenModel,
  taskCalculatorLink,
} from '../../../lib/comparisonModality';
import { pricingUnitLabel } from '../../../lib/modelTypes';
import { calculateModelCost } from '../../../lib/pricingEngine';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { ModelStatusBadge } from '../../../components/ModelStatusBadge';
import { LazyCompareDetailWorkspace } from '../../../components/LazyCompareDetailWorkspace';
import { JsonLd } from '../../../components/JsonLd';
import { formatTokenPrice } from '../../../lib/formatPrice';
import { normalizeProvider } from '../../../lib/taxonomy';
import { clampMetaDescription, canonicalUrl } from '../../../lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return getPublishedComparisonPairs().map(({ slug }) => ({ slug }));
}

function resolvePair(slug: string): { slug: string; modelA: CatalogModel; modelB: CatalogModel } | null {
  return getPublishedComparisonBySlug(slug);
}

function fmtScore(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(1) : 'N/A';
}

function fmtRate(val: number | null): string {
  return formatTokenPrice(val);
}

function fmtVerifiedPrice(model: CatalogModel): string {
  return formatVerifiedModelPricing(
    { ...model, structuredRates: getModelStructuredRates(model.slug) },
    fmtRate,
  );
}

function fmtSpeed(val: number | null, isNonGen?: boolean): string {
  if (isNonGen) return 'Single-pass';
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? `${val} tok/s` : 'N/A';
}

function getBlended3to1Number(m: CatalogModel): number | null {
  if (
    m.pricingUnit === 'per_1m_tokens' &&
    typeof m.inputPer1M === 'number' &&
    Number.isFinite(m.inputPer1M) &&
    typeof m.outputPer1M === 'number' &&
    Number.isFinite(m.outputPer1M)
  ) {
    return (3 * m.inputPer1M + m.outputPer1M) / 4;
  }
  return null;
}

function fmtBlended3to1(m: CatalogModel): string {
  const num = getBlended3to1Number(m);
  return num !== null ? formatTokenPrice(num) : 'N/A';
}

function fmtScorePerDollar(m: CatalogModel): string {
  if (m.pricingUnit !== 'per_1m_tokens') return 'N/A';
  return workloadValue(m.score, m.inputPer1M, m.outputPer1M)?.toFixed(1) ?? 'N/A';

}

function resolveLastVerified(modelA: CatalogModel, modelB: CatalogModel): string | null {
  const candidates = [
    modelA.pricingProvenance?.lastVerified,
    modelA.benchmarkProvenance?.lastVerified,
    modelB.pricingProvenance?.lastVerified,
    modelB.benchmarkProvenance?.lastVerified,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .sort();

  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

function buildSearchTitle(modelA: CatalogModel, modelB: CatalogModel): string {
  const compat = evaluateComparisonCompatibility(modelA, modelB);
  const pair = `${modelA.name} vs ${modelB.name}`;
  if (compat.isTextPair && `${pair} – Price & Speed`.length <= 52) return `${pair} – Price & Speed`;
  if (`${pair} – Pricing`.length <= 52) return `${pair} – Pricing`;
  return pair;
}

function buildSearchDescription(modelA: CatalogModel, modelB: CatalogModel): string {
  const compat = evaluateComparisonCompatibility(modelA, modelB);
  if (!compat.compatible) {
    return clampMetaDescription(
      `${modelA.name} (${compat.labelA}) vs ${modelB.name} (${compat.labelB}): listed API rates and specifications side by side. Different model categories are not directly comparable on token cost.`,
    );
  }
  if (compat.isEmbeddingPair) {
    return clampMetaDescription(
      `${modelA.name} vs ${modelB.name} embedding API input costs are ${fmtRate(modelA.inputPer1M)} and ${fmtRate(modelB.inputPer1M)} per 1M input tokens respectively. Compare context windows and indexing spend.`,
    );
  }
  if (compat.isNonTextSameTask) {
    const pA = fmtVerifiedPrice(modelA);
    const pB = fmtVerifiedPrice(modelB);
    return clampMetaDescription(
      `${modelA.name} vs ${modelB.name} (${compat.labelA}): ${pA} vs ${pB}. Compare verified billing units and specifications.`,
    );
  }
  const raw = `${modelA.name} vs ${modelB.name} API costs per million tokens at a 3:1 input/output mix are ${fmtBlended3to1(modelA)} and ${fmtBlended3to1(modelB)} respectively. Compare benchmarks and speed.`;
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
      title: 'Comparison Not Found',
      robots: { index: false, follow: false },
    };
  }
  const { modelA, modelB } = pair;
  const title = buildSearchTitle(modelA, modelB);
  const description = buildSearchDescription(modelA, modelB);
  const canonicalSlug = `${modelA.slug}-vs-${modelB.slug}`;
  const canonical = canonicalUrl(`/compare/${canonicalSlug}`);
  const lastVerified = resolveLastVerified(modelA, modelB);
  const ogImageUrl = `https://promptbill.online/api/og/race?model=${modelA.slug}&rival=${modelB.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
    openGraph: {
      title: `${title} | PromptBill`,
      description,
      url: canonical,
      siteName: 'PromptBill',
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${modelA.name} vs ${modelB.name} — PromptBill`,
        },
      ],
      ...(lastVerified ? { modifiedTime: lastVerified } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | PromptBill`,
      description,
      images: [ogImageUrl],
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
    notFound();
  }

  const { modelA, modelB } = pair;
  const canonicalSlug = `${modelA.slug}-vs-${modelB.slug}`;
  if (slug !== canonicalSlug) {
    permanentRedirect(`/compare/${canonicalSlug}`);
  }

  // Comparisons render for every lifecycle status, including deprecated,
  // retired and superseded models. Status notes appear in the summary.
  const badgeA = getModelStatusBadge(modelA);
  const badgeB = getModelStatusBadge(modelB);

  const provA = normalizeProvider(modelA.provider);
  const provB = normalizeProvider(modelB.provider);
  const canonicalUrl = `https://promptbill.online/compare/${canonicalSlug}`;
  const lastVerifiedIso = resolveLastVerified(modelA, modelB);

  const compat = evaluateComparisonCompatibility(modelA, modelB);
  const inputOnlyA = isInputOnlyTokenModel(modelA);
  const inputOnlyB = isInputOnlyTokenModel(modelB);
  const calcLinkA = taskCalculatorLink(compat.taskA);
  const calcLinkB = taskCalculatorLink(compat.taskB);
  const verifiedPriceA = fmtVerifiedPrice(modelA);
  const verifiedPriceB = fmtVerifiedPrice(modelB);
  const isTokenA = modelA.pricingUnit === 'per_1m_tokens';
  const isTokenB = modelB.pricingUnit === 'per_1m_tokens';

  const blendNumA = compat.isTextPair ? getBlended3to1Number(modelA) : null;
  const blendNumB = compat.isTextPair ? getBlended3to1Number(modelB) : null;

  let costVerdictSentence: string;
  if (!compat.compatible) {
    costVerdictSentence = `${modelA.name} is a ${compat.labelA} model (${verifiedPriceA}) and ${modelB.name} is a ${compat.labelB} model (${verifiedPriceB}). Because these models serve different tasks, blended token costs are not directly comparable.`;
  } else if (compat.isEmbeddingPair) {
    const inA = typeof modelA.inputPer1M === 'number' && Number.isFinite(modelA.inputPer1M) ? modelA.inputPer1M : null;
    const inB = typeof modelB.inputPer1M === 'number' && Number.isFinite(modelB.inputPer1M) ? modelB.inputPer1M : null;
    if (isTokenA && isTokenB && inA !== null && inB !== null && inA > 0 && inB > 0) {
      if (Math.abs(inA - inB) < 1e-6) {
        costVerdictSentence = `${modelA.name} and ${modelB.name} tie on embedding input pricing at ${fmtRate(inA)} per 1M input tokens.`;
      } else {
        const cheaper = inA < inB ? modelA : modelB;
        const pricier = inA < inB ? modelB : modelA;
        const cheapNum = Math.min(inA, inB);
        const priceNum = Math.max(inA, inB);
        const pctCheaper = Math.round(((priceNum - cheapNum) / priceNum) * 100);
        costVerdictSentence = `${cheaper.name} (${normalizeProvider(cheaper.provider).name}) is ${pctCheaper}% cheaper on embedding input cost at ${fmtRate(cheapNum)}/1M input tokens versus ${fmtRate(priceNum)}/1M for ${pricier.name} (${normalizeProvider(pricier.provider).name}). Embeddings are billed on input tokens only.`;
      }
    } else {
      costVerdictSentence = `${modelA.name} lists ${verifiedPriceA} compared to ${verifiedPriceB} for ${modelB.name}.`;
    }
  } else if (compat.isNonTextSameTask) {
    costVerdictSentence = `${modelA.name} (${compat.labelA}) lists ${verifiedPriceA} compared to ${verifiedPriceB} for ${modelB.name}.`;
  } else if (blendNumA !== null && blendNumB !== null && blendNumA > 0 && blendNumB > 0) {
    if (Math.abs(blendNumA - blendNumB) < 1e-6) {
      costVerdictSentence = `${modelA.name} and ${modelB.name} tie on 3:1 blended API pricing at ${fmtBlended3to1(
        modelA
      )} per 1M tokens.`;
    } else {
      const cheaper = blendNumA < blendNumB ? modelA : modelB;
      const pricier = blendNumA < blendNumB ? modelB : modelA;
      const cheapNum = blendNumA < blendNumB ? blendNumA : blendNumB;
      const priceNum = blendNumA < blendNumB ? blendNumB : blendNumA;
      const pctCheaper = Math.round(((priceNum - cheapNum) / priceNum) * 100);
      costVerdictSentence = `${cheaper.name} (${normalizeProvider(cheaper.provider).name}) is ${pctCheaper}% cheaper on 3:1 blended token cost at ${formatTokenPrice(
        cheapNum
      )}/1M tokens versus ${formatTokenPrice(priceNum)}/1M for ${pricier.name} (${
        normalizeProvider(pricier.provider).name
      }).`;
    }
  } else {
    costVerdictSentence = `${modelA.name} lists ${verifiedPriceA} compared to ${verifiedPriceB} for ${modelB.name}.`;
  }

  const qualityAndSpeedBits: string[] = [];
  if (compat.isTextPair && typeof modelA.score === 'number' && typeof modelB.score === 'number') {
    if (modelA.score === modelB.score) {
      qualityAndSpeedBits.push(`both tie at a ${fmtScore(modelA.score)} composite benchmark score`);
    } else {
      const topModel = modelA.score > modelB.score ? modelA : modelB;
      const lowModel = modelA.score > modelB.score ? modelB : modelA;
      qualityAndSpeedBits.push(
        `${topModel.name} leads composite benchmarks at ${fmtScore(topModel.score)} vs. ${fmtScore(
          lowModel.score
        )}`
      );
    }
  }
  const tpsA =
    compat.isTextPair && !modelA.isNonGenerative && typeof modelA.tokPerSec === 'number' && modelA.tokPerSec > 0
      ? modelA.tokPerSec
      : null;
  const tpsB =
    compat.isTextPair && !modelB.isNonGenerative && typeof modelB.tokPerSec === 'number' && modelB.tokPerSec > 0
      ? modelB.tokPerSec
      : null;
  if (tpsA !== null && tpsB !== null && tpsA !== tpsB) {
    const fastModel = tpsA > tpsB ? modelA : modelB;
    const fastTps = tpsA > tpsB ? tpsA : tpsB;
    qualityAndSpeedBits.push(`${fastModel.name} delivers faster throughput at ${fastTps} tok/s`);
  }

  const statusNote =
    badgeA || badgeB
      ? ` Status: ${modelA.name} is ${badgeA?.label ?? 'Active'}, ${modelB.name} is ${badgeB?.label ?? 'Active'}.`
      : '';

  const answerFirstSummary =
    qualityAndSpeedBits.length > 0
      ? `${costVerdictSentence} On capability and speed, ${qualityAndSpeedBits.join(', while ')}.${statusNote}`
      : `${costVerdictSentence}${statusNote}`;

  const fmtBatch = (m: CatalogModel) =>
    typeof m.batchDiscount === 'number' && m.batchDiscount > 0
      ? `${Math.round(m.batchDiscount * 100)}% off`
      : 'Not listed';

  const comparisonRows = compat.isEmbeddingPair
    ? [
        { metric: 'Status', valA: badgeA?.label ?? 'Active', valB: badgeB?.label ?? 'Active' },
        { metric: 'Provider', valA: provA.name, valB: provB.name },
        { metric: 'Model Category', valA: compat.labelA, valB: compat.labelB },
        { metric: 'Billing Unit', valA: pricingUnitLabel(modelA.pricingUnit), valB: pricingUnitLabel(modelB.pricingUnit) },
        { metric: 'Input Price (USD / 1M)', valA: isTokenA ? fmtRate(modelA.inputPer1M) : `Not token-billed (${pricingUnitLabel(modelA.pricingUnit)})`, valB: isTokenB ? fmtRate(modelB.inputPer1M) : `Not token-billed (${pricingUnitLabel(modelB.pricingUnit)})` },
        { metric: 'Batch Discount', valA: fmtBatch(modelA), valB: fmtBatch(modelB) },
        { metric: 'Context Window', valA: modelA.contextWindow || 'N/A', valB: modelB.contextWindow || 'N/A' },
        { metric: 'Processing Mode', valA: 'Single-pass (no output tokens)', valB: 'Single-pass (no output tokens)' },
      ]
    : !compat.compatible || compat.isNonTextSameTask
    ? [
        { metric: 'Status', valA: badgeA?.label ?? 'Active', valB: badgeB?.label ?? 'Active' },
        { metric: 'Provider', valA: provA.name, valB: provB.name },
        { metric: 'Model Category', valA: compat.labelA, valB: compat.labelB },
        { metric: 'Billing Unit', valA: pricingUnitLabel(modelA.pricingUnit), valB: pricingUnitLabel(modelB.pricingUnit) },
        { metric: 'Listed API Rates', valA: verifiedPriceA, valB: verifiedPriceB },
        {
          metric: 'Input Price (USD / 1M)',
          valA: isTokenA ? fmtRate(modelA.inputPer1M) : `Not token-billed (${pricingUnitLabel(modelA.pricingUnit)})`,
          valB: isTokenB ? fmtRate(modelB.inputPer1M) : `Not token-billed (${pricingUnitLabel(modelB.pricingUnit)})`,
        },
        {
          metric: 'Output Price (USD / 1M)',
          valA: !isTokenA
            ? `Not token-billed (${pricingUnitLabel(modelA.pricingUnit)})`
            : inputOnlyA
              ? 'N/A (input-only)'
              : typeof modelA.outputPer1M === 'number' && Number.isFinite(modelA.outputPer1M)
                ? fmtRate(modelA.outputPer1M)
                : 'See listed API rates',
          valB: !isTokenB
            ? `Not token-billed (${pricingUnitLabel(modelB.pricingUnit)})`
            : inputOnlyB
              ? 'N/A (input-only)'
              : typeof modelB.outputPer1M === 'number' && Number.isFinite(modelB.outputPer1M)
                ? fmtRate(modelB.outputPer1M)
                : 'See listed API rates',
        },
        { metric: 'Batch Discount', valA: fmtBatch(modelA), valB: fmtBatch(modelB) },
        { metric: 'Context Window', valA: modelA.contextWindow || 'N/A', valB: modelB.contextWindow || 'N/A' },
      ]
    : [
        { metric: 'Status', valA: badgeA?.label ?? 'Active', valB: badgeB?.label ?? 'Active' },
        { metric: 'Provider', valA: provA.name, valB: provB.name },
        { metric: 'Input Price (USD / 1M)', valA: fmtRate(modelA.inputPer1M), valB: fmtRate(modelB.inputPer1M) },
        { metric: 'Cached Input (USD / 1M)', valA: fmtRate(modelA.cachedInputPer1M), valB: fmtRate(modelB.cachedInputPer1M) },
        { metric: 'Output Price (USD / 1M)', valA: fmtRate(modelA.outputPer1M), valB: fmtRate(modelB.outputPer1M) },
        { metric: '3:1 Blended Price (USD / 1M)', valA: fmtBlended3to1(modelA), valB: fmtBlended3to1(modelB) },
        { metric: 'Composite Benchmark Score', valA: fmtScore(modelA.score), valB: fmtScore(modelB.score) },
        { metric: 'Score per dollar for 1,000 calls (3,500 in / 500 out)', valA: fmtScorePerDollar(modelA), valB: fmtScorePerDollar(modelB) },
        { metric: 'Context Window', valA: modelA.contextWindow || 'N/A', valB: modelB.contextWindow || 'N/A' },
        {
          metric: 'Output Speed',
          valA: fmtSpeed(modelA.tokPerSec, modelA.isNonGenerative),
          valB: fmtSpeed(modelB.tokPerSec, modelB.isNonGenerative),
        },
      ];

  const scoreLeaderPhrase =
    compat.isTextPair && typeof modelA.score === 'number' && typeof modelB.score === 'number'
      ? modelA.score === modelB.score
        ? 'Both models tie on listed composite score'
        : `Choose ${modelA.score > modelB.score ? modelA.name : modelB.name} for higher listed benchmark score, or the lower-cost option when optimizing high-volume API spend`
      : 'Evaluate both models on your own workload prompts, as comparable composite benchmark scores are not available for both models';

  const faqItems = !compat.compatible
    ? [
        {
          q: `Can ${modelA.name} and ${modelB.name} be compared directly?`,
          a: `${modelA.name} is a ${compat.labelA} model while ${modelB.name} is a ${compat.labelB} model. Because they perform different tasks, 3:1 blended token pricing, generation throughput, and text benchmark scores are not directly comparable.`,
        },
        {
          q: `What are the listed API prices for ${modelA.name} and ${modelB.name}?`,
          a: `${modelA.name} (${compat.labelA}) lists ${verifiedPriceA}. ${modelB.name} (${compat.labelB}) lists ${verifiedPriceB}.`,
        },
        {
          q: `Which tool should I use to estimate costs for each model?`,
          a: `Use ${
            calcLinkA ? `the ${calcLinkA.label} (${calcLinkA.href})` : 'the PromptBill API cost estimator (/)'
          } for ${modelA.name} and ${
            calcLinkB ? `the ${calcLinkB.label} (${calcLinkB.href})` : 'the PromptBill API cost estimator (/)'
          } for ${modelB.name}.`,
        },
      ]
    : compat.isEmbeddingPair
    ? [
        {
          q: `How do ${modelA.name} and ${modelB.name} compare in embedding API pricing?`,
          a: `${modelA.name} lists ${verifiedPriceA} and ${modelB.name} lists ${verifiedPriceB}. ${costVerdictSentence}`,
        },
        {
          q: `Do ${modelA.name} or ${modelB.name} charge for output tokens?`,
          a: `No. Embedding models are single-pass models billed on input tokens only; there are no generated output tokens or 3:1 blended rates.`,
        },
        {
          q: `What are the context windows for ${modelA.name} and ${modelB.name}?`,
          a: `${modelA.name} lists a ${modelA.contextWindow || 'unlisted'} context window compared to ${modelB.contextWindow || 'unlisted'} for ${modelB.name}. Batch discounts: ${fmtBatch(modelA)} (${modelA.name}) vs ${fmtBatch(modelB)} (${modelB.name}).`,
        },
      ]
    : compat.isNonTextSameTask
    ? [
        {
          q: `How does ${modelA.name} compare to ${modelB.name} in listed API pricing?`,
          a: `${modelA.name} (${compat.labelA}) lists ${verifiedPriceA}, while ${modelB.name} lists ${verifiedPriceB}. Text 3:1 blended rates are not applied to ${compat.labelA.toLowerCase()} models.`,
        },
        {
          q: `Are text benchmark scores available for ${modelA.name} and ${modelB.name}?`,
          a: `No. Composite text-LLM benchmarks do not measure ${compat.labelA.toLowerCase()} quality. Compare models on task-specific output quality, latency, and verified unit pricing.`,
        },
        {
          q: `Which calculator covers ${compat.labelA.toLowerCase()} workloads?`,
          a: calcLinkA
            ? `Estimate workload spend using the ${calcLinkA.label} on PromptBill (${calcLinkA.href}).`
            : `Review each model's cost breakdown page for unit-specific billing details.`,
        },
      ]
    : [
        {
          q: `Which is better, ${modelA.name} or ${modelB.name}?`,
          a: `${modelA.name} (${provA.name}) posts a composite score of ${fmtScore(modelA.score)} at ${fmtBlended3to1(
            modelA
          )}/1M 3:1 blended pricing, while ${modelB.name} (${provB.name}) scores ${fmtScore(
            modelB.score
          )} at ${fmtBlended3to1(modelB)}/1M 3:1 blended pricing. ${scoreLeaderPhrase}.`,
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

  // Server-computed slim projections & related links: avoids serializing all 323
  // full CatalogModel objects and 300 report slugs into every static pair page.
  const slimA = buildCompareModelProjection(modelA);
  const slimB = buildCompareModelProjection(modelB);
  const reportSlugSet = new Set(getPublishedComparisonPairs().map((p) => p.slug));
  const activePeers = getActivelyTrackedCatalogModels().filter(
    (m) => m.slug !== modelA.slug && m.slug !== modelB.slug,
  );
  const relatedMatchups: { slug: string; href: string; label: string; meta: string }[] = [];
  for (const m of activePeers) {
    const href = comparisonLink(reportSlugSet, modelA.slug, m.slug);
    if (relatedMatchups.some((x) => x.href === href)) continue;
    relatedMatchups.push({
      slug: href,
      href,
      label: `${modelA.name} vs ${m.name}`,
      meta: `Score ${fmtScore(modelA.score)} vs ${fmtScore(m.score)}`,
    });
    if (relatedMatchups.length >= 4) break;
  }
  const quickSwapCandidates = activePeers.slice(0, 6).map((m) => ({
    slug: m.slug,
    name: m.name,
    provider: normalizeProvider(m.provider).name,
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${canonicalUrl}#article`,
        url: canonicalUrl,
        mainEntityOfPage: canonicalUrl,
        headline: !compat.compatible
          ? `${modelA.name} (${compat.labelA}) vs ${modelB.name} (${compat.labelB}): API Pricing & Specifications`
          : compat.isEmbeddingPair
            ? `${modelA.name} vs ${modelB.name}: Embedding API Pricing & Context Comparison`
            : compat.isNonTextSameTask
              ? `${modelA.name} vs ${modelB.name}: ${compat.labelA} API Pricing & Specifications`
              : `${modelA.name} vs ${modelB.name}: Which Is Better? API Pricing, Speed & Benchmarks`,
        description: buildSearchDescription(modelA, modelB),
        ...(lastVerifiedIso ? { dateModified: lastVerifiedIso } : {}),
        inLanguage: 'en-US',
        about: [
          {
            '@type': 'WebAPI',
            '@id': `https://promptbill.online/models/${modelA.slug}#model`,
            name: modelA.name,
            url: `https://promptbill.online/models/${modelA.slug}`,
          },
          {
            '@type': 'WebAPI',
            '@id': `https://promptbill.online/models/${modelB.slug}#model`,
            name: modelB.name,
            url: `https://promptbill.online/models/${modelB.slug}`,
          },
        ],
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
          { '@type': 'ListItem', position: 3, name: modelA.name, item: `https://promptbill.online/models/${modelA.slug}` },
          { '@type': 'ListItem', position: 4, name: modelB.name, item: `https://promptbill.online/models/${modelB.slug}` },
          { '@type': 'ListItem', position: 5, name: `${modelA.name} vs ${modelB.name}`, item: canonicalUrl },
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
      currentPath={`/compare/${canonicalSlug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Compare', href: '/compare' },
        { label: `${modelA.name} vs ${modelB.name}` },
      ]}
    >
      <div className="pb-intelligence">
      <JsonLd data={jsonLd} />
      <div className="pb-intelligence-header">
        <div className="space-y-2">
          <Link prefetch={false} href={`/compare?a=${modelA.slug}&b=${modelB.slug}`} className="pb-btn-secondary pb-btn-sm">← Edit comparison</Link>
          <h1 data-hero-heading="true" className="text-2xl font-extrabold tracking-tight text-[var(--pb-ink)] sm:text-3xl">{modelA.name} <span className="text-[var(--pb-accent-text)]">vs</span> {modelB.name}</h1>
          {badgeA || badgeB ? (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--pb-ink-muted)]">
              {badgeA && <>{modelA.name} <ModelStatusBadge record={modelA} /></>}
              {badgeB && <>{modelB.name} <ModelStatusBadge record={modelB} /></>}
            </p>
          ) : null}
          {!compat.compatible ? (
            <div
              role="note"
              className="mt-3 rounded-2xl border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] px-4 py-3 text-xs sm:text-sm leading-relaxed text-[var(--pb-estimated)] space-y-2"
            >
              <p>
                <strong>Category compatibility notice:</strong> {compat.compatibilityNotice}
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <Link prefetch={false} href={`/models/${modelA.slug}`} className="underline underline-offset-2 hover:text-[var(--pb-estimated)]">
                  {modelA.name} ({compat.labelA}) →
                </Link>
                <Link prefetch={false} href={`/models/${modelB.slug}`} className="underline underline-offset-2 hover:text-[var(--pb-estimated)]">
                  {modelB.name} ({compat.labelB}) →
                </Link>
                {calcLinkA ? (
                  <Link prefetch={false} href={calcLinkA.href} className="underline underline-offset-2 hover:text-[var(--pb-estimated)]">
                    {calcLinkA.label} →
                  </Link>
                ) : null}
                {calcLinkB && calcLinkB.href !== calcLinkA?.href ? (
                  <Link prefetch={false} href={calcLinkB.href} className="underline underline-offset-2 hover:text-[var(--pb-estimated)]">
                    {calcLinkB.label} →
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <div className="min-w-0">
      <LazyCompareDetailWorkspace
        modelA={slimA}
        modelB={slimB}
        relatedMatchups={relatedMatchups}
        quickSwapCandidates={quickSwapCandidates}
      />
      </div>

      <div className="space-y-6">
        <section
          className="pb-card p-5 sm:p-8 shadow-2xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Comparison Summary &amp; Pricing Specs
              </div>
              <h2
                id="compare-summary-heading"
                className="text-xl font-extrabold text-[var(--pb-ink)]"
              >
                {modelA.name} vs. {modelB.name}: Key Takeaways &amp; Specs
              </h2>
            </div>
            {lastVerifiedIso ? (
              <span className="rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1 font-mono text-xs text-[var(--pb-ink-muted)]">
                Last checked: <time dateTime={lastVerifiedIso}>{lastVerifiedIso.slice(0, 10)}</time>
              </span>
            ) : null}
          </div>

          <p
            data-key-facts="true"
            className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 text-sm sm:text-base leading-relaxed text-[var(--pb-ink)]"
          >
            {answerFirstSummary}
          </p>

          <div className="rounded-2xl border border-[var(--pb-border-strong)] overflow-x-auto">
            <table className="pair-table w-full min-w-[520px] divide-y divide-[var(--pb-border)] text-left text-xs sm:text-sm">
              <thead className="bg-[var(--pb-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Metric
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <Link prefetch={false} href={`/models/${modelA.slug}`} className="text-[var(--pb-ink)] hover:underline">
                      {modelA.name}
                    </Link>
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <Link prefetch={false} href={`/models/${modelB.slug}`} className="text-[var(--pb-ink)] hover:underline">
                      {modelB.name}
                    </Link>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border)] bg-[var(--pb-surface)]">
                {comparisonRows.map((row) => (
                  <tr key={row.metric}>
                    <th scope="row" className="px-4 py-3 font-semibold text-[var(--pb-ink-muted)]">
                      {row.metric}
                    </th>
                    <td className="px-4 py-3 font-mono text-[var(--pb-ink)]">{row.valA}</td>
                    <td className="px-4 py-3 font-mono text-[var(--pb-ink)]">{row.valB}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {(() => {
          const bothTokenPriced =
            compat.isTextPair &&
            modelA.pricingUnit === 'per_1m_tokens' &&
            modelB.pricingUnit === 'per_1m_tokens' &&
            typeof modelA.inputPer1M === 'number' &&
            typeof modelA.outputPer1M === 'number' &&
            typeof modelB.inputPer1M === 'number' &&
            typeof modelB.outputPer1M === 'number';
          const bothEmbeddingPriced =
            compat.isEmbeddingPair &&
            modelA.pricingUnit === 'per_1m_tokens' &&
            modelB.pricingUnit === 'per_1m_tokens' &&
            typeof modelA.inputPer1M === 'number' &&
            typeof modelB.inputPer1M === 'number';
          const evA = getModelEvidenceProfile(modelA);
          const evB = getModelEvidenceProfile(modelB);
          const scenarios = bothTokenPriced
            ? [
                {
                  id: 'rag',
                  label: 'Input-heavy RAG',
                  shape: '4,000 in / 500 out · 1,000 calls/day',
                  inputTokensPerCall: 4000,
                  outputTokensPerCall: 500,
                  callsPerDay: 1000,
                  cacheHitPercent: 0,
                  batchPercent: 0,
                },
                {
                  id: 'chat',
                  label: 'Balanced Chat',
                  shape: '1,500 in / 500 out · 1,000 calls/day',
                  inputTokensPerCall: 1500,
                  outputTokensPerCall: 500,
                  callsPerDay: 1000,
                  cacheHitPercent: 0,
                  batchPercent: 0,
                },
                {
                  id: 'output-heavy',
                  label: 'Output-heavy Code / Writing',
                  shape: '800 in / 1,600 out · 500 calls/day',
                  inputTokensPerCall: 800,
                  outputTokensPerCall: 1600,
                  callsPerDay: 500,
                  cacheHitPercent: 0,
                  batchPercent: 0,
                },
                {
                  id: 'cached-batch',
                  label: 'Cached + Batch Pipeline',
                  shape: '4,000 in / 500 out · 2,000 calls/day (70% cache / 100% batch when supported)',
                  inputTokensPerCall: 4000,
                  outputTokensPerCall: 500,
                  callsPerDay: 2000,
                  cacheHitPercent: 70,
                  batchPercent: 100,
                },
              ].map((s) => {
                const effCacheA = typeof modelA.cachedInputPer1M === 'number' ? s.cacheHitPercent : 0;
                const effBatchA =
                  typeof modelA.batchDiscount === 'number' && modelA.batchDiscount > 0 ? s.batchPercent : 0;
                const effCacheB = typeof modelB.cachedInputPer1M === 'number' ? s.cacheHitPercent : 0;
                const effBatchB =
                  typeof modelB.batchDiscount === 'number' && modelB.batchDiscount > 0 ? s.batchPercent : 0;
                const resA = calculateModelCost(modelA, {
                  inputTokensPerCall: s.inputTokensPerCall,
                  outputTokensPerCall: s.outputTokensPerCall,
                  callsPerDay: s.callsPerDay,
                  cacheHitPercent: effCacheA,
                  batchPercent: effBatchA,
                });
                const resB = calculateModelCost(modelB, {
                  inputTokensPerCall: s.inputTokensPerCall,
                  outputTokensPerCall: s.outputTokensPerCall,
                  callsPerDay: s.callsPerDay,
                  cacheHitPercent: effCacheB,
                  batchPercent: effBatchB,
                });
                return { ...s, resA, resB, effCacheA, effBatchA, effCacheB, effBatchB };
              })
            : bothEmbeddingPriced
            ? [
                { id: 'emb-1m', label: 'Small Index (1M input tokens)', shape: '1,000,000 input tokens/month · input-only', monthlyTokens: 1_000_000, batchPercent: 0 },
                { id: 'emb-10m', label: 'Team RAG (10M input tokens)', shape: '10,000,000 input tokens/month · input-only', monthlyTokens: 10_000_000, batchPercent: 0 },
                { id: 'emb-100m', label: 'Large Corpus (100M input tokens)', shape: '100,000,000 input tokens/month · input-only', monthlyTokens: 100_000_000, batchPercent: 0 },
                { id: 'emb-1b-batch', label: 'Bulk Re-Index (1B input tokens)', shape: '1,000,000,000 input tokens/month · batch when supported', monthlyTokens: 1_000_000_000, batchPercent: 100 },
              ].map((s) => {
                const effBatchA =
                  typeof modelA.batchDiscount === 'number' && modelA.batchDiscount > 0 ? s.batchPercent : 0;
                const effBatchB =
                  typeof modelB.batchDiscount === 'number' && modelB.batchDiscount > 0 ? s.batchPercent : 0;
                const perCall = 1_000;
                const callsPerDay = s.monthlyTokens / perCall / 30;
                const resA = calculateModelCost(
                  { ...modelA, outputPer1M: 0 },
                  {
                    inputTokensPerCall: perCall,
                    outputTokensPerCall: 0,
                    callsPerDay,
                    cacheHitPercent: 0,
                    batchPercent: effBatchA,
                  },
                );
                const resB = calculateModelCost(
                  { ...modelB, outputPer1M: 0 },
                  {
                    inputTokensPerCall: perCall,
                    outputTokensPerCall: 0,
                    callsPerDay,
                    cacheHitPercent: 0,
                    batchPercent: effBatchB,
                  },
                );
                return { ...s, resA, resB, effCacheA: 0, effBatchA, effCacheB: 0, effBatchB };
              })
            : [];

          const tierLabel = (tier: string) =>
            tier === 'primary'
              ? 'Primary official docs'
              : tier === 'secondary'
              ? 'Secondary router/feed'
              : 'Unclassified';

          return (
            <>
              {scenarios.length > 0 ? (
                <section className="pb-card p-5 sm:p-8 shadow-2xs space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-accent-text)]">
                      {bothEmbeddingPriced ? 'Embedding Volume Analysis' : 'Workload Cost Analysis'}
                    </div>
                    <h2 className="text-xl font-extrabold text-[var(--pb-ink)]">
                      {bothEmbeddingPriced ? 'Monthly Embedding Cost Scenarios' : '30-Day Workload Cost Scenarios'}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-[var(--pb-ink-muted)]">
                      {bothEmbeddingPriced
                        ? 'Modeled on input tokens only using recorded per-1M embedding rates. Output tokens do not apply; batch discounts apply strictly when recorded.'
                        : "Modeled using PromptBill's shared pricing engine over 30 days. Caching and batch discounts apply strictly when recorded for each model."}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--pb-border)] overflow-x-auto">
                    <table className="w-full min-w-[600px] divide-y divide-[var(--pb-border)] text-left text-xs sm:text-sm">
                      <thead className="bg-[var(--pb-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                        <tr>
                          <th scope="col" className="px-4 py-3">Scenario</th>
                          <th scope="col" className="px-4 py-3 text-right">{modelA.name}</th>
                          <th scope="col" className="px-4 py-3 text-right">{modelB.name}</th>
                          <th scope="col" className="px-4 py-3 text-right">Est. Difference</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--pb-border)] bg-[var(--pb-surface)]">
                        {scenarios.map((s) => {
                          const cA = s.resA.monthlyTotalCost;
                          const cB = s.resB.monthlyTotalCost;
                          let diffText = 'N/A';
                          if (cA !== null && cB !== null) {
                            if (Math.abs(cA - cB) < 0.01) {
                              diffText = 'Tie';
                            } else {
                              const cheaper = cA < cB ? modelA.name : modelB.name;
                              diffText = `${cheaper} -${formatTokenPrice(Math.abs(cA - cB), { compactLarge: true })}`;
                            }
                          }
                          return (
                            <tr key={s.id} className="align-top">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-[var(--pb-ink)]">{s.label}</div>
                                <div className="text-[11px] text-[var(--pb-ink-muted)]">{s.shape}</div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[var(--pb-ink)] whitespace-nowrap">
                                {formatTokenPrice(cA, { compactLarge: true })}/mo
                                {s.effCacheA > 0 || s.effBatchA > 0 ? (
                                  <div className="font-sans text-[10px] text-[var(--pb-ink-muted)]">
                                    {s.effCacheA > 0 ? `${s.effCacheA}% cache` : ''}
                                    {s.effCacheA > 0 && s.effBatchA > 0 ? ' · ' : ''}
                                    {s.effBatchA > 0 ? `${s.effBatchA}% batch` : ''}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[var(--pb-ink)] whitespace-nowrap">
                                {formatTokenPrice(cB, { compactLarge: true })}/mo
                                {s.effCacheB > 0 || s.effBatchB > 0 ? (
                                  <div className="font-sans text-[10px] text-[var(--pb-ink-muted)]">
                                    {s.effCacheB > 0 ? `${s.effCacheB}% cache` : ''}
                                    {s.effCacheB > 0 && s.effBatchB > 0 ? ' · ' : ''}
                                    {s.effBatchB > 0 ? `${s.effBatchB}% batch` : ''}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-xs text-[var(--pb-accent-text)] whitespace-nowrap">
                                {diffText}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : null}

              <section className="pb-card p-5 sm:p-8 shadow-2xs space-y-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                    Balanced Selection Guide
                  </div>
                  <h2 className="text-xl font-extrabold text-[var(--pb-ink)]">
                    When to Choose Each Model &amp; Comparability Caveats
                  </h2>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--pb-ink-muted)]">
                  Neither model is a universal winner across every workload. Match token shape, context window, caching/batch support, and latency requirements against your own evaluation prompts before switching production traffic.
                </p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs sm:text-sm">
                  <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-bold text-[var(--pb-ink)]">Consider {modelA.name} when…</h3>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--pb-ink-muted)]">
                      <li>Context window fit matters: {modelA.contextWindow ?? 'context window unlisted'}.</li>
                      <li>
                        {typeof modelA.cachedInputPer1M === 'number'
                          ? `Prompt caching is available (${formatTokenPrice(modelA.cachedInputPer1M)}/1M cached input).`
                          : 'No separate cached input rate is recorded; model repeated prompts at standard input price.'}
                      </li>
                      <li>
                        {typeof modelA.batchDiscount === 'number' && modelA.batchDiscount > 0
                          ? `Asynchronous Batch API discount recorded (${Math.round(modelA.batchDiscount * 100)}% off).`
                          : 'No Batch API discount recorded in catalog.'}
                      </li>
                    </ul>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                      <Link prefetch={false} href={`/cost/${modelA.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
                        {modelA.name} cost breakdown →
                      </Link>
                      <Link prefetch={false} href={`/alternatives/${modelA.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
                        Alternatives →
                      </Link>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 space-y-2">
                    <h3 className="font-bold text-[var(--pb-ink)]">Consider {modelB.name} when…</h3>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--pb-ink-muted)]">
                      <li>Context window fit matters: {modelB.contextWindow ?? 'context window unlisted'}.</li>
                      <li>
                        {typeof modelB.cachedInputPer1M === 'number'
                          ? `Prompt caching is available (${formatTokenPrice(modelB.cachedInputPer1M)}/1M cached input).`
                          : 'No separate cached input rate is recorded; model repeated prompts at standard input price.'}
                      </li>
                      <li>
                        {typeof modelB.batchDiscount === 'number' && modelB.batchDiscount > 0
                          ? `Asynchronous Batch API discount recorded (${Math.round(modelB.batchDiscount * 100)}% off).`
                          : 'No Batch API discount recorded in catalog.'}
                      </li>
                    </ul>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                      <Link prefetch={false} href={`/cost/${modelB.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
                        {modelB.name} cost breakdown →
                      </Link>
                      <Link prefetch={false} href={`/alternatives/${modelB.slug}`} className="text-[var(--pb-accent-text)] hover:underline">
                        Alternatives →
                      </Link>
                    </div>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200/80 bg-[var(--pb-estimated-soft)] p-4 text-xs leading-relaxed text-[var(--pb-estimated)] space-y-1">
                  <div className="font-bold">Data Provenance &amp; Comparability Caveats</div>
                  <p>
                    Pricing source tiers — {modelA.name}: <strong>{tierLabel(evA.fields.pricing.sourceTier)}</strong>; {modelB.name}: <strong>{tierLabel(evB.fields.pricing.sourceTier)}</strong>.
                  </p>
                  <p>
                    Benchmark status — {modelA.name}:{' '}
                    <strong>
                      {evA.fields.benchmarks.verificationStatus === 'verified'
                        ? 'Cited'
                        : evA.fields.benchmarks.verificationStatus === 'estimated'
                        ? 'Estimated — no external citation URL'
                        : 'Unavailable'}
                    </strong>
                    ; {modelB.name}:{' '}
                    <strong>
                      {evB.fields.benchmarks.verificationStatus === 'verified'
                        ? 'Cited'
                        : evB.fields.benchmarks.verificationStatus === 'estimated'
                        ? 'Estimated — no external citation URL'
                        : 'Unavailable'}
                    </strong>
                    . Cross-provider tokenizers differ by 5–20% on identical prompts; composite scores do not substitute for task-specific evaluation.
                  </p>
                </div>
              </section>
            </>
          );
        })()}

        <section className="pb-card p-5 sm:p-8 shadow-2xs space-y-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
              Structured Answers
            </div>
            <h2 className="text-xl font-extrabold text-[var(--pb-ink)]">
              Frequently Asked Questions: {modelA.name} vs {modelB.name}
            </h2>
          </div>
          <div className="divide-y divide-[var(--pb-border)] text-xs sm:text-sm">
            {faqItems.map((item) => (
              <div key={item.q} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <h3 className="font-bold text-[var(--pb-ink)]">{item.q}</h3>
                <p className="text-[var(--pb-ink-muted)] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
    </ProductionAppShell>
  );
}
