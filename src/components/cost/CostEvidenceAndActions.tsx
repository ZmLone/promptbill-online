import Link from 'next/link';
import { PricingEvidenceBadge } from '@/components/pricing/PricingPrimitives';
import { buildCrossToolUrl } from '@/lib/calculatorShare';

export interface CostEvidenceAndActionsProps {
  modelSlug: string;
  modelName: string;
  pricingStatus: string;
  pricingVerificationStatusLabel: string;
  sourceTierLabel: string;
  verificationDate: string | null | undefined;
  sourceUrl: string | null | undefined;
  notes: string | null | undefined;
  benchmarkStatus: string;
  benchmarkMissingCitation: boolean;
  speedStatus: string;
  speedMissingCitation: boolean;
  limitations: string[];
  compatibleRoutes: Array<{ id: string; path: string; shortLabel: string }>;
}

export function CostEvidenceAndActions({
  modelSlug,
  modelName,
  pricingStatus,
  pricingVerificationStatusLabel,
  sourceTierLabel,
  verificationDate,
  sourceUrl,
  notes,
  benchmarkStatus,
  benchmarkMissingCitation,
  speedStatus,
  speedMissingCitation,
  limitations,
  compatibleRoutes,
}: CostEvidenceAndActionsProps) {
  return (
    <>
      <section aria-labelledby="sources-heading" className="space-y-3">
        <h2 id="sources-heading" className="text-base font-semibold text-[var(--pb-ink)]">
          Pricing Sources, Verification &amp; Limitations
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
          <div className="pb-pricing-panel p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Pricing Provenance
              </span>
              <PricingEvidenceBadge status={pricingStatus} compact />
            </div>
            <div className="text-[var(--pb-ink-secondary)]">
              <strong className="text-[var(--pb-ink)]">Status:</strong>{' '}
              {pricingVerificationStatusLabel}
            </div>
            <div className="text-[var(--pb-ink-secondary)]">
              <strong className="text-[var(--pb-ink)]">Source tier:</strong> {sourceTierLabel}
            </div>
            <div className="text-[var(--pb-ink-secondary)]">
              <strong className="text-[var(--pb-ink)]">Last checked:</strong>{' '}
              <span className="tabular-nums">{verificationDate ?? 'Not recorded'}</span>
            </div>
            {sourceUrl ? (
              <div className="break-all text-[var(--pb-ink-secondary)]">
                <strong className="text-[var(--pb-ink)]">Source URL:</strong>{' '}
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pb-pricing-link"
                >
                  {sourceUrl} ↗
                </a>
              </div>
            ) : (
              <div className="text-[var(--pb-ink-muted)]">
                No external pricing source URL recorded.
              </div>
            )}
            {notes ? (
              <div className="text-[var(--pb-ink-muted)]">Note: {notes}</div>
            ) : null}
            <div className="pt-2 border-t border-[var(--pb-border)] text-[11px] text-[var(--pb-ink-muted)]">
              Benchmark status:{' '}
              <span className="font-medium capitalize text-[var(--pb-ink-secondary)]">
                {benchmarkStatus}
              </span>
              {benchmarkMissingCitation ? ' (no external citation URL)' : ''}
              {' · '}Speed status:{' '}
              <span className="font-medium capitalize text-[var(--pb-ink-secondary)]">
                {speedStatus}
              </span>
              {speedMissingCitation ? ' (no external citation URL)' : ''}
            </div>
          </div>

          <div className="pb-pricing-panel p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
              Key Assumptions &amp; Limitations
            </div>
            <ul className="list-disc pl-4 space-y-1.5 text-[var(--pb-ink-secondary)]">
              {limitations.map((lim, idx) => (
                <li key={idx}>{lim}</li>
              ))}
            </ul>
            <div className="pt-1 text-[11px] text-[var(--pb-ink-muted)]">
              See our{' '}
              <Link prefetch={false} href="/methodology" className="pb-pricing-link font-medium">
                Methodology &amp; Verification Policy
              </Link>{' '}
              for exact formula definitions and source tier rules.
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="actions-heading" className="pb-pricing-panel p-4 sm:p-5 space-y-4">
        <h2 id="actions-heading" className="sr-only">
          Calculators and related destinations for {modelName}
        </h2>

        {compatibleRoutes.length > 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
              Open {modelName} in interactive calculators
            </div>
            <div className="flex flex-wrap gap-2">
              {compatibleRoutes.map((route) => (
                <Link
                  key={route.id}
                  href={buildCrossToolUrl(route.path, modelSlug)}
                  prefetch={false}
                  className="pb-gen-btn-secondary !min-h-9 !text-xs"
                >
                  {route.shortLabel} →
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Link
            prefetch={false}
            href={`/models/${modelSlug}`}
            className="pb-gen-btn-primary"
          >
            Full {modelName} Benchmark &amp; Specs →
          </Link>
          <Link
            prefetch={false}
            href={`/alternatives/${modelSlug}`}
            className="pb-gen-btn-secondary"
          >
            {modelName} Alternatives
          </Link>
          <Link prefetch={false} href="/tools/token-counter" className="pb-gen-btn-secondary">
            Interactive Token Counter
          </Link>
          <Link
            prefetch={false}
            href={`/compare?a=${encodeURIComponent(modelSlug)}`}
            className="pb-gen-btn-secondary"
          >
            Compare Models Side by Side
          </Link>
          <Link prefetch={false} href="/leaderboard" className="pb-gen-btn-secondary">
            View Leaderboard →
          </Link>
          <Link prefetch={false} href="/models" className="pb-gen-btn-secondary">
            All Models →
          </Link>
        </div>
      </section>
    </>
  );
}
