import Link from 'next/link';
import { PricingTableRegion } from '@/components/pricing/PricingPrimitives';
import { formatPricingRate } from '@/lib/pricingDisplay';
import { normalizeProvider } from '@/lib/taxonomy';
import { comparisonLink } from '@/lib/comparisonLinks';
import {
  COMPARISON_STANDARD_WORKLOAD,
  type CostAlternativeComparison,
} from '@/lib/modelCostAnalysis';

export interface CostAlternativesSectionProps {
  modelSlug: string;
  modelName: string;
  altComparisons: CostAlternativeComparison[];
  reportSlugSet: Set<string>;
}

export function CostAlternativesSection({
  modelSlug,
  modelName,
  altComparisons,
  reportSlugSet,
}: CostAlternativesSectionProps) {
  if (altComparisons.length === 0) return null;

  return (
    <section aria-labelledby="alternatives-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="alternatives-heading" className="text-base font-semibold text-[var(--pb-ink)]">
          Compare {modelName} Against Alternative Models
        </h2>
        <p className="text-xs text-[var(--pb-ink-muted)]">
          Side-by-side pricing using the same uncached 30-day baseline (
          {COMPARISON_STANDARD_WORKLOAD.callsPerDay.toLocaleString('en-US')} calls/day ·{' '}
          {COMPARISON_STANDARD_WORKLOAD.inputTokensPerCall.toLocaleString('en-US')} in /{' '}
          {COMPARISON_STANDARD_WORKLOAD.outputTokensPerCall.toLocaleString('en-US')} out). Score/$
          reflects the canonical 1,000-call workload efficiency metric.
        </p>
      </div>

      <PricingTableRegion label={`${modelName} alternative cost comparison table`}>
        <table className="pb-pricing-table">
          <thead>
            <tr>
              <th scope="col" className="min-w-[200px]">Alternative Model</th>
              <th scope="col" className="whitespace-nowrap">Context</th>
              <th scope="col" className="text-right whitespace-nowrap">3:1 Blended / 1M</th>
              <th scope="col" className="text-right whitespace-nowrap">Est. 30-Day Bill</th>
              <th scope="col" className="text-right whitespace-nowrap">Score/$</th>
              <th scope="col" className="text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            {altComparisons.map((alt) => (
              <tr key={alt.slug}>
                <th scope="row" className="text-left font-normal">
                  <Link
                    prefetch={false}
                    href={`/cost/${alt.slug}`}
                    className="pb-pricing-link font-semibold"
                  >
                    {alt.name}
                  </Link>
                  <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                    {normalizeProvider(alt.provider).name}
                    {alt.hasCache ? ' · Cache' : ''}
                    {alt.hasBatch ? ' · Batch' : ''}
                    {alt.samePricingAsTarget ? ' · Same headline rate' : ''}
                  </div>
                </th>
                <td className="font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                  {alt.contextWindow ?? 'Unavailable'}
                </td>
                <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink)]">
                  {formatPricingRate(alt.blended3to1)}
                </td>
                <td className="text-right font-mono tabular-nums whitespace-nowrap">
                  <div className="font-semibold text-[var(--pb-ink)]">
                    {formatPricingRate(alt.standardMonthlyCost, { compactLarge: true })}
                  </div>
                  {alt.deltaPercent !== null ? (
                    <div className="font-sans text-[10px] text-[var(--pb-ink-muted)]">
                      {alt.deltaPercent === 0
                        ? 'Same cost'
                        : `${alt.deltaPercent > 0 ? '+' : ''}${alt.deltaPercent}% vs target`}
                    </div>
                  ) : null}
                </td>
                <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                  {alt.scorePerDollar !== null ? alt.scorePerDollar.toFixed(1) : 'Unavailable'}
                </td>
                <td className="text-right whitespace-nowrap">
                  <Link
                    prefetch={false}
                    href={comparisonLink(reportSlugSet, modelSlug, alt.slug)}
                    className="pb-gen-btn-secondary !min-h-8 !px-2.5 !text-xs"
                  >
                    Compare →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </PricingTableRegion>
    </section>
  );
}
