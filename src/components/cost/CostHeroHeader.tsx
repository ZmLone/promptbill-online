import Link from 'next/link';
import { ModelStatusBadge } from '@/components/ModelStatusBadge';
import { formatPricingRate, formatPricingUnitLabel } from '@/lib/pricingDisplay';
import type { CatalogModel } from '@/lib/catalog';
import type { ModelCostAnalysis } from '@/lib/modelCostAnalysis';

export interface CostHeroHeaderProps {
  model: CatalogModel;
  providerName: string;
  providerSlug: string;
  canLinkProvider: boolean;
  lifecycleLabel: string;
  isNonActiveFreeOffer: boolean;
  successor: CatalogModel | null;
  scheduledPricingNotice?: { effectiveDate: string; summary: string } | null;
  lifecycleNotice?: { kind: 'confirmed_shutdown' | 'earliest_retirement'; date: string } | null;
  summaryText: string;
  analysis: ModelCostAnalysis;
  inRate: number | null;
  outRate: number | null;
  cachedRate: number | null;
  sourceTier: string | null | undefined;
}

export function CostHeroHeader({
  model,
  providerName,
  providerSlug,
  canLinkProvider,
  lifecycleLabel,
  isNonActiveFreeOffer,
  successor,
  scheduledPricingNotice,
  lifecycleNotice,
  summaryText,
  analysis,
  inRate,
  outRate,
  cachedRate,
  sourceTier,
}: CostHeroHeaderProps) {
  const isStructured = analysis.pricingMode === 'structured_multimodal';
  const isNonGen = analysis.pricingMode === 'token_single_pass';
  const isTokenGen = analysis.pricingMode === 'token_generative';

  const unitLabel = isStructured
    ? 'Structured unit pricing'
    : formatPricingUnitLabel(model.pricingUnit ?? 'per_1m_tokens');

  return (
    <header className="pb-pricing-header space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pb-pricing-eyebrow">API Cost Analysis</span>
          <span aria-hidden="true" className="text-[var(--pb-border-strong)]">·</span>
          {canLinkProvider ? (
            <Link
              prefetch={false}
              href={`/providers/${providerSlug}`}
              className="text-xs font-medium text-[var(--pb-ink-secondary)] underline underline-offset-2 hover:text-[var(--pb-ink)]"
            >
              {providerName}
            </Link>
          ) : (
            <span className="text-xs font-medium text-[var(--pb-ink-secondary)]">{providerName}</span>
          )}
          <ModelStatusBadge record={model} />
        </div>

        <h1
          data-hero-heading="true"
          className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pb-ink)]"
        >
          {model.name} API Pricing &amp; Cost Analysis
        </h1>

        <div className="pb-pricing-meta">
          <span>{model.modality ? `${model.modality} modality` : 'Modality unrecorded'}</span>
          <span>{unitLabel}</span>
          {model.contextWindow ? <span>{model.contextWindow} context</span> : null}
        </div>
      </div>

      {isNonActiveFreeOffer ? (
        <div role="note" className="pb-pricing-callout pb-pricing-callout-warn">
          <strong className="font-semibold text-[var(--pb-ink)]">
            Historical free offer ({lifecycleLabel}):
          </strong>{' '}
          {model.name} is no longer listed as an active free tier. Historical $0.00 pricing is
          preserved for reference only—verify current provider availability or choose an active
          alternative below.
        </div>
      ) : null}

      {successor ? (
        <div role="note" className="pb-pricing-callout pb-pricing-callout-warn">
          This model has a newer tracked successor:{' '}
          <Link prefetch={false} href={`/models/${successor.slug}`} className="pb-pricing-link font-semibold">
            {successor.name}
          </Link>{' '}
          (
          <Link prefetch={false} href={`/cost/${successor.slug}`} className="pb-pricing-link">
            compare cost page
          </Link>
          ). Historical rates for {model.name} remain documented below.
        </div>
      ) : null}

      {lifecycleNotice ? (
        <div
          role="note"
          className={`pb-pricing-callout${lifecycleNotice.kind === 'confirmed_shutdown' ? ' pb-pricing-callout-warn' : ''}`}
        >
          {lifecycleNotice.kind === 'confirmed_shutdown' ? (
            <>
              <strong className="font-semibold text-[var(--pb-ink)]">
                Confirmed retirement date ({lifecycleNotice.date}):
              </strong>{' '}
              Provider deprecation docs record a scheduled shutdown date for {model.name}.{' '}
            </>
          ) : (
            <>
              <strong className="font-semibold text-[var(--pb-ink)]">
                Earliest possible retirement ({lifecycleNotice.date}):
              </strong>{' '}
              Provider policy guarantees {model.name} will not be retired sooner than{' '}
              <span className="tabular-nums">{lifecycleNotice.date}</span> (not a confirmed shutdown
              date).{' '}
            </>
          )}
          <Link
            prefetch={false}
            href={`/models/${model.slug}#lifecycle-deployment`}
            className="pb-pricing-link font-medium"
          >
            View lifecycle timeline
          </Link>
          .
        </div>
      ) : null}

      {scheduledPricingNotice ? (
        <div role="note" className="pb-pricing-callout">
          <strong className="font-semibold text-[var(--pb-ink)]">
            Scheduled pricing change ({scheduledPricingNotice.effectiveDate}):
          </strong>{' '}
          {scheduledPricingNotice.summary}{' '}
          <Link
            prefetch={false}
            href={`/models/${model.slug}#pricing-schedules`}
            className="pb-pricing-link font-medium"
          >
            View full pricing schedule
          </Link>
          .
        </div>
      ) : null}

      <p
        data-key-facts="true"
        className="max-w-3xl text-sm leading-relaxed text-[var(--pb-ink-secondary)]"
      >
        {summaryText}
      </p>

      {isStructured ? (
        <div className="pb-gen-kpi-grid">
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Billing Model</div>
            <div className="pb-gen-kpi-value capitalize font-sans">
              {analysis.structuredExamples[0]?.category ?? model.modality}
            </div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Tracked Rate Rows</div>
            <div className="pb-gen-kpi-value">{analysis.structuredExamples.length}</div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Starting Unit Rate</div>
            <div className="pb-gen-kpi-value text-[var(--pb-verified)]">
              {analysis.structuredExamples[0]
                ? formatPricingRate(analysis.structuredExamples[0].amountUsd)
                : 'Unavailable'}
            </div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Pricing Source Tier</div>
            <div className="pb-gen-kpi-value font-sans text-sm">
              {sourceTier === 'primary'
                ? 'Primary Official'
                : sourceTier === 'secondary'
                ? 'Secondary Feed'
                : 'Unclassified'}
            </div>
          </div>
        </div>
      ) : (
        <div className="pb-gen-kpi-grid">
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Input / 1M</div>
            <div className="pb-gen-kpi-value">
              {formatPricingRate(inRate)}
              {inRate === 0 ? (
                <span className="ml-1.5 font-sans text-[11px] font-medium text-[var(--pb-accent-text)]">
                  Free
                </span>
              ) : null}
            </div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">Output / 1M</div>
            <div className="pb-gen-kpi-value">
              {isNonGen ? (
                <span className="font-sans text-sm font-medium text-[var(--pb-ink-secondary)]">
                  Single-pass
                </span>
              ) : (
                <>
                  {formatPricingRate(outRate)}
                  {outRate === 0 ? (
                    <span className="ml-1.5 font-sans text-[11px] font-medium text-[var(--pb-accent-text)]">
                      Free
                    </span>
                  ) : null}
                </>
              )}
            </div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">
              {isNonGen ? 'Effective / 1M' : '3:1 Blended / 1M'}
            </div>
            <div className="pb-gen-kpi-value text-[var(--pb-verified)]">
              {formatPricingRate(analysis.blended3to1)}
            </div>
          </div>
          <div className="pb-gen-kpi">
            <div className="pb-gen-kpi-label">
              {isTokenGen && analysis.scorePerDollar !== null
                ? 'Score/$ (1K std reqs)'
                : 'Cached Input / 1M'}
            </div>
            <div className="pb-gen-kpi-value">
              {isTokenGen && analysis.scorePerDollar !== null
                ? analysis.scorePerDollar.toFixed(1)
                : formatPricingRate(cachedRate)}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
