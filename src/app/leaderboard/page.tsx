import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { LeaderboardTableClient } from '../../components/LeaderboardTableClient';
import { JsonLd } from '../../components/JsonLd';
import { getIncludedCatalogModels, type CatalogModel } from '../../lib/catalog';
import { buildLeaderboardData } from '../../lib/leaderboardData';
import { normalizeCanonicalLifecycle } from '../../lib/modelLicense';
import { formatLicenseCategoryLabel, formatLifecycleLabel } from '../../lib/discoveryFoundation';
import { REGISTRY_SNAPSHOT } from '../../lib/modelRegistry';
import { clampMetaDescription } from '../../lib/seo';
import { getVoteCounts } from '../../lib/votesServer';

const PAGE_TITLE = 'LLM Leaderboard 2026 — Pricing & Benchmarks';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare active LLMs by benchmark score, Score/$ efficiency, API token price (USD/1M), context window, and speed (tok/s).'
);
const leaderboardModels = buildLeaderboardData(getIncludedCatalogModels());

export const metadata: Metadata = pageMetadata({ title: 'LLM Leaderboard 2026 — Pricing & Benchmarks', description: 'Compare currently active LLMs by benchmark score, Score/$ efficiency, live API price per 1M tokens, context window, latency, and tok/s throughput.', path: '/leaderboard', ogImage: 'https://promptbill.online/api/og/race?view=leaderboard' });

function sanitizeDescription(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/#1\s+benchmark\s+score\s*;?\s*/gi, 'Top-tier benchmark performance; ')
    .replace(/#1\s+Score\/\$\s+ratio\s*/gi, 'High Score/$ value ratio ')
    .replace(/#1\s+overall\s*/gi, 'Leading ')
    .replace(/;\s*$/g, '')
    .trim();
}

function canonicalLicenseText(m: CatalogModel): string {
  return formatLicenseCategoryLabel(m.licenseInfo.category);
}

function canonicalLifecycleText(m: CatalogModel): string {
  return formatLifecycleLabel(normalizeCanonicalLifecycle(m).key);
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
  const activeSlugs = new Set(leaderboardModels.map(m => m.slug));
  const activeModels = getIncludedCatalogModels().filter(m => activeSlugs.has(m.slug));
  const lastVerifiedIso = resolveLastVerifiedDate();
  const initialVotes: Record<string, number> = await getVoteCounts(activeModels.map((m) => m.slug)).catch(() => ({}));

  const sortedForSchema = activeModels.filter(m => m.score !== null && m.modalities.includes('text')).sort(
    (a, b) => (b.score ?? -1) - (a.score ?? -1)
  );

  const topScoreModel = sortedForSchema[0];
  const defaultModels = leaderboardModels.filter(m => m.modalities.includes('text'));
  const topValueModel = defaultModels.filter(m => m.rates.cheapest.scorePerDollar !== null)
    .sort((a,b) => (b.rates.cheapest.scorePerDollar ?? 0) - (a.rates.cheapest.scorePerDollar ?? 0))[0];
  const fastestModel = defaultModels.map(m => ({name: m.name, tokPerSec: m.rates.cheapest.tokPerSec ?? 0}))
    .filter(m => m.tokPerSec > 0).sort((a,b) => b.tokPerSec - a.tokPerSec)[0];

  const verifiedModelsCount = leaderboardModels.filter(m => m.evidenceNorm === 'Verified').length;
  const primaryPricedCount = leaderboardModels.filter(m => m.pricingSourceTier === 'primary').length;
  const secondaryPricedCount = leaderboardModels.filter(m => m.pricingSourceTier === 'secondary').length;
  const benchmarkCitedCount = leaderboardModels.filter(m => m.benchmarkVerified).length;

  const faqItems = [
    {
      question: 'How is Score/$ calculated on the PromptBill LLM Leaderboard?',
      answer:
        'Score/$ divides the selected benchmark score by the cost of 1,000 requests at 3,500 input and 500 output tokens each. The default uses composite scores and the cheapest listed endpoint for that mix. Models with $0 total cost or missing inputs show N/A.',
    },
    {
      question: 'What do Verified, Active, and Closed badges mean on PromptBill?',
      answer:
        'Verified requires cited HTTPS source URLs on both pricing and benchmark records. Benchmarks or speeds without an external citation URL are labeled Estimated. Active indicates a production-supported endpoint (unlike Preview, Legacy, or Deprecated models). Closed indicates proprietary hosted API access, whereas Open Weight models publish downloadable weights.',
    },
    {
      question: 'How often are LLM benchmark scores and API prices verified?',
      answer: `The leaderboard checks pricing and benchmark evidence separately. Across ${activeModels.length} active tracked models: ${primaryPricedCount} have primary official pricing docs and ${secondaryPricedCount} have secondary router/aggregator pricing citations; ${benchmarkCitedCount} have external benchmark citation URLs and ${verifiedModelsCount} meet the combined Verified threshold (both pricing and benchmark cited). Last catalog update: ${lastVerifiedIso}.`,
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
              ? `${fastestModel.name} reaches ${fastestModel.tokPerSec.toLocaleString('en-US')} tok/s`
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
          cssSelector: ['[data-page-summary="true"]', '[data-key-facts="true"]'],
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
          { '@type': 'PropertyValue', name: 'Score per Dollar Ratio (Score/$)', unitText: 'benchmark points per USD for 1,000 standard requests' },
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
            '@type': 'WebAPI',
            '@id': `https://promptbill.online/models/${m.slug}#model`,
            name: m.name,
            url: `https://promptbill.online/models/${m.slug}`,
          },
          description: `${m.provider} · ${canonicalLicenseText(m)} · Lifecycle: ${canonicalLifecycleText(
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
    <ProductionAppShell currentPath="/leaderboard">
      <div className="pb-intelligence">
      <JsonLd data={jsonLd} />
      {/* The single server-rendered heading and summary for this route. The
          client table below must not render a second heading block. */}
      <div className="pb-intelligence-header">
        <h1 data-hero-heading="true" className="text-3xl font-semibold tracking-tight text-[var(--pb-ink)] sm:text-4xl">
          LLM leaderboard
        </h1>
        <p data-page-summary="true" className="mt-3 text-sm leading-relaxed text-[var(--pb-ink-muted)] sm:text-base">
          Rank {leaderboardModels.length} models by benchmark score, price, context length or speed.
        </p>
      </div>
      <LeaderboardTableClient
        models={leaderboardModels}
        lastVerifiedDate={lastVerifiedIso}
        initialVotes={initialVotes}
      />

      <nav aria-label="Curated rankings and price tiers" className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--pb-ink)]">Explore Curated Rankings &amp; Price Tiers</h2>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          {[
            ['/best/coding-llms', 'Best Coding LLMs'],
            ['/best/reasoning-llms', 'Best Reasoning LLMs'],
            ['/best/high-context-models', 'High-Context Models'],
            ['/best/cheapest-rag-models', 'Cheapest RAG Models'],
            ['/tiers/flagship-reasoning', 'Flagship Reasoning Tier'],
            ['/tiers/high-throughput-speed', 'High-Throughput Speed Tier'],
            ['/tiers/under-1-dollar-per-1m', 'Under $1/1M Output Tier'],
          ].map(([href, label]) => (
            <Link
              key={href}
              prefetch={false}
              href={href}
              className="inline-flex min-h-9 items-center rounded-lg border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] px-3 py-1.5 text-[var(--pb-ink)] hover:border-[var(--pb-border-strong)] hover:bg-[var(--pb-surface-subtle)] hover:text-[var(--pb-ink)]"
            >
              {label}
            </Link>
          ))}
        </div>
      </nav>

      <section className="border-t border-[var(--pb-border)] pt-8 space-y-4">
        <h2 id="leaderboard-faq-heading" className="text-lg sm:text-xl font-extrabold text-[var(--pb-ink)]">
          LLM Leaderboard Methodology &amp; FAQ
        </h2>
        <dl className="divide-y divide-[var(--pb-border)] border-y border-[var(--pb-border)]">
          {faqItems.map((item) => (
            <div key={item.question} className="py-4 space-y-1.5">
              <dt className="text-sm font-bold text-[var(--pb-ink)]">{item.question}</dt>
              <dd className="text-xs sm:text-sm text-[var(--pb-ink-muted)] leading-relaxed">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
    </ProductionAppShell>
  );
}
