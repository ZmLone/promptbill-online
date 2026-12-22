import { QuickEstimate } from '../components/QuickEstimate';
import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getActivelyTrackedCatalogModels,
  getAllProviderSlugs,
  getIncludedCatalogModels,
  type CatalogModel,
} from '../lib/catalog';
import { getRegistryFreshnessSummary } from '../lib/freshness';
import { formatCurrency } from '../lib/pricingEngine';
import { workloadValue } from '../lib/ranking';
import { getEffectiveModelRates } from '../lib/endpointPricing';
import { clampMetaDescription } from '../lib/seo';
import type { CatalogIndexEntry } from '../lib/catalogClient';
import { SiteShell } from '../components/SiteShell';
import { getVoteCounts } from '../lib/votesServer';
import { ProviderLogo } from '../components/ProviderLogo';
import { JsonLd } from '../components/JsonLd';
import { LazyHomeCommunityPlayground as HomeCommunityPlayground } from '../components/LazyHomeCommunityPlayground';
import { HomePlaygroundDeferred } from '../components/HomePlaygroundDeferred';
import {
  ArrowRight,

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
const HOME_DESCRIPTION = clampMetaDescription(
  'Compare LLM API token prices (USD per 1M tokens) across providers, estimate 30-day spend with caching, and track benchmarks.'
);

export const metadata: Metadata = pageMetadata({ title: 'LLM API Pricing & Token Cost Calculator', description: 'Compare live LLM API prices per 1M tokens across hundreds of models and providers, estimate 30-day spend, test models free, and track benchmarks.', path: '/', ogImage: 'https://promptbill.online/api/og/race?view=home' });


function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

/**
 * Included models come from getIncludedCatalogModels() — the same rule
 * scripts/build-split-data.mjs applies to public/data/models-index.json
 * and /models applies to its directory, so every count on the site agrees.
 */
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
    successorSlug: m.successorSlug ?? null,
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
    aliases: m.aliases ?? [],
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
      'Rank LLMs by overall score, coding and reasoning benchmarks, latency (<175ms), throughput (tok/s), and value.',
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
    subtitle: 'Ranked by coding benchmark & repository agent efficiency',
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

export default async function HomePage() {
  // Full visible catalog (every lifecycle status), same set as models-index.json and /models.
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.TURNSTILE_SITE_KEY || "";
  const includedModels = getIncludedCatalogModels();
  const activeModels = getActivelyTrackedCatalogModels();
  const initialEntries = includedModels.map(toIndexEntry);
  // Server-rendered vote counts so community voting rows and playground
  // vote buttons paint with real numbers (no 0 -> N resize after mount).
  const initialVoteCounts = await getVoteCounts(activeModels.map((m) => m.slug)).catch(() => ({} as Record<string, number>));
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

  const rates = activeModels.flatMap(m =>
    m.modality === 'text' && m.pricingUnit === 'per_1m_tokens' &&
    typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
      ? [{ name: m.name, input: m.inputPer1M, output: m.outputPer1M, score: m.score ?? 0 }]
      : []
  ).sort((a, b) => b.score - a.score).slice(0, 30);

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
      return { model: m, inputPer1M: eff.inputPer1M, outputPer1M: eff.outputPer1M };
    });

  const topBenchmarkLeaders = [...activeModels]
    .filter((m) => typeof m.score === 'number')
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 3);

  const topValueLeaders = [...activeModels]
    .filter((m) => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens')
    .map((m) => ({
      model: m,
      value: workloadValue(m.score, m.inputPer1M, m.outputPer1M),
    }))
    .filter((item): item is { model: CatalogModel; value: number } => item.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  const topSpeedLeaders = [...activeModels]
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
              text: 'PromptBill provides a multi-endpoint LLM API token pricing table, a Community Voting section and Try Model playground (no API key required) with standard, cached, and batch cost math, a benchmark leaderboard, head-to-head model comparisons, prompt token counter, model selector, and hybrid routing simulator.',
            },
          },
          {
            '@type': 'Question',
            name: 'How are LLM API costs calculated on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill calculates monthly spend from daily request volume, input tokens, cached input read share, output tokens, and endpoint-specific batch discounts per 1 million tokens. The Try Model playground applies the same math in the browser with pre-written sample output. When a rate is unavailable, it displays N/A rather than zero.',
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
    <SiteShell currentPath="/" hidePageHeader>
      <div className="space-y-8 sm:space-y-10">
        <JsonLd data={structuredGraph} />

        {/* Hero — open canvas: centered value prop/CTAs + catalog snapshot */}
        <section className="overview">
          <div className="intro">
            <div className="relative">
              <Link prefetch={false} href="/models" className="catalog-link">
                <Layers size={15}/> {includedModels.length} models across {providers.length} providers <ArrowRight size={14}/>
              </Link>
              <h1 data-hero-heading="true">LLM API pricing<br/><span>&amp; cost calculator</span></h1>
              <p data-geo-summary="true">Compare token prices, estimate your API bill and find the right model for your workload.</p>
              <div className="actions">
                <Link prefetch={false} href="/pricing">Explore pricing <ArrowRight size={17}/></Link>
                <Link prefetch={false} href="/compare"><Scale size={17}/> Compare models</Link>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                <CheckCircle2 size={14}/> {verifiedEndpoints} verified endpoints
                {freshness.latestVerifiedDate && <span>· Updated {syncDateIso}</span>}
              </div>
            </div>
            <QuickEstimate rates={rates}/>
          </div>
          {latestReleases.length > 0 && (
            <div className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold tracking-tight">Latest releases</h2>
                <Link prefetch={false} href="/models" className="flex items-center gap-1 py-2 text-sm font-semibold text-emerald-800 hover:underline">
                  All models <ArrowRight size={15}/>
                </Link>
              </div>
              <p className="text-xs text-slate-600">Input / output · USD per 1M tokens</p>
              <ul className="releases">
                {latestReleases.map(({ model: m, inputPer1M, outputPer1M }) => (
                  <li key={m.id}>
                    <Link prefetch={false} href={`/models/${m.slug}`}>
                      <span className="flex items-center justify-between text-xs text-slate-500">
                        <ProviderLogo provider={m.provider} providerSlug={m.providerSlug} modelId={m.id} modelName={m.name} modelSlug={m.slug} size="sm"/>
                        {fmtShortDate(newestModelDate(m))}
                      </span>
                      <strong>{m.name}</strong>
                      <span className="text-xs tabular-nums text-slate-600">
                        {m.pricingUnit === 'per_1m_tokens' ? fmtRate(inputPer1M) + ' / ' + fmtRate(outputPer1M) : 'View pricing →'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Community Voting + deferred LLM Playground embed (mounts on scroll/idle). */}
        <HomeCommunityPlayground initialEntries={initialEntries} />
        <section id="llm-playground" aria-labelledby="home-playground-heading" className="scroll-mt-24 space-y-4">
          <HomePlaygroundDeferred initialEntries={initialEntries} initialVotes={initialVoteCounts} headingId="home-playground-heading" turnstileSiteKey={turnstileSiteKey} />
        </section>


        {/* Live Leaderboard Pulse */}
        <section className="space-y-4">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
              Catalog Intelligence
            </p>
            <h2
              id="leaderboard-pulse-heading"
              className="mt-1 text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
            >
              Current Leaders by Quality, Value &amp; Speed
            </h2>
            <Link prefetch={false}
              href="/leaderboard"
              className="mt-2 inline-flex min-h-[40px] items-center text-xs font-semibold text-emerald-900 underline underline-offset-4 hover:text-emerald-950 sm:text-sm"
            >
              Open Full Leaderboard →
            </Link>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 border-y border-slate-200 py-4 md:grid-cols-3 md:gap-0 md:divide-x md:divide-slate-200">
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
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="text-[13px] leading-snug font-bold text-slate-950 hover:text-emerald-900 line-clamp-2 break-words"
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
                  Best Workload Value
                </span>
                <span className="text-[11px] font-mono text-slate-600">Score/$</span>
              </div>
              <ul className="divide-y divide-slate-200">
                {topValueLeaders.map(({ model: m, value }, i) => (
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
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="text-[13px] leading-snug font-bold text-slate-950 hover:text-emerald-900 line-clamp-2 break-words"
                        >
                          {i + 1}. {m.name}
                        </Link>
                        <span className="text-[11px] text-slate-700">
                          Score {m.score?.toFixed(1)} · {fmtRate(m.inputPer1M)}/{fmtRate(m.outputPer1M)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-900 bg-emerald-500/12 rounded-md px-2 py-0.5 shrink-0">
                      {value.toFixed(1)} pts/$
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
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="text-[13px] leading-snug font-bold text-slate-950 hover:text-emerald-900 line-clamp-2 break-words"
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
                      ~{effective.tokPerSec?.toLocaleString('en-US')} tok/s
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Tools + use-case hubs — one tight merged section */}
        <section className="space-y-4">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
              Developer Suite
            </p>
            <h2
              id="platform-tools-heading"
              className="mt-1 text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
            >
              Tools &amp; Shortlists by Use Case
            </h2>
            <Link prefetch={false}
              href="/models"
              className="mt-2 inline-flex min-h-[40px] items-center text-xs font-semibold text-emerald-900 underline underline-offset-4 sm:text-sm"
            >
              View all models →
            </Link>
          </div>

          <div className="grid grid-cols-1 items-start gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link prefetch={false}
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
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 transition-colors group-hover:text-emerald-800" />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">{tool.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-slate-200 py-4 lg:grid-cols-4">
            {CURATED_HUBS.map((hub) => (
              <Link prefetch={false} key={hub.href} href={hub.href} className="group space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950 group-hover:text-emerald-900">{hub.title}</h3>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-emerald-800" />
                </div>
                <p className="text-xs leading-relaxed text-slate-700">{hub.subtitle}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Data Provenance & FAQ */}
        <section className="space-y-4 border-t border-slate-200 pb-2 pt-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 id="home-faq-heading" className="text-balance text-lg font-extrabold text-slate-950 sm:text-xl">
              Pricing Methodology &amp; FAQ
            </h2>
            <p className="mt-0.5 text-balance text-xs text-slate-700 sm:text-sm">
              How PromptBill normalizes token math, multi-host quotes, and provenance labels.
            </p>
            <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Zero fabricated numbers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs sm:text-sm text-slate-700">
            <div className="space-y-2">
              <h3 className="font-bold text-slate-950">What does PromptBill offer?</h3>
              <p className="leading-relaxed text-slate-700">
                PromptBill combines a multi-endpoint API token pricing table, Community Voting and a Try Model playground (no API key required), benchmark leaderboard, model comparison matrix, prompt tokenizer, and hybrid routing simulator.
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
