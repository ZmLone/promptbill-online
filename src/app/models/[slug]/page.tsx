import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getAllCatalogModels, getModelBySlug, type CatalogModel } from '@/lib/catalog';
import { ModelCalculatorPanel } from '@/components/models/ModelCalculatorPanel';
import { ModelChartsSuite } from '@/components/models/ModelChartsSuite';
import { ProviderBrandBadge } from '@/components/models/ProviderBrandBadge';
import { ModelStickyNav } from '@/components/models/ModelStickyNav';
import { ShareChartAction } from '@/components/models/ShareChartAction';
import { ModelFaqSection } from '@/components/models/ModelFaqSection';
import { FixedSideRail } from '@/components/models/FixedSideRail';
import { ModelDetailShell } from '@/components/ModelDetailShell';
import { JsonLd } from '@/components/JsonLd';
import { formatTokenPrice } from '@/lib/formatPrice';
import { normalizeProvider, humanizeInlineTagsInText, stripIngestionArtifacts } from '@/lib/taxonomy';
import { cleanModelCopy } from '@/lib/cleanText';
import { pricingUnitLabel } from '@/lib/modelTypes';

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return getAllCatalogModels().map((m) => ({ slug: m.slug }));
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

type CatalogModelItem = ReturnType<typeof getAllCatalogModels>[number];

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
      title: 'Model Not Found — PromptBill',
      robots: { index: false, follow: false },
    };
  }
  const canonProv = normalizeProvider(rawModel.provider);
  const model = { ...rawModel, provider: canonProv.name, providerSlug: canonProv.slug };
  const inPrice = fmtMoney(model.inputPer1M);
  const outPrice = fmtMoney(model.outputPer1M);
  const scorePart = model.score !== null ? `, ${model.score} benchmark score` : '';
  const ctxPart = model.contextWindow ? `, ${model.contextWindow} context` : '';
  const title = `${model.name} API Pricing, Benchmarks & Cost Calculator (${model.provider}) — PromptBill`;
  const description = `${model.name} by ${model.provider}: ${inPrice} input / ${outPrice} output per 1M tokens${scorePart}${ctxPart}. Compare 30-day API spend, latency, throughput, and peer models.`;
  const ogImageUrl = `https://promptbill.online/api/og?title=${encodeURIComponent(
    `${model.name} (${model.provider})`
  )}&subtitle=${encodeURIComponent(`${inPrice} In / ${outPrice} Out per 1M tokens`)}`;

  return {
    title,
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
    authors: [{ name: 'PromptBill Research', url: 'https://promptbill.online' }],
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
      canonical: `https://promptbill.online/models/${model.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://promptbill.online/models/${model.slug}`,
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
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ModelDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const rawModel = getModelBySlug(slug);
  if (!rawModel) notFound();

  const canonProv = normalizeProvider(rawModel.provider);
  const model = {
    ...rawModel,
    provider: canonProv.name,
    providerSlug: canonProv.slug,
    bestFor: sanitizeDisplayField(rawModel.bestFor),
    notes: sanitizeDisplayField(rawModel.notes),
  };

  const allModels = getAllCatalogModels();
  const isNonGen = Boolean(model.isNonGenerative);

  const peers =
    model.score === null
      ? []
      : allModels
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

  const scorePerDollar =
    model.modality === 'text' &&
    model.pricingUnit === 'per_1m_tokens' &&
    model.score !== null &&
    model.outputPer1M !== null &&
    model.outputPer1M > 0
      ? (model.score / model.outputPer1M).toFixed(1)
      : 'N/A';

  const blended3to1 =
    model.inputPer1M !== null && model.outputPer1M !== null
      ? fmtMoney((3 * model.inputPer1M + model.outputPer1M) / 4)
      : 'N/A';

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

  const speedSummary = isNonGen
    ? 'Single-pass non-generative execution'
    : primaryTps !== null
    ? `~${primaryTps} tok/s throughput`
    : 'Throughput telemetry N/A';

  const geoSummaryText = `${model.name} (${model.provider}) costs ${fmtMoney(
    model.inputPer1M
  )} per 1M input tokens and ${fmtMoney(
    model.outputPer1M
  )} per 1M output tokens (3:1 blended ${blended3to1}/1M), with a composite benchmark score of ${fmtNum(
    model.score
  )}${scorePerDollar !== 'N/A' ? ` (${scorePerDollar} Score/$ efficiency)` : ''}, ${
    model.contextWindow || 'standard'
  } context window, and ${speedSummary}.`;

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

  const navItems = [
    { id: 'overview', label: 'Overview' },
    { id: 'benchmarks-charts', label: 'Charts & Speed' },
    { id: 'cost-calculator', label: '30-Day Cost' },
    ...(model.hostingEndpoints.length > 0
      ? [{ id: 'hosting-endpoints', label: 'Endpoints' }]
      : []),
    ...(capabilityItems.length > 0
      ? [{ id: 'capability-breakdown', label: 'Benchmarks' }]
      : []),
    { id: 'specifications', label: 'Specs & Limits' },
    ...(peers.length > 0 ? [{ id: 'peer-comparisons', label: 'Compare Peers' }] : []),
    { id: 'faq', label: 'FAQ' },
  ];

  const lastVerifiedIso = model.pricingProvenance?.lastVerified || '2026-12-05T00:00:00.000Z';

  const pageJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      '@id': `https://promptbill.online/models/${model.slug}#model`,
      name: model.name,
      applicationCategory: 'AI Language Model API',
      operatingSystem: 'Cloud API',
      url: `https://promptbill.online/models/${model.slug}`,
      dateModified: lastVerifiedIso,
      author: {
        '@type': 'Organization',
        name: model.provider,
        url: `https://promptbill.online/providers/${model.providerSlug}`,
      },
      description: overviewDescription,
      ...(model.inputPer1M !== null && model.outputPer1M !== null
        ? {
            offers: {
              '@type': 'Offer',
              priceCurrency: 'USD',
              price: model.outputPer1M,
              priceValidUntil: '2027-12-31',
              availability: 'https://schema.org/InStock',
              description: `${fmtMoney(model.inputPer1M)} input / ${fmtMoney(
                model.outputPer1M
              )} output per 1M tokens`,
            },
          }
        : {}),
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
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      '@id': `https://promptbill.online/models/${model.slug}#article`,
      headline: `${model.name} API Pricing, Benchmarks & Cost Analysis`,
      description: geoSummaryText,
      dateModified: lastVerifiedIso,
      inLanguage: 'en-US',
      mainEntityOfPage: `https://promptbill.online/models/${model.slug}`,
      about: { '@id': `https://promptbill.online/models/${model.slug}#model` },
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['[data-geo-facts="true"]', 'h1'],
      },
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
    },
    {
      '@context': 'https://schema.org',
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
      '@context': 'https://schema.org',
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
          item: `https://promptbill.online/models/${model.slug}`,
        },
      ],
    },
  ];

  return (
    <ModelDetailShell>
      <div className="min-h-screen w-full bg-[#fffbf5] text-stone-900">
        <JsonLd data={pageJsonLd} />

        <FixedSideRail>
          <div className="space-y-3">
            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs lg:block">
              <ProviderBrandBadge
                provider={model.provider}
                providerSlug={model.providerSlug}
                modelId={model.id}
                modelSlug={model.slug}
                modelName={model.name}
                size="sm"
              />
              <div className="mt-2 text-sm font-extrabold text-stone-900">{model.name}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                <span>{model.rank ? `Rank #${model.rank}` : 'Catalog Model'}</span>
                <span>·</span>
                <span className="font-semibold text-emerald-700">{model.evidence}</span>
              </div>
            </div>

            <ModelStickyNav items={navItems} />

            <div className="hidden rounded-2xl border border-stone-200/90 bg-white p-3.5 text-xs text-stone-600 shadow-2xs lg:block">
              <div className="font-bold text-stone-900">Quick Actions</div>
              <div className="mt-2 flex flex-col gap-1.5">
                <Link
                  href={`/compare?models=${model.slug}`}
                  className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-center font-semibold text-stone-800 transition-colors hover:bg-stone-100"
                >
                  Open Side-by-Side Compare
                </Link>
                <Link
                  href={`/providers/${model.providerSlug}`}
                  className="rounded-lg px-2 py-1 text-center font-medium text-amber-800 hover:underline"
                >
                  More by {model.provider} →
                </Link>
              </div>
            </div>
          </div>
        </FixedSideRail>

        <main className="box-border min-w-0 bg-[#fffbf5] lg:pl-[264px]">
          <article className="w-full space-y-7 px-4 py-5 sm:px-6 lg:pr-8 lg:pl-6 lg:py-6">
            <section id="overview" className="scroll-mt-24 space-y-4">
              <div className="flex flex-col justify-between gap-4 border-b border-stone-200/80 pb-5 xl:flex-row xl:items-end">
                <div className="min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ProviderBrandBadge
                      provider={model.provider}
                      providerSlug={model.providerSlug}
                      modelId={model.id}
                      modelSlug={model.slug}
                      modelName={model.name}
                      size="md"
                    />
                    {model.rank !== null && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                        Rank #{model.rank}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        model.evidence === 'Verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {model.evidence} Data
                    </span>
                    {isNonGen && (
                      <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800">
                        Single-Pass Classifier
                      </span>
                    )}
                    {model.licenseLabel && (
                      <span className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-700">
                        {model.licenseLabel}
                      </span>
                    )}
                  </div>

                  <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl lg:text-5xl">
                    {model.name}
                  </h1>

                  <p data-geo-facts="true" className="max-w-4xl text-base leading-relaxed text-stone-600">
                    {overviewDescription}
                  </p>
                </div>

                {model.pricingProvenance?.lastVerified && (
                  <div className="shrink-0 rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs text-stone-600 shadow-2xs">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      Last Verified
                    </span>
                    <time
                      dateTime={model.pricingProvenance.lastVerified}
                      className="font-mono font-semibold text-stone-900"
                    >
                      {model.pricingProvenance.lastVerified}
                    </time>
                  </div>
                )}
              </div>

              {model.score === null ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  <strong>Benchmarks Pending:</strong> no composite benchmark score is available for this model yet.
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-6">
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">
                    Input ({pricingUnitLabel(model.pricingUnit)})
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-stone-900">
                    {fmtMoney(model.inputPer1M)}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">
                    Output ({pricingUnitLabel(model.pricingUnit)})
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-stone-900">
                    {fmtMoney(model.outputPer1M)}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">Benchmark Score</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-amber-700">
                    {model.score === null ? 'Unbenchmarked' : fmtNum(model.score)}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">Value (Score/$)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">
                    {scorePerDollar}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">Context Window</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-stone-900">
                    {model.contextWindow || 'N/A'}
                  </div>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
                  <div className="text-xs font-medium text-stone-500">Throughput</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-stone-900">
                    {isNonGen
                      ? 'Single-pass'
                      : primaryTps !== null
                      ? `${primaryTps} tok/s`
                      : 'N/A'}
                  </div>
                </div>
              </div>
            </section>

            <section id="benchmarks-charts" className="min-w-0 scroll-mt-24">
              <ModelChartsSuite primarySlug={model.slug} models={chartModels} />
            </section>

            <section id="cost-calculator" className="min-w-0 scroll-mt-24">
              <ModelCalculatorPanel
                modelName={model.name}
                inputPer1M={model.inputPer1M}
                cachedInputPer1M={model.cachedInputPer1M}
                outputPer1M={model.outputPer1M}
                batchDiscount={model.batchDiscount}
                tokPerSec={primaryTps}
                isNonGenerative={isNonGen}
              />
            </section>

            {model.hostingEndpoints.length > 0 && (
              <section
                id="hosting-endpoints"
                className="min-w-0 scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">
                      Hosting Endpoints &amp; Inference Providers
                    </h2>
                    <p className="mt-1 text-xs text-stone-500">
                      Compare official API and third-party inference rates, latency, and throughput.
                    </p>
                  </div>
                  <ShareChartAction
                    targetId="hosting-endpoints"
                    fileName={`${model.slug}-endpoints`}
                    shareTitle={`${model.name} API Endpoints & Pricing`}
                    shareText={`Compare ${model.name} API rates across official and third-party providers on PromptBill:`}
                  />
                </div>
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs font-semibold uppercase text-stone-500">
                        <th className="py-3 pr-4">Provider / Host</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Input / 1M</th>
                        <th className="py-3 px-4">Cached / 1M</th>
                        <th className="py-3 px-4">Output / 1M</th>
                        <th className="py-3 px-4">Speed</th>
                        <th className="py-3 pl-4">Latency</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {model.hostingEndpoints.map((ep, idx) => {
                        const epTps =
                          !isNonGen && typeof ep.tokPerSec === 'number' && ep.tokPerSec > 0
                            ? ep.tokPerSec
                            : null;
                        return (
                          <tr
                            key={`${ep.host}-${idx}`}
                            className="transition-colors hover:bg-stone-50/70"
                          >
                            <td className="py-3.5 pr-4 font-semibold text-stone-900">{ep.host}</td>
                            <td className="py-3.5 px-4 text-xs text-stone-600">
                              {ep.providerType}
                            </td>
                            <td className="py-3.5 px-4 font-mono">{fmtMoney(ep.inputPer1M)}</td>
                            <td className="py-3.5 px-4 font-mono">
                              {fmtMoney(ep.cachedInputPer1M)}
                            </td>
                            <td className="py-3.5 px-4 font-mono">{fmtMoney(ep.outputPer1M)}</td>
                            <td className="py-3.5 px-4 font-mono">
                              {isNonGen
                                ? 'Single-pass'
                                : epTps !== null
                                ? `${epTps} tok/s`
                                : 'N/A'}
                            </td>
                            <td className="py-3.5 pl-4 font-mono">
                              {ep.latencyMs !== null && ep.latencyMs !== undefined
                                ? `${ep.latencyMs} ms`
                                : 'N/A'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {capabilityItems.length > 0 && (
              <section
                id="capability-breakdown"
                className="min-w-0 scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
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
              className="min-w-0 scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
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
              </dl>
            </section>

            {peers.length > 0 && (
              <section
                id="peer-comparisons"
                className="min-w-0 scroll-mt-24 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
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
                      href={`/compare/${model.slug}-vs-${peer.slug}`}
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

            <ModelFaqSection
              modelName={model.name}
              modelSlug={model.slug}
              provider={model.provider}
              summaryText={geoSummaryText}
              faqs={faqItems}
            />
          </article>
        </main>
      </div>
    </ModelDetailShell>
  );
}
