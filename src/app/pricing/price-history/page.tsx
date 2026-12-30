import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import {
  assertPlainHistoryMap,
  fetchOpenRouterLiveModels,
  mergeLiveWithStoredHistory,
  REDIS_HISTORY_KEY,
  safeJsonParse,
  toModelHistoryRecords,
  trimModelHistoryRecords,
  trimStoredHistoryMap,
  type ModelHistoryRecord,
  type StoredModelHistory,
} from '../../../lib/openrouterHistory';
import { formatPricingRate, historySourceLabel } from '../../../lib/pricingDisplay';
import { PriceHistoryClient } from '../../../components/PriceHistoryClient';
import { PricingFrame } from '../../../components/pricing/PricingFrame';
import { PricingMethodologySection } from '../../../components/pricing/PricingPrimitives';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'LLM API Pricing History & Rate Changes';
const DESCRIPTION =
  'Historical LLM API pricing changes per 1 million input and output tokens across OpenAI, Anthropic, Google, DeepSeek, Mistral, and OpenRouter models, updated daily.';

export const metadata: Metadata = pageMetadata({ title: 'LLM API Pricing History & Rate Changes', description: 'Historical LLM API pricing changes per 1 million input and output tokens across OpenAI, Anthropic, Google, and other providers, updated daily.', path: '/pricing/price-history' });

interface ProviderRateSummary {
  provider: 'OpenAI' | 'Anthropic' | 'Google';
  modelCount: number;
  avgInputChangePct: number;
  lowestInputModel: string;
  lowestInputRate: string;
  summaryText: string;
}

function buildProviderRateSummaries(records: ModelHistoryRecord[]): ProviderRateSummary[] {
  const targets: Array<'OpenAI' | 'Anthropic' | 'Google'> = ['OpenAI', 'Anthropic', 'Google'];

  return targets.map((provider) => {
    const group = records.filter((r) => r.provider === provider);
    const modelCount = group.length;
    const avgInputChangePct =
      modelCount > 0
        ? group.reduce((acc, r) => acc + r.pctChange, 0) / modelCount
        : 0;

    const cheapest = [...group]
      .filter((r) => r.currentPrice > 0)
      .sort((a, b) => a.currentPrice - b.currentPrice)[0];

    const lowestInputModel = cheapest?.name ?? `${provider} models`;
    const lowestInputRate = cheapest ? `${formatPricingRate(cheapest.currentPrice)} / 1M` : 'Unavailable';
    const changePhrase =
      avgInputChangePct < -0.05
        ? `an average input rate change of ${avgInputChangePct.toFixed(1)}%`
        : avgInputChangePct > 0.05
        ? `an average input rate change of +${avgInputChangePct.toFixed(1)}%`
        : 'steady baseline input pricing (0.0% average shift)';

    const summaryText =
      modelCount > 0
        ? `PromptBill tracks ${modelCount} ${provider} models with ${changePhrase} across recorded snapshots. Current tracked input pricing starts at ${lowestInputRate} (${lowestInputModel}).`
        : `PromptBill tracks ${provider} input and output token pricing per 1 million tokens with daily rate change detection.`;

    return {
      provider,
      modelCount,
      avgInputChangePct,
      lowestInputModel,
      lowestInputRate,
      summaryText,
    };
  });
}

async function getInitialHistoryRecords() {
  const todayIso = new Date().toISOString().slice(0, 10);
  let stored: Record<string, StoredModelHistory> = {};

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.KV_REST_API_READ_ONLY_TOKEN;

  if (url && token) {
    try {
      // CRITICAL: this payload is ~5.9MB (> Next.js 2MB Data Cache limit).
      // `cache: 'no-store'` opts out of the Data Cache entirely.
      const res = await fetch(`${url}/get/${encodeURIComponent(REDIS_HISTORY_KEY)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: string | null };
        if (data.result) {
          stored = trimStoredHistoryMap(assertPlainHistoryMap(safeJsonParse(data.result)));
        }
      }
    } catch {
      // Ignore Redis read error and fall back to live OpenRouter fetch
    }
  }

  try {
    const liveModels = await fetchOpenRouterLiveModels();
    const { updatedMap } = mergeLiveWithStoredHistory(stored, liveModels, todayIso);
    return trimModelHistoryRecords(
      toModelHistoryRecords(updatedMap, getIncludedCatalogModels())
    );
  } catch {
    return trimModelHistoryRecords(toModelHistoryRecords(stored, getIncludedCatalogModels()));
  }
}

export default async function Page() {
  const includedModels = getIncludedCatalogModels();
  const initialRecords = await getInitialHistoryRecords();
  const latestDate =
    initialRecords.length > 0
      ? [...initialRecords].map((r) => r.lastUpdated).sort().at(-1) ?? initialRecords[0].lastUpdated
      : '2026-12-10';
  const providerSummaries = buildProviderRateSummaries(initialRecords);

  const sourceCounts = new Map<'archive' | 'openrouter-live' | 'catalog', number>();
  let totalPoints = 0;
  for (const record of initialRecords) {
    for (const pt of record.points) {
      totalPoints += 1;
      sourceCounts.set(pt.source, (sourceCounts.get(pt.source) ?? 0) + 1);
    }
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing/price-history`,
        name: TITLE,
        description: DESCRIPTION,
        dateModified: latestDate,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Price History',
            item: `${BASE_URL}/pricing/price-history`,
          },
        ],
      },
      {
        '@type': 'Dataset',
        name: 'PromptBill LLM API Pricing History Dataset',
        description:
          'Historical LLM API pricing changes per 1 million input and output tokens across OpenAI, Anthropic, Google, and other providers, updated daily.',
        url: `${BASE_URL}/pricing/price-history`,
        dateModified: latestDate,
        creator: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: BASE_URL,
        },
        variableMeasured: [
          'Input token price per 1M tokens (USD)',
          'Output token price per 1M tokens (USD)',
          'Cumulative percentage price change (%)',
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How does PromptBill track LLM API price history over time?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'PromptBill combines historical rate milestones for major LLM families with automated daily snapshots from OpenRouter and your catalog to show cumulative percentage shifts in input and output token prices.',
            },
          },
          ...providerSummaries.map((item) => ({
            '@type': 'Question',
            name: `How have ${item.provider} API token prices changed on PromptBill?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.summaryText,
            },
          })),
        ],
      },
    ],
  };

  const catalogSlugs = includedModels.map((m) => m.slug);

  return (
    <PricingFrame
      currentPath="/pricing/price-history"
      active="price-history"
      eyebrow="Historical Rate Ledger · USD / 1M Tokens"
      title="LLM API Price History & Token Rate Shifts"
      description="Track recorded per-1M input and output token prices over time across Anthropic, OpenAI, Google, DeepSeek, Mistral, and OpenRouter models—combining discrete catalog snapshots, archive milestones, and OpenRouter observations."
      metaItems={[
        `${initialRecords.length} Tracked Series`,
        `${totalPoints} Recorded Observations`,
        `Latest observation: ${latestDate}`,
      ]}
      action={
        <Link
          prefetch={false}
          href="/pricing"
          className="inline-flex min-h-10 items-center rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3.5 text-xs font-semibold text-[var(--pb-ink)] hover:bg-[var(--pb-surface-subtle)] whitespace-nowrap"
        >
          View current prices
        </Link>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Coverage & Source Breakdown */}
      <section aria-label="Observation coverage and sources" className="pb-pricing-callout py-2.5 px-3.5 space-y-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <strong className="font-semibold text-[var(--pb-ink)]">Source breakdown:</strong>
          {(['catalog', 'archive', 'openrouter-live'] as const).map((src) => (
            <span key={src} className="tabular-nums">
              {historySourceLabel(src)}: <strong className="font-mono text-[var(--pb-ink)]">{sourceCounts.get(src) ?? 0}</strong>
            </span>
          ))}
        </div>
        <p className="text-xs text-[var(--pb-ink-muted)]">
          Coverage reflects discrete stored observations only. Missing dates are left blank and never interpolated.
          Zero-priced starting observations show <span className="font-medium text-[var(--pb-ink)]">From $0 (N/A %)</span> instead of a misleading percentage.
        </p>
      </section>

      <PriceHistoryClient
        initialRecords={initialRecords}
        catalogSlugs={catalogSlugs}
      />

      {/* Provider rate-trend summaries computed from tracked snapshots */}
      <section className="space-y-4 border-t border-[var(--pb-border)] pt-6">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--pb-ink)]">
            Major Provider Rate Trends: OpenAI, Anthropic &amp; Google
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            Summary computed from tracked per-1M input token snapshots as of {latestDate}.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {providerSummaries.map((item) => (
            <article
              key={item.provider}
              className="pb-pricing-panel p-4 space-y-1.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
                  {item.provider} API Price History
                </h3>
                <span className="text-xs font-mono text-[var(--pb-ink-muted)] tabular-nums">
                  {item.modelCount} models
                </span>
              </div>
              <p className="text-xs text-[var(--pb-ink-secondary)] leading-relaxed">
                {item.summaryText}
              </p>
            </article>
          ))}
        </div>
      </section>

      <PricingMethodologySection title="LLM API Price History Methodology & Data Sources">
        <p>
          All historical charts normalize per-1M input or output token rates to percentage shifts from
          each model&apos;s earliest positive recorded observation and append new snapshots when updated.
          Read more in{' '}
          <Link prefetch={false} href="/methodology" className="pb-pricing-link">
            Methodology
          </Link>
          , or inspect live endpoint quotes on{' '}
          <Link prefetch={false} href="/pricing" className="pb-pricing-link">
            LLM API Token Pricing
          </Link>
          .
        </p>
      </PricingMethodologySection>
    </PricingFrame>
  );
}
