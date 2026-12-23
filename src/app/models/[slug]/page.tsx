import { pricingUnitLabel } from '@/lib/modelTypes';
import React from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import {
  ALL_MODELS,
  getIncludedCatalogModels,
  getModelBySlug,
  getSuccessorModel,
  getModelLifecycleKey,
  getModelStatusBadge,
  isActivelyTrackedModel,
  type CatalogModel,
} from '@/lib/catalog';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { LazyProvidersAndEndpoints as ProvidersAndEndpoints } from '@/components/models/LazyProvidersAndEndpoints';
import { LazyModelChartsSuite } from '@/components/models/LazyModelChartsSuite';
import { ProviderBrandBadge } from '@/components/models/ProviderBrandBadge';
import { ModelStickyNav } from '@/components/models/ModelStickyNav';
import { ShareChartAction } from '@/components/models/ShareChartAction';
import { ModelFaqSection } from '@/components/models/ModelFaqSection';
import { ModelDetailShell } from '@/components/ModelDetailShell';
import { JsonLd } from '@/components/JsonLd';
import { formatTokenPrice } from '@/lib/formatPrice';
import { workloadValue } from '@/lib/ranking';
import {
  MULTIMODAL_CALCULATOR_ROUTES,
  TEXT_CALCULATOR_ROUTES,
  buildCrossToolUrl,
} from '@/lib/calculatorShare';
import { getReadyMultimodalCategoriesForModel } from '@/lib/multimodalToolData';
import { normalizeProvider, humanizeInlineTagsInText, stripIngestionArtifacts } from '@/lib/taxonomy';
import { cleanModelCopy } from '@/lib/cleanText';
import { clampMetaDescription, canonicalUrl } from '@/lib/seo';
import { getVoteCounts, voteInteractionStatistic } from '@/lib/votesServer';
import { ModelVoteButton } from '@/components/ModelVoteButton';
import { MarkdownContent } from '@/components/MarkdownContent';

type PageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  // Every model in the catalog gets a full public page, across all
  // lifecycle statuses (Active, Preview, Deprecated, Retired,
  // Superseded, Legacy). No status redirects to a successor.
  return ALL_MODELS.map((m) => ({ slug: m.slug }));
}

function fmtMoney(val: number | null): string {
  return formatTokenPrice(val);
}

function fmtNum(val: number | null, suffix = ''): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return `${val}${suffix}`;
}

function sanitizeDisplayField(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = stripIngestionArtifacts(cleanModelCopy(humanizeInlineTagsInText(raw)) ?? '');
  return cleaned.length > 0 ? cleaned : null;
}

type CatalogModelItem = CatalogModel;

function buildModelOverviewCopy(
  model: CatalogModelItem,
  opts: {
    isNonGen: boolean;
    primaryTps: number | null;
    scorePerDollar: string;
    blended3to1: string;
  }
): string {
  const { isNonGen, primaryTps, scorePerDollar, blended3to1 } = opts;

  const domainScores = [
    { name: 'agentic workflows', val: model.ag },
    { name: 'code generation', val: model.co },
    { name: 'multi-step reasoning', val: model.re },
    { name: 'multimodal understanding', val: model.mm },
    { name: 'knowledge recall', val: model.kn },
    { name: 'multilingual tasks', val: model.ml },
    { name: 'instruction following', val: model.if },
    { name: 'mathematical reasoning', val: model.ma },
  ]
    .filter((d): d is { name: string; val: number } => typeof d.val === 'number' && Number.isFinite(d.val))
    .sort((a, b) => b.val - a.val);

  const topDomains = domainScores.slice(0, 2).map((d) => `${d.name} (${d.val})`);

  const tierOrLicense = model.licenseLabel
    ? `${model.licenseLabel.toLowerCase()} `
    : model.tier
    ? `${model.tier.toLowerCase()}-tier `
    : '';

  const rankPhrase =
    model.rank !== null && model.score !== null
      ? `ranking #${model.rank} overall with a ${model.score} composite benchmark score`
      : model.score !== null
      ? `achieving a ${model.score} composite benchmark score`
      : model.rank !== null
      ? `ranking #${model.rank} in the PromptBill directory`
      : 'indexed with verified API telemetry in the PromptBill catalog';

  const rawBestFor = sanitizeDisplayField(model.bestFor);
  const cleanBestFor = rawBestFor ? rawBestFor.replace(/[.,;:\s]+$/g, '').trim() : null;
  const modelNoun = isNonGen ? 'single-pass AI model' : 'language model';

  let sentence1 = `${model.name} is a ${tierOrLicense}${modelNoun} by ${model.provider}, ${rankPhrase}.`;
  if (topDomains.length > 0 && cleanBestFor) {
    sentence1 = `${model.name} is a ${tierOrLicense}${modelNoun} by ${model.provider} built for ${cleanBestFor.toLowerCase()}, ${rankPhrase} with standout results in ${topDomains.join(' and ')}.`;
  } else if (topDomains.length > 0) {
    sentence1 = `${model.name} is a ${tierOrLicense}${modelNoun} by ${model.provider}, ${rankPhrase} with standout results in ${topDomains.join(' and ')}.`;
  } else if (cleanBestFor) {
    sentence1 = `${model.name} is a ${tierOrLicense}${modelNoun} by ${model.provider} built for ${cleanBestFor.toLowerCase()}, ${rankPhrase}.`;
  }

  const pricingClause =
    model.inputPer1M !== null && model.outputPer1M !== null
      ? `API usage costs ${fmtMoney(model.inputPer1M)} per 1M input tokens and ${fmtMoney(
          model.outputPer1M
        )} per 1M output tokens${
          blended3to1 !== 'N/A' ? ` (${blended3to1}/1M at a 3:1 blended ratio` : ''
        }${
          blended3to1 !== 'N/A' && scorePerDollar !== 'N/A'
            ? `, ${scorePerDollar} Score/$ value)`
            : blended3to1 !== 'N/A'
            ? ')'
            : ''
        }${
          model.cachedInputPer1M !== null
            ? ` with ${fmtMoney(model.cachedInputPer1M)}/1M prompt caching`
            : ''
        }`
      : 'API pricing details are tracked below';

  const capacityParts: string[] = [];
  if (model.contextWindow) {
    capacityParts.push(`a ${model.contextWindow} context window`);
  }
  if (!isNonGen && model.maxOutputTokens) {
    capacityParts.push(`up to ${model.maxOutputTokens} output tokens`);
  }
  if (isNonGen) {
    capacityParts.push('single-pass non-generative execution');
  } else if (primaryTps !== null) {
    capacityParts.push(`~${primaryTps} tok/s throughput`);
  }
  if (model.hostingEndpoints.length > 1) {
    capacityParts.push(`${model.hostingEndpoints.length} hosting endpoints`);
  }

  const sentence2 =
    capacityParts.length > 0
      ? `It supports ${capacityParts.join(', ')}, and ${pricingClause}.`
      : `${pricingClause}.`;

  const combined = `${sentence1} ${sentence2}`.trim();
  const cleaned = stripIngestionArtifacts(combined)
    .replace(/\.,\s*/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : combined.replace(/^[#)\];,.\s]+/, '').replace(/\.,\s*/g, ', ').trim();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const rawModel = getModelBySlug(slug);
  if (!rawModel) {
    return {
      title: 'Model Not Found',
      robots: { index: false, follow: false },
    };
  }
  const canonProv = normalizeProvider(rawModel.provider);
  const model = { ...rawModel, provider: canonProv.name, providerSlug: canonProv.slug };
  const inPrice = fmtMoney(model.inputPer1M);
  const outPrice = fmtMoney(model.outputPer1M);
  const scorePart = model.score !== null ? `, ${model.score} benchmark score` : '';
  const ctxPart = model.contextWindow ? `, ${model.contextWindow} context` : '';
  const statusBadge = getModelStatusBadge(model);
  const statusPart = statusBadge ? ` (${statusBadge.label})` : '';
  const baseTitle = `${model.name} API Pricing & Benchmarks`;
  const description = clampMetaDescription(
    `${model.name}${statusPart} by ${model.provider}: ${inPrice} input / ${outPrice} output per 1M tokens${scorePart}${ctxPart}. Compare 30-day API spend, latency, throughput, and peer models.`
  );
  const canonical = canonicalUrl(`/models/${model.slug}`);
  const ogImageUrl = `https://promptbill.online/api/og/race?model=${model.slug}`;

  return {
    title: baseTitle,
    description,
    keywords: [
      model.name,
      `${model.name} API pricing`,
      `${model.name} token cost`,
      `${model.name} benchmark`,
      `${model.name} context window`,
      `${model.provider} API pricing`,
      `${model.provider} models`,
      'LLM API pricing comparison',
      'AI token cost calculator',
    ],
    authors: [{ name: 'PromptBill Research', url: 'https://promptbill.online/methodology' }],
    creator: 'PromptBill',
    publisher: 'PromptBill',
    category: 'Technology',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    alternates: {
      canonical,
    },
    openGraph: {
      title: `${baseTitle} | PromptBill`,
      description,
      url: canonical,
      siteName: 'PromptBill',
      locale: 'en_US',
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${model.name} API Pricing & Benchmarks — PromptBill`,
        },
      ],
      ...(model.pricingProvenance?.lastVerified
        ? { modifiedTime: model.pricingProvenance.lastVerified }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: `${baseTitle} | PromptBill`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ModelDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const rawModel = getModelBySlug(slug);
  if (!rawModel) notFound();

  // Every lifecycle status renders its full page here. Deprecated,
  // Retired, Superseded, Preview and Legacy models keep their pricing,
  // context and benchmark data visible and link to their successor.
  if (rawModel.slug !== slug) {
    permanentRedirect(`/models/${rawModel.slug}`);
  }

  const canonProv = normalizeProvider(rawModel.provider);
  const model = {
    ...rawModel,
    provider: canonProv.name,
    providerSlug: canonProv.slug,
    bestFor: sanitizeDisplayField(rawModel.bestFor),
    notes: sanitizeDisplayField(rawModel.notes),
  };

  const allModels = getIncludedCatalogModels();
  const statusBadge = getModelStatusBadge(model);
  const statusKey = getModelLifecycleKey(model);
  const successorModel = getSuccessorModel(model.slug);
  const successor =
    successorModel && successorModel.slug !== model.slug ? successorModel : null;
  // Canonical aliases & endpoint variants: archived/variant records whose
  // successorSlug chain resolves to this (actively-tracked) keeper. Attached
  // by scripts/build-split-data.mjs and mirrored in src/lib/catalog.ts.
  const aliases = model.aliases ?? [];
  const aliasAlternateNames = Array.from(
    new Set(
      aliases.flatMap((alias) =>
        [alias.name, alias.slug, alias.openrouterId].filter(
          (value): value is string => Boolean(value && value.trim()),
        ),
      ),
    ),
  );
  const isNonGen = Boolean(model.isNonGenerative);
  // Static-safe: a no-store fetch here would bail the route out of SSG,
  // so the count starts at 0 and the fixed-width vote button absorbs the
  // post-mount refresh without moving its neighbours (see ModelVoteButton).
  const modelVoteCount = 0;
  void getVoteCounts;

  const activePeers = allModels.filter(isActivelyTrackedModel);
  const peerPool = activePeers.length >= 8 ? activePeers : allModels;
  const peers =
    model.score === null
      ? []
      : peerPool
          .filter((m) => m.slug !== model.slug && m.score !== null)
          .sort(
            (a, b) =>
              Math.abs(a.score! - model.score!) - Math.abs(b.score! - model.score!)
          )
          .slice(0, 8);

  const toChartPoint = (
    m: CatalogModel & { score: number; inputPer1M: number; outputPer1M: number }
  ) => {
    const pNorm = normalizeProvider(m.provider);
    const firstValidTpsEp = m.hostingEndpoints?.find(
      (e) => typeof e.tokPerSec === 'number' && Number.isFinite(e.tokPerSec) && e.tokPerSec > 0
    );
    const firstValidLatencyEp = m.hostingEndpoints?.find(
      (e) => typeof e.latencyMs === 'number' && Number.isFinite(e.latencyMs) && e.latencyMs > 0
    );
    const mNonGen = Boolean(m.isNonGenerative);
    const rawTps = mNonGen ? null : (m.tokPerSec ?? firstValidTpsEp?.tokPerSec ?? null);
    const validTps =
      typeof rawTps === 'number' && Number.isFinite(rawTps) && rawTps > 0 ? rawTps : null;

    const record = m as unknown as Record<string, unknown>;
    const topLevelTtft =
      typeof record.ttftMs === 'number' && Number.isFinite(record.ttftMs) && record.ttftMs > 0
        ? record.ttftMs
        : typeof record.latencyMs === 'number' &&
          Number.isFinite(record.latencyMs) &&
          record.latencyMs > 0
        ? record.latencyMs
        : null;

    const rawLatency = topLevelTtft ?? firstValidLatencyEp?.latencyMs ?? null;
    const validLatency =
      typeof rawLatency === 'number' && Number.isFinite(rawLatency) && rawLatency > 0
        ? rawLatency
        : null;

    return {
      slug: m.slug,
      name: m.name,
      provider: pNorm.name,
      score: m.score,
      inputPer1M: m.inputPer1M,
      outputPer1M: m.outputPer1M,
      throughputTokSec: validTps,
      ttftMs: validLatency,
      isNonGenerative: mNonGen,
      contextWindow: m.contextWindow ?? 'N/A',
      evidence: m.evidence,
    };
  };

  const chartModels = [model, ...peers]
    .filter(
      (m): m is CatalogModel & { score: number; inputPer1M: number; outputPer1M: number } =>
        m.score !== null && m.inputPer1M !== null && m.outputPer1M !== null
    )
    .map(toChartPoint);

  const primaryTps =
    !isNonGen &&
    typeof model.tokPerSec === 'number' &&
    Number.isFinite(model.tokPerSec) &&
    model.tokPerSec > 0
      ? model.tokPerSec
      : null;

  const rawScorePerDollar =
    model.modality === 'text' && model.pricingUnit === 'per_1m_tokens'
      ? workloadValue(model.score, model.inputPer1M, model.outputPer1M)
      : null;
  const scorePerDollar = rawScorePerDollar !== null ? rawScorePerDollar.toFixed(1) : 'N/A';

  const blended3to1 =
    model.inputPer1M !== null && model.outputPer1M !== null
      ? fmtMoney((3 * model.inputPer1M + model.outputPer1M) / 4)
      : 'N/A';
  const releaseOrUpdated = [
    model.updatedAt, model.releaseDate, model.pricingProvenance?.lastVerified,
    model.benchmarkProvenance?.lastVerified, model.speedProvenance?.lastVerified,
  ].filter((value): value is string => !!value && Number.isFinite(Date.parse(value)))
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

  const overviewDescription = buildModelOverviewCopy(model, {
    isNonGen,
    primaryTps,
    scorePerDollar,
    blended3to1,
  });

  const capabilityItems = [
    { label: 'Agentic (AG)', value: model.ag },
    { label: 'Coding (CO)', value: model.co },
    { label: 'Reasoning (RE)', value: model.re },
    { label: 'Multimodal (MM)', value: model.mm },
    { label: 'Knowledge (KN)', value: model.kn },
    { label: 'Multilingual (ML)', value: model.ml },
    { label: 'Instruction (IF)', value: model.if },
    { label: 'Math (MA)', value: model.ma },
  ].filter((c) => c.value !== null);

  const geoSummaryText = `${model.name} is a${statusBadge ? ` ${statusBadge.label.toLowerCase()}` : ''} model from the ${model.provider} creator lab${
    model.family ? ` in the ${model.family} family` : ''
  }, with ${model.hostingEndpoints.length} listed hosting provider${
    model.hostingEndpoints.length === 1 ? '' : 's'
  }. Catalog pricing is ${fmtMoney(model.inputPer1M)} per 1M input tokens and ${fmtMoney(
    model.outputPer1M
  )} per 1M output tokens (3:1 blended ${blended3to1}/1M); context is ${
    model.contextWindow || 'not listed'
  }, maximum output is ${model.maxOutputTokens || 'not listed'}, and weights are ${
    model.licenseLabel || 'not specified'
  }${releaseOrUpdated ? `; last updated ${releaseOrUpdated.slice(0, 10)}` : ''}${
    statusBadge ? `; status: ${statusBadge.label}` : ''
  }${successor ? `; replaced by ${successor.name}` : ''}.`;

  const faqItems = [
    {
      question: `How much does ${model.name} API cost per 1M tokens?`,
      answer: `${model.name} by ${model.provider} is priced at ${fmtMoney(
        model.inputPer1M
      )} per 1M input tokens and ${fmtMoney(model.outputPer1M)} per 1M output tokens${
        blended3to1 !== 'N/A' ? ` (${blended3to1} per 1M tokens at a 3:1 input-to-output ratio)` : ''
      }${
        model.cachedInputPer1M !== null
          ? `, with cached input at ${fmtMoney(model.cachedInputPer1M)} per 1M tokens`
          : ''
      }.`,
    },
    {
      question: `What is the benchmark score and context window for ${model.name}?`,
      answer: `${model.name} has a composite benchmark score of ${fmtNum(
        model.score
      )}${
        scorePerDollar !== 'N/A' ? ` (${scorePerDollar} Score/$ value)` : ''
      } and a ${model.contextWindow || 'standard'} context window${
        model.maxOutputTokens && !isNonGen ? ` with up to ${model.maxOutputTokens} output tokens` : ''
      }.`,
    },
    {
      question: `How fast is ${model.name} in token throughput?`,
      answer: isNonGen
        ? `${model.name} is a single-pass non-generative model rather than a streaming autoregressive token generator.`
        : primaryTps !== null
        ? `${model.name} runs at approximately ${primaryTps} tokens per second in recorded catalog telemetry.`
        : `Throughput telemetry for ${model.name} is listed as ${
            model.speedProvenance?.status || 'Unavailable'
          }.`,
    },
    {
      question: `What are the closest alternative models to ${model.name}?`,
      answer:
        peers.length > 0
          ? `Closest benchmark peers to ${model.name} include ${peers
              .slice(0, 4)
              .map((p) => `${p.name} (${normalizeProvider(p.provider).name}, ${fmtMoney(p.outputPer1M)}/1M output)`)
              .join(', ')}.`
          : `Compare ${model.name} against other catalog models on PromptBill.`,
    },
  ];

  const publishedBlogPost =
    model.blogPost?.published && model.blogPost.content.trim().length > 0
      ? model.blogPost
      : null;

  const navItems = [
    { id: 'overview', label: 'Overview' },
    { id: 'hosting-endpoints', label: 'Pricing' },
    { id: 'benchmarks-charts', label: 'Benchmarks' },
    ...(capabilityItems.length > 0
      ? [{ id: 'capability-breakdown', label: 'By domain' }]
      : []),
    { id: 'specifications', label: 'Specifications' },
    ...(aliases.length > 0 ? [{ id: 'aliases', label: 'Aliases' }] : []),
    ...(peers.length > 0 ? [{ id: 'peer-comparisons', label: 'Alternatives' }] : []),
    ...(publishedBlogPost ? [{ id: 'model-blog-post', label: 'Editorial' }] : []),
    { id: 'faq', label: 'FAQ' },
  ];

  const canonical = `https://promptbill.online/models/${model.slug}`;

  const providerOffers = model.hostingEndpoints.flatMap((endpoint) => {
    if (
      endpoint.inputPer1M === null ||
      endpoint.outputPer1M === null ||
      (endpoint.currency || 'USD').toUpperCase() !== 'USD'
    ) {
      return [];
    }
    const blendedPrice = Number(((3 * endpoint.inputPer1M + endpoint.outputPer1M) / 4).toFixed(4));
    return [
      {
        endpoint,
        blendedPrice,
      },
    ];
  });

  const fallbackOffer =
    providerOffers.length === 0 && model.inputPer1M !== null && model.outputPer1M !== null
      ? {
          '@type': 'Offer',
          name: `${model.provider} Official API`,
          priceCurrency: 'USD',
          price: Number(((3 * model.inputPer1M + model.outputPer1M) / 4).toFixed(4)),
          url: canonical,
          availability:
            statusKey === 'deprecated' || statusKey === 'retired' || statusKey === 'superseded'
              ? 'https://schema.org/Discontinued'
              : 'https://schema.org/InStock',
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: Number(((3 * model.inputPer1M + model.outputPer1M) / 4).toFixed(4)),
            priceCurrency: 'USD',
            unitText: '1,000,000 blended tokens (3:1 input/output)',
          },
          description: `${fmtMoney(model.inputPer1M)} input / ${fmtMoney(
            model.outputPer1M
          )} output per 1M tokens`,
        }
      : null;

  const aggregateOffer =
    providerOffers.length > 0
      ? {
          '@type': 'AggregateOffer',
          priceCurrency: 'USD',
          lowPrice: Math.min(...providerOffers.map((offer) => offer.blendedPrice)),
          highPrice: Math.max(...providerOffers.map((offer) => offer.blendedPrice)),
          offerCount: providerOffers.length,
          offers: providerOffers.map(({ endpoint, blendedPrice }) => ({
            '@type': 'Offer',
            name: endpoint.host,
            priceCurrency: 'USD',
            price: blendedPrice,
            url: endpoint.sourceUrl || canonical,
            availability:
              statusKey === 'deprecated' || statusKey === 'retired' || statusKey === 'superseded'
                ? 'https://schema.org/Discontinued'
                : 'https://schema.org/InStock',
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price: blendedPrice,
              priceCurrency: 'USD',
              unitText: '1,000,000 blended tokens (3:1 input/output)',
            },
            description: `${fmtMoney(endpoint.inputPer1M)} input / ${fmtMoney(
              endpoint.outputPer1M
            )} output per 1M tokens`,
          })),
        }
      : fallbackOffer;

  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': `${canonical}#model`,
        name: model.name,
        ...(aliasAlternateNames.length > 0 ? { alternateName: aliasAlternateNames } : {}),
        applicationCategory: 'DeveloperApplication',
        applicationSubCategory: 'AI Language Model API',
        operatingSystem: 'Cloud API',
        url: canonical,
        ...(releaseOrUpdated ? { dateModified: releaseOrUpdated } : {}),
        author: {
          '@type': 'Organization',
          name: model.provider,
          url: `https://promptbill.online/providers/${model.providerSlug}`,
        },
        description: overviewDescription,
        interactionStatistic: voteInteractionStatistic(
          modelVoteCount,
          `https://promptbill.online/playground?model=${model.slug}`,
        ),
        ...(aggregateOffer ? { offers: aggregateOffer } : {}),
        additionalProperty: [
          ...(model.score !== null
            ? [{ '@type': 'PropertyValue', name: 'Benchmark Score', value: String(model.score) }]
            : []),
          ...(scorePerDollar !== 'N/A'
            ? [{ '@type': 'PropertyValue', name: 'Value Efficiency (Score/$)', value: scorePerDollar }]
            : []),
          ...(model.contextWindow
            ? [{ '@type': 'PropertyValue', name: 'Context Window', value: model.contextWindow }]
            : []),
          ...(primaryTps !== null
            ? [{ '@type': 'PropertyValue', name: 'Throughput (tok/s)', value: String(primaryTps) }]
            : []),
          ...(model.family
            ? [{ '@type': 'PropertyValue', name: 'Model Family', value: model.family }]
            : []),
          {
            '@type': 'PropertyValue',
            name: 'Hosting Provider Count',
            value: String(model.hostingEndpoints.length),
          },
          ...(statusKey
            ? [
                {
                  '@type': 'PropertyValue',
                  name: 'Lifecycle Status',
                  value: statusBadge?.label ?? statusKey,
                } as const,
              ]
            : []),
        ],
      },
      {
        '@type': 'TechArticle',
        '@id': `${canonical}#article`,
        headline: `${model.name} API Pricing, Benchmarks & Cost Analysis`,
        description: geoSummaryText,
        ...(releaseOrUpdated ? { dateModified: releaseOrUpdated } : {}),
        inLanguage: 'en-US',
        mainEntityOfPage: canonical,
        about: { '@id': `${canonical}#model` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-facts="true"]', 'h1'],
        },
        author: { '@id': 'https://promptbill.online/#organization' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
      },
      ...(publishedBlogPost
        ? [
            {
              '@type': 'BlogPosting',
              '@id': `${canonical}#blog-post`,
              headline: publishedBlogPost.title || `${model.name} Deep Dive`,
              description:
                publishedBlogPost.summary ||
                `${model.name} editorial deep-dive on PromptBill.`,
              ...(releaseOrUpdated ? { dateModified: releaseOrUpdated } : {}),
              inLanguage: 'en-US',
              mainEntityOfPage: canonical,
              about: { '@id': `${canonical}#model` },
              author: { '@id': 'https://promptbill.online/#organization' },
              publisher: { '@id': 'https://promptbill.online/#organization' },
            },
          ]
        : []),
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
          { '@type': 'ListItem', position: 2, name: 'Models', item: 'https://promptbill.online/models' },
          {
            '@type': 'ListItem',
            position: 3,
            name: model.provider,
            item: `https://promptbill.online/providers/${model.providerSlug}`,
          },
          {
            '@type': 'ListItem',
            position: 4,
            name: model.name,
            item: canonical,
          },
        ],
      },
    ],
  };

  return (
    <ModelDetailShell currentPath="/models">
      <div className="min-h-screen w-full bg-slate-50 text-stone-900">
        <JsonLd data={pageJsonLd} />

        <div className="w-full min-w-0 bg-slate-50">
          <div className="sticky top-[calc(4rem+var(--site-banner-offset))] z-30 border-b border-stone-200/80 bg-slate-50/95 backdrop-blur-md">
            <ModelStickyNav items={navItems} ariaLabel="Model sections" />
          </div>
          <article className="mx-auto w-full max-w-[1480px] space-y-8 px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
            <section id="overview" className="model-overview scroll-mt-subnav">
              <Link href="/models" className="detail-back">← Model directory</Link>
              <div className="flex flex-wrap items-center gap-2">
                <ProviderBrandBadge
                  provider={model.provider}
                  providerSlug={model.providerSlug}
                  modelId={model.id}
                  modelSlug={model.slug}
                  modelName={model.name}
                  size="md"
                />
                <span className="rounded-full bg-stone-200/80 px-2.5 py-1 text-[11px] font-semibold text-stone-700">
                  {model.evidence} data
                </span>
                <ModelStatusBadge record={model} className="px-2.5 py-1 text-[11px]" />
                {model.rank !== null ? (
                  <span className="text-xs text-stone-500">Directory rank #{model.rank}</span>
                ) : null}
                <div className="ml-auto">
                  <ModelVoteButton slug={model.slug} modelName={model.name} initialCount={modelVoteCount} size="sm" />
                </div>
              </div>
              <div className="model-title">
                <h1 data-hero-heading="true">{model.name}</h1>
                <div className="model-actions">
                  {isActivelyTrackedModel(model) && <Link href={`/playground?models=${model.slug}`}>Try in Playground</Link>}
                  <Link href={`/compare?a=${model.slug}`}>Compare model</Link>
                  <Link href={`/alternatives/${model.slug}`}>Alternatives</Link>
                  <Link href={`/cost/${model.slug}`}>Cost calculator →</Link>
                </div>
              </div>
              <dl className="model-metrics">
                {[
                  [`Input · ${pricingUnitLabel(model.pricingUnit)}`, fmtMoney(model.inputPer1M)],
                  [`Output · ${pricingUnitLabel(model.pricingUnit)}`, fmtMoney(model.outputPer1M)],
                  ['Benchmark', fmtNum(model.score)],
                  ['Throughput', fmtNum(primaryTps, ' tok/s')],
                ].map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <details className="model-description">
                <summary>About {model.name}</summary>
                <p className="mt-2 max-w-4xl text-sm leading-6 text-slate-600">{overviewDescription}</p>
              </details>

              {(() => {
                const isReadyText =
                  isActivelyTrackedModel(model) &&
                  model.modality === 'text' &&
                  model.pricingUnit === 'per_1m_tokens' &&
                  model.inputPer1M !== null &&
                  model.outputPer1M !== null;
                const readyMultimodalCats = new Set(getReadyMultimodalCategoriesForModel(model));
                const compatibleRoutes = [
                  ...(isReadyText ? TEXT_CALCULATOR_ROUTES : []),
                  ...MULTIMODAL_CALCULATOR_ROUTES.filter((r) => readyMultimodalCats.has(r.category as never)),
                ];
                if (compatibleRoutes.length === 0) return null;
                return (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Open in calculators:</span>
                    {compatibleRoutes.map((route) => (
                      <Link
                        key={route.id}
                        href={buildCrossToolUrl(route.path, model.slug)}
                        prefetch={false}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:border-teal-600 hover:bg-teal-50 hover:text-teal-900"
                      >
                        {route.shortLabel}
                      </Link>
                    ))}
                  </div>
                );
              })()}

              {statusBadge || successor ? (
                <div className="mt-4 max-w-4xl rounded-2xl border border-stone-300 bg-stone-50 p-4 text-sm leading-6 text-stone-700">
                  <p>
                    {statusBadge ? (
                      <span className="font-semibold text-stone-950">
                        Status: {statusBadge.label}.{' '}
                      </span>
                    ) : null}
                    {statusKey === 'preview'
                      ? 'This model is available for evaluation ahead of general release. Pricing, context and benchmark figures below are as recorded.'
                      : statusKey === 'deprecated'
                        ? 'This model has been marked deprecated by its provider. Historical pricing, context and benchmark data remain available below.'
                        : statusKey === 'retired'
                          ? 'This model has been retired by its provider. Historical pricing, context and benchmark data remain available below.'
                          : statusKey === 'superseded'
                            ? 'This model has been superseded by a newer model. Historical pricing, context and benchmark data remain available below.'
                            : statusKey === 'legacy'
                              ? 'This is a legacy model kept for reference. Historical pricing, context and benchmark data remain available below.'
                              : statusKey === 'archived'
                                ? 'This model is archived. Historical pricing, context and benchmark data remain available below.'
                                : ''}
                  </p>
                  {successor ? (
                    <p className="mt-2">
                      {statusKey === 'preview' ? 'See the newer model: ' : 'Replaced by: '}
                      <Link
                        href={`/models/${successor.slug}`}
                        className="font-semibold text-stone-950 underline underline-offset-4 hover:text-amber-800"
                      >
                        {successor.name}
                      </Link>
                      <span className="text-stone-500">
                        {' '}
                        ({normalizeProvider(successor.provider).name}
                        {getModelStatusBadge(successor)
                          ? `, ${getModelStatusBadge(successor)!.label}`
                          : ''}
                        ) →
                      </span>
                    </p>
                  ) : null}
                </div>
              ) : null}

              <dl className="model-specs grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
                {[
                  ['Lab', model.provider],
                  ['Family', model.family || '—'],
                  ['Providers Count', String(model.hostingEndpoints.length)],
                  ['Context Window', model.contextWindow || '—'],
                  ['Output Limit', model.maxOutputTokens || '—'],
                  ['Weights', model.licenseLabel || model.license || 'Not specified'],
                  [
                    'Release / Updated',
                    model.releaseDate
                      ? `Released ${model.releaseDate.slice(0, 10)}`
                      : releaseOrUpdated
                      ? `Updated ${releaseOrUpdated.slice(0, 10)}`
                      : 'Not listed',
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0 py-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
                      {label}
                    </dt>
                    <dd className="mt-1.5 break-words text-sm font-medium leading-5 text-stone-900">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>

              {model.score === null ? (
                <p className="mt-4 text-sm text-stone-500">
                  Benchmark score is not yet available for this model.
                </p>
              ) : null}
            </section>

            <ProvidersAndEndpoints model={model} />

            <section id="benchmarks-charts" className="min-w-0 scroll-mt-subnav">
              <LazyModelChartsSuite primarySlug={model.slug} models={chartModels} />
            </section>

            {capabilityItems.length > 0 && (
              <section
                id="capability-breakdown"
                className="min-w-0 scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-stone-900">Domain Benchmark Breakdown</h2>
                  <ShareChartAction
                    targetId="capability-breakdown"
                    fileName={`${model.slug}-benchmarks`}
                    shareTitle={`${model.name} Benchmark Breakdown`}
                    shareText={`${model.name} domain benchmark scores across coding, reasoning, math, and agentic tasks:`}
                  />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {capabilityItems.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-4"
                    >
                      <div className="text-xs font-medium text-stone-500">{item.label}</div>
                      <div className="mt-1.5 font-mono text-2xl font-bold text-stone-900">
                        {item.value}
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{
                            width: `${Math.min(100, Math.max(0, Number(item.value ?? 0)))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section
              id="specifications"
              className="min-w-0 scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
            >
              <h2 className="text-lg font-bold text-stone-900">
                Technical Specifications &amp; Rate Limits
              </h2>
              <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Provider</dt>
                  <dd className="font-semibold text-stone-900">{model.provider}</dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Model Family</dt>
                  <dd className="font-semibold text-stone-900">{model.family || 'N/A'}</dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Max Output Tokens</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    {isNonGen ? 'Single-pass output' : model.maxOutputTokens || 'N/A'}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Cached Input / 1M</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    {fmtMoney(model.cachedInputPer1M)}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Batch Discount</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    {model.batchDiscount !== null
                      ? `${Math.round(model.batchDiscount * 100)}%`
                      : 'N/A'}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Arena Elo</dt>
                  <dd className="font-mono font-semibold text-stone-900">{fmtNum(model.elo)}</dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">RPM / TPM Limits</dt>
                  <dd className="font-mono font-semibold text-stone-900">
                    {model.rpmLimit || 'N/A'} / {model.tpmLimit || 'N/A'}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Best For</dt>
                  <dd className="font-semibold text-stone-900">
                    {model.bestFor || 'General Workloads'}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Tier</dt>
                  <dd className="font-semibold text-stone-900">{model.tier || 'Standard'}</dd>
                </div>
                <div className="flex justify-between border-b border-stone-100 py-2.5">
                  <dt className="text-stone-500">Status</dt>
                  <dd className="font-semibold text-stone-900">
                    {statusBadge ? statusBadge.label : 'Active'}
                    {successor ? (
                      <>
                        {' · '}
                        <Link
                          href={`/models/${successor.slug}`}
                          className="underline underline-offset-4 hover:text-amber-800"
                        >
                          {successor.name} →
                        </Link>
                      </>
                    ) : null}
                  </dd>
                </div>
              </dl>
            </section>

            {aliases.length > 0 && (
              <section
                id="aliases"
                className="min-w-0 scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
              >
                <h2 className="text-lg font-bold text-stone-900">
                  Aliases &amp; Endpoint Variants
                </h2>
                <p className="mt-1 max-w-3xl text-xs leading-5 text-stone-500">
                  Older, archived, and gateway listings that resolve to {model.name} as the
                  canonical model. Searching any alias name or slug finds this page; each variant
                  keeps its own listing with its recorded pricing.
                </p>
                <ul className="mt-5 divide-y divide-stone-100">
                  {aliases.map((alias) => {
                    const aliasProvider = alias.provider
                      ? normalizeProvider(alias.provider).name
                      : null;
                    const pricingDiffers =
                      alias.inputPrice !== model.inputPer1M ||
                      alias.outputPrice !== model.outputPer1M;
                    return (
                      <li
                        key={alias.slug}
                        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/models/${alias.slug}`}
                            className="font-semibold text-stone-950 underline-offset-4 hover:text-amber-800 hover:underline"
                          >
                            {alias.name ?? alias.slug}
                          </Link>
                          <p className="mt-0.5 break-all font-mono text-[11px] text-stone-500">
                            {alias.slug}
                            {alias.openrouterId ? ` · OpenRouter: ${alias.openrouterId}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-xs text-stone-600">
                          {aliasProvider ? (
                            <span className="block font-medium text-stone-900">{aliasProvider}</span>
                          ) : null}
                          {pricingDiffers ? (
                            <span className="mt-0.5 block font-mono text-[11px] tabular-nums">
                              {fmtMoney(alias.inputPrice)} in / {fmtMoney(alias.outputPrice)} out
                              <span className="text-stone-400"> per 1M</span>
                            </span>
                          ) : (
                            <span className="mt-0.5 block text-[11px] text-stone-500">
                              Same pricing as canonical
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {peers.length > 0 && (
              <section
                id="peer-comparisons"
                className="min-w-0 scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
              >
                <h2 className="text-lg font-bold text-stone-900">
                  Compare {model.name} vs. Peer Models
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  Launch head-to-head benchmark, speed, and token cost comparisons against closest
                  alternatives.
                </p>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {peers.map((peer) => (
                    <Link
                      key={peer.slug}
                      href={`/compare?a=${model.slug}&b=${peer.slug}`}
                      className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/70 p-4 text-xs transition-all hover:border-amber-400 hover:bg-amber-50/60"
                    >
                      <div>
                        <div className="font-bold text-stone-900 group-hover:text-amber-900">
                          {model.name} vs. {peer.name}
                        </div>
                        <div className="mt-1 text-stone-500">{normalizeProvider(peer.provider).name}</div>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-stone-200/70 pt-2.5 font-mono text-[11px] text-stone-600">
                        <span>Score {fmtNum(peer.score)}</span>
                        <span>{fmtMoney(peer.outputPer1M)}/1M</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {publishedBlogPost && (
              <section
                id="model-blog-post"
                className="min-w-0 scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-800">
                  Editorial Deep Dive
                </p>
                <h2 className="mt-2 text-2xl font-bold text-stone-950">
                  {publishedBlogPost.title || `${model.name} Deep Dive`}
                </h2>
                {publishedBlogPost.summary ? (
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-600">
                    {publishedBlogPost.summary}
                  </p>
                ) : null}
                <div className="mt-5 max-w-3xl">
                  <MarkdownContent markdown={publishedBlogPost.content} />
                </div>
              </section>
            )}

            <ModelFaqSection
              modelName={model.name}
              modelSlug={model.slug}
              provider={model.provider}
              summaryText={geoSummaryText}
              faqs={faqItems}
            />

            <section
              data-geo-facts="true"
              className="border-t border-stone-300/80 py-8"
            >
              <h2 id="model-facts-heading" className="text-sm font-semibold text-stone-900">
                Model facts
              </h2>
              <p className="mt-2 max-w-5xl text-sm leading-6 text-stone-600">{geoSummaryText}</p>
              <p className="mt-3 text-sm text-slate-700">
                Pricing status · {model.pricingProvenance.status}
                {model.pricingProvenance.lastVerified && <> · Last checked {model.pricingProvenance.lastVerified.slice(0, 10)}</>}
                {model.pricingProvenance.sourceUrl?.startsWith('https://') && (
                  <> · <a className="underline" href={model.pricingProvenance.sourceUrl}>Pricing source</a></>
                )}
                {' · '}<Link className="underline" href="/methodology">Verification method</Link>
              </p>
              <p className="mt-2 text-xs leading-5 text-stone-500">
                Hosting providers: {model.hostingEndpoints.map((endpoint) => endpoint.host).join(', ') || 'not listed'}.
                Provider prices and endpoint capabilities are shown separately from the creator lab.
              </p>
            </section>
          </article>
        </div>
      </div>
    </ModelDetailShell>
  );
}
