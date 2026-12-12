import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ALL_MODELS, getAllProviderSlugs, type CatalogModel } from '../lib/catalog';
import { getRegistryFreshnessSummary } from '../lib/freshness';
import { formatCurrency } from '../lib/pricingEngine';
import { getEffectiveModelRates } from '../lib/endpointPricing';
import { clampMetaDescription } from '../lib/seo';
import type { CatalogIndexEntry } from '../lib/catalogClient';
import { SiteShell } from '../components/SiteShell';
import { ProviderLogo } from '../components/ProviderLogo';
import { JsonLd } from '../components/JsonLd';
import { HeroSearchBar, type HeroSearchItem } from '../components/HeroSearchBar';
import { HomeCalculatorWorkbench, type HomeSpeedHint } from '../components/HomeCalculatorWorkbench';
import { HomeBelowFold } from '../components/HomeBelowFold';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  GitBranch,
  Layers,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trophy,
  Zap,
} from 'lucide-react';

const HOME_URL = 'https://promptbill.online';
const HOME_TITLE = 'PromptBill — LLM API Pricing & Token Calculator';
const HOME_DESCRIPTION = clampMetaDescription(
  'Compare verified LLM API token prices (USD per 1M tokens) across providers, estimate 30-day spend with caching, and track benchmarks.'
);
const HOME_OG_DESCRIPTION =
  'Compare verified LLM API token prices (USD per 1M), estimate 30-day spend with caching, and track benchmarks.';
const HOME_OG_IMAGE = 'https://promptbill.online/api/og/race?view=home';

export const metadata: Metadata = {
  title: {
    absolute: HOME_TITLE,
  },
  description: HOME_DESCRIPTION,
  alternates: {
    canonical: HOME_URL,
  },
  openGraph: {
    title: HOME_TITLE,
    description: HOME_OG_DESCRIPTION,
    url: HOME_URL,
    siteName: 'PromptBill',
    type: 'website',
    images: [
      {
        url: HOME_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: 'PromptBill — LLM API Pricing & Token Calculator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: HOME_TITLE,
    description: HOME_OG_DESCRIPTION,
    images: [HOME_OG_IMAGE],
  },
};

function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

/**
 * Mirrors scripts/build-split-data.mjs inclusion: excluded lifecycle
 * statuses never reach public/data/models-index.json, so server-rendered
 * initial rows use the same filter and swap seamlessly on hydration.
 */
const EXCLUDED_LIFECYCLE = new Set(['archived', 'deprecated', 'retired', 'superseded']);

function isIncludedInIndex(m: CatalogModel): boolean {
  if (m.archived) return false;
  const status = (m.lifecycleStatus ?? '').trim().toLowerCase();
  return !EXCLUDED_LIFECYCLE.has(status);
}

function toIndexEntry(m: CatalogModel): CatalogIndexEntry {
  const licenseLabel = m.licenseLabel ?? m.license ?? null;
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    providerSlug: m.providerSlug,
    modality: m.modality,
    modalities: m.modalities,
    pricingUnit: m.pricingUnit,
    category: m.tier ? m.tier.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general' : 'general',
    tier: m.tier,
    license: licenseLabel,
    evidence: m.evidence,
    lifecycleStatus: m.lifecycleStatus,
    rank: m.rank,
    elo: m.elo,
    score: m.score,
    inputPer1M: m.inputPer1M,
    outputPer1M: m.outputPer1M,
    cachedInputPer1M: m.cachedInputPer1M,
    cacheWritePer1M: m.cacheWritePer1M,
    batchDiscount: m.batchDiscount,
    tokPerSec: m.tokPerSec,
    contextWindow: m.contextWindow,
    longContextMultiplierInput: m.longContextMultiplierInput,
    longContextMultiplierOutput: m.longContextMultiplierOutput,
    longContextThresholdTokens: m.longContextThresholdTokens,
    ag: m.ag,
    co: m.co,
    re: m.re,
    mm: m.mm,
    kn: m.kn,
    ml: m.ml,
    if: m.if,
    ma: m.ma,
    bestFor: m.bestFor,
    notes: m.notes,
    family: m.family,
    isNonGenerative: m.isNonGenerative,
    inputPrice: null,
    outputPrice: null,
    speed: null,
    context: null,
    openWeight: m.license === 'Open',
    featured: m.featured,
  };
}

/** Short timeline label (YYYY-MM-DD) for a release date string. */
function fmtShortDate(iso: string): string {
  const d = (iso ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '—';
}

/** Newest verification/release timestamp available for a model. */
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

const CORE_TOOLS = [
  {
    href: '/pricing',
    title: 'API Token Pricing Table',
    badge: 'Multi-Endpoint',
    description:
      'Compare input, cached read, cache write, and output rates across official APIs, routers, and cloud hosts.',
    icon: Table2,
  },
  {
    href: '/leaderboard',
    title: 'Benchmark Leaderboard',
    badge: 'Quality & Speed',
    description:
      'Rank LLMs by overall score, coding (CO), reasoning (RE), latency (<175ms), throughput (tok/s), and value.',
    icon: Trophy,
  },
  {
    href: '/compare',
    title: 'Head-to-Head Compare',
    badge: 'A vs B Matrix',
    description:
      'Evaluate two models side by side across token rates, context limits, domain scores, and hosting endpoints.',
    icon: Scale,
  },
  {
    href: '/tools/token-counter',
    title: 'Live Prompt Tokenizer',
    badge: 'Instant Count',
    description:
      'Paste real prompts or system instructions to estimate token counts and per-request spend across model families.',
    icon: FileText,
  },
  {
    href: '/tools/llm-selector',
    title: 'Interactive LLM Selector',
    badge: 'Workload Match',
    description:
      'Filter models by task domain, monthly budget cap, context window, latency tier, and open-weight license.',
    icon: SlidersHorizontal,
  },
  {
    href: '/tools/routing-simulator',
    title: 'Hybrid Routing Simulator',
    badge: 'Spend Optimization',
    description:
      'Model traffic splits between fast economy models and frontier reasoning models to cut monthly API bills.',
    icon: GitBranch,
  },
];

const CURATED_HUBS = [
  {
    href: '/best-llms-for-coding',
    title: 'Best LLMs for Coding',
    subtitle: 'Ranked by CO benchmark & repository agent efficiency',
  },
  {
    href: '/best-open-weight-llms',
    title: 'Open-Weight Directory',
    subtitle: 'MIT & Apache 2.0 weights across inference clouds',
  },
  {
    href: '/cheapest-llms-for-classification',
    title: 'Lowest-Cost Classification',
    subtitle: 'Sub-$0.20/M input models for high-volume pipelines',
  },
  {
    href: '/fastest-llms-tokens-per-second',
    title: 'Highest Throughput (tok/s)',
    subtitle: 'Low-latency & high-tok/s endpoints for real-time UX',
  },
];

export default function HomePage() {
  const activeModels = ALL_MODELS.filter((m) => !m.archived);
  const includedModels = activeModels.filter(isIncludedInIndex);
  const initialEntries = includedModels.map(toIndexEntry);
  const freshness = getRegistryFreshnessSummary();
  const providers = getAllProviderSlugs();
  const syncDateIso = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : '2026-12-05';

  const verifiedEndpoints = includedModels.reduce(
    (sum, m) =>
      sum +
      (Array.isArray(m.hostingEndpoints)
        ? m.hostingEndpoints.filter((e) => e.evidenceStatus === 'Verified').length
        : 0),
    0,
  );

  const heroSearchItems: HeroSearchItem[] = includedModels.map((m) => {
    const eff = getEffectiveModelRates(m, 'cheapest');
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      provider: m.provider,
      providerSlug: m.providerSlug,
      hosts: Array.isArray(m.hostingEndpoints) ? m.hostingEndpoints.map((e) => e.host) : [],
      inputPer1M: fmtRate(eff.inputPer1M),
      outputPer1M: fmtRate(eff.outputPer1M),
    };
  });

  const initialSpeed: Record<string, HomeSpeedHint> = {};
  for (const m of includedModels) {
    const eff = getEffectiveModelRates(m, 'cheapest');
    initialSpeed[m.slug] = { tokPerSec: eff.tokPerSec, latencyMs: eff.latencyMs };
  }

  const latestReleases = [...includedModels]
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
      return { model: m, inputPer1M: eff.inputPer1M, outputPer1M: eff.outputPer1M };
    });

  const topBenchmarkLeaders = [...includedModels]
    .filter((m) => typeof m.score === 'number')
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 3);

  const topValueLeaders = [...includedModels]
    .filter(
      (m) =>
        typeof m.score === 'number' &&
        typeof m.outputPer1M === 'number' &&
        m.outputPer1M > 0
    )
    .sort((a, b) => (b.score ?? 0) / (b.outputPer1M ?? 1) - (a.score ?? 0) / (a.outputPer1M ?? 1))
    .slice(0, 3);

  const topSpeedLeaders = [...includedModels]
    .map((m) => ({
      model: m,
      effective: getEffectiveModelRates(m, 'cheapest'),
    }))
    .filter((item) => typeof item.effective.tokPerSec === 'number')
    .sort((a, b) => (b.effective.tokPerSec ?? 0) - (a.effective.tokPerSec ?? 0))
    .slice(0, 3);

  const structuredGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${HOME_URL}/#webapp`,
        name: 'PromptBill',
        url: HOME_URL,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        dateModified: syncDateIso,
        description: HOME_DESCRIPTION,
        publisher: { '@id': `${HOME_URL}/#organization` },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-summary="true"]'],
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
              text: 'PromptBill provides a multi-endpoint LLM API token pricing table, 30-day API cost estimator with prompt caching and batch discounts, benchmark leaderboard, head-to-head model comparisons, prompt token counter, model selector, and hybrid routing simulator.',
            },
          },
          {
            '@type': 'Question',
            name: 'How are LLM API costs calculated on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill calculates monthly spend from daily request volume, input tokens, cached input read share, output tokens, and endpoint-specific batch discounts per 1 million tokens. When a rate is unavailable, it displays N/A rather than zero.',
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
    <SiteShell hidePageHeader>
      <div className="space-y-8 sm:space-y-10">
        <JsonLd data={structuredGraph} />

        {/* Hero — max-w-6xl, integrated accent surface, calculator above the fold */}
        <section className="mx-auto w-full max-w-6xl">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-[linear-gradient(180deg,#f6faf7_0%,#ffffff_68%)] px-5 py-8 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] sm:px-10 sm:py-10">
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-emerald-600/50 to-transparent" />
            <p className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-800/20 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-950">
              <Sparkles className="h-3.5 w-3.5" /> Verified USD-per-1M pricing
            </p>
            <h1 className="mx-auto mt-4 max-w-3xl text-3xl font-extrabold leading-[1.12] tracking-tight text-slate-950 sm:text-[2.75rem]">
              LLM API pricing &amp; token cost calculator
            </h1>
            <p data-geo-summary="true" className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
              Compare verified rates across official APIs, clouds &amp; routers — then price your real workload with caching, batch &amp; latency math.
            </p>
            <div className="mt-5">
              <HeroSearchBar totalModels={includedModels.length} searchItems={heroSearchItems} />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <a href="#calculator" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-800 px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-900">
                Calculate your cost <ArrowDown className="h-4 w-4" />
              </a>
              <Link href="/models" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-900 transition-colors hover:border-emerald-700 hover:text-emerald-950">
                Browse models <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <dl className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-slate-200/80 pt-4 font-mono text-xs text-slate-600">
              <span>
                <dt className="sr-only">Active models</dt>
                <dd>
                  <strong className="font-bold text-slate-950">{includedModels.length}</strong> active models
                </dd>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <dt className="sr-only">Verified endpoints</dt>
                <dd>
                  <strong className="font-bold text-emerald-900">{verifiedEndpoints}</strong> verified endpoints
                </dd>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <dt className="sr-only">Last catalog sync</dt>
                <dd>
                  Last sync <strong className="font-bold text-slate-950">{syncDateIso}</strong>
                </dd>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                <dt className="sr-only">Providers</dt>
                <dd>
                  <strong className="font-bold text-slate-950">{providers.length}</strong> providers
                </dd>
              </span>
            </dl>
          </div>

          {latestReleases.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200/90 bg-white px-4 py-3 sm:px-5">
              <div className="mb-1 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-950">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-800" /> Latest releases
                </span>
                <Link href="/models" className="shrink-0 text-xs font-bold text-emerald-900 hover:underline">
                  View all models →
                </Link>
              </div>
              {/* Connected-node timeline: colored track + nodes, date above, one-line callout below (~100px). */}
              <ol className="relative grid grid-cols-3 gap-0 sm:grid-cols-6" aria-label="Latest releases timeline">
                <span aria-hidden="true" className="absolute left-[8%] right-[8%] top-[26px] h-[3px] rounded-full bg-gradient-to-r from-emerald-700 via-emerald-500 to-sky-500" />
                {latestReleases.map(({ model: m, inputPer1M, outputPer1M }, i) => (
                  <li key={m.id} className={`relative min-w-0 px-1 text-center ${i >= 3 ? 'hidden sm:block' : ''}`}>
                    <Link href={`/models/${m.slug}`} className="group block py-1">
                      <span className="block truncate font-mono text-[10px] font-semibold tabular-nums text-slate-500">
                        {fmtShortDate(newestModelDate(m))}
                      </span>
                      <span className="relative z-10 mx-auto mt-1 flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-white ring-2 ring-emerald-600 transition-shadow group-hover:ring-emerald-800">
                        <ProviderLogo provider={m.provider} providerSlug={m.providerSlug} modelId={m.id} modelName={m.name} modelSlug={m.slug} size="xs" />
                      </span>
                      <span className="mt-1.5 block truncate px-0.5 text-[11px] font-bold text-slate-950 group-hover:text-emerald-900">
                        {m.name}
                      </span>
                      <span className="block truncate font-mono text-[10px] tabular-nums text-slate-600">
                        {fmtRate(inputPer1M)} / {fmtRate(outputPer1M)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        {/* Above-the-fold calculator — curated Top-10 shortlist */}
        <div id="calculator" className="scroll-mt-24">
          <HomeCalculatorWorkbench initialEntries={initialEntries} initialSpeed={initialSpeed} />
        </div>

        {/* Task matcher (lazy; slim index via catalogClient). No Pareto chart on homepage. */}
        <HomeBelowFold />

        {/* Live Leaderboard Pulse */}
        <section aria-labelledby="leaderboard-pulse-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                Catalog Intelligence
              </p>
              <h2
                id="leaderboard-pulse-heading"
                className="mt-1 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950"
              >
                Current Leaders by Quality, Value &amp; Speed
              </h2>
            </div>
            <Link
              href="/leaderboard"
              className="text-xs sm:text-sm font-semibold text-emerald-900 hover:text-emerald-950 underline underline-offset-4"
            >
              Open Full Leaderboard →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 md:divide-x md:divide-slate-200 border-y border-slate-200 py-4">
            <div className="md:pr-8 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-800" />
                  Top Benchmark Score
                </span>
                <span className="text-[11px] font-mono text-slate-600">Overall</span>
              </div>
              <ul className="divide-y divide-slate-200">
                {topBenchmarkLeaders.map((m, i) => (
                  <li key={m.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProviderLogo
                        provider={m.provider}
                        providerSlug={m.providerSlug}
                        modelId={m.id}
                        modelName={m.name}
                        modelSlug={m.slug}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/models/${m.slug}`}
                          className="text-sm font-bold text-slate-950 hover:text-emerald-900 truncate block"
                        >
                          {i + 1}. {m.name}
                        </Link>
                        <span className="text-[11px] text-slate-700">
                          {m.provider} · {fmtRate(m.inputPer1M)}/{fmtRate(m.outputPer1M)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-950 shrink-0">
                      {m.score?.toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:px-8 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Layers className="h-3.5 w-3.5 text-emerald-800" />
                  Best Score / Output $
                </span>
                <span className="text-[11px] font-mono text-slate-600">Efficiency</span>
              </div>
              <ul className="divide-y divide-slate-200">
                {topValueLeaders.map((m, i) => (
                  <li key={m.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProviderLogo
                        provider={m.provider}
                        providerSlug={m.providerSlug}
                        modelId={m.id}
                        modelName={m.name}
                        modelSlug={m.slug}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/models/${m.slug}`}
                          className="text-sm font-bold text-slate-950 hover:text-emerald-900 truncate block"
                        >
                          {i + 1}. {m.name}
                        </Link>
                        <span className="text-[11px] text-slate-700">
                          Score {m.score?.toFixed(1)} · Out {fmtRate(m.outputPer1M)}/1M
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-900 bg-emerald-500/12 rounded-md px-2 py-0.5 shrink-0">
                      {Math.round((m.score ?? 0) / (m.outputPer1M ?? 1))} pts/$
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:pl-8 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Zap className="h-3.5 w-3.5 text-emerald-800" />
                  Fastest Throughput
                </span>
                <span className="text-[11px] font-mono text-slate-600">tok/s</span>
              </div>
              <ul className="divide-y divide-slate-200">
                {topSpeedLeaders.map(({ model: m, effective }, i) => (
                  <li key={m.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProviderLogo
                        provider={m.provider}
                        providerSlug={m.providerSlug}
                        modelId={m.id}
                        modelName={m.name}
                        modelSlug={m.slug}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/models/${m.slug}`}
                          className="text-sm font-bold text-slate-950 hover:text-emerald-900 truncate block"
                        >
                          {i + 1}. {m.name}
                        </Link>
                        <span className="text-[11px] text-slate-700">
                          via {effective.host}
                          {typeof effective.latencyMs === 'number' ? ` · <${effective.latencyMs}ms` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-950 shrink-0">
                      ~{effective.tokPerSec} tok/s
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Tools + use-case hubs — one tight merged section */}
        <section aria-labelledby="platform-tools-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                Developer Suite
              </p>
              <h2
                id="platform-tools-heading"
                className="mt-1 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950"
              >
                Tools &amp; Shortlists by Use Case
              </h2>
            </div>
            <Link
              href="/models"
              className="text-xs sm:text-sm font-semibold text-emerald-900 underline underline-offset-4"
            >
              View all models →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
            {CORE_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="group flex items-start gap-3 border-t border-slate-200 pt-3.5"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950/5 text-slate-900 transition-colors group-hover:bg-slate-950 group-hover:text-white">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-950 group-hover:text-emerald-900">
                        {tool.title}
                      </h3>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-600 transition-colors group-hover:text-emerald-800" />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">{tool.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-slate-200 py-4 lg:grid-cols-4" aria-label="Workload shortlists">
            {CURATED_HUBS.map((hub) => (
              <Link key={hub.href} href={hub.href} className="group space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950 group-hover:text-emerald-900">{hub.title}</h3>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-emerald-800" />
                </div>
                <p className="text-xs leading-relaxed text-slate-700">{hub.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Data Provenance & FAQ */}
        <section aria-labelledby="home-faq-heading" className="space-y-4 pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 id="home-faq-heading" className="text-lg sm:text-xl font-extrabold text-slate-950">
                Pricing Methodology &amp; FAQ
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 mt-0.5">
                How PromptBill normalizes token math, multi-host quotes, and provenance labels.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4" />
              Zero fabricated numbers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs sm:text-sm text-slate-700">
            <div className="space-y-2">
              <h3 className="font-bold text-slate-950">What does PromptBill offer?</h3>
              <p className="leading-relaxed text-slate-700">
                PromptBill combines a multi-endpoint API token pricing table, 30-day spend calculator, benchmark leaderboard, model comparison matrix, prompt tokenizer, and hybrid routing simulator.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-slate-950">How are monthly costs estimated?</h3>
              <p className="leading-relaxed text-slate-700">
                Estimates multiply daily requests over 30 days using each endpoint&apos;s per-1M-token input, cached read, and output rates plus batch discounts and long-context multipliers where applicable.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="font-bold text-slate-950">How are official provider rates verified?</h3>
              <p className="leading-relaxed text-slate-700">
                Verified entries cross-check primary provider rate cards and official documentation; unverified quotes remain clearly labeled Estimated, and missing fields display N/A rather than zero.
              </p>
            </div>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
