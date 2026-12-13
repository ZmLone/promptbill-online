import type { Metadata } from 'next';
import { SiteShell } from '../../components/SiteShell';
import { LeaderboardTableClient } from '../../components/LeaderboardTableClient';
import { JsonLd } from '../../components/JsonLd';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../lib/catalog';
import { buildLeaderboardData } from '../../lib/leaderboardData';
import { REGISTRY_SNAPSHOT } from '../../lib/modelRegistry';
import { clampMetaDescription } from '../../lib/seo';
import { getVoteCounts, voteInteractionStatistic } from '../../lib/votesServer';

const PAGE_TITLE = 'LLM Leaderboard 2026 — Benchmarks, Pricing & Speed';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare active LLMs by verified benchmark score, Score/$ efficiency, API token price (USD/1M), context window, and speed (tok/s).'
);
const OG_DESC =
  'Rank active LLMs by benchmark score, Score/$, API price (USD/1M), context window, and speed (tok/s).';
const OG_IMAGE_URL = 'https://promptbill.online/api/og/race?view=leaderboard';
const leaderboardModels = buildLeaderboardData(getIncludedCatalogModels());

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  keywords: [
    'LLM leaderboard 2026',
    'AI model benchmark comparison',
    'LLM API pricing per 1M tokens',
    'best value LLM Score per dollar',
    'cheapest LLM API',
    'fastest LLM tokens per second',
    'open weight vs proprietary LLM',
    'PromptBill leaderboard',
  ],
  alternates: {
    canonical: 'https://promptbill.online/leaderboard',
  },
  openGraph: {
    title: PAGE_TITLE,
    description: OG_DESC,
    url: 'https://promptbill.online/leaderboard',
    siteName: 'PromptBill',
    type: 'website',
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: 'PromptBill LLM Leaderboard 2026 — Benchmarks, Pricing & Speed',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: PAGE_TITLE,
    description: OG_DESC,
    images: [OG_IMAGE_URL],
  },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
    'max-video-preview': -1,
  },
};

function sanitizeDescription(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/#1\s+benchmark\s+score\s*;?\s*/gi, 'Top-tier benchmark performance; ')
    .replace(/#1\s+Score\/\$\s+ratio\s*/gi, 'High Score/$ value ratio ')
    .replace(/#1\s+overall\s*/gi, 'Leading ')
    .replace(/;\s*$/g, '')
    .trim();
}

function normalizeLicense(raw: string | null | undefined): string {
  if (!raw) return 'Closed';
  const v = raw.trim();
  if (!v || /^n\/?a$/i.test(v) || /^unspecified$/i.test(v)) return 'Closed';
  if (/open/i.test(v) || /apache|mit|llama|gemma|qwen|deepseek|mistral/i.test(v)) {
    return 'Open Weight';
  }
  if (/proprietary|closed/i.test(v)) return 'Closed';
  return v;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveLifecycle(m: any): 'Active' | 'Preview' | 'Deprecated' | 'Legacy' {
  const candidates = [
    m?.lifecycleStatus,
    m?.lifecycle,
    m?.status,
    m?.modelStatus,
    m?.availability,
  ];
  for (const cand of candidates) {
    if (typeof cand !== 'string' || !cand.trim()) continue;
    const v = cand.trim().toLowerCase();
    if (v === 'deprecated' || v === 'deprecating' || v === 'retired') return 'Deprecated';
    if (v === 'legacy' || v === 'superseded') return 'Legacy';
    if (v === 'preview' || v === 'beta' || v === 'experimental') return 'Preview';
    if (v === 'active' || v === 'ga' || v === 'generally available' || v === 'live') return 'Active';
  }
  if (m?.deprecated === true) return 'Deprecated';
  return 'Active';
}

function resolveLastVerifiedDate(): string {
  const dates: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const m of getIncludedCatalogModels() as any[]) {
    if (m.pricingProvenance?.lastVerified) dates.push(String(m.pricingProvenance.lastVerified));
    if (m.benchmarkProvenance?.lastVerified) dates.push(String(m.benchmarkProvenance.lastVerified));
    if (m.speedProvenance?.lastVerified) dates.push(String(m.speedProvenance.lastVerified));
  }
  dates.sort();
  if (dates.length > 0) {
    return dates[dates.length - 1].slice(0, 10);
  }
  return REGISTRY_SNAPSHOT.generatedMonthYear || '2026-12-10';
}

export default async function LeaderboardPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeModels = getIncludedCatalogModels() as any[];
  const lastVerifiedIso = resolveLastVerifiedDate();
  const initialVotes: Record<string, number> = await getVoteCounts(activeModels.map((m) => m.slug)).catch(() => ({}));

  const sortedForSchema = [...activeModels].sort(
    (a, b) => (b.score ?? -1) - (a.score ?? -1)
  );

  const topScoreModel = sortedForSchema[0];
  const topValueModel = [...activeModels]
    .filter((m) => typeof m.score === 'number' && typeof m.outputPer1M === 'number' && m.outputPer1M > 0)
    .sort((a, b) => b.score / b.outputPer1M - a.score / a.outputPer1M)[0];
  const fastestModel = [...activeModels]
    .filter((m) => typeof m.tokPerSec === 'number')
    .sort((a, b) => (b.tokPerSec ?? 0) - (a.tokPerSec ?? 0))[0];

  const verifiedModelsCount = activeModels.filter(
    (m) =>
      String(m.evidence || '').toLowerCase() === 'verified' ||
      (String(m.pricingProvenance?.status || '').toLowerCase() === 'verified' &&
        String(m.benchmarkProvenance?.status || '').toLowerCase() === 'verified')
  ).length;

  const faqItems = [
    {
      question: 'How is Score/$ calculated on the PromptBill LLM Leaderboard?',
      answer:
        'Score/$ divides a model’s composite benchmark score (0–100 scale) by its official output token price per 1 million tokens in USD. Higher Score/$ indicates stronger capability per output dollar.',
    },
    {
      question: 'What do Verified, Active, and Closed badges mean on PromptBill?',
      answer:
        'Verified means API token rates and benchmark metrics are cross-checked against official provider documentation. Active indicates a production-supported endpoint (unlike Preview, Legacy, or Deprecated models). Closed indicates proprietary hosted API access, whereas Open Weight models publish downloadable weights.',
    },
    {
      question: 'How often are LLM benchmark scores and API prices verified?',
      answer: `PromptBill syncs model registries daily and stamps every entry with Verified or Estimated provenance. Currently ${verifiedModelsCount} of ${activeModels.length} tracked models have Verified provenance, last updated on ${lastVerifiedIso}.`,
    },
    {
      question: 'Which LLM currently leads the PromptBill benchmark rankings?',
      answer: topScoreModel
        ? `${topScoreModel.name} (${topScoreModel.provider}) leads composite benchmark score at ${topScoreModel.score}, while ${
            topValueModel
              ? `${topValueModel.name} leads Score/$ efficiency`
              : 'lightweight tiers lead value per dollar'
          } and ${
            fastestModel
              ? `${fastestModel.name} reaches ${fastestModel.tokPerSec} tok/s`
              : 'flash tiers lead throughput'
          }.`
        : 'Rankings update dynamically as new verified benchmarks and official provider pricing are published.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': 'https://promptbill.online/leaderboard#webpage',
        url: 'https://promptbill.online/leaderboard',
        name: FULL_TITLE,
        description: PAGE_DESC,
        dateModified: lastVerifiedIso,
        inLanguage: 'en-US',
        about: {
          '@type': 'Thing',
          name: 'Large Language Model Benchmarks and API Pricing',
        },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-summary="true"]', '[data-geo-facts="true"]'],
        },
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: 'https://promptbill.online',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'LLM Leaderboard',
              item: 'https://promptbill.online/leaderboard',
            },
          ],
        },
      },
      {
        '@type': 'Dataset',
        '@id': 'https://promptbill.online/leaderboard#dataset',
        name: 'PromptBill LLM Benchmark, API Pricing & Throughput Dataset',
        description:
          'Structured dataset of active large language model composite benchmark scores (0-100), Score/$ efficiency ratios, official input, cached-input, and output API prices per 1M tokens (USD) with batch discounts, context window capacities, licensing, lifecycle status, and output speed in tokens per second.',
        url: 'https://promptbill.online/leaderboard',
        dateModified: lastVerifiedIso,
        measurementTechnique:
          'Cross-verified official provider API pricing schedules, composite evaluation benchmarks, and standardized token throughput telemetry.',
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: { '@id': 'https://promptbill.online/#organization' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        variableMeasured: [
          { '@type': 'PropertyValue', name: 'Composite Benchmark Score', unitText: 'points (0-100 scale)' },
          { '@type': 'PropertyValue', name: 'Score per Dollar Ratio (Score/$)', unitText: 'benchmark points per USD per 1M output tokens' },
          { '@type': 'PropertyValue', name: 'API Input Token Price', unitText: 'USD per 1,000,000 input tokens' },
          { '@type': 'PropertyValue', name: 'API Output Token Price', unitText: 'USD per 1,000,000 output tokens' },
          { '@type': 'PropertyValue', name: 'Output Generation Throughput', unitText: 'tokens per second (tok/s)' },
          { '@type': 'PropertyValue', name: 'Context Window Size', unitText: 'tokens' },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/leaderboard#itemlist',
        name: 'Ranked LLMs by Composite Benchmark Score',
        numberOfItems: sortedForSchema.length,
        itemListOrder: 'https://schema.org/ItemListOrderDescending',
        itemListElement: sortedForSchema.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
          item: {
            '@type': 'SoftwareApplication',
            '@id': `https://promptbill.online/models/${m.slug}#model`,
            name: m.name,
            url: `https://promptbill.online/models/${m.slug}`,
            interactionStatistic: voteInteractionStatistic(
              initialVotes[m.slug] ?? 0,
              `https://promptbill.online/playground`,
            ),
          } as never,
          description: `${m.provider} · ${normalizeLicense(m.license)} · Lifecycle: ${resolveLifecycle(
            m
          )} · Score: ${m.score ?? 'N/A'} · API Price: $${m.inputPer1M ?? 'N/A'}/$${
            m.outputPer1M ?? 'N/A'
          } per 1M tokens · Context: ${m.contextWindow ?? 'N/A'} · Speed: ${
            m.tokPerSec ?? 'N/A'
          } tok/s. ${sanitizeDescription(m.bestFor || m.notes)}`,
        })),
      },
      {
        '@type': 'FAQPage',
        '@id': 'https://promptbill.online/leaderboard#faq',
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
    <SiteShell currentPath="/leaderboard" hidePageHeader>
      <JsonLd data={jsonLd} />
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Link href="/" className="inline-flex min-h-[40px] items-center rounded hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">Home</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="inline-flex min-h-[40px] items-center font-semibold text-slate-950">LLM Leaderboard</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex min-h-[40px] items-center">{leaderboardModels.length} actively-tracked models</span>
      </nav>
      {/* The single server-rendered h1 + GEO summary for this route. The
          client table below must not render a second h1 or GEO summary. */}
      <div className="mb-6">
        <h1 className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-slate-950 leading-[1.15]">
          LLM Leaderboard 2026 — Benchmarks, Pricing &amp; Speed
        </h1>
        <p data-geo-summary="true" className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-700">
          PromptBill ranks {leaderboardModels.length} actively-tracked LLMs by composite benchmark
          score (0–100), Score/$ efficiency (benchmark points per USD per 1M output tokens), API
          price in USD per 1M tokens, context window, and throughput in tokens per second (tok/s).
          Missing metrics display as N/A rather than zero, and every record carries Verified or
          Estimated provenance with a last-verified date (
          <time dateTime={lastVerifiedIso}>{lastVerifiedIso}</time>). Community votes from the{' '}
          <Link href="/playground" className="font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
            LLM playground
          </Link>{' '}
          update live here — use the Community Top sort to rank by real upvotes.
        </p>
      </div>
      <LeaderboardTableClient
        models={leaderboardModels}
        lastVerifiedDate={lastVerifiedIso}
        initialVotes={initialVotes}
      />

      <section className="mt-12 border-t border-slate-200 pt-8 space-y-4">
        <h2 id="leaderboard-faq-heading" className="text-lg sm:text-xl font-extrabold text-slate-950">
          LLM Leaderboard Methodology &amp; FAQ
        </h2>
        <dl className="divide-y divide-slate-200 border-y border-slate-200">
          {faqItems.map((item) => (
            <div key={item.question} className="py-4 space-y-1.5">
              <dt className="text-sm font-bold text-slate-950">{item.question}</dt>
              <dd className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </SiteShell>
  );
}
