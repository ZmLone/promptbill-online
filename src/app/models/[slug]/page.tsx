import { pricingUnitLabel } from '@/lib/modelTypes';
import React from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import {
  ALL_MODELS,
  getPublishedComparisonPairs,
  getIncludedCatalogModels,
  getModelBySlug,
  getModelEvidenceProfile,
  getSuccessorModel,
  getModelLifecycleKey,
  getModelStatusBadge,
  isActivelyTrackedModel,
  type CatalogModel,
} from '@/lib/catalog';
import { comparisonLink } from '@/lib/comparisonLinks';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { LazyProvidersAndEndpoints as ProvidersAndEndpoints } from '@/components/models/LazyProvidersAndEndpoints';
import { LazyModelChartsSuite } from '@/components/models/LazyModelChartsSuite';
import { ProviderBrandBadge } from '@/components/models/ProviderBrandBadge';
import { ModelStickyNav } from '@/components/models/ModelStickyNav';
import { ShareChartAction } from '@/components/models/ShareChartAction';
import { ModelFaqSection } from '@/components/models/ModelFaqSection';
import { CopyApiIdButton } from '@/components/models/CopyApiIdButton';
import { ModelPricingIntelligence } from '@/components/models/ModelPricingIntelligence';
import { ModelBenchmarkIntelligence } from '@/components/models/ModelBenchmarkIntelligence';
import { ModelTechnicalSpecs, formatOutputLimitDisplay } from '@/components/models/ModelTechnicalSpecs';
import { ModelDeploymentAndLifecycle } from '@/components/models/ModelDeploymentAndLifecycle';
import { ModelEvidencePanel } from '@/components/models/ModelEvidencePanel';
import {
  getModelIntelligenceProfile,
  getCompatibleBenchmarkPeers,
  getModelLineage,
  getModalityAwareAlternatives,
} from '@/lib/modelProfileServer';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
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
import { getVoteCounts } from '@/lib/votesServer';
import { ModelVoteButton } from '@/components/ModelVoteButton';
import { MarkdownContent } from '@/components/MarkdownContent';
import { ModelBrief, briefFaqs } from '@/components/models/brief/ModelBrief';

type PageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = false;

// Limit the Stage 9H review to representative canonical routes until visual approval.
const PILOT_MODEL_SLUGS = new Set([
  'gpt-6-3-astra',
  'claude-haiku-5-5',
  'deepseek-v3-2',
  'gemini-4-hydrogen',
  'flux-2-pro',
  'runway-gen-4-5',
  'deepgram-nova-3',
  'gemini-embedding-2',
  'gpt-4-1-mini',
]);

const MODALITY_DESCRIPTIONS = {
  image: 'image generation',
  video: 'video generation',
  audio: 'audio and speech',
  embedding: 'embeddings',
};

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
  const baseTitle =
    `${model.name} API Pricing & Benchmarks`.length <= 52
      ? `${model.name} API Pricing & Benchmarks`
      : `${model.name} API Pricing`.length <= 52
      ? `${model.name} API Pricing`
      : `${model.name} Pricing`;
  const description = clampMetaDescription(
    PILOT_MODEL_SLUGS.has(model.slug) && model.modality !== 'text'
      ? `${model.name}${statusPart} by ${model.provider}. Explore ${MODALITY_DESCRIPTIONS[model.modality]} pricing, estimate workload spend, and check deployment options and sources.`
      : `${model.name}${statusPart} by ${model.provider}: ${inPrice} input / ${outPrice} output per 1M tokens${scorePart}${ctxPart}. Compare 30-day API spend, latency, throughput, and peer models.`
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
  const profile = getModelIntelligenceProfile(model.slug);
  const isPilot = PILOT_MODEL_SLUGS.has(model.slug) && Boolean(profile);
  const statusLabel = model.lifecycleStatus || getModelStatusBadge(model)?.label || 'Active';
  const statusBadge = getModelStatusBadge(model);
  const statusKey = getModelLifecycleKey(model);
  const lineage = getModelLineage(model, allModels, profile);
  const legacySuccessor = getSuccessorModel(model.slug);
  const successor =
    lineage.successor ??
    (legacySuccessor && legacySuccessor.slug !== model.slug ? legacySuccessor : null);
  const benchmarkPeers = getCompatibleBenchmarkPeers(model.slug);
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

  const peers = getModalityAwareAlternatives(model, allModels, 8);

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

  const faqItems = isPilot && profile ? briefFaqs(model, profile, statusLabel, peers) : [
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

  const hasPricingSchedules = Boolean(
    profile &&
      (profile.direct?.quote ||
        profile.direct?.timeWindows?.length ||
        profile.direct?.regionalOffers?.length ||
        profile.unitOffers.length > 0 ||
        profile.claims.some((c) => c.field.startsWith('rate.')) ||
        (profile.routes?.length ?? 0) > 0 ||
        (profile.router?.tariff?.overrides?.length ?? 0) > 0 ||
        profile.router?.variableRate),
  );
  const hasVendorEvals = Boolean(
    profile &&
      ((profile.evaluations?.length ?? 0) > 0 ||
        (profile.independentBenchmarks?.length ?? 0) > 0),
  );
  const hasLifecycleOrDeployment = Boolean(
    profile &&
      (profile.availability ||
        profile.license ||
        profile.gateway ||
        profile.router?.weightsId ||
        profile.inactiveRoute ||
        profile.release ||
        model.releaseDate ||
        profile.earliestShutdown ||
        profile.shutdown ||
        profile.redirect ||
        profile.direct?.quote?.scheduledQuotes?.length ||
        profile.claims.some((c) => c.field === 'deprecated')),
  );
  const showChartsSuite = model.modality === 'text' && chartModels.length > 1;
  const hasLineage =
    lineage.previousVersions.length > 0 || lineage.sameFamily.length > 0 || Boolean(successor);

  const navItems = [
    { id: 'overview', label: 'Overview' },
    { id: hasPricingSchedules ? 'pricing-schedules' : 'hosting-endpoints', label: 'Pricing' },
    ...(hasVendorEvals
      ? [{ id: 'verified-evaluations', label: 'Benchmarks' }]
      : showChartsSuite
        ? [{ id: 'benchmarks-charts', label: 'Charts' }]
        : []),
    ...(capabilityItems.length > 0
      ? [{ id: 'capability-breakdown', label: 'By domain' }]
      : []),
    { id: 'specifications', label: 'Specs' },
    ...(hasLifecycleOrDeployment ? [{ id: 'lifecycle-deployment', label: 'Lifecycle' }] : []),
    { id: 'evidence', label: 'Evidence' },
    ...(aliases.length > 0 ? [{ id: 'aliases', label: 'Aliases' }] : []),
    ...(peers.length > 0 || hasLineage ? [{ id: 'peer-comparisons', label: 'Alternatives' }] : []),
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

  const specVariables = [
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
  ];

  const structuredDescription = isPilot
    ? [`${model.name} by ${model.provider}.`, model.bestFor, `Catalog status: ${statusLabel}.`].filter(Boolean).join(' ')
    : overviewDescription;
  const isPilotMedia = isPilot && model.modality !== 'text';
  const pageJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebAPI',
        '@id': `${canonical}#model`,
        name: model.name,
        ...(aliasAlternateNames.length > 0 ? { alternateName: aliasAlternateNames } : {}),
        category: isPilotMedia ? 'AI Model API' : 'AI Language Model API',
        serviceType: isPilotMedia ? 'Multimodal Model API' : 'Large Language Model API',
        url: canonical,
        provider: {
          '@type': 'Organization',
          name: model.provider,
          url: `https://promptbill.online/providers/${model.providerSlug}`,
        },
        description: structuredDescription,
        ...(aggregateOffer && !isPilotMedia ? { offers: aggregateOffer } : {}),
      },
      {
        '@type': 'Dataset',
        '@id': `${canonical}#specs`,
        name: `${model.name} Specifications & Benchmark Telemetry`,
        description: structuredDescription,
        url: canonical,
        about: { '@id': `${canonical}#model` },
        creator: { '@id': 'https://promptbill.online/#organization' },
        ...(releaseOrUpdated ? { dateModified: releaseOrUpdated } : {}),
        variableMeasured: specVariables,
      },
      {
        '@type': 'TechArticle',
        '@id': `${canonical}#article`,
        headline: `${model.name} API Pricing, Benchmarks & Cost Analysis`,
        description: isPilot ? structuredDescription : geoSummaryText,
        ...(releaseOrUpdated ? { dateModified: releaseOrUpdated } : {}),
        inLanguage: 'en-US',
        mainEntityOfPage: canonical,
        about: { '@id': `${canonical}#model` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-key-facts="true"]', 'h1'],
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

  const evidenceBadgeClass = (status: string | null | undefined) => {
    const s = (status ?? '').toLowerCase();
    if (s === 'verified') return 'pb-badge-verified';
    if (s === 'estimated') return 'pb-badge-estimated';
    return 'pb-badge-neutral';
  };

  const hasLongContextTier =
    typeof model.longContextThresholdTokens === 'number' &&
    model.longContextThresholdTokens > 0 &&
    (model.longContextMultiplierInput !== null || model.longContextMultiplierOutput !== null);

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

  const reportSlugSet = new Set(getPublishedComparisonPairs().map((p) => p.slug));
  const evidenceProfile = getModelEvidenceProfile(model);
  const copyableApiId = profile?.direct?.apiId ?? profile?.router?.id ?? null;
  const scheduledQuotes = profile?.direct?.quote?.scheduledQuotes ?? [];
  const primaryUnitOffer = profile?.unitOffers?.[0] ?? null;

  if (isPilot && profile) {
    return (
      <ModelBrief
        model={model}
        profile={profile}
        peers={peers}
        benchmarkPeers={benchmarkPeers}
        chartModels={chartModels}
        lineage={lineage}
        successor={successor}
        calculators={compatibleRoutes}
        reportSlugSet={reportSlugSet}
        faqs={faqItems}
        schema={pageJsonLd}
        summary={structuredDescription}
        status={statusLabel}
        hasRates={hasPricingSchedules}
        hasLifecycle={hasLifecycleOrDeployment}
      />
    );
  }

  return (
    <ProductionAppShell
      currentPath={`/models/${model.slug}`}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'AI Models', href: '/models' },
        { label: model.provider, href: `/providers/${model.providerSlug}` },
        { label: model.name },
      ]}
    >
      <div className="min-w-0 space-y-6">
        <JsonLd data={pageJsonLd} />

        {/* Sticky Section Navigation */}
        <div
          style={{ top: 'calc(var(--pb-header-h) + var(--site-banner-offset, 0px))' }}
          className="sticky z-20 rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-header-bg)] px-2 py-1 backdrop-blur-md"
        >
          <ModelStickyNav items={navItems} ariaLabel="Model sections" />
        </div>

        <article className="min-w-0 space-y-6">
          {/* 1. Model Overview */}
          <section id="overview" className="pb-card scroll-mt-subnav p-5 sm:p-7 space-y-5">
            {/* Top Identity Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <Link prefetch={false} href="/models" className="pb-btn-ghost pb-btn-sm -ml-2 text-xs">
                ← Model directory
              </Link>
              <span aria-hidden="true" className="text-[var(--pb-border-strong)]">
                /
              </span>
              <Link prefetch={false}
                href={`/providers/${model.providerSlug}`}
                className="inline-flex items-center hover:opacity-90"
              >
                <ProviderBrandBadge
                  provider={model.provider}
                  providerSlug={model.providerSlug}
                  modelId={model.id}
                  modelSlug={model.slug}
                  modelName={model.name}
                  size="md"
                />
              </Link>
              <span className={evidenceBadgeClass(model.evidence)}>{model.evidence} data</span>
              <ModelStatusBadge record={model} className="px-2.5 py-0.5 text-[11px]" />
              {model.rank !== null ? (
                <span className="pb-badge-neutral pb-mono">Rank #{model.rank}</span>
              ) : null}
              <div className="ml-auto">
                <ModelVoteButton
                  slug={model.slug}
                  modelName={model.name}
                  initialCount={modelVoteCount}
                  size="sm"
                />
              </div>
            </div>

            {/* Title, API ID, Modalities & Primary Actions */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-2.5">
                <h1
                  data-hero-heading="true"
                  className="text-[clamp(1.625rem,3vw,2.35rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-[var(--pb-ink)]"
                >
                  {model.name}
                </h1>
                {copyableApiId ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyApiIdButton
                      apiId={copyableApiId}
                      label={profile?.direct?.apiId ? 'API ID' : 'Router ID'}
                    />
                    {profile?.direct?.snapshot && profile.direct.snapshot !== copyableApiId ? (
                      <CopyApiIdButton apiId={profile.direct.snapshot} label="Snapshot" />
                    ) : null}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {model.modalities.map((mod) => (
                    <span key={mod} className="pb-badge-neutral capitalize">
                      {mod === 'embedding' ? 'Embeddings' : mod}
                    </span>
                  ))}
                  {model.capabilities?.reasoning ? (
                    <span className="pb-badge-accent">Reasoning</span>
                  ) : null}
                  {model.capabilities?.toolCall ? (
                    <span className="pb-badge-info">Tool Calling</span>
                  ) : null}
                  {model.capabilities?.structuredOutput ? (
                    <span className="pb-badge-neutral">Structured JSON</span>
                  ) : null}
                  {model.capabilities?.vision ? (
                    <span className="pb-badge-neutral">Vision</span>
                  ) : null}
                  {profile?.license ? (
                    <span className="pb-badge-verified">{profile.license.name}</span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isActivelyTrackedModel(model) && model.modality === 'text' ? (
                  <Link prefetch={false} href={`/playground?models=${model.slug}`} className="pb-btn-primary pb-btn-sm">
                    Try in Playground
                  </Link>
                ) : null}
                <Link prefetch={false} href={`/compare?a=${model.slug}`} className="pb-btn-secondary pb-btn-sm">
                  Compare model
                </Link>
                <Link prefetch={false} href={`/alternatives/${model.slug}`} className="pb-btn-secondary pb-btn-sm">
                  Alternatives
                </Link>
                <Link prefetch={false} href={`/cost/${model.slug}`} className="pb-btn-secondary pb-btn-sm">
                  Cost calculator →
                </Link>
              </div>
            </div>

            {/* Always-Visible Crawlable Editorial Overview */}
            <p className="max-w-4xl text-sm leading-relaxed text-[var(--pb-ink-secondary)]">
              {overviewDescription}
            </p>

            {/* Scheduled Pricing Change Alert Banner */}
            {scheduledQuotes.length > 0 ? (
              <div
                role="note"
                className="rounded-[var(--pb-radius-md)] border border-[var(--pb-info-border)] bg-[var(--pb-info-soft)] px-4 py-3 text-xs leading-relaxed text-[var(--pb-ink-secondary)]"
              >
                <span className="font-semibold text-[var(--pb-info)]">
                  Scheduled pricing update ({scheduledQuotes[0].effectiveFrom}):{' '}
                </span>
                Standard direct rates update to{' '}
                <span className="pb-mono font-medium text-[var(--pb-ink)]">
                  {fmtMoney(scheduledQuotes[0].standard[0].input)} in /{' '}
                  {fmtMoney(scheduledQuotes[0].standard[0].output)} out per 1M
                </span>
                .{' '}
                <a href="#pricing-schedules" className="pb-link">
                  View scheduled table ↓
                </a>
              </div>
            ) : null}

            {/* Lifecycle / Successor Alert Banner */}
            {statusBadge || successor || profile?.shutdown || profile?.earliestShutdown ? (
              <div
                role="note"
                className={`rounded-[var(--pb-radius-md)] border p-4 text-sm leading-relaxed text-[var(--pb-ink-secondary)] ${
                  statusBadge || profile?.shutdown
                    ? 'border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)]'
                    : 'border-[var(--pb-border)] bg-[var(--pb-surface-subtle)]'
                }`}
              >
                <p>
                  {statusBadge ? (
                    <span className="font-semibold text-[var(--pb-estimated)]">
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
                  {profile?.shutdown ? (
                    <>
                      {' '}
                      <strong className="text-[var(--pb-ink)]">
                        Confirmed retirement date: {profile.shutdown.date}.
                      </strong>
                    </>
                  ) : profile?.earliestShutdown ? (
                    <>
                      {' '}
                      Earliest possible retirement (minimum support guarantee, not a confirmed shutdown):{' '}
                      <strong className="pb-mono text-[var(--pb-ink)]">
                        {profile.earliestShutdown.date}
                      </strong>
                      .
                    </>
                  ) : null}
                </p>
                {successor ? (
                  <p className="mt-2">
                    {statusKey === 'preview' ? 'See the newer model: ' : 'Replaced by: '}
                    <Link prefetch={false} href={`/models/${successor.slug}`} className="pb-link">
                      {successor.name}
                    </Link>
                    <span className="text-[var(--pb-ink-muted)]">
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

            {/* Primary KPI Metric Strip (modality-aware) */}
            {model.pricingUnit !== 'per_1m_tokens' && primaryUnitOffer ? (
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="pb-panel p-4">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                    Starting Rate · {primaryUnitOffer.unit.replace(/^per_/, 'per ').replaceAll('_', ' ')}
                  </dt>
                  <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                    {fmtMoney(primaryUnitOffer.amount)}
                  </dd>
                  <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                    {primaryUnitOffer.tier} ({profile?.unitOffers.length ?? 0} verified tier
                    {(profile?.unitOffers.length ?? 0) === 1 ? '' : 's'})
                  </dd>
                </div>
                <div className="pb-panel p-4">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                    Primary Modality
                  </dt>
                  <dd className="mt-1.5 text-2xl font-semibold capitalize tracking-tight text-[var(--pb-ink)]">
                    {model.modality}
                  </dd>
                  <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                    Native unit billing (not text tokens)
                  </dd>
                </div>
                <div className="pb-panel p-4">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                    Official API Status
                  </dt>
                  <dd className="mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                    {profile?.availability?.status ?? (statusBadge?.label || 'Active')}
                  </dd>
                  <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                    Verified {profile?.observed ?? '2026-12-29'}
                  </dd>
                </div>
                <div className="pb-panel p-4">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                    Release Date
                  </dt>
                  <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                    {profile?.release?.date ?? model.releaseDate?.slice(0, 10) ?? '—'}
                  </dd>
                  <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                    {model.licenseLabel || model.license || 'Proprietary'}
                  </dd>
                </div>
              </dl>
            ) : (
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="pb-panel p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  Input · {pricingUnitLabel(model.pricingUnit)}
                </dt>
                <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                  {fmtMoney(model.inputPer1M)}
                </dd>
                <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                  {model.cachedInputPer1M !== null
                    ? `Cached: ${fmtMoney(model.cachedInputPer1M)}/1M`
                    : 'No cached input rate listed'}
                  {model.batchDiscount !== null
                    ? ` · Batch -${Math.round(model.batchDiscount * 100)}%`
                    : ''}
                </dd>
              </div>

              <div className="pb-panel p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  Output · {pricingUnitLabel(model.pricingUnit)}
                </dt>
                <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                  {fmtMoney(model.outputPer1M)}
                </dd>
                <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                  {blended3to1 !== 'N/A'
                    ? `3:1 Blended: ${blended3to1}/1M`
                    : `Unit: ${pricingUnitLabel(model.pricingUnit)}`}
                </dd>
              </div>

              <div className="pb-panel p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  {model.score !== null ? 'Benchmark Score' : 'Dated Evaluations'}
                </dt>
                <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                  {model.score !== null
                    ? model.score
                    : (profile?.evaluations?.length ?? 0) > 0
                      ? `${profile!.evaluations!.length}`
                      : '—'}
                </dd>
                <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                  {model.score !== null
                    ? scorePerDollar !== 'N/A'
                      ? `${scorePerDollar} Score/$ value`
                      : `Evidence: ${model.benchmarkProvenance.status}`
                    : (profile?.evaluations?.length ?? 0) > 0
                      ? 'Vendor-reported evals below'
                      : 'Score not yet available'}
                </dd>
              </div>

              <div className="pb-panel p-4">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  Throughput
                </dt>
                <dd className="pb-mono mt-1.5 text-2xl font-semibold tracking-tight text-[var(--pb-ink)]">
                  {isNonGen
                    ? 'Single-pass'
                    : primaryTps !== null
                      ? `${primaryTps} tok/s`
                      : '—'}
                </dd>
                <dd className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                  {isNonGen
                    ? 'Non-generative inference'
                    : primaryTps !== null
                      ? `Status: ${model.speedProvenance.status}`
                      : `Telemetry: ${model.speedProvenance.status || 'Unavailable'}`}
                </dd>
              </div>
            </dl>
            )}

            {/* Long-Context Pricing Tier Callout (respects >= vs > operator) */}
            {hasLongContextTier ? (
              <div className="rounded-[var(--pb-radius-md)] border border-[var(--pb-info-border)] bg-[var(--pb-info-soft)] px-4 py-3 text-xs text-[var(--pb-ink-secondary)]">
                <span className="font-semibold text-[var(--pb-info)]">
                  Long-Context Pricing Tier ({model.longContextThresholdInclusive ? '≥' : '>'}{' '}
                  {model.longContextThresholdTokens!.toLocaleString('en-US')} input tokens):{' '}
                </span>
                <span className="pb-mono text-[var(--pb-ink)]">
                  Input {model.longContextMultiplierInput ?? 1}×
                  {model.inputPer1M !== null && model.longContextMultiplierInput !== null
                    ? ` (${fmtMoney(model.inputPer1M * model.longContextMultiplierInput)}/1M)`
                    : ''}
                  {' · '}
                  Output {model.longContextMultiplierOutput ?? 1}×
                  {model.outputPer1M !== null && model.longContextMultiplierOutput !== null
                    ? ` (${fmtMoney(model.outputPer1M * model.longContextMultiplierOutput)}/1M)`
                    : ''}
                </span>
              </div>
            ) : null}

            {/* Compact Key Specifications Strip */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[var(--pb-border)] pt-4 sm:grid-cols-4 xl:grid-cols-7">
              {[
                ['Creator Lab', model.provider],
                ['Family', model.family || '—'],
                ['Hosting Endpoints', String(model.hostingEndpoints.length)],
                [
                  'Context Window',
                  profile?.direct?.context
                    ? `${profile.direct.context.toLocaleString('en-US')}`
                    : model.contextWindow || '—',
                ],
                [
                  'Output Limit',
                  profile
                    ? formatOutputLimitDisplay(model, profile)
                    : isNonGen
                      ? 'Single-pass'
                      : model.maxOutputTokens || '—',
                ],
                [
                  'License / Weights',
                  profile?.license?.name || model.licenseLabel || model.license || 'Not specified',
                ],
                [
                  'Release / Updated',
                  profile?.release?.date
                    ? `Released ${profile.release.date}`
                    : model.releaseDate
                      ? `Released ${model.releaseDate.slice(0, 10)}`
                      : releaseOrUpdated
                        ? `Updated ${releaseOrUpdated.slice(0, 10)}`
                        : 'Not listed',
                ],
              ].map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--pb-ink-muted)]">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium text-[var(--pb-ink)]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Compatible Calculators Strip */}
            {compatibleRoutes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--pb-border-hairline)] pt-4 text-xs">
                <span className="font-semibold text-[var(--pb-ink-muted)]">
                  Open in calculators:
                </span>
                {compatibleRoutes.map((route) => (
                  <Link
                    key={route.id}
                    href={buildCrossToolUrl(route.path, model.slug)}
                    prefetch={false}
                    className="pb-btn-secondary pb-btn-sm !min-h-[30px] !text-xs"
                  >
                    {route.shortLabel}
                  </Link>
                ))}
              </div>
            ) : null}
          </section>

          {/* 2. Verified Official Pricing Schedules, Regional Tiers & Route Snapshots */}
          {profile ? <ModelPricingIntelligence profile={profile} /> : null}

          {/* 3. Serving Endpoints & Workload Re-Evaluation */}
          {model.hostingEndpoints.length > 0 ? <ProvidersAndEndpoints model={model} /> : null}

          {/* 4. Performance Intelligence Charts (text models with verified chart points) */}
          {showChartsSuite ? (
            <section id="benchmarks-charts" className="min-w-0 scroll-mt-subnav">
              <LazyModelChartsSuite primarySlug={model.slug} models={chartModels} />
            </section>
          ) : null}

          {/* 5. Dated Vendor-Reported Evaluations & Compatible Cross-Model Comparisons */}
          {profile ? (
            <ModelBenchmarkIntelligence
              modelName={model.name}
              profile={profile}
              compatiblePeers={benchmarkPeers}
            />
          ) : null}

          {/* 6. Domain Benchmark Breakdown */}
          {capabilityItems.length > 0 ? (
            <section
              id="capability-breakdown"
              className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="pb-eyebrow">Quality Intelligence</p>
                  <h2 className="pb-h3 mt-1 text-lg">Domain Benchmark Breakdown</h2>
                </div>
                <ShareChartAction
                  targetId="capability-breakdown"
                  fileName={`${model.slug}-benchmarks`}
                  shareTitle={`${model.name} Benchmark Breakdown`}
                  shareText={`${model.name} domain benchmark scores across coding, reasoning, math, and agentic tasks:`}
                />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {capabilityItems.map((item) => (
                  <div key={item.label} className="pb-panel p-4">
                    <div className="text-xs font-medium text-[var(--pb-ink-muted)]">
                      {item.label}
                    </div>
                    <div className="pb-mono mt-1.5 text-2xl font-semibold text-[var(--pb-ink)]">
                      {item.value}
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--pb-border)]">
                      <div
                        className="h-full rounded-full bg-[var(--pb-accent)]"
                        style={{
                          width: `${Math.min(100, Math.max(0, Number(item.value ?? 0)))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* 7. Technical Specifications, outputLimitMode & API Contract */}
          {profile ? (
            <ModelTechnicalSpecs
              model={model}
              profile={profile}
              statusLabel={statusBadge ? statusBadge.label : 'Active'}
              successor={successor ? { slug: successor.slug, name: successor.name } : null}
            />
          ) : null}

          {/* 8. Availability, Licensing & Chronological Lifecycle Timeline */}
          {profile ? (
            <ModelDeploymentAndLifecycle
              model={model}
              profile={profile}
              successor={successor ? { slug: successor.slug, name: successor.name } : null}
            />
          ) : null}

          {/* 9. Evidence Provenance & Quarantined Conflicts */}
          {profile ? (
            <ModelEvidencePanel
              model={model}
              profile={profile}
              evidenceProfile={evidenceProfile}
            />
          ) : null}

          {/* 6. Aliases & Endpoint Variants */}
          {aliases.length > 0 ? (
            <section id="aliases" className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6">
              <p className="pb-eyebrow">Identity Mapping</p>
              <h2 className="pb-h3 mt-1 text-lg">Aliases &amp; Endpoint Variants</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--pb-ink-muted)]">
                Older, archived, and gateway listings that resolve to {model.name} as the canonical
                model. Searching any alias name or slug finds this page; each variant keeps its own
                listing with its recorded pricing.
              </p>
              <ul className="mt-4 divide-y divide-[var(--pb-border-hairline)]">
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
                        <Link prefetch={false}
                          href={`/models/${alias.slug}`}
                          className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline"
                        >
                          {alias.name ?? alias.slug}
                        </Link>
                        <p className="pb-mono mt-0.5 break-all text-[11px] text-[var(--pb-ink-muted)]">
                          {alias.slug}
                          {alias.openrouterId ? ` · OpenRouter: ${alias.openrouterId}` : ''}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-xs text-[var(--pb-ink-secondary)]">
                        {aliasProvider ? (
                          <span className="block font-medium text-[var(--pb-ink)]">
                            {aliasProvider}
                          </span>
                        ) : null}
                        {pricingDiffers ? (
                          <span className="pb-mono mt-0.5 block text-[11px]">
                            {fmtMoney(alias.inputPrice)} in / {fmtMoney(alias.outputPrice)} out
                            <span className="font-sans text-[var(--pb-ink-muted)]"> /1M</span>
                          </span>
                        ) : (
                          <span className="mt-0.5 block text-[11px] text-[var(--pb-ink-muted)]">
                            Same pricing as canonical
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {/* 11. Related Intelligence — Family Lineage & Modality-Aware Alternatives */}
          {(peers.length > 0 || hasLineage) ? (
            <section id="peer-comparisons" className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="pb-eyebrow">Related Intelligence</p>
                  <h2 className="pb-h3 mt-1 text-lg">
                    {model.modality === 'text'
                      ? `Compare ${model.name} vs. Peer Models`
                      : `Related ${model.modality.charAt(0).toUpperCase() + model.modality.slice(1)} Models`}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--pb-ink-muted)]">
                    {model.modality === 'text'
                      ? 'Head-to-head comparisons with same-modality alternatives and related family versions.'
                      : `Other ${model.modality}-modality models in the PromptBill catalog.`}
                  </p>
                </div>
                <Link prefetch={false} href={`/providers/${model.providerSlug}`} className="pb-link text-xs">
                  All {model.provider} models →
                </Link>
              </div>

              {hasLineage ? (
                <div className="pb-panel p-4 space-y-2.5 text-xs">
                  {lineage.previousVersions.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--pb-ink-muted)]">Previous versions:</span>
                      {lineage.previousVersions.map((prev) => (
                        <Link
                          key={prev.slug}
                          prefetch={false}
                          href={`/models/${prev.slug}`}
                          className="pb-btn-secondary pb-btn-sm !min-h-[28px] !text-xs"
                        >
                          {prev.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                  {lineage.sameFamily.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--pb-ink-muted)]">
                        Same family ({model.family}):
                      </span>
                      {lineage.sameFamily.map((sib) => (
                        <Link
                          key={sib.slug}
                          prefetch={false}
                          href={`/models/${sib.slug}`}
                          className="pb-btn-secondary pb-btn-sm !min-h-[28px] !text-xs"
                        >
                          {sib.name}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                  {successor ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--pb-ink-muted)]">Successor:</span>
                      <Link
                        prefetch={false}
                        href={`/models/${successor.slug}`}
                        className="pb-btn-secondary pb-btn-sm !min-h-[28px] !text-xs"
                      >
                        {successor.name} →
                      </Link>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {peers.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {peers.map((peer) => (
                    <Link prefetch={false}
                      key={peer.slug}
                      href={
                        model.modality === 'text'
                          ? comparisonLink(reportSlugSet, model.slug, peer.slug)
                          : `/models/${peer.slug}`
                      }
                      className="pb-panel pb-card-interactive group flex flex-col justify-between p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--pb-ink)] group-hover:text-[var(--pb-accent-text)]">
                          {model.modality === 'text'
                            ? `${model.name} vs. ${peer.name}`
                            : peer.name}
                        </div>
                        <div className="mt-1 text-[var(--pb-ink-muted)]">
                          {normalizeProvider(peer.provider).name}
                        </div>
                      </div>
                      <div className="pb-mono mt-3 flex items-center justify-between border-t border-[var(--pb-border)] pt-2.5 text-[11px] text-[var(--pb-ink-secondary)]">
                        {peer.score !== null ? (
                          <span>Score {fmtNum(peer.score)}</span>
                        ) : (
                          <span className="capitalize">{peer.modality}</span>
                        )}
                        {peer.outputPer1M !== null ? (
                          <span>{fmtMoney(peer.outputPer1M)}/1M</span>
                        ) : peer.inputPer1M !== null ? (
                          <span>{fmtMoney(peer.inputPer1M)} in</span>
                        ) : (
                          <span>Unit billed</span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* 8. Editorial Deep Dive */}
          {publishedBlogPost ? (
            <section id="model-blog-post" className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6">
              <p className="pb-eyebrow">Editorial Deep Dive</p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--pb-ink)] sm:text-2xl">
                {publishedBlogPost.title || `${model.name} Deep Dive`}
              </h2>
              {publishedBlogPost.summary ? (
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--pb-ink-muted)]">
                  {publishedBlogPost.summary}
                </p>
              ) : null}
              <div className="mt-5 max-w-3xl">
                <MarkdownContent markdown={publishedBlogPost.content} />
              </div>
            </section>
          ) : null}

          {/* 9. FAQ & Citations */}
          <ModelFaqSection
            modelName={model.name}
            modelSlug={model.slug}
            provider={model.provider}
            summaryText={geoSummaryText}
            faqs={faqItems}
          />

          {/* 10. Canonical Model Facts Footer */}
          <section data-key-facts="true" className="pb-panel p-5 sm:p-6">
            <h2 id="model-facts-heading" className="text-sm font-semibold text-[var(--pb-ink)]">
              Model facts
            </h2>
            <p className="mt-1.5 max-w-5xl text-sm leading-relaxed text-[var(--pb-ink-secondary)]">
              {geoSummaryText}
            </p>
            <p className="mt-3 text-xs text-[var(--pb-ink-secondary)]">
              Pricing status · {model.pricingProvenance.status}
              {model.pricingProvenance.lastVerified ? (
                <> · Last checked {model.pricingProvenance.lastVerified.slice(0, 10)}</>
              ) : null}
              {model.pricingProvenance.sourceUrl?.startsWith('https://') ? (
                <>
                  {' · '}
                  <a
                    className="pb-link"
                    href={model.pricingProvenance.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Pricing source
                  </a>
                </>
              ) : null}
              {' · '}
              <Link prefetch={false} className="pb-link" href="/methodology">
                Verification method
              </Link>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--pb-ink-muted)]">
              Hosting providers:{' '}
              {model.hostingEndpoints.map((endpoint) => endpoint.host).join(', ') || 'not listed'}.
              Provider prices and endpoint capabilities are shown separately from the creator lab.
            </p>
          </section>
        </article>
      </div>
    </ProductionAppShell>
  );
}
