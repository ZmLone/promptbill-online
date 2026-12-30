import { PricingEvidenceBadge, PricingTableRegion } from '@/components/pricing/PricingPrimitives';
import { formatPricingRate, formatStructuredUnitSuffix } from '@/lib/pricingDisplay';
import type { ModelCostAnalysis } from '@/lib/modelCostAnalysis';

export interface CostBreakdownTablesProps {
  modelName: string;
  contextWindow: string | null | undefined;
  analysis: ModelCostAnalysis;
  inRate: number | null;
  outRate: number | null;
  cachedRate: number | null;
  cacheWriteRate: number | null;
  volumes: Array<{ label: string; inTok: number; outTok: number }>;
}

export function CostBreakdownTables({
  modelName,
  contextWindow,
  analysis,
  inRate,
  outRate,
  cachedRate,
  cacheWriteRate,
  volumes,
}: CostBreakdownTablesProps) {
  const isStructured = analysis.pricingMode === 'structured_multimodal';
  const isNonGen = analysis.pricingMode === 'token_single_pass';
  const isFree = analysis.pricingMode === 'token_free';
  const isTokenGen = analysis.pricingMode === 'token_generative';
  const isUnpriced = analysis.pricingMode === 'unpriced';

  return (
    <>
      {isUnpriced ? (
        <section className="pb-pricing-callout pb-pricing-callout-warn space-y-1">
          <h2 className="text-sm font-semibold text-[var(--pb-ink)]">
            Pricing Currently Unavailable
          </h2>
          <p>
            No published per-token or structured unit pricing is recorded for {modelName} in the
            current catalog. Missing rates are never treated as $0.00—check the provider link or
            review priced alternatives below.
          </p>
        </section>
      ) : null}

      {isStructured && analysis.structuredExamples.length > 0 ? (
        <section aria-labelledby="unit-schedule-heading" className="space-y-3">
          <div className="space-y-1">
            <h2
              id="unit-schedule-heading"
              className="text-base font-semibold text-[var(--pb-ink)]"
            >
              Unit-Based Cost Schedule &amp; Volume Examples
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Scaled directly from recorded structured unit rates (100, 1,000, and 10,000 billed
              units). Incompatible units are never converted into synthetic token prices.
            </p>
          </div>
          <PricingTableRegion label={`${modelName} unit-based cost schedule`}>
            <table className="pb-pricing-table">
              <thead>
                <tr>
                  <th scope="col" className="min-w-[210px]">Metric / Tier</th>
                  <th scope="col" className="text-right whitespace-nowrap">Unit Rate</th>
                  <th scope="col" className="text-right whitespace-nowrap">100 Units</th>
                  <th scope="col" className="text-right whitespace-nowrap">1,000 Units</th>
                  <th scope="col" className="text-right whitespace-nowrap">10,000 Units</th>
                  <th scope="col">Evidence</th>
                </tr>
              </thead>
              <tbody>
                {analysis.structuredExamples.map((row, idx) => (
                  <tr key={`${row.category}-${row.metric}-${idx}`}>
                    <th scope="row" className="text-left font-normal">
                      <div className="font-semibold text-[var(--pb-ink)]">{row.metric}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                        {row.pricingTier} · {row.providerHost} ({row.providerType})
                      </div>
                      {row.conditions.length > 0 ? (
                        <div className="mt-1 text-[11px] text-[var(--pb-ink-secondary)]">
                          Conditions: {row.conditions.join('; ')}
                        </div>
                      ) : null}
                    </th>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[var(--pb-ink)]">
                        {formatPricingRate(row.amountUsd)}
                      </div>
                      <div className="font-sans text-[10px] text-[var(--pb-ink-muted)]">
                        {formatStructuredUnitSuffix(row.unit) || row.unit.replace(/^per_/, '/ ').replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                      {formatPricingRate(row.cost100Units)}
                    </td>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap font-semibold text-[var(--pb-ink)]">
                      {formatPricingRate(row.cost1KUnits)}
                    </td>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                      {formatPricingRate(row.cost10KUnits)}
                    </td>
                    <td>
                      <PricingEvidenceBadge
                        status={row.status}
                        date={row.effectiveDate}
                        sourceUrl={row.sourceUrl}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PricingTableRegion>
        </section>
      ) : null}

      {(isTokenGen || isFree) && analysis.generativeScenarios.length > 0 ? (
        <section aria-labelledby="scenarios-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="scenarios-heading" className="text-base font-semibold text-[var(--pb-ink)]">
              30-Day Production Workload Cost Scenarios
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Calculated via PromptBill&apos;s canonical pricing engine across four representative
              traffic profiles (30 days/month). Caching and batch discounts apply only when recorded
              for this model.
            </p>
          </div>

          <PricingTableRegion label={`${modelName} 30-day workload cost scenarios`}>
            <table className="pb-pricing-table">
              <thead>
                <tr>
                  <th scope="col" className="min-w-[210px]">Workload Profile</th>
                  <th scope="col" className="whitespace-nowrap">Shape / Call</th>
                  <th scope="col" className="whitespace-nowrap">Volume (30d)</th>
                  <th scope="col">Discounts</th>
                  <th scope="col" className="text-right whitespace-nowrap">Cost / 1K Calls</th>
                  <th scope="col" className="text-right whitespace-nowrap">Est. 30-Day Bill</th>
                </tr>
              </thead>
              <tbody>
                {analysis.generativeScenarios.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className="text-left font-normal">
                      <div className="font-semibold text-[var(--pb-ink)]">{s.label}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                        {s.description}
                      </div>
                      {s.exceedsContextWindow ? (
                        <div className="mt-1 text-[11px] font-medium text-[var(--pb-estimated)]">
                          Exceeds documented context window
                        </div>
                      ) : null}
                    </th>
                    <td className="font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                      {s.inputTokensPerCall.toLocaleString('en-US')} in /{' '}
                      {s.outputTokensPerCall.toLocaleString('en-US')} out
                    </td>
                    <td className="font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                      <div>{s.monthlyCalls.toLocaleString('en-US')} calls</div>
                      <div className="font-sans text-[10px] text-[var(--pb-ink-muted)]">
                        {s.callsPerDay.toLocaleString('en-US')}/day
                      </div>
                    </td>
                    <td className="text-xs text-[var(--pb-ink-secondary)] whitespace-nowrap">
                      {s.cacheApplied
                        ? `${s.cacheHitPercent}% cache hit`
                        : s.batchApplied
                        ? `${s.batchPercent}% batch`
                        : 'Standard rate'}
                    </td>
                    <td className="text-right font-mono text-xs tabular-nums whitespace-nowrap text-[var(--pb-ink-secondary)]">
                      {formatPricingRate(s.costPer1KCalls)}
                    </td>
                    <td className="text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap text-[var(--pb-verified)]">
                      {formatPricingRate(s.monthlyTotalCost, { compactLarge: true })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </PricingTableRegion>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
              Reference Spend by Total Token Volume (3:1 Input/Output Ratio)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {volumes.map((v) => {
                const total =
                  inRate !== null && outRate !== null
                    ? (v.inTok * inRate + v.outTok * outRate) / 1_000_000
                    : null;
                return (
                  <div key={v.label} className="pb-pricing-panel p-4 space-y-1">
                    <div className="text-xs font-medium text-[var(--pb-ink-secondary)]">
                      {v.label}
                    </div>
                    <div className="font-mono text-xl font-semibold tabular-nums text-[var(--pb-ink)]">
                      {formatPricingRate(total)}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--pb-ink-muted)]">
                      {(v.inTok / 1_000_000).toFixed(2)}M in · {(v.outTok / 1_000_000).toFixed(2)}M out
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {isNonGen && analysis.singlePassScenarios.length > 0 ? (
        <section aria-labelledby="single-pass-heading" className="space-y-3">
          <div className="space-y-1">
            <h2 id="single-pass-heading" className="text-base font-semibold text-[var(--pb-ink)]">
              Single-Pass Corpus Volume Cost Estimates
            </h2>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Single-pass models (embeddings, rerankers, or input-only processors) bill strictly on
              input tokens with no generation charge.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {analysis.singlePassScenarios.map((item) => (
              <div key={item.id} className="pb-pricing-panel p-4 space-y-1">
                <div className="text-xs font-medium text-[var(--pb-ink-secondary)]">
                  {item.label}
                </div>
                <div className="font-mono text-xl font-semibold tabular-nums text-[var(--pb-ink)]">
                  {formatPricingRate(item.standardCost)}
                </div>
                <div className="text-[11px] text-[var(--pb-ink-muted)]">
                  {item.batchCost !== null
                    ? `Batch API est.: ${formatPricingRate(item.batchCost)} (${analysis.batchDiscountPercent}% off)`
                    : 'No batch discount recorded'}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {isTokenGen || isFree || analysis.endpointSpread.endpointCount > 1 ? (
        <section aria-labelledby="mechanics-heading" className="space-y-3">
          <h2 id="mechanics-heading" className="text-base font-semibold text-[var(--pb-ink)]">
            Pricing Mechanics &amp; Cost Levers
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
            <div className="pb-pricing-panel p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Input vs. Output Cost Balance
              </div>
              {analysis.outputToInputRatio !== null ? (
                <p className="text-[var(--pb-ink-secondary)]">
                  Output tokens are priced at{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {analysis.outputToInputRatio}×
                  </strong>{' '}
                  the input rate ({formatPricingRate(outRate)} vs. {formatPricingRate(inRate)} / 1M).
                  Output-heavy tasks such as code generation, chain-of-thought reasoning, and long
                  summaries amplify total bill variance compared with the 3:1 blended headline
                  figure.
                </p>
              ) : (
                <p className="text-[var(--pb-ink-secondary)]">
                  Standard token multiplier ratio is not applicable when input or output rate is
                  $0.00 or unavailable.
                </p>
              )}
            </div>

            <div className="pb-pricing-panel p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Prompt Caching
              </div>
              {cachedRate !== null ? (
                <p className="text-[var(--pb-ink-secondary)]">
                  Cached input reads bill at{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {formatPricingRate(cachedRate)} / 1M
                  </strong>
                  {analysis.cacheReadDiscountPercent !== null
                    ? ` (${analysis.cacheReadDiscountPercent}% below standard input)`
                    : ''}
                  {cacheWriteRate !== null
                    ? `; cache writes bill at ${formatPricingRate(cacheWriteRate)} / 1M.`
                    : '.'}{' '}
                  {analysis.cacheSavings30dExample
                    ? `In the 4K/600 RAG scenario at 70% cache hits (2,000 calls/day), read savings reduce monthly spend from ${formatPricingRate(
                        analysis.cacheSavings30dExample.baselineMonthly,
                      )} to ${formatPricingRate(analysis.cacheSavings30dExample.cachedMonthly)} (-${
                        analysis.cacheSavings30dExample.savingsPercent
                      }%).`
                    : ''}
                </p>
              ) : (
                <p className="text-[var(--pb-ink-secondary)]">
                  No separate prompt-cache read rate is recorded for {modelName} in the current
                  catalog. Repeated system prompts are modeled at full standard input pricing.
                </p>
              )}
            </div>

            <div className="pb-pricing-panel p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Asynchronous Batch API
              </div>
              {analysis.batchDiscountPercent !== null ? (
                <p className="text-[var(--pb-ink-secondary)]">
                  Batch processing carries a recorded{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {analysis.batchDiscountPercent}% discount
                  </strong>
                  .{' '}
                  {analysis.batchSavings30dExample
                    ? `At 5,000 offline calls/day (2K in / 500 out), switching to 100% batch drops monthly cost from ${formatPricingRate(
                        analysis.batchSavings30dExample.baselineMonthly,
                      )} to ${formatPricingRate(
                        analysis.batchSavings30dExample.batchMonthly,
                      )} (saving ${formatPricingRate(analysis.batchSavings30dExample.savingsUsd)}/mo).`
                    : ''}
                </p>
              ) : (
                <p className="text-[var(--pb-ink-secondary)]">
                  No Batch API discount percentage is recorded for {modelName}. Verify directly with
                  the provider if your workload can tolerate asynchronous 24-hour completion queues.
                </p>
              )}
            </div>

            <div className="pb-pricing-panel p-4 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                Long-Context Tier Rules
              </div>
              {analysis.longContext ? (
                <p className="text-[var(--pb-ink-secondary)]">
                  {analysis.longContext.thresholdInclusive ? 'Prompts at or above' : 'Prompts exceeding'}{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {analysis.longContext.thresholdLabel}
                  </strong>{' '}
                  trigger a{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {analysis.longContext.inputMultiplier}×
                  </strong>{' '}
                  input and{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {analysis.longContext.outputMultiplier}×
                  </strong>{' '}
                  output multiplier. A single{' '}
                  {analysis.longContext.exampleInputTokens.toLocaleString('en-US')}-in /{' '}
                  {analysis.longContext.exampleOutputTokens.toLocaleString('en-US')}-out call costs{' '}
                  <strong className="font-mono text-[var(--pb-ink)]">
                    {formatPricingRate(analysis.longContext.exampleSingleCallCost)}
                  </strong>{' '}
                  instead of {formatPricingRate(analysis.longContext.exampleStandardEquivalentCost)}{' '}
                  at base tier.
                </p>
              ) : (
                <p className="text-[var(--pb-ink-secondary)]">
                  {contextWindow
                    ? `Documented context window: ${contextWindow}. No tiered long-context surcharge multiplier is recorded in the catalog.`
                    : 'No tiered long-context surcharge multiplier or context-window cap is recorded in the catalog.'}
                </p>
              )}
            </div>
          </div>

          {analysis.endpointSpread.endpointCount > 1 && analysis.endpointSpread.cheapestHost ? (
            <div className="pb-pricing-callout">
              <strong className="font-semibold text-[var(--pb-ink)]">
                Multi-host pricing spread ({analysis.endpointSpread.endpointCount} endpoints):
              </strong>{' '}
              Lowest recorded 3:1 blended endpoint is{' '}
              <span className="font-mono font-semibold text-[var(--pb-ink)]">
                {analysis.endpointSpread.cheapestHost}
              </span>{' '}
              ({analysis.endpointSpread.cheapestType}) at{' '}
              <span className="font-mono font-semibold text-[var(--pb-ink)]">
                {formatPricingRate(analysis.endpointSpread.cheapestBlended3to1)} / 1M
              </span>
              {analysis.endpointSpread.officialHost &&
              analysis.endpointSpread.officialBlended3to1 !== null &&
              analysis.endpointSpread.savingsPercentVsOfficial !== null &&
              analysis.endpointSpread.savingsPercentVsOfficial > 0
                ? ` — ${analysis.endpointSpread.savingsPercentVsOfficial}% below ${
                    analysis.endpointSpread.officialHost
                  } (${formatPricingRate(
                    analysis.endpointSpread.officialBlended3to1,
                  )} / 1M). Verify latency, privacy, and quantization specs before switching hosts.`
                : '.'}
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
