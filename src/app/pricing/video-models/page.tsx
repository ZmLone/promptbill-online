import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getIncludedCatalogModels,
  getModelEvidenceProfile,
  getModelStructuredPricing,
} from '../../../lib/catalog';
import { modelSupportsModality } from '../../../lib/modelTypes';
import {
  formatPricingRate,
  formatPricingUnitLabel,
  formatStructuredUnitSuffix,
} from '../../../lib/pricingDisplay';
import { PricingFrame } from '../../../components/pricing/PricingFrame';
import {
  PricingEvidenceBadge,
  PricingMethodologySection,
  PricingRateCell,
  PricingTableRegion,
} from '../../../components/pricing/PricingPrimitives';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { JsonLd } from '../../../components/JsonLd';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'Video Model API Pricing — Billing Units';
const DESCRIPTION =
  'Compare catalog pricing and billing units for models with video understanding or generation capabilities, with live per-unit rates on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'Video Model API Pricing — Billing Units', description: 'Compare catalog pricing and billing units for models with video understanding or generation capabilities, with live per-unit rates on PromptBill.', path: '/pricing/video-models' });

export default function Page() {
  const videoModels = getIncludedCatalogModels().filter((model) =>
    modelSupportsModality(model, 'video'),
  );

  const enriched = videoModels.map((model) => {
    const schedule = getModelStructuredPricing(model);
    const evidence = getModelEvidenceProfile(model);
    const videoRates = schedule.rates.filter((r) => r.category === 'video');
    const isStructuredReady = schedule.readiness.video.status === 'ready' && videoRates.length > 0;
    return {
      model,
      schedule,
      evidence,
      videoRates,
      isStructuredReady,
    };
  });

  const structuredVideoModels = enriched.filter((e) => e.isStructuredReady);
  const tokenVideoModels = enriched.filter((e) => !e.isStructuredReady);
  const activeTokenCount = tokenVideoModels.filter(
    (e) => e.model.lifecycleStatus === 'Active',
  ).length;
  const inactiveTokenCount = tokenVideoModels.length - activeTokenCount;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${BASE_URL}/pricing/video-models#webpage`,
        url: `${BASE_URL}/pricing/video-models`,
        name: `${TITLE} | PromptBill`,
        description: DESCRIPTION,
        isPartOf: { '@id': `${BASE_URL}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          { '@type': 'ListItem', position: 3, name: 'Video Models', item: `${BASE_URL}/pricing/video-models` },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'Video Model API Pricing',
        numberOfItems: videoModels.length,
        itemListElement: videoModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider})`,
        })),
      },
    ],
  };

  return (
    <PricingFrame
      currentPath="/pricing/video-models"
      active="video-models"
      eyebrow="Video Generation & Multimodal Understanding Catalog"
      title="Video Model Pricing"
      description="Compare verified per-second video generation schedules separately from token-billed video-understanding models. Rates stay in each model's native billing unit with documented resolution, workflow, and audio notes."
      metaItems={[
        `${videoModels.length} Video-Capable Models`,
        `${structuredVideoModels.length} Verified Generation Schedules`,
        `${activeTokenCount} Active / ${inactiveTokenCount} Deprecated or Retired Token-Billed`,
      ]}
      action={
        <Link
          prefetch={false}
          href="/tools/video-cost-calculator"
          className="inline-flex min-h-10 items-center rounded-lg bg-[var(--pb-accent)] px-3.5 text-xs font-semibold text-[var(--pb-accent-ink)] hover:bg-[var(--pb-accent-hover)] whitespace-nowrap"
        >
          Open Video Cost Calculator
        </Link>
      }
    >
      <JsonLd data={jsonLd} />

      <p className="pb-pricing-callout">
        <strong className="font-semibold text-[var(--pb-ink)]">Comparability notice:</strong>{' '}
        Video generation rates vary by resolution (360p to 4K), workflow (T2V/I2V vs. V2V), synchronized
        audio inclusion, and minimum billable duration (e.g., 2-second minimum on Runway Gen-4.5).
        Per-second generation fees and per-1M multimodal token fees are never normalized into a synthetic single price.
      </p>

      {/* Group A: Verified Video Generation Schedules */}
      <section aria-labelledby="video-gen-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h2 id="video-gen-heading" className="text-base font-semibold text-[var(--pb-ink)]">
              Verified Video Generation Schedules ({structuredVideoModels.length})
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Published per-second tiers and documented underlying video/prompt token rates from provider pricing schedules.
            </p>
          </div>
          <Link prefetch={false} href="/tools/video-cost-calculator" className="pb-pricing-link text-xs whitespace-nowrap">
            Model duration &amp; monthly spend
          </Link>
        </div>

        <PricingTableRegion label="Verified video generation pricing schedules">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col" className="min-w-[190px]">Model &amp; Provider</th>
                <th scope="col" className="min-w-[130px]">Billing Units</th>
                <th scope="col" className="min-w-[320px]">Documented Tier Rates &amp; Conditions (USD)</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {structuredVideoModels.map(({ model: m, videoRates, evidence }) => {
                const uniqueUnits = Array.from(new Set(videoRates.map((r) => r.unit)));
                return (
                  <tr key={m.id}>
                    <th scope="row" className="font-normal text-left">
                      <div className="flex items-start gap-2">
                        <span className="pb-logo-chip-inline inline-flex shrink-0 mt-0.5">
                          <ProviderLogo
                            provider={m.provider}
                            providerSlug={m.providerSlug}
                            modelId={m.id}
                            modelName={m.name}
                            modelSlug={m.slug}
                            size="sm"
                          />
                        </span>
                        <div className="min-w-0">
                          <Link
                            prefetch={false}
                            href={`/models/${m.slug}`}
                            className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                          >
                            {m.name}
                          </Link>
                          <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                            <Link
                              prefetch={false}
                              href={`/providers/${encodeURIComponent(m.providerSlug)}`}
                              className="hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                            >
                              {m.provider}
                            </Link>
                            {' · '}
                            <Link
                              prefetch={false}
                              href={`/cost/${encodeURIComponent(m.slug)}`}
                              className="text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                            >
                              Cost breakdown
                            </Link>
                          </div>
                        </div>
                      </div>
                    </th>
                    <td className="text-xs text-[var(--pb-ink-secondary)]">
                      <ul className="space-y-1">
                        {uniqueUnits.map((unit) => (
                          <li key={unit} className="whitespace-nowrap">
                            {formatPricingUnitLabel(unit)}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      <ul className="space-y-2 text-xs">
                        {videoRates.map((rate, idx) => (
                          <li
                            key={`${rate.metric}-${rate.unit}-${idx}`}
                            className="border-b border-[var(--pb-border)] pb-1.5 last:border-b-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <span className="font-medium text-[var(--pb-ink)]">
                                {rate.metric}
                                {rate.pricingTier && rate.pricingTier !== rate.metric ? (
                                  <span className="ml-1.5 font-normal text-[11px] text-[var(--pb-ink-muted)]">
                                    ({rate.pricingTier})
                                  </span>
                                ) : null}
                              </span>
                              <span className="font-mono font-semibold text-[var(--pb-ink)] tabular-nums whitespace-nowrap">
                                {formatPricingRate(rate.amountUsd, {
                                  suffix: ` ${formatStructuredUnitSuffix(rate.unit)}`,
                                })}
                              </span>
                            </div>
                            {rate.conditions.length > 0 ? (
                              <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                                {rate.conditions.map((c) => c.label).join(' · ')}
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      <PricingEvidenceBadge
                        status={evidence.fields.pricing.verificationStatus}
                        date={evidence.fields.pricing.verificationDate}
                        sourceUrl={evidence.fields.pricing.sourceUrl}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PricingTableRegion>
      </section>

      {/* Group B: Video-Capable Token-Billed Models */}
      <section aria-labelledby="video-token-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="video-token-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Video-Capable Multimodal Models — Token-Billed ({tokenVideoModels.length})
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            Models that accept video inputs and bill strictly per 1M tokens ({activeTokenCount} active, {inactiveTokenCount} deprecated or retired).
          </p>
        </div>

        <PricingTableRegion label="Token-billed video-capable multimodal models pricing table">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col" className="min-w-[200px]">Model &amp; Provider</th>
                <th scope="col" className="text-right whitespace-nowrap">Input Rate</th>
                <th scope="col" className="text-right whitespace-nowrap">Output Rate</th>
                <th scope="col" className="text-right whitespace-nowrap">Benchmark</th>
                <th scope="col">Evidence</th>
                <th scope="col" className="text-right whitespace-nowrap">Cost</th>
              </tr>
            </thead>
            <tbody>
              {tokenVideoModels.map(({ model: model, evidence }) => (
                <tr key={model.id}>
                  <th scope="row" className="font-normal text-left">
                    <div className="flex items-start gap-2">
                      <span className="pb-logo-chip-inline inline-flex shrink-0 mt-0.5">
                        <ProviderLogo
                          provider={model.provider}
                          providerSlug={model.providerSlug}
                          modelId={model.id}
                          modelName={model.name}
                          modelSlug={model.slug}
                          size="sm"
                        />
                      </span>
                      <div className="min-w-0">
                        <Link
                          prefetch={false}
                          href={`/models/${model.slug}`}
                          className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                        >
                          {model.name}
                        </Link>
                        <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                          <Link
                            prefetch={false}
                            href={`/providers/${encodeURIComponent(model.providerSlug)}`}
                            className="hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                          >
                            {model.provider}
                          </Link>
                          {model.lifecycleStatus && model.lifecycleStatus !== 'Active' ? (
                            <span className="ml-1.5 font-medium text-[var(--pb-danger)]">
                              · {model.lifecycleStatus}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </th>
                  <td>
                    <PricingRateCell value={model.inputPer1M} unit={model.pricingUnit} />
                  </td>
                  <td>
                    <PricingRateCell value={model.outputPer1M} unit={model.pricingUnit} />
                  </td>
                  <td className="text-right font-mono text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
                    {model.score === null ? 'Unbenchmarked' : model.score.toFixed(1)}
                  </td>
                  <td>
                    <PricingEvidenceBadge
                      status={evidence.fields.pricing.verificationStatus}
                      date={evidence.fields.pricing.verificationDate}
                      sourceUrl={evidence.fields.pricing.sourceUrl}
                      compact
                    />
                  </td>
                  <td className="text-right text-xs whitespace-nowrap">
                    <Link
                      prefetch={false}
                      href={`/cost/${encodeURIComponent(model.slug)}`}
                      className="pb-pricing-link"
                    >
                      Breakdown
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PricingTableRegion>
      </section>

      <PricingMethodologySection title="Per-Second Video Generation vs. Token Billing">
        <p>
          Dedicated video-generation models bill per generated second under documented resolution, workflow,
          and audio rules, while multimodal video-understanding models bill per 1M input and output tokens.
          Use the{' '}
          <Link prefetch={false} href="/tools/video-cost-calculator" className="pb-pricing-link">
            Video Generation Cost Calculator
          </Link>
          , explore{' '}
          <Link prefetch={false} href="/pricing/image-models" className="pb-pricing-link">
            Image Model Pricing
          </Link>
          , or review{' '}
          <Link prefetch={false} href="/methodology" className="pb-pricing-link">
            Methodology
          </Link>
          .
        </p>
      </PricingMethodologySection>
    </PricingFrame>
  );
}
