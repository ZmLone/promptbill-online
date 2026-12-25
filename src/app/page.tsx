import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock, Scale, Table2 } from 'lucide-react';
import '../design-system/tokens.css';
import '../design-system/primitives.css';
import { clampMetaDescription, pageMetadata } from '@/lib/seo';
import {
  getActivelyTrackedCatalogModels,
  getAllProviderSlugs,
  getIncludedCatalogModels,
  getModelEvidenceProfile,
  type CatalogModel,
} from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { formatCurrency } from '@/lib/pricingEngine';
import { workloadValue } from '@/lib/ranking';
import { getEffectiveModelRates } from '@/lib/endpointPricing';
import { buildCompareModelProjection } from '@/lib/compareModelData';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { computeTokenBlended3to1 } from '@/lib/discoveryFoundation';
import { JsonLd } from '@/components/JsonLd';
import { ProviderLogo } from '@/components/ProviderLogo';
import { UnifiedHomeShell } from '@/components/home/UnifiedHomeShell';
import { InteractiveCostEstimator } from '@/components/home/InteractiveCostEstimator';
import { IntelligenceShowcase, type HomeModelPoint } from '@/components/home/IntelligenceShowcase';
import { PlatformSuiteSection, type StagingModelOption } from '@/components/home/PlatformSuiteSection';
import { MethodologySection } from '@/components/home/MethodologySection';
import { getPrePaintThemeScript } from '@/design-system/themeScript';

const HOME_URL = 'https://promptbill.online';
const HOME_DESCRIPTION = clampMetaDescription(
  'Compare LLM API token prices (USD per 1M tokens) across providers, estimate 30-day spend with caching, and track benchmarks.',
);

export const metadata: Metadata = pageMetadata({
  title: 'LLM API Pricing & Token Cost Calculator',
  description:
    'Compare live LLM API prices per 1M tokens across hundreds of models and providers, estimate 30-day spend, test models free, and track benchmarks.',
  path: '/',
  ogImage: 'https://promptbill.online/api/og/race?view=home',
});

function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

function fmtShortDate(iso: string): string {
  const d = (iso ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '—';
}

function newestModelDate(m: CatalogModel): string {
  const candidates = [
    m.releaseDate,
    m.updatedAt,
    m.pricingProvenance?.lastVerified,
    m.benchmarkProvenance?.lastVerified,
    m.speedProvenance?.lastVerified,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return candidates.sort().at(-1) ?? '';
}

function categoryLabel(cat: string): string {
  if (cat === 'price') return 'Rate';
  if (cat === 'launch') return 'Release';
  if (cat === 'benchmark') return 'Benchmark';
  if (cat === 'lifecycle') return 'Lifecycle';
  return 'Update';
}

function evidenceLabel(status: string): 'Verified' | 'Estimated' | 'Unavailable' {
  const s = status.toLowerCase();
  if (s === 'verified') return 'Verified';
  if (s === 'estimated') return 'Estimated';
  return 'Unavailable';
}

const PRE_PAINT_THEME_SCRIPT = getPrePaintThemeScript('[data-pb-surface="unified-home"]');

export default async function HomePage() {
  const includedModels = getIncludedCatalogModels();
  const activeModels = getActivelyTrackedCatalogModels();
  const freshness = getRegistryFreshnessSummary();
  const providers = getAllProviderSlugs();
  const syncDateIso = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : '2026-12-05';

  const verifiedEndpoints = activeModels.reduce(
    (sum, m) =>
      sum +
      (Array.isArray(m.hostingEndpoints)
        ? m.hostingEndpoints.filter((e) => e.evidenceStatus === 'Verified').length
        : 0),
    0,
  );

  const modalityCounts = includedModels.reduce(
    (acc, m) => {
      const mod = m.modality || 'text';
      acc[mod] = (acc[mod] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  // Active text models sorted by quality score for the canonical estimator
  const textActiveModels = activeModels
    .filter(
      (m) =>
        m.modality === 'text' &&
        m.pricingUnit === 'per_1m_tokens' &&
        typeof m.inputPer1M === 'number' &&
        typeof m.outputPer1M === 'number',
    )
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));

  const estimatorProjections = textActiveModels
    .slice(0, 40)
    .map(buildCompareModelProjection);

  // Slim points for the interactive Pareto frontier & intelligence showcase
  const intelligenceModels: HomeModelPoint[] = textActiveModels.slice(0, 90).map((m) => {
    const eff = getEffectiveModelRates(m, 'cheapest');
    const ev = getModelEvidenceProfile(m);
    const blended = computeTokenBlended3to1(m.pricingUnit, m.inputPer1M, m.outputPer1M);
    const val = workloadValue(m.score, m.inputPer1M, m.outputPer1M);
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      provider: m.provider,
      providerSlug: m.providerSlug,
      score: typeof m.score === 'number' ? m.score : null,
      co: typeof m.co === 'number' ? m.co : null,
      re: typeof m.re === 'number' ? m.re : null,
      inputPer1M: typeof m.inputPer1M === 'number' ? m.inputPer1M : null,
      outputPer1M: typeof m.outputPer1M === 'number' ? m.outputPer1M : null,
      blended3to1: blended,
      valueScore: val,
      tokPerSec: typeof eff.tokPerSec === 'number' ? eff.tokPerSec : null,
      latencyMs: typeof eff.latencyMs === 'number' ? eff.latencyMs : null,
      cheapestHost: eff.host ?? null,
      contextWindow: m.contextWindow ?? null,
      isOpenWeight: m.licenseInfo?.isOpenWeightFilterEligible ?? m.license === 'Open',
      evidenceStatus: evidenceLabel(ev.fields.pricing.verificationStatus),
    };
  });

  // Latest active releases (6 newest dated)
  const latestReleases = [...activeModels]
    .filter((m) => !m.archived)
    .sort((a, b) => {
      const dateDiff = newestModelDate(b).localeCompare(newestModelDate(a));
      if (dateDiff !== 0) return dateDiff;
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 6)
    .map((m) => {
      const eff = getEffectiveModelRates(m, 'cheapest');
      const ev = getModelEvidenceProfile(m);
      return {
        model: m,
        date: fmtShortDate(newestModelDate(m)),
        inputPer1M: eff.inputPer1M,
        outputPer1M: eff.outputPer1M,
        evidenceStatus: evidenceLabel(ev.fields.pricing.verificationStatus),
      };
    });

  // Verified catalog timeline activity (5 newest events to balance releases grid)
  const timelineEvents = buildCatalogTimeline(includedModels).slice(0, 5);

  // Staging model options for Playground & Compare launcher
  const stagingModels: StagingModelOption[] = textActiveModels.slice(0, 6).map((m) => ({
    id: m.id,
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    providerSlug: m.providerSlug,
    inputPer1M: m.inputPer1M,
    outputPer1M: m.outputPer1M,
    score: m.score,
  }));

  const structuredGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${HOME_URL}/#webpage`,
        url: HOME_URL,
        name: 'PromptBill — LLM API Pricing, Benchmarks & Cost Intelligence',
        description: HOME_DESCRIPTION,
        dateModified: syncDateIso,
        inLanguage: 'en-US',
        isPartOf: { '@id': `${HOME_URL}/#website` },
        about: {
          '@type': 'Thing',
          name: 'Large Language Model API Pricing and Benchmarks',
        },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-page-summary="true"]'],
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'What does PromptBill offer developers and AI teams?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill provides a multi-endpoint LLM API token pricing table, a Try Model playground, a benchmark leaderboard, head-to-head model comparisons, prompt token counter, model selector, hybrid routing simulator, and modality-specific cost calculators.',
            },
          },
          {
            '@type': 'Question',
            name: 'How are LLM API costs calculated on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill calculates monthly spend from input tokens, cached input read share, output tokens, and endpoint-specific batch discounts per 1 million tokens. When a rate is unavailable, it displays N/A or Unavailable rather than zero.',
            },
          },
          {
            '@type': 'Question',
            name: 'How does PromptBill separate verified pricing from estimates?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Every pricing and benchmark record carries an explicit provenance status: Verified when backed by a primary source citation and verification timestamp, Estimated when unverified, and Unavailable when data is missing.',
            },
          },
        ],
      },
    ],
  };

  return (
    <UnifiedHomeShell syncDateIso={syncDateIso}>
      {/* Apply stored/system theme before paint for the unified homepage wrapper */}
      <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_THEME_SCRIPT }} />
      <JsonLd data={structuredGraph} />

      {/* 1. Hero — Editorial Positioning + Live Telemetry + Canonical Cost Simulator */}
      <section className="py-10 sm:py-14 lg:py-16">
        <div className="pb-container">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column — Editorial Positioning */}
            <div data-pb-reveal="" className="space-y-7 lg:col-span-7 lg:pt-4">
              <div className="space-y-5">
                <p className="pb-eyebrow leading-relaxed">
                  AI Pricing &amp; Model Intelligence ·{' '}
                  <span className="whitespace-nowrap">Verified {syncDateIso}</span>
                </p>
                <h1 className="pb-display" data-hero-heading="true">
                  Precision pricing intelligence for production AI.
                </h1>
                <p
                  data-page-summary="true"
                  className="max-w-xl text-[1.0625rem] leading-[1.6] sm:text-[1.125rem]"
                  style={{ color: 'var(--pb-ink-secondary)' }}
                >
                  Compare verified token rates across official APIs, inference clouds, and routers.
                  Estimate real 30-day spend with prompt caching and batch math — zero guesswork,
                  zero fabricated numbers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link prefetch={false} href="/pricing" className="pb-btn-primary">
                  <Table2 size={16} aria-hidden="true" />
                  Explore pricing
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link prefetch={false} href="/compare" className="pb-btn-secondary">
                  <Scale size={16} aria-hidden="true" />
                  Compare models
                </Link>
                <Link prefetch={false} href="/models" className="pb-btn-ghost">
                  Browse catalog ({includedModels.length})
                </Link>
              </div>

              {/* Real Catalog Telemetry Strip */}
              <dl
                className="grid grid-cols-2 gap-x-6 gap-y-5 pt-7 sm:grid-cols-4"
                style={{ borderTop: '1px solid var(--pb-border)' }}
              >
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Included models
                  </dt>
                  <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none tracking-[-0.03em]" style={{ color: 'var(--pb-ink)' }}>
                    {includedModels.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Providers
                  </dt>
                  <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none tracking-[-0.03em]" style={{ color: 'var(--pb-ink)' }}>
                    {providers.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Verified endpoints
                  </dt>
                  <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none tracking-[-0.03em]" style={{ color: 'var(--pb-ink)' }}>
                    {verifiedEndpoints}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Verified rates
                  </dt>
                  <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none tracking-[-0.03em]" style={{ color: 'var(--pb-ink)' }}>
                    {freshness.verifiedPricingCount}
                  </dd>
                </div>
              </dl>

              {/* Modality Coverage Pills (Real counts from catalog) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--pb-verified)' }}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Coverage by modality:
                </span>
                {[
                  { key: 'text', label: 'Text', href: '/pricing' },
                  { key: 'image', label: 'Image', href: '/pricing/image-models' },
                  { key: 'video', label: 'Video', href: '/pricing/video-models' },
                  { key: 'audio', label: 'Audio', href: '/tools/audio-voice-calculator' },
                  { key: 'embedding', label: 'Embeddings', href: '/tools/embeddings-calculator' },
                ]
                  .filter((item) => (modalityCounts[item.key] ?? 0) > 0)
                  .map((item) => (
                    <Link
                      key={item.key}
                      prefetch={false}
                      href={item.href}
                      className="pb-mono transition-colors hover:text-[var(--pb-ink)] hover:underline"
                    >
                      {item.label}: {modalityCounts[item.key]}
                    </Link>
                  ))}
              </div>
            </div>

            {/* Right Column — Canonical Interactive Cost Estimator */}
            <div data-pb-reveal="" className="lg:col-span-5">
              <InteractiveCostEstimator models={estimatorProjections} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Quality vs Cost Pareto Frontier + Synchronized Leaderboard Table */}
      <IntelligenceShowcase models={intelligenceModels} />

      {/* 3. Latest Active Releases & Verified Catalog Activity Feed */}
      <section
        id="releases"
        aria-labelledby="releases-heading"
        className="py-16 sm:py-20"
        style={{ borderTop: '1px solid var(--pb-border)' }}
      >
        <div className="pb-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Latest Model Releases */}
            <div className="space-y-6 lg:col-span-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="pb-eyebrow">Freshness Ledger</p>
                  <h2 id="releases-heading" className="pb-h2">
                    Latest Active Releases
                  </h2>
                </div>
                <Link prefetch={false} href="/models" className="pb-link inline-flex items-center gap-1 text-[13px]">
                  All models <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {latestReleases.map(({ model: m, date, inputPer1M, outputPer1M, evidenceStatus }) => (
                  <Link
                    key={m.id}
                    prefetch={false}
                    href={`/models/${m.slug}`}
                    className="pb-card pb-card-interactive pb-card-lift flex h-full flex-col justify-between p-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <ProviderLogo
                          provider={m.provider}
                          providerSlug={m.providerSlug}
                          modelId={m.id}
                          modelName={m.name}
                          modelSlug={m.slug}
                          size="sm"
                        />
                        <span className="pb-mono text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                          {date}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--pb-ink)' }}>
                          {m.name}
                        </h3>
                        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                          {m.provider}
                        </p>
                      </div>
                    </div>
                    <div
                      className="mt-4 flex items-center justify-between gap-2 pt-3"
                      style={{ borderTop: '1px solid var(--pb-border-hairline)' }}
                    >
                      <span className="pb-mono text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
                        {m.pricingUnit === 'per_1m_tokens'
                          ? `${fmtRate(inputPer1M)} / ${fmtRate(outputPer1M)}`
                          : 'View pricing →'}
                      </span>
                      <span
                        className={
                          evidenceStatus === 'Verified' ? 'pb-badge-verified' : 'pb-badge-estimated'
                        }
                      >
                        {evidenceStatus}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Verified Catalog Revisions & Observations */}
            <div className="space-y-6 lg:col-span-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="pb-eyebrow">Audit Log</p>
                  <h2 className="pb-h2">Recent Activity</h2>
                </div>
                <Link prefetch={false} href="/updates" className="pb-link inline-flex items-center gap-1 text-[13px]">
                  Full timeline <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className="pb-card overflow-hidden">
                <ul className="divide-y divide-[var(--pb-border-hairline)]">
                  {timelineEvents.map((ev) => (
                    <li key={ev.id} className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="pb-badge-neutral">{categoryLabel(ev.category)}</span>
                        <span className="pb-mono inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                          <Clock size={11} aria-hidden="true" />
                          {ev.date}
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] font-semibold leading-snug" style={{ color: 'var(--pb-ink)' }}>
                        {ev.modelHref ? (
                          <Link prefetch={false} href={ev.modelHref} className="hover:underline">
                            {ev.title}
                          </Link>
                        ) : (
                          ev.title
                        )}
                      </p>
                      <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--pb-ink-muted)' }}>
                        {ev.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Platform Suite (Tabbed Tools + Staging Launcher + Local-First Workspace Bridge) */}
      <PlatformSuiteSection stagingModels={stagingModels} />

      {/* 5. Data Credibility, Provenance Breakdown & Methodology FAQ */}
      <MethodologySection
        totalModels={freshness.totalModels}
        verifiedPricingCount={freshness.verifiedPricingCount}
        primaryVerifiedPricingCount={freshness.primaryVerifiedPricingCount}
        secondaryVerifiedPricingCount={freshness.secondaryVerifiedPricingCount}
        estimatedPricingCount={freshness.estimatedPricingCount}
        unavailablePricingCount={freshness.unavailablePricingCount}
        verifiedEndpoints={verifiedEndpoints}
        syncDateIso={syncDateIso}
      />
    </UnifiedHomeShell>
  );
}
