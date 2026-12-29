import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { PricingFrame } from '../../../components/pricing/PricingFrame';
import {
  PricingEvidenceBadge,
  PricingMethodologySection,
  PricingTableRegion,
} from '../../../components/pricing/PricingPrimitives';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { modelSupportsModality } from '../../../lib/modelTypes';
import { formatPricingRate } from '../../../lib/pricingDisplay';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'AI Subscriptions Pricing vs Pay-As-You-Go APIs';
const DESCRIPTION =
  'Compare flat monthly AI subscription plans like ChatGPT Plus and Claude Pro against pay-as-you-go LLM token APIs priced per 1M on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'AI Subscriptions Pricing vs Pay-As-You-Go APIs', description: 'Compare flat monthly AI subscription plans like ChatGPT Plus and Claude Pro against pay-as-you-go LLM token APIs priced per 1M on PromptBill.', path: '/pricing/ai-subscriptions' });

const PLANS = [
  {
    id: 'chatgpt-plus',
    plan: 'ChatGPT Plus',
    provider: 'OpenAI',
    billing: 'Monthly · Paid consumer tier',
    priceUsd: 20.0,
    price: '$20.00',
    workloadFit: 'Interactive frontier chat, reasoning, image tools & web sessions',
    usageNote: 'Subject to dynamic provider usage caps; not unlimited.',
    annualNote: 'Check provider for annual/team plans & local taxes.',
  },
  {
    id: 'claude-pro',
    plan: 'Claude Pro',
    provider: 'Anthropic',
    billing: 'Monthly · Paid consumer tier',
    priceUsd: 20.0,
    price: '$20.00',
    workloadFit: 'Long-document analysis, coding workspaces & interactive drafting',
    usageNote: 'Message caps vary by model & demand; not unlimited.',
    annualNote: 'Check provider for annual billing & regional pricing.',
  },
  {
    id: 'google-ai-pro',
    plan: 'Google AI Pro',
    provider: 'Google',
    billing: 'Monthly · Paid consumer tier',
    priceUsd: 19.99,
    price: '$19.99',
    workloadFit: 'Gemini web workflows, large-context uploads & Workspace tools',
    usageNote: 'Rate limits and bundled benefits vary by region.',
    annualNote: 'Check provider for regional currency, storage & taxes.',
  },
  {
    id: 'perplexity-pro',
    plan: 'Perplexity Pro',
    provider: 'Perplexity',
    billing: 'Monthly · Paid consumer tier',
    priceUsd: 20.0,
    price: '$20.00',
    workloadFit: 'Cited live web search, multi-model routing & research queries',
    usageNote: 'Daily Pro search & file caps apply; not unlimited.',
    annualNote: 'Check provider for annual discount & tax rules.',
  },
];

export default function Page() {
  const includedModels = getIncludedCatalogModels();
  const providerSlugByName = new Map<string, string>();
  for (const model of includedModels) {
    if (model.provider && model.providerSlug) {
      providerSlugByName.set(model.provider.toLowerCase(), model.providerSlug);
    }
  }

  const tokenTextModels = includedModels.filter(
    (model) =>
      modelSupportsModality(model, 'text') &&
      model.pricingUnit === 'per_1m_tokens'
  );
  const blendedRates = tokenTextModels.flatMap((model) => {
    const inputRate = model.inputPer1M;
    const outputRate = model.outputPer1M;
    return typeof inputRate === 'number' &&
      Number.isFinite(inputRate) &&
      typeof outputRate === 'number' &&
      Number.isFinite(outputRate)
      ? [(3 * inputRate + outputRate) / 4]
      : [];
  });
  const averageBlendedRate =
    blendedRates.length > 0
      ? blendedRates.reduce((total, rate) => total + rate, 0) / blendedRates.length
      : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing/ai-subscriptions`,
        name: TITLE,
        description: DESCRIPTION,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'AI Subscriptions',
            item: `${BASE_URL}/pricing/ai-subscriptions`,
          },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'Should I pay for a monthly AI subscription or use pay-as-you-go API tokens?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Choose a flat monthly subscription for daily interactive browser chat and personal research; choose pay-as-you-go APIs when building automated pipelines, apps, or batch jobs.',
            },
          },
        ],
      },
    ],
  };

  return (
    <PricingFrame
      currentPath="/pricing/ai-subscriptions"
      active="ai-subscriptions"
      eyebrow="Flat Monthly Seats vs. Metered Token APIs"
      title="AI Subscriptions Pricing"
      description="Compare flat monthly consumer and pro AI seat plans separately from pay-as-you-go developer API token rates."
      metaItems={[
        `${PLANS.length} Reference Plans`,
        '$19.99–$20.00 / mo (US list)',
        `${tokenTextModels.length} Text Token API Models`,
        `Catalog 3:1 avg API rate: ${
          averageBlendedRate !== null ? `${formatPricingRate(averageBlendedRate)} / 1M tokens` : 'Unavailable'
        }`,
      ]}
      action={
        <Link
          prefetch={false}
          href="/#estimator"
          className="inline-flex min-h-10 items-center rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3.5 text-xs font-semibold text-[var(--pb-ink)] hover:bg-[var(--pb-surface-subtle)] whitespace-nowrap"
        >
          Open API spend calculator
        </Link>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="pb-pricing-callout pb-pricing-callout-warn space-y-1">
        <p>
          <strong className="font-semibold text-[var(--pb-ink)]">Verification &amp; billing notice:</strong>{' '}
          The four monthly seat fees below are US reference snapshots stored without automated provider
          verification dates in the current catalog. Free tiers, annual billing options, regional pricing,
          taxes, and dynamic usage caps change independently—verify exact terms directly with each provider.
        </p>
      </div>

      {/* Section 1: Subscription plans */}
      <section aria-labelledby="subscription-plans-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="subscription-plans-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Monthly Consumer &amp; Pro Subscription Plans
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            Flat monthly seat billing for interactive apps. These plans are distinct from metered API token accounts and do not guarantee unlimited usage.
          </p>
        </div>

        <PricingTableRegion label="AI monthly subscription plans table">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col" className="min-w-[160px]">Plan</th>
                <th scope="col">Provider</th>
                <th scope="col">Billing &amp; Scope</th>
                <th scope="col" className="min-w-[200px]">Primary Use Case &amp; Limits</th>
                <th scope="col">Verification</th>
                <th scope="col" className="text-right whitespace-nowrap">Monthly Price</th>
              </tr>
            </thead>
            <tbody>
              {PLANS.map((row) => {
                const providerSlug = providerSlugByName.get(row.provider.toLowerCase()) ?? null;
                return (
                  <tr key={row.id}>
                    <th scope="row" className="font-semibold text-left text-[var(--pb-ink)] whitespace-nowrap">
                      {row.plan}
                    </th>
                    <td className="text-xs text-[var(--pb-ink-secondary)] whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className="pb-logo-chip-inline inline-flex shrink-0">
                          <ProviderLogo provider={row.provider} modelName={row.plan} size="sm" />
                        </span>
                        {providerSlug ? (
                          <Link
                            prefetch={false}
                            href={`/providers/${encodeURIComponent(providerSlug)}`}
                            className="pb-pricing-link"
                          >
                            {row.provider}
                          </Link>
                        ) : (
                          <span>{row.provider}</span>
                        )}
                      </span>
                    </td>
                    <td className="text-xs text-[var(--pb-ink-secondary)]">
                      <div className="font-medium text-[var(--pb-ink)]">{row.billing}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">{row.annualNote}</div>
                    </td>
                    <td className="text-xs text-[var(--pb-ink-secondary)]">
                      <div>{row.workloadFit}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">{row.usageNote}</div>
                    </td>
                    <td>
                      <PricingEvidenceBadge status="missing_date" compact />
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="font-mono font-semibold text-[var(--pb-ink)] tabular-nums">
                        {row.price}
                      </div>
                      <div className="text-[10px] text-[var(--pb-ink-muted)]">USD / month</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PricingTableRegion>
      </section>

      {/* Section 2: Separate API reference comparison */}
      <section aria-labelledby="api-breakeven-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="api-breakeven-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Illustrative Pay-As-You-Go API Token Equivalent
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            Calculated separately from the PromptBill catalog ({blendedRates.length} priced text-token models,
            uncached 3:1 input-to-output mix; mean blended rate:{' '}
            <strong className="font-mono text-[var(--pb-ink)]">
              {averageBlendedRate !== null ? `${formatPricingRate(averageBlendedRate)} / 1M tokens` : 'Unavailable'}
            </strong>
            ). This figure is an illustrative spend equivalent—not a direct feature or quota match for web seat plans.
          </p>
        </div>

        <PricingTableRegion label="Illustrative subscription versus API token equivalent table">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col">Reference Plan</th>
                <th scope="col" className="text-right whitespace-nowrap">Monthly Fee</th>
                <th scope="col" className="text-right whitespace-nowrap">Avg Blended API Rate</th>
                <th scope="col" className="text-right whitespace-nowrap">Illustrative Volume</th>
              </tr>
            </thead>
            <tbody>
              {PLANS.map((row) => (
                <tr key={`${row.id}-eq`}>
                  <th scope="row" className="font-semibold text-left text-[var(--pb-ink)]">
                    {row.plan} ({row.provider})
                  </th>
                  <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink)]">
                    {row.price} / mo
                  </td>
                  <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                    {averageBlendedRate !== null
                      ? `${formatPricingRate(averageBlendedRate)} / 1M`
                      : 'Unavailable'}
                  </td>
                  <td className="text-right text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
                    {averageBlendedRate !== null && averageBlendedRate > 0
                      ? `~${(row.priceUsd / averageBlendedRate).toFixed(1)}M tokens/mo at average catalog rate`
                      : 'Catalog token pricing unavailable'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PricingTableRegion>
      </section>

      <PricingMethodologySection title="Calculating Your Exact API Break-Even">
        <p>
          Subscription fees bundle interactive interfaces, web tools, and variable seat caps; API billing
          charges strictly per measured token or media unit with programmatic access. Use the{' '}
          <Link prefetch={false} href="/#estimator" className="pb-pricing-link">
            30-Day API Spend Calculator
          </Link>{' '}
          or{' '}
          <Link prefetch={false} href="/tools/budget-margin-calculator" className="pb-pricing-link">
            Budget &amp; Margin Calculator
          </Link>{' '}
          to compare your exact workload against{' '}
          <Link prefetch={false} href="/pricing" className="pb-pricing-link">
            live API token rates
          </Link>{' '}
          and{' '}
          <Link prefetch={false} href="/pricing/cheapest-models" className="pb-pricing-link">
            economy models under $0.50/1M
          </Link>
          . See{' '}
          <Link prefetch={false} href="/methodology" className="pb-pricing-link">
            Methodology
          </Link>{' '}
          for how PromptBill treats unverified or missing pricing evidence.
        </p>
      </PricingMethodologySection>
    </PricingFrame>
  );
}
