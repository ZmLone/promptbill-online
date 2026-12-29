import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getIncludedCatalogModels,
  getModelEvidenceProfile,
  getModelStructuredPricing,
} from '../../../lib/catalog';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { PricingFrame } from '../../../components/pricing/PricingFrame';
import {
  PricingEvidenceBadge,
  PricingMethodologySection,
  PricingRateCell,
  PricingTableRegion,
} from '../../../components/pricing/PricingPrimitives';
import { modelSupportsModality } from '../../../lib/modelTypes';
import {
  formatPricingRate,
  formatPricingUnitLabel,
  formatStructuredUnitSuffix,
} from '../../../lib/pricingDisplay';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'Image & Vision Model API Pricing per 1M';
const DESCRIPTION =
  'Review vision-capable and multimodal catalog models with per-1M token rates, per-image pricing, context windows, and benchmark scores on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'Image & Vision Model API Pricing per 1M', description: 'Review vision-capable and multimodal catalog models with per-1M token rates, per-image pricing, context windows, and benchmark scores on PromptBill.', path: '/pricing/image-models' });

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

export default function Page() {
  const visionModels = getIncludedCatalogModels().filter((m) => modelSupportsModality(m, 'image'));

  const enriched = visionModels.map((model) => {
    const schedule = getModelStructuredPricing(model);
    const evidence = getModelEvidenceProfile(model);
    const imageRates = schedule.rates.filter((r) => r.category === 'image');
    const isStructuredReady = schedule.readiness.image.status === 'ready' && imageRates.length > 0;
    return {
      model,
      schedule,
      evidence,
      imageRates,
      isStructuredReady,
    };
  });

  const structuredImageModels = enriched.filter((e) => e.isStructuredReady);
  const unscheduledImageModels = enriched.filter(
    (e) => !e.isStructuredReady && e.model.modality === 'image'
  );
  const tokenVisionModels = enriched.filter(
    (e) => !e.isStructuredReady && e.model.modality !== 'image'
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing/image-models`,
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
            name: 'Image Models',
            item: `${BASE_URL}/pricing/image-models`,
          },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'Vision & Image-Capable Models',
        numberOfItems: visionModels.length,
        itemListElement: visionModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)} per 1M`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How are image and multimodal models priced on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Multimodal models that bill by token show verified or estimated per-1M input and output token rates, while dedicated per-image generation rates display N/A when not tracked in the current catalog snapshot.',
            },
          },
        ],
      },
    ],
  };

  return (
    <PricingFrame
      currentPath="/pricing/image-models"
      active="image-models"
      eyebrow="Image Generation & Vision Multimodal Catalog"
      title="Image & Multimodal Model Pricing"
      description="Separate per-image, per-megapixel, and image-output-token generation schedules from token-billed vision models. Incompatible billing units are never converted or ranked together."
      metaItems={[
        `${visionModels.length} Image-Capable Models`,
        `${structuredImageModels.length} Verified Generation Schedules`,
        `${tokenVisionModels.length} Token-Billed Vision Models`,
      ]}
      action={
        <Link
          prefetch={false}
          href="/tools/image-cost-calculator"
          className="inline-flex min-h-10 items-center rounded-lg bg-[var(--pb-accent)] px-3.5 text-xs font-semibold text-[var(--pb-accent-ink)] hover:bg-[var(--pb-accent-hover)] whitespace-nowrap"
        >
          Open Image Cost Calculator
        </Link>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <p className="pb-pricing-callout">
        <strong className="font-semibold text-[var(--pb-ink)]">Unit separation policy:</strong>{' '}
        Image models bill per image (by resolution/quality), per megapixel, or per 1M image output tokens.
        Vision-language models bill standard input/output tokens. Each table below groups compatible billing
        units only—no prices are estimated from unrelated token fields.
      </p>

      {/* Group A: Verified Structured Image Generation Schedules */}
      <section aria-labelledby="image-gen-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-1">
            <h2 id="image-gen-heading" className="text-base font-semibold text-[var(--pb-ink)]">
              Verified Image Generation Pricing Schedules ({structuredImageModels.length})
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Structured rates by documented resolution, quality, output mode, and billing unit from each provider&apos;s schedule.
            </p>
          </div>
          <Link prefetch={false} href="/tools/image-cost-calculator" className="pb-pricing-link text-xs whitespace-nowrap">
            Estimate batch &amp; monthly spend
          </Link>
        </div>

        <PricingTableRegion label="Verified image generation pricing schedules">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col" className="min-w-[190px]">Model &amp; Provider</th>
                <th scope="col" className="min-w-[130px]">Billing Units</th>
                <th scope="col" className="min-w-[300px]">Documented Tier Rates (USD)</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {structuredImageModels.map(({ model: m, imageRates, evidence }) => {
                const uniqueUnits = Array.from(new Set(imageRates.map((r) => r.unit)));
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
                      <ul className="space-y-1.5 text-xs">
                        {imageRates.map((rate, idx) => (
                          <li
                            key={`${rate.metric}-${rate.unit}-${idx}`}
                            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[var(--pb-border)] pb-1 last:border-b-0 last:pb-0"
                          >
                            <span className="text-[var(--pb-ink-secondary)]">
                              <span className="font-medium text-[var(--pb-ink)]">{rate.metric}</span>
                              {rate.pricingTier ? (
                                <span className="ml-1.5 text-[11px] text-[var(--pb-ink-muted)]">
                                  ({rate.pricingTier})
                                </span>
                              ) : null}
                            </span>
                            <span className="font-mono font-semibold text-[var(--pb-ink)] tabular-nums whitespace-nowrap">
                              {formatPricingRate(rate.amountUsd, {
                                suffix: ` ${formatStructuredUnitSuffix(rate.unit)}`,
                              })}
                              {rate.status === 'estimated' ? (
                                <span className="ml-1.5 font-sans text-[10px] font-medium text-[var(--pb-estimated)]">
                                  Est.
                                </span>
                              ) : null}
                            </span>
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

      {/* Group B: Image-Modality Models Without Structured Per-Image Schedules */}
      {unscheduledImageModels.length > 0 ? (
        <section aria-labelledby="image-unscheduled-heading" className="space-y-3">
          <div className="space-y-1">
            <h2 id="image-unscheduled-heading" className="text-base font-semibold text-[var(--pb-ink)]">
              Image-Modality Models Without Per-Image Schedules ({unscheduledImageModels.length})
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Legacy or token-only image-generation entries with no published per-image or per-megapixel schedule in the current catalog.
            </p>
          </div>

          <PricingTableRegion label="Image-modality models without structured per-image schedules">
            <table className="pb-pricing-table">
              <thead>
                <tr>
                  <th scope="col" className="min-w-[200px]">Model &amp; Provider</th>
                  <th scope="col">Lifecycle</th>
                  <th scope="col" className="text-right">Recorded Input</th>
                  <th scope="col" className="text-right">Recorded Output</th>
                  <th scope="col">Per-Image Schedule</th>
                  <th scope="col">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {unscheduledImageModels.map(({ model: m, evidence }) => (
                  <tr key={m.id}>
                    <th scope="row" className="font-normal text-left">
                      <div className="flex items-center gap-2">
                        <span className="pb-logo-chip-inline inline-flex shrink-0">
                          <ProviderLogo
                            provider={m.provider}
                            providerSlug={m.providerSlug}
                            modelId={m.id}
                            modelName={m.name}
                            modelSlug={m.slug}
                            size="sm"
                          />
                        </span>
                        <div>
                          <Link
                            prefetch={false}
                            href={`/models/${m.slug}`}
                            className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                          >
                            {m.name}
                          </Link>
                          <div className="text-[11px] text-[var(--pb-ink-muted)]">{m.provider}</div>
                        </div>
                      </div>
                    </th>
                    <td>
                      {m.lifecycleStatus === 'Active' ? (
                        <span className="pb-ev-badge pb-ev-verified">Active</span>
                      ) : (
                        <PricingEvidenceBadge status={m.lifecycleStatus} compact />
                      )}
                    </td>
                    <td>
                      <PricingRateCell value={m.inputPer1M} unit={m.pricingUnit} />
                    </td>
                    <td>
                      <PricingRateCell value={m.outputPer1M} unit={m.pricingUnit} />
                    </td>
                    <td className="text-xs text-[var(--pb-ink-muted)]">
                      Unavailable — not published in structured schedule
                    </td>
                    <td>
                      <PricingEvidenceBadge
                        status={evidence.fields.pricing.verificationStatus}
                        date={evidence.fields.pricing.verificationDate}
                        sourceUrl={evidence.fields.pricing.sourceUrl}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PricingTableRegion>
        </section>
      ) : null}

      {/* Group C: Vision & Multimodal Token-Billed Models */}
      <section aria-labelledby="vision-token-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="vision-token-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Vision &amp; Multimodal Models — Token-Billed ({tokenVisionModels.length})
          </h2>
          <p className="text-xs text-[var(--pb-ink-muted)]">
            Multimodal models that accept image inputs and bill strictly per 1M tokens. Per-image generation pricing is not applicable.
          </p>
        </div>

        <PricingTableRegion label="Token-billed vision and multimodal models pricing table">
          <table className="pb-pricing-table">
            <thead>
              <tr>
                <th scope="col" className="min-w-[200px]">Model &amp; Provider</th>
                <th scope="col" className="text-right whitespace-nowrap">Input Rate</th>
                <th scope="col" className="text-right whitespace-nowrap">Output Rate</th>
                <th scope="col" className="text-right whitespace-nowrap">Context</th>
                <th scope="col" className="whitespace-nowrap">Billing Type</th>
                <th scope="col">Evidence</th>
                <th scope="col" className="text-right whitespace-nowrap">Cost</th>
              </tr>
            </thead>
            <tbody>
              {tokenVisionModels.map(({ model: m, evidence }) => (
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
                          {m.lifecycleStatus && m.lifecycleStatus !== 'Active' ? (
                            <span className="ml-1.5 font-medium text-[var(--pb-danger)]">
                              · {m.lifecycleStatus}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </th>
                  <td>
                    <PricingRateCell value={m.inputPer1M} unit={m.pricingUnit} />
                  </td>
                  <td>
                    <PricingRateCell value={m.outputPer1M} unit={m.pricingUnit} />
                  </td>
                  <td className="text-right font-mono text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
                    {m.contextWindow ?? 'Unavailable'}
                  </td>
                  <td className="text-xs text-[var(--pb-ink-muted)] whitespace-nowrap">
                    Billed by token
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
                      href={`/cost/${encodeURIComponent(m.slug)}`}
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

      <PricingMethodologySection title="Multimodal Token vs. Per-Image Billing">
        <p>
          Vision-language models convert image inputs into tokens billed at standard per-1M rates. Dedicated
          image generation models are grouped separately by their published unit (per image, per megapixel,
          or per 1M image output tokens). Use the{' '}
          <Link prefetch={false} href="/tools/image-cost-calculator" className="pb-pricing-link">
            Image Generation Cost Calculator
          </Link>
          , compare{' '}
          <Link prefetch={false} href="/pricing/video-models" className="pb-pricing-link">
            Video Model Pricing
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
