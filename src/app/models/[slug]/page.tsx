import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ALL_MODELS, getModelBySlug, getModelsByProvider } from '../../../lib/catalog';
import { SiteShell } from '../../../components/SiteShell';
import { ModelDetailCalculator } from '../../../components/ModelDetailCalculator';
import { ModelDetailNavRail } from '../../../components/ModelDetailNavRail';
import { ModelComparisonCharts } from '../../../components/ModelComparisonCharts';
import { ModelChartsSuite, type BenchmarkModelPoint } from '@/components/models/ModelChartsSuite';
import { ModelLogo } from '../../../components/ModelLogo';
import { REGISTRY_SNAPSHOT, computeDerivedMetrics } from '../../../lib/modelRegistry';
import { formatCurrency } from '../../../lib/pricingEngine';
import { getLatencyTier } from '../../../lib/endpointPricing';

export const revalidate = 60;

const BASE_URL = 'https://promptbill.online';

function getCurrentMonthYear(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getShortYear(): string {
  return String(new Date().getUTCFullYear());
}

export function generateStaticParams() {
  return ALL_MODELS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ race?: string; autoplay?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolvedSearch = searchParams ? await searchParams : {};
  const model = getModelBySlug(slug);
  if (!model) {
    return {
      title: 'Model Not Found',
      robots: { index: false, follow: false },
    };
  }
  const year = getShortYear();
  const canonicalUrl = `${BASE_URL}/models/${model.slug}`;
  const priceSummary =
    model.inputPer1M !== null && model.outputPer1M !== null
      ? `${formatCurrency(model.inputPer1M)}/${formatCurrency(model.outputPer1M)} per 1M tokens (${model.pricingProvenance.status})`
      : 'pricing details on PromptBill';
  const scoreSummary =
    model.score !== null
      ? `score ${model.score.toFixed(1)} (${model.benchmarkProvenance.status})`
      : 'benchmark metrics tracked on PromptBill';
  const speedSummary =
    model.tokPerSec !== null ? `, ~${model.tokPerSec} tok/s throughput` : '';

  const rivalModel = resolvedSearch.race ? getModelBySlug(resolvedSearch.race) : null;
  const hasTransientQuery = Boolean(resolvedSearch.race || resolvedSearch.autoplay);

  // Keep title <= ~52 chars so `${title} | PromptBill` stays under 580px SERP width
  const rawTitle = rivalModel
    ? `${model.name} vs ${rivalModel.name} — Speed & Cost`
    : `${model.name} API Pricing, Speed & Benchmarks (${year})`;
  const title =
    rawTitle.length > 52 ? `${model.name} Pricing & Benchmarks (${year})` : rawTitle;

  const description = rivalModel
    ? `Live stream race comparing ${model.name} (${model.tokPerSec ?? 'N/A'} tok/s, ${formatCurrency(model.inputPer1M)}/${formatCurrency(model.outputPer1M)}) against ${rivalModel.name} (${rivalModel.tokPerSec ?? 'N/A'} tok/s, ${formatCurrency(rivalModel.inputPer1M)}/${formatCurrency(rivalModel.outputPer1M)}).`
    : `${model.name} by ${model.provider}: ${priceSummary}, context ${model.contextWindow ?? 'N/A'}${speedSummary}, ${scoreSummary}, and multi-provider cost calculator.`;

  const ogImageUrl = rivalModel
    ? `${BASE_URL}/api/og/race?model=${encodeURIComponent(model.slug)}&rival=${encodeURIComponent(rivalModel.slug)}`
    : `${BASE_URL}/api/og/race?model=${encodeURIComponent(model.slug)}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    robots: hasTransientQuery
      ? { index: false, follow: true }
      : { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' },
    openGraph: {
      type: 'website',
      url: canonicalUrl,
      siteName: 'PromptBill',
      title: `${title} | PromptBill`,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${title} | PromptBill`,
        },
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

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const model = getModelBySlug(slug);
  if (!model) notFound();

  const period = getCurrentMonthYear();
  const derived = computeDerivedMetrics(
    model.score,
    model.inputPer1M,
    model.outputPer1M,
    model.tokPerSec
  );
  const legacyUpgrade = REGISTRY_SNAPSHOT.legacyUpgrades[model.slug];
  const isVerifiedPricing = model.pricingProvenance.status === 'Verified';

  const officialEndpoint =
    model.hostingEndpoints.find((ep) => ep.providerType === 'Official API') ??
    model.hostingEndpoints[0];

  const fastestEndpoint = [...model.hostingEndpoints]
    .filter((ep) => typeof ep.tokPerSec === 'number' && ep.tokPerSec > 0)
    .sort((a, b) => (b.tokPerSec ?? 0) - (a.tokPerSec ?? 0))[0];

  const lowestLatencyEndpoint = [...model.hostingEndpoints]
    .filter((ep) => typeof ep.latencyMs === 'number' && ep.latencyMs > 0)
    .sort((a, b) => (a.latencyMs ?? Infinity) - (b.latencyMs ?? Infinity))[0];

  const cheapestEndpoint = [...model.hostingEndpoints]
    .filter((ep) => typeof ep.outputPer1M === 'number' && ep.outputPer1M >= 0)
    .sort((a, b) => (a.outputPer1M ?? Infinity) - (b.outputPer1M ?? Infinity))[0];

  const populatedSubBenchmarks = [
    { code: 'AG', label: 'Agentic', value: model.ag },
    { code: 'CO', label: 'Coding', value: model.co },
    { code: 'RE', label: 'Reasoning', value: model.re },
    { code: 'MM', label: 'Multimodal', value: model.mm },
    { code: 'KN', label: 'Knowledge', value: model.kn },
    { code: 'ML', label: 'Multilingual', value: model.ml },
    { code: 'IF', label: 'Instruction', value: model.if },
    { code: 'MA', label: 'Math', value: model.ma },
  ].filter(
    (b): b is { code: string; label: string; value: number } =>
      typeof b.value === 'number' && Number.isFinite(b.value)
  );

  const fallbackBenchmarks =
    populatedSubBenchmarks.length === 0 && typeof model.score === 'number' && Number.isFinite(model.score)
      ? [{ code: 'IDX', label: 'Composite Benchmark Index', value: model.score }]
      : populatedSubBenchmarks;

  const siblingModels = getModelsByProvider(model.providerSlug)
    .filter((m) => m.slug !== model.slug)
    .slice(0, 6);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toChartPoint = (m: any, isCurrent = false): BenchmarkModelPoint => {
    const ep =
      Array.isArray(m.hostingEndpoints) && m.hostingEndpoints.length > 0
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? m.hostingEndpoints.find((h: any) => h.providerType === 'Official API') ??
          m.hostingEndpoints[0]
        : null;
    return {
      slug: String(m.slug),
      name: String(m.name),
      provider: String(m.provider),
      score: Number(m.score ?? 85),
      inputPer1M: Number(m.inputPer1M ?? ep?.inputPer1M ?? 0),
      outputPer1M: Number(m.outputPer1M ?? ep?.outputPer1M ?? 0),
      ttftMs: Number(ep?.latencyMs ?? m.latencyMs ?? 600),
      throughputTokSec: Number(m.tokPerSec ?? ep?.tokPerSec ?? 80),
      isCurrent,
    };
  };

  const suiteCurrentModel = toChartPoint(model, true);
  const suitePeers = ALL_MODELS.filter(
    (m) => m.slug !== model.slug && typeof m.score === 'number' && Number.isFinite(m.score)
  )
    .slice(0, 8)
    .map((p) => toChartPoint(p, false));

  const volumeScenarios = [
    { label: '1,000 requests / mo', sub: 'Prototype / internal tooling', calls: 1_000, inTok: 3_000, outTok: 500 },
    { label: '10,000 requests / mo', sub: 'Production SaaS workflow', calls: 10_000, inTok: 3_000, outTok: 500 },
    { label: '100,000 requests / mo', sub: 'High-scale customer workload', calls: 100_000, inTok: 3_000, outTok: 500 },
  ].map((s) => {
    const totalInM = (s.calls * s.inTok) / 1_000_000;
    const totalOutM = (s.calls * s.outTok) / 1_000_000;
    const officialCost =
      model.inputPer1M !== null && model.outputPer1M !== null
        ? totalInM * model.inputPer1M + totalOutM * model.outputPer1M
        : null;
    const cachedCost =
      officialCost !== null && model.cachedInputPer1M !== null && model.inputPer1M !== null && model.outputPer1M !== null
        ? totalInM * (0.2 * model.inputPer1M + 0.8 * model.cachedInputPer1M) + totalOutM * model.outputPer1M
        : null;
    const batchCost =
      officialCost !== null && typeof model.batchDiscount === 'number' && model.batchDiscount > 0
        ? officialCost * (1 - model.batchDiscount)
        : null;
    return {
      ...s,
      totalInM,
      totalOutM,
      officialCost,
      cachedCost,
      batchCost,
    };
  });

  const navSections = [
    { id: 'overview', label: 'Overview' },
    { id: 'frontier-chart', label: 'Frontier Chart', badge: 'NEW' },
    { id: 'peer-comparison', label: 'Peer Comparison' },
    ...(model.hostingEndpoints.length > 0
      ? [{ id: 'provider-endpoints', label: 'Provider Endpoints' }]
      : []),
    { id: 'cost-simulator', label: 'Cost Simulator' },
    { id: 'faq-methodology', label: 'FAQ & Methodology' },
  ];

  const pageUrl = `${BASE_URL}/models/${model.slug}`;
  const dateModified =
    model.pricingProvenance.lastVerified ||
    model.benchmarkProvenance.lastVerified ||
    new Date().toISOString().slice(0, 10);

  const faqItems = [
    {
      question: `How much does ${model.name} cost per 1M tokens in ${period}?`,
      answer: `${model.name} (${model.provider}) lists official input pricing at ${formatCurrency(model.inputPer1M)} per 1M tokens and output pricing at ${formatCurrency(model.outputPer1M)} per 1M tokens (${model.pricingProvenance.status} status; cached read ${formatCurrency(model.cachedInputPer1M)}/1M).${
        cheapestEndpoint && cheapestEndpoint.outputPer1M !== null && cheapestEndpoint.host !== officialEndpoint?.host
          ? ` The lowest-cost tracked hosting endpoint is ${cheapestEndpoint.host} at ${formatCurrency(cheapestEndpoint.inputPer1M)}/${formatCurrency(cheapestEndpoint.outputPer1M)} per 1M tokens.`
          : ''
      }`,
    },
    {
      question: `What are the benchmark score, speed, and latency for ${model.name}?`,
      answer: `${model.name} features a ${model.contextWindow ?? 'tracked'} context window, a composite benchmark score of ${
        model.score !== null ? model.score.toFixed(1) : 'N/A'
      } (${model.benchmarkProvenance.status}), official generation throughput of ${
        model.tokPerSec !== null ? `~${model.tokPerSec} tok/s` : 'N/A'
      }, and official Time-To-First-Token (TTFT) latency of ${
        typeof officialEndpoint?.latencyMs === 'number' ? `~${officialEndpoint.latencyMs}ms` : 'N/A'
      }.`,
    },
    {
      question: `How much does ${model.name} cost for 10,000 or 100,000 API requests per month?`,
      answer:
        volumeScenarios[1].officialCost !== null && volumeScenarios[2].officialCost !== null
          ? `At a standard workload of 3,000 input tokens and 500 output tokens per request, ${model.name} costs approximately ${formatCurrency(
              volumeScenarios[1].officialCost
            )}/month for 10,000 requests and ${formatCurrency(
              volumeScenarios[2].officialCost
            )}/month for 100,000 requests on official API rates before prompt caching or batch discounts.`
          : `Use the interactive 30-day cost simulator on this page to calculate monthly spend for ${model.name} across custom token ratios, prompt caching, and batch discounts.`,
    },
  ];

  // Clean SoftwareApplication schema without AggregateRating misuse
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Models', item: `${BASE_URL}/models` },
          { '@type': 'ListItem', position: 3, name: model.provider, item: `${BASE_URL}/providers/${model.providerSlug}` },
          { '@type': 'ListItem', position: 4, name: model.name, item: pageUrl },
        ],
      },
      {
        '@type': 'SoftwareApplication',
        name: model.name,
        applicationCategory: 'AI Model / LLM API',
        operatingSystem: 'Cloud API',
        url: pageUrl,
        dateModified,
        inLanguage: 'en-US',
        creator: { '@type': 'Organization', name: model.provider },
        additionalProperty: [
          ...(model.score !== null
            ? [
                {
                  '@type': 'PropertyValue',
                  name: 'Composite Benchmark Score',
                  value: Number(model.score.toFixed(1)),
                  unitText: 'points (0-100 scale)',
                },
              ]
            : []),
          ...(model.contextWindow
            ? [
                {
                  '@type': 'PropertyValue',
                  name: 'Context Window',
                  value: model.contextWindow,
                },
              ]
            : []),
          ...(model.tokPerSec !== null
            ? [
                {
                  '@type': 'PropertyValue',
                  name: 'Output Throughput',
                  value: model.tokPerSec,
                  unitText: 'tokens per second',
                },
              ]
            : []),
          {
            '@type': 'PropertyValue',
            name: 'Pricing Provenance',
            value: model.pricingProvenance.status,
          },
        ],
        ...(model.inputPer1M !== null || model.outputPer1M !== null
          ? {
              offers:
                model.hostingEndpoints.length > 0
                  ? model.hostingEndpoints.map((ep) => ({
                      '@type': 'Offer',
                      seller: { '@type': 'Organization', name: ep.host },
                      priceCurrency: 'USD',
                      price:
                        ep.inputPer1M !== null && ep.outputPer1M !== null
                          ? Number(((ep.inputPer1M + ep.outputPer1M) / 2).toFixed(4))
                          : Number((ep.inputPer1M ?? ep.outputPer1M ?? 0).toFixed(4)),
                      description: `${ep.host} (${ep.providerType}): Input ${formatCurrency(ep.inputPer1M)} / Output ${formatCurrency(ep.outputPer1M)} per 1M tokens${ep.latencyMs ? `, ~${ep.latencyMs}ms TTFT` : ''}${ep.tokPerSec ? `, ~${ep.tokPerSec} tok/s` : ''}`,
                    }))
                  : {
                      '@type': 'Offer',
                      priceCurrency: 'USD',
                      price:
                        model.inputPer1M !== null && model.outputPer1M !== null
                          ? Number(((model.inputPer1M + model.outputPer1M) / 2).toFixed(4))
                          : Number((model.inputPer1M ?? model.outputPer1M ?? 0).toFixed(4)),
                      description: `Input ${formatCurrency(model.inputPer1M)} / Output ${formatCurrency(model.outputPer1M)} per 1M tokens (${model.pricingProvenance.status})`,
                    },
            }
          : {}),
      },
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
    ],
  };

  return (
    <SiteShell title="" subtitle="">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ModelDetailNavRail sections={navSections} />

      <div className="w-full max-w-[1840px] mx-auto px-3.5 sm:px-6 lg:pl-52 xl:pl-56 lg:pr-6 xl:pr-8 pb-20 overflow-x-clip">
        <header className="border-b border-slate-200/90 pb-4 sm:pb-6 mb-5 sm:mb-7 flex items-start sm:items-center gap-3.5 sm:gap-4">
          <ModelLogo
            name={model.name}
            provider={model.provider}
            slug={model.slug}
            size="xl"
            className="mt-0.5 sm:mt-0"
          />
          <div className="min-w-0 space-y-1.5">
            <div className="font-mono text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 break-all sm:break-normal">
              promptbill.online/models/{model.slug} · {model.provider}
              {model.licenseLabel ? ` · ${model.licenseLabel}` : ''}
            </div>
            <h1 className="text-xl sm:text-3xl lg:text-[32px] font-extrabold tracking-tight text-slate-950 leading-snug">
              {model.name} Pricing, Speed &amp; Benchmarks ({period})
            </h1>
          </div>
        </header>

        {/* Mobile Quick-Jump Sticky Section Pill Bar */}
        <nav
          aria-label="Page sections"
          className="lg:hidden sticky top-14 z-20 -mx-3.5 sm:-mx-6 px-3.5 sm:px-6 py-2 mb-5 bg-[#fffbf5]/95 backdrop-blur-md border-b border-slate-200/80 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-1.5 w-max">
            {navSections.map((sec, idx) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 active:bg-slate-900 active:text-white whitespace-nowrap shadow-2xs"
              >
                <span className="font-mono text-[10px] text-slate-400">
                  0{idx + 1}
                </span>
                <span>{sec.label}</span>
                {sec.badge && (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-900">
                    {sec.badge}
                  </span>
                )}
              </a>
            ))}
          </div>
        </nav>

        <article className="min-w-0 divide-y divide-slate-200/90">
          <section id="overview" className="scroll-mt-28 lg:scroll-mt-24 pb-7 sm:pb-9 space-y-5 sm:space-y-6">
            {legacyUpgrade && (
              <div className="border-l-4 border-amber-500 bg-amber-50/80 px-3.5 sm:px-4 py-3.5 text-xs sm:text-sm text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block rounded bg-amber-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    {legacyUpgrade.status}
                  </span>
                  <p className="font-medium leading-relaxed">
                    <strong>Lifecycle Notice:</strong> {legacyUpgrade.summary}
                  </p>
                </div>
                <Link
                  href={`/models/${legacyUpgrade.successorSlug}`}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Switch to {legacyUpgrade.successorName} →
                </Link>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5">
                <Link href="/" className="hover:text-slate-900 py-0.5">
                  Home
                </Link>
                <span>/</span>
                <Link href="/models" className="hover:text-slate-900 py-0.5">
                  Models
                </Link>
                <span>/</span>
                <Link href={`/providers/${model.providerSlug}`} className="hover:text-slate-900 font-medium text-slate-700 py-0.5">
                  {model.provider}
                </Link>
                <span>/</span>
                <span className="text-slate-900 font-semibold py-0.5">{model.name}</span>
              </nav>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isVerifiedPricing
                      ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80'
                      : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isVerifiedPricing ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  {model.pricingProvenance.status} Pricing
                </span>
                {model.pricingProvenance.lastVerified && (
                  <span className="text-[11px] text-slate-500">
                    Updated {model.pricingProvenance.lastVerified}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 pt-1">
              <ModelLogo name={model.name} provider={model.provider} slug={model.slug} size="md" />
              <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-950">
                {model.name} Overview
              </h2>
            </div>

            {/* GEO Answer Capsule for Direct AI Extraction */}
            <p data-geo-summary="true" className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-5xl">
              <strong className="text-slate-950">{model.name}</strong> is a{' '}
              {model.licenseLabel ? `${model.licenseLabel.toLowerCase()} ` : ''}
              AI model developed by <strong className="text-slate-900">{model.provider}</strong>
              {model.bestFor ? `, engineered for ${model.bestFor.toLowerCase()}` : ''}. As of{' '}
              <strong className="text-slate-900">{period}</strong>, official API pricing is{' '}
              <strong className="font-mono text-slate-950">{formatCurrency(model.inputPer1M)}/1M</strong> input tokens and{' '}
              <strong className="font-mono text-slate-950">{formatCurrency(model.outputPer1M)}/1M</strong> output tokens
              {derived.blendedPricePer1M !== null ? (
                <>
                  {' '}
                  (<strong className="font-mono text-slate-900">{formatCurrency(derived.blendedPricePer1M)}/1M</strong> blended 3:1)
                </>
              ) : null}
              {model.contextWindow ? (
                <>
                  , supporting a <strong className="font-mono text-slate-900">{model.contextWindow}</strong> context window
                </>
              ) : null}
              {model.score !== null ? (
                <>
                  {' '}
                  with a composite benchmark score of{' '}
                  <strong className="font-mono text-slate-950">{model.score.toFixed(1)}</strong>
                </>
              ) : null}
              {model.tokPerSec !== null ? (
                <>
                  {' '}
                  and <strong className="font-mono text-teal-800">~{model.tokPerSec} tok/s</strong> output speed
                </>
              ) : null}
              .
            </p>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-slate-200">
              <div className="py-3.5 sm:py-4 pr-3 sm:px-5 sm:first:pl-0 border-b sm:border-b-0 border-r border-slate-200">
                <div className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Composite Score
                </div>
                <div className="mt-1 font-mono text-xl sm:text-3xl font-extrabold text-slate-950">
                  {model.score !== null ? model.score.toFixed(1) : '—'}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs text-slate-600">
                  {model.benchmarkProvenance.status}
                  {derived.valueRatio !== null ? ` · ${derived.valueRatio} Score/$` : ''}
                </div>
              </div>

              <div className="py-3.5 sm:py-4 pl-3 sm:px-5 border-b sm:border-b-0 sm:border-r border-slate-200">
                <div className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  API Price (In / Out)
                </div>
                <div className="mt-1 font-mono text-base sm:text-2xl font-extrabold text-slate-950 break-words">
                  {model.inputPer1M !== null && model.outputPer1M !== null
                    ? `${formatCurrency(model.inputPer1M)} / ${formatCurrency(model.outputPer1M)}`
                    : '—'}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs text-slate-600 font-mono">
                  {model.cachedInputPer1M !== null
                    ? `Cached: ${formatCurrency(model.cachedInputPer1M)}/1M`
                    : derived.blendedPricePer1M !== null
                    ? `Blended: ${formatCurrency(derived.blendedPricePer1M)}/1M`
                    : 'Per 1M tokens'}
                </div>
              </div>

              <div className="py-3.5 sm:py-4 pr-3 sm:px-5 border-r border-slate-200">
                <div className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Throughput &amp; TTFT
                </div>
                <div className="mt-1 font-mono text-lg sm:text-2xl font-extrabold text-teal-800">
                  {model.tokPerSec !== null ? `~${model.tokPerSec} tok/s` : '—'}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs text-slate-600 font-mono">
                  {typeof officialEndpoint?.latencyMs === 'number'
                    ? `Official TTFT: <${officialEndpoint.latencyMs}ms`
                    : `Context: ${model.contextWindow ?? '—'}`}
                </div>
              </div>

              <div className="py-3.5 sm:py-4 pl-3 sm:px-5 sm:last:pr-0">
                <div className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Context &amp; Limits
                </div>
                <div className="mt-1 font-mono text-lg sm:text-2xl font-extrabold text-slate-950">
                  {model.contextWindow ?? '—'}
                </div>
                <div className="mt-1 text-[11px] sm:text-xs text-slate-600 font-mono truncate">
                  {model.maxOutputTokens ? `Max Out: ${model.maxOutputTokens}` : ''}
                  {model.maxOutputTokens && model.batchDiscount !== null ? ' · ' : ''}
                  {model.batchDiscount !== null
                    ? `Batch: ${Math.round(model.batchDiscount * 100)}% off`
                    : !model.maxOutputTokens && model.rpmLimit
                    ? model.rpmLimit
                    : ''}
                </div>
              </div>
            </div>

            {fallbackBenchmarks.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                    Capability Sub-Benchmarks ({fallbackBenchmarks.length} Evaluated{' '}
                    {fallbackBenchmarks.length === 1 ? 'Domain' : 'Domains'})
                  </h3>
                  <span className="text-[11px] text-slate-500">0–100 normalized scale</span>
                </div>
                <div
                  className={`grid gap-3 ${
                    fallbackBenchmarks.length === 1
                      ? 'grid-cols-1 sm:max-w-sm'
                      : fallbackBenchmarks.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-2 sm:grid-cols-4'
                  }`}
                >
                  {fallbackBenchmarks.map((b) => (
                    <div
                      key={b.code}
                      className="border-l-2 border-slate-300 pl-3 py-1 space-y-1.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 truncate">
                          {b.label}{' '}
                          <span className="font-mono text-[10px] text-slate-400">({b.code})</span>
                        </span>
                        <span className="font-mono text-sm font-extrabold text-slate-950 shrink-0">
                          {b.value.toFixed(1)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-700"
                          style={{ width: `${Math.max(4, Math.min(100, b.value))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section id="frontier-chart" className="scroll-mt-28 lg:scroll-mt-24 py-7 sm:py-9 space-y-6 sm:space-y-8">
            <ModelChartsSuite
              currentModel={suiteCurrentModel}
              peers={suitePeers}
              canonicalUrl={pageUrl}
            />
            <ModelComparisonCharts currentModel={model} allModels={ALL_MODELS} />
          </section>

          {model.hostingEndpoints.length > 0 && (
            <section
              id="provider-endpoints"
              aria-labelledby="endpoints-table-heading"
              className="scroll-mt-28 lg:scroll-mt-24 py-7 sm:py-9 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-[2px] bg-slate-950" />
                    <h2
                      id="endpoints-table-heading"
                      className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950"
                    >
                      Provider Endpoints: Latency, Throughput &amp; Token Cost
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Side-by-side comparison of official API, inference clouds, and routers serving {model.name}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  {lowestLatencyEndpoint && typeof lowestLatencyEndpoint.latencyMs === 'number' && (
                    <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-900 ring-1 ring-sky-200">
                      Lowest TTFT: {lowestLatencyEndpoint.host} (&lt;{lowestLatencyEndpoint.latencyMs}ms)
                    </span>
                  )}
                  {fastestEndpoint && typeof fastestEndpoint.tokPerSec === 'number' && (
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-900 ring-1 ring-teal-200">
                      Fastest: {fastestEndpoint.host} (~{fastestEndpoint.tokPerSec} tok/s)
                    </span>
                  )}
                </div>
              </div>

              {/* Mobile Stacked Endpoint Cards */}
              <div className="md:hidden divide-y divide-slate-200 border-y border-slate-200">
                {model.hostingEndpoints.map((ep, i) => {
                  const effectiveTps = ep.tokPerSec ?? model.tokPerSec;
                  const latTier = getLatencyTier(ep.latencyMs);
                  const isFastest =
                    fastestEndpoint &&
                    fastestEndpoint.host === ep.host &&
                    typeof ep.tokPerSec === 'number';
                  const isCheapest =
                    cheapestEndpoint &&
                    cheapestEndpoint.host === ep.host &&
                    typeof ep.outputPer1M === 'number';

                  return (
                    <div key={`m-${ep.host}-${i}`} className="py-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-950">{ep.host}</span>
                            {isCheapest && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                                Lowest Cost
                              </span>
                            )}
                            {isFastest && (
                              <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-900">
                                Fastest
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {ep.providerType ?? 'API Endpoint'}
                            {ep.notes ? ` · ${ep.notes}` : ''}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                            ep.evidenceStatus === 'Verified'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {ep.evidenceStatus ?? 'Estimated'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50/90 px-3 py-2 text-xs">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            In / Out
                          </div>
                          <div className="font-mono font-bold text-slate-900 mt-0.5">
                            {ep.inputPer1M !== null && ep.outputPer1M !== null
                              ? `${formatCurrency(ep.inputPer1M)}/${formatCurrency(ep.outputPer1M)}`
                              : '—'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            TTFT
                          </div>
                          <div className="font-mono font-semibold text-slate-900 mt-0.5">
                            {typeof ep.latencyMs === 'number' ? `<${ep.latencyMs}ms` : '—'}
                          </div>
                          {latTier && (
                            <div className="text-[9.5px] text-slate-500 truncate">{latTier}</div>
                          )}
                        </div>

                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">
                            Speed
                          </div>
                          <div className="font-mono font-semibold text-teal-800 mt-0.5">
                            {typeof effectiveTps === 'number' ? `~${effectiveTps} t/s` : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border-y border-slate-200">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <caption className="sr-only">
                    Endpoints, latency, throughput, and pricing entries for {model.name}
                  </caption>
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <th scope="col" className="py-3 px-4">Endpoint</th>
                      <th scope="col" className="py-3 px-3">Type</th>
                      <th scope="col" className="py-3 px-3">Latency (TTFT)</th>
                      <th scope="col" className="py-3 px-3">Throughput</th>
                      <th scope="col" className="py-3 px-3">In / Out ($/1M)</th>
                      <th scope="col" className="py-3 px-3">Cached / Batch</th>
                      <th scope="col" className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {model.hostingEndpoints.map((ep, i) => {
                      const effectiveTps = ep.tokPerSec ?? model.tokPerSec;
                      const latTier = getLatencyTier(ep.latencyMs);
                      const isFastest =
                        fastestEndpoint &&
                        fastestEndpoint.host === ep.host &&
                        typeof ep.tokPerSec === 'number';
                      const isCheapest =
                        cheapestEndpoint &&
                        cheapestEndpoint.host === ep.host &&
                        typeof ep.outputPer1M === 'number';

                      return (
                        <tr
                          key={`${ep.host}-${i}`}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <th scope="row" className="py-3 px-4 font-semibold text-slate-900 text-left">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{ep.host}</span>
                              {isCheapest && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                                  Lowest Cost
                                </span>
                              )}
                              {isFastest && (
                                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-900">
                                  Fastest
                                </span>
                              )}
                            </div>
                            {ep.notes && (
                              <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                                {ep.notes}
                              </div>
                            )}
                          </th>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {ep.providerType ?? 'N/A'}
                          </td>
                          <td className="py-3 px-3 font-mono whitespace-nowrap">
                            {typeof ep.latencyMs === 'number' ? (
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-900">
                                  &lt;{ep.latencyMs}ms
                                </span>
                                {latTier && (
                                  <span
                                    className={`text-[10px] font-sans font-semibold ${
                                      latTier === 'Ultra-Low (<120ms)'
                                        ? 'text-emerald-700'
                                        : latTier === 'Fast (<175ms)'
                                        ? 'text-sky-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {latTier}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-teal-800 whitespace-nowrap">
                            {typeof effectiveTps === 'number' ? `~${effectiveTps} tok/s` : '—'}
                          </td>
                          <td className="py-3 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {ep.inputPer1M !== null && ep.outputPer1M !== null
                              ? `${formatCurrency(ep.inputPer1M)} / ${formatCurrency(ep.outputPer1M)}`
                              : '—'}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                            <div>
                              Cache:{' '}
                              {ep.cachedInputPer1M !== null
                                ? formatCurrency(ep.cachedInputPer1M)
                                : '—'}
                            </div>
                            <div>
                              Batch:{' '}
                              {typeof ep.batchDiscount === 'number' && ep.batchDiscount > 0
                                ? `${Math.round(ep.batchDiscount * 100)}% off`
                                : '—'}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                                ep.evidenceStatus === 'Verified'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {ep.evidenceStatus ?? 'Estimated'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section id="cost-simulator" className="scroll-mt-28 lg:scroll-mt-24 py-7 sm:py-9 space-y-6 sm:space-y-8">
            <ModelDetailCalculator model={model} />

            <div className="space-y-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-[2px] bg-slate-950" />
                  <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950">
                    Real-World Monthly Volume Pricing ({model.name})
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Estimated 30-day API spend at 3,000 input tokens + 500 output tokens per request across standard production volumes.
                </p>
              </div>

              <div className="md:hidden divide-y divide-slate-200 border-y border-slate-200">
                {volumeScenarios.map((row) => (
                  <div key={`m-${row.label}`} className="py-3.5 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-950">{row.label}</div>
                        <div className="text-[11px] text-slate-500">{row.sub}</div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-600">
                        {row.totalInM.toFixed(1)}M in · {row.totalOutM.toFixed(1)}M out
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50/90 px-3 py-2 text-xs">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Standard
                        </div>
                        <div className="font-mono font-bold text-slate-950 mt-0.5">
                          {row.officialCost !== null ? `${formatCurrency(row.officialCost)}/mo` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          80% Cache
                        </div>
                        <div className="font-mono font-semibold text-emerald-800 mt-0.5">
                          {row.cachedCost !== null ? `${formatCurrency(row.cachedCost)}/mo` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Batch API
                        </div>
                        <div className="font-mono font-semibold text-slate-700 mt-0.5">
                          {row.batchCost !== null ? `${formatCurrency(row.batchCost)}/mo` : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto border-y border-slate-200">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <th className="py-3 px-4">Monthly Volume</th>
                      <th className="py-3 px-3">Token Volume (In / Out)</th>
                      <th className="py-3 px-3">Standard API Spend</th>
                      <th className="py-3 px-3">With 80% Cache Hit</th>
                      <th className="py-3 px-4 text-right">Batch API Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {volumeScenarios.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{row.label}</div>
                          <div className="text-[11px] text-slate-500">{row.sub}</div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {row.totalInM.toFixed(1)}M in / {row.totalOutM.toFixed(1)}M out
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-950 whitespace-nowrap">
                          {row.officialCost !== null ? `${formatCurrency(row.officialCost)}/mo` : '—'}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-emerald-800 whitespace-nowrap">
                          {row.cachedCost !== null ? `${formatCurrency(row.cachedCost)}/mo` : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-700 text-right whitespace-nowrap">
                          {row.batchCost !== null ? `${formatCurrency(row.batchCost)}/mo` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section id="faq-methodology" className="scroll-mt-28 lg:scroll-mt-24 py-7 sm:py-9 space-y-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-[2px] bg-slate-950" />
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                  Frequently Asked Questions &amp; Methodology ({period})
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Direct answers and provenance documentation for {model.name} on promptbill.online.
              </p>
            </div>

            <dl className="divide-y divide-slate-200 border-y border-slate-200">
              {faqItems.map((item) => (
                <div key={item.question} className="py-4 space-y-1.5">
                  <dt className="text-sm font-bold text-slate-950">{item.question}</dt>
                  <dd className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs font-semibold">
              <div className="flex flex-wrap items-center gap-4 sm:gap-5">
                <Link
                  href={`/compare?a=${encodeURIComponent(model.slug)}`}
                  className="inline-flex min-h-[40px] items-center text-emerald-800 hover:underline"
                >
                  Compare {model.name} side by side →
                </Link>
                <Link
                  href={`/providers/${model.providerSlug}`}
                  className="inline-flex min-h-[40px] items-center text-slate-800 hover:underline"
                >
                  All {model.provider} models →
                </Link>
                <Link
                  href="/models"
                  className="inline-flex min-h-[40px] items-center text-slate-600 hover:text-slate-900 hover:underline"
                >
                  Back to directory
                </Link>
              </div>

              <span className="text-[11px] font-normal text-slate-500">
                Provenance: {model.pricingProvenance.notes ?? `${model.pricingProvenance.status} registry record`}
              </span>
            </div>
          </section>

          {siblingModels.length > 0 && (
            <section className="pt-7 sm:pt-9 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ModelLogo name={model.provider} provider={model.provider} slug={model.providerSlug} size="sm" />
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-950">
                    More Models from {model.provider}
                  </h2>
                </div>
                <Link
                  href={`/providers/${model.providerSlug}`}
                  className="text-xs font-bold text-emerald-800 hover:underline shrink-0"
                >
                  View all →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-y border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                {siblingModels.map((sib) => (
                  <Link
                    key={sib.slug}
                    href={`/models/${sib.slug}`}
                    data-no-auto-logo="1"
                    className="group py-3.5 sm:py-4 sm:px-5 sm:first:pl-0 sm:last:pr-0 min-h-[52px] flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ModelLogo name={sib.name} provider={sib.provider} slug={sib.slug} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 group-hover:text-emerald-800 truncate">
                          {sib.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {sib.inputPer1M !== null && sib.outputPer1M !== null
                            ? `${formatCurrency(sib.inputPer1M)} / ${formatCurrency(sib.outputPer1M)} per 1M`
                            : sib.contextWindow ?? model.provider}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-extrabold text-slate-900">
                      {typeof sib.score === 'number' ? sib.score.toFixed(1) : '—'}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    </SiteShell>
  );
}
