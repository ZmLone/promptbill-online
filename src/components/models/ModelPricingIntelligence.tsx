import { formatTokenPrice } from '@/lib/formatPrice';
import type {
  ModelIntelligenceProfile,
  QuoteBand,
  RouterTariff,
} from '@/lib/modelProfileServer';

function fmtRate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value === 0) return '$0 (Free)';
  return formatTokenPrice(value);
}

function fmtRouterUnitPrice(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '—';
  const num = Number(raw);
  if (!Number.isFinite(num)) return '—';
  if (num < 0) return 'Variable';
  return fmtRate(num * 1e6);
}

function formatBandBoundary(band: QuoteBand, nextBand?: QuoteBand): string {
  if (band.above === 0) {
    if (!nextBand) return 'All request lengths';
    const max = nextBand.inclusive ? nextBand.above - 1 : nextBand.above;
    return `≤ ${max.toLocaleString('en-US')} tokens`;
  }
  const op = band.inclusive ? '≥' : '>';
  if (!nextBand) return `${op} ${band.above.toLocaleString('en-US')} tokens`;
  const max = nextBand.inclusive ? nextBand.above - 1 : nextBand.above;
  return `${op} ${band.above.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}`;
}

function formatWriteTtls(writes?: Record<string, number>): string {
  if (!writes || Object.keys(writes).length === 0) return '—';
  return Object.entries(writes)
    .map(([ttl, rate]) => `${ttl}: ${fmtRate(rate)}`)
    .join(' · ');
}

function formatUnitLabel(unit: string): string {
  return unit.replace(/^per_/, 'per ').replaceAll('_', ' ');
}

function renderBandTable(bands: QuoteBand[], label: string) {
  return (
    <div role="region" tabIndex={0} aria-label={label} className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
      <table className="w-full min-w-[560px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
            <th className="px-3.5 py-2.5">Prompt Band</th>
            <th className="px-3.5 py-2.5 text-right">Input / 1M</th>
            <th className="px-3.5 py-2.5 text-right">Cache Read / 1M</th>
            <th className="px-3.5 py-2.5 text-right">Cache Write / 1M</th>
            <th className="px-3.5 py-2.5 text-right">Output / 1M</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--pb-border-hairline)]">
          {bands.map((b, i) => (
            <tr key={`${label}-${b.above}`}>
              <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">
                {formatBandBoundary(b, bands[i + 1])}
              </td>
              <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                {fmtRate(b.input)}
              </td>
              <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                {fmtRate(b.read)}
              </td>
              <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                {formatWriteTtls(b.writes)}
              </td>
              <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                {fmtRate(b.output)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function tariffHasOverrides(tariff?: RouterTariff | null): boolean {
  return Boolean(tariff?.overrides && tariff.overrides.length > 0);
}

export function ModelPricingIntelligence({
  profile,
}: {
  profile: ModelIntelligenceProfile;
}) {
  const quote = profile.direct?.quote;
  const scheduled = quote?.scheduledQuotes ?? [];
  const timeWindows = profile.direct?.timeWindows ?? [];
  const regional = profile.direct?.regionalOffers ?? [];
  const unitOffers = profile.unitOffers ?? [];
  const routes = profile.routes ?? [];
  const routerOverrides = profile.router?.tariff?.overrides ?? [];
  const rateClaims = profile.claims.filter((c) => c.field.startsWith('rate.'));

  const hasContent =
    Boolean(quote) ||
    scheduled.length > 0 ||
    timeWindows.length > 0 ||
    regional.length > 0 ||
    unitOffers.length > 0 ||
    rateClaims.length > 0 ||
    routes.length > 0 ||
    routerOverrides.length > 0 ||
    Boolean(profile.router?.variableRate);

  if (!hasContent) return null;

  return (
    <section
      id="pricing-schedules"
      className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="pb-eyebrow">Verified Pricing Schedules</p>
          <h2 className="pb-h3 mt-1 text-lg sm:text-xl">
            Official Rates, Tiers &amp; Conditional Pricing
          </h2>
        </div>
        <span className="pb-mono text-[11px] text-[var(--pb-ink-muted)]">
          Observed {profile.observed} · USD
        </span>
      </div>

      {/* Scheduled Future Rate Changes (high visibility!) */}
      {scheduled.length > 0 ? (
        <div
          role="note"
          className="rounded-[var(--pb-radius-md)] border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-[var(--pb-estimated)]">
              Scheduled pricing change{scheduled.length === 1 ? '' : 's'}
            </p>
            <a
              href={scheduled[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="pb-link text-xs"
            >
              Official pricing notice ↗
            </a>
          </div>
          {scheduled.map((s) => (
            <div key={s.effectiveFrom} className="space-y-2">
              <p className="text-xs text-[var(--pb-ink-secondary)]">
                Effective <strong className="pb-mono text-[var(--pb-ink)]">{s.effectiveFrom}</strong>
                {s.until ? ` through ${s.until}` : ''} — standard schedule below replaces prior rates.
              </p>
              {renderBandTable(s.standard, `Standard rates from ${s.effectiveFrom}`)}
            </div>
          ))}
        </div>
      ) : null}

      {/* Official Direct Text Quote */}
      {quote ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
              Official Direct API Schedule (Standard)
            </h3>
            <a
              href={quote.url}
              target="_blank"
              rel="noopener noreferrer"
              className="pb-link text-xs"
            >
              Direct pricing docs ↗
            </a>
          </div>
          {renderBandTable(quote.standard, 'Standard direct rates')}
          <p className="text-[11px] text-[var(--pb-ink-muted)]">
            Direct API text only ({quote.scope}); excludes tools, cache storage, taxes, and third-party router fees.
            {quote.validThrough ? ` Current listed schedule valid through ${quote.validThrough}.` : ''}
          </p>

          {quote.batch && quote.batch.length > 0 ? (
            <div className="space-y-2 pt-1">
              <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
                Official Batch API Schedule
              </h3>
              {renderBandTable(quote.batch, 'Batch direct rates')}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Native Unit Offers (Image / Video / Audio / Embeddings) */}
      {unitOffers.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            Native Unit Pricing Schedule
          </h3>
          <div role="region" tabIndex={0} aria-label="Native unit pricing" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Metric / Deliverable</th>
                  <th className="px-3.5 py-2.5">Tier</th>
                  <th className="px-3.5 py-2.5 text-right">Rate (USD)</th>
                  <th className="px-3.5 py-2.5">Effective</th>
                  <th className="px-3.5 py-2.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {unitOffers.map((offer) => (
                  <tr key={offer.index}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">
                      {offer.metric}
                      {offer.conditions ? (
                        <span className="mt-0.5 block text-[11px] font-normal text-[var(--pb-ink-muted)]">
                          {Array.isArray(offer.conditions)
                            ? offer.conditions
                                .map((c) =>
                                  typeof c === 'string' ? c : (c?.label ?? c?.kind ?? ''),
                                )
                                .filter(Boolean)
                                .join(' · ')
                            : typeof offer.conditions === 'string'
                              ? offer.conditions
                              : null}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">{offer.tier}</td>
                    <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                      {fmtRate(offer.amount)}{' '}
                      <span className="font-sans text-[11px] font-normal text-[var(--pb-ink-muted)]">
                        {formatUnitLabel(offer.unit)}
                      </span>
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-[var(--pb-ink-muted)]">
                      {offer.from}
                      {offer.until ? ` → ${offer.until}` : ''}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <a
                        href={offer.source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link whitespace-nowrap"
                      >
                        Ref ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Peak / Off-Peak UTC Windows */}
      {timeWindows.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            Peak &amp; Off-Peak UTC Pricing Windows
          </h3>
          <div role="region" tabIndex={0} aria-label="Peak and off-peak windows" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Window</th>
                  <th className="px-3.5 py-2.5">UTC Hours</th>
                  <th className="px-3.5 py-2.5">Schedule / Exclusions</th>
                  <th className="px-3.5 py-2.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {timeWindows.map((w) => (
                  <tr key={w.name}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">{w.name}</td>
                    <td className="pb-mono px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">
                      {w.utcRanges.join(', ')}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">{w.days}</td>
                    <td className="px-3.5 py-2.5 text-right">
                      <a
                        href={w.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link"
                      >
                        Docs ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Regional & Service-Tier Offers */}
      {regional.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            Regional, Sovereign &amp; Service-Tier Offers
          </h3>
          <div role="region" tabIndex={0} aria-label="Regional and service-tier offers" className="pb-scroll-x relative rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3.5 py-2.5">Region / Offer</th>
                  <th className="px-3.5 py-2.5">Service Tier</th>
                  <th className="px-3.5 py-2.5 text-right">Input / 1M</th>
                  <th className="px-3.5 py-2.5 text-right">Cache Read / 1M</th>
                  <th className="px-3.5 py-2.5 text-right">Output / 1M</th>
                  <th className="px-3.5 py-2.5 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {regional.map((o) => (
                  <tr key={`${o.region}-${o.serviceTier ?? 'std'}`}>
                    <td className="px-3.5 py-2.5 font-medium text-[var(--pb-ink)]">{o.region}</td>
                    <td className="px-3.5 py-2.5 text-[var(--pb-ink-secondary)]">
                      {o.serviceTier ?? 'Standard'}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                      {fmtRate(o.input)}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-right text-[var(--pb-ink-secondary)]">
                      {fmtRate(o.read)}
                    </td>
                    <td className="pb-mono px-3.5 py-2.5 text-right font-semibold text-[var(--pb-ink)]">
                      {fmtRate(o.output)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <a
                        href={o.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link"
                      >
                        Ref ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* Variable meta-router notice */}
      {profile.router?.variableRate ? (
        <div
          role="note"
          className="rounded-[var(--pb-radius-md)] border border-[var(--pb-info-border)] bg-[var(--pb-info-soft)] p-3.5 text-xs text-[var(--pb-ink-secondary)]"
        >
          <strong className="text-[var(--pb-info)]">Dynamic router pricing:</strong> This endpoint
          routes requests to different underlying models depending on prompt/policy, so there is no
          single fixed token price. Check the selected model&apos;s rate for deterministic quotes.
        </div>
      ) : null}

      {/* Additional Scoped Publisher Assertions (Peak/Off-peak rates, Z.ai/MiniMax direct vs router, cache storage) */}
      {rateClaims.length > 0 ? (
        <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--pb-ink)]">
            Additional verified pricing disclosures ({rateClaims.length} scoped{' '}
            {rateClaims.length === 1 ? 'rate' : 'rates'})
          </summary>
          <div role="region" tabIndex={0} aria-label="Additional pricing disclosures" className="pb-scroll-x relative mt-3 rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface)]">
            <table className="w-full min-w-[580px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2">Condition / Scope</th>
                  <th className="px-3 py-2">Endpoint</th>
                  <th className="px-3 py-2 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                {rateClaims.map((c, idx) => (
                  <tr key={`${c.field}-${c.condition ?? ''}-${idx}`}>
                    <td className="pb-mono px-3 py-2 text-[var(--pb-ink)]">
                      {c.field.replace(/^rate\./, '')}
                    </td>
                    <td className="pb-mono px-3 py-2 text-right font-semibold text-[var(--pb-ink)]">
                      {typeof c.value === 'number' ? fmtRate(c.value) : String(c.value ?? '—')}
                      {c.unit === 'token-million-hour' ? (
                        <span className="font-sans text-[10px] font-normal text-[var(--pb-ink-muted)]">
                          {' '}
                          / 1M·hr
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-[var(--pb-ink-secondary)]">
                      {c.condition ?? 'Standard'}
                    </td>
                    <td className="pb-mono px-3 py-2 text-[var(--pb-ink-muted)]">{c.endpoint}</td>
                    <td className="px-3 py-2 text-right">
                      <a
                        href={c.source}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pb-link"
                      >
                        Ref ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      {/* Router conditional overrides & per-provider route snapshots */}
      {(tariffHasOverrides(profile.router?.tariff) || routes.length > 0) ? (
        <details className="rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--pb-ink)]">
            Observed router tariffs &amp; per-provider routes
            {routes.length > 0 ? ` (${routes.length} OpenRouter route${routes.length === 1 ? '' : 's'})` : ''}
          </summary>
          <p className="mt-1.5 text-[11px] text-[var(--pb-ink-muted)]">
            Third-party route observations are kept separate from official direct publisher rates.
            {profile.router ? ` Snapshot: ${profile.router.id} (${profile.router.revision}).` : ''}
          </p>

          {routerOverrides.length > 0 ? (
            <div className="mt-3 space-y-1.5">
              <p className="font-semibold text-[var(--pb-ink)]">Conditional router price bands:</p>
              <ul className="space-y-1 text-[var(--pb-ink-secondary)]">
                {routerOverrides.map((ov, i) => (
                  <li key={`${ov.kind}-${ov.boundary ?? ov.start ?? i}`} className="pb-mono text-[11px]">
                    {ov.kind}
                    {ov.boundary !== undefined ? ` > ${Number(ov.boundary).toLocaleString('en-US')}` : ''}
                    {ov.start ? ` ${ov.start}${ov.end ? `–${ov.end}` : ''}` : ''}: in{' '}
                    {fmtRouterUnitPrice(ov.prices?.prompt)} · out{' '}
                    {fmtRouterUnitPrice(ov.prices?.completion)}
                    {ov.prices?.input_cache_read !== undefined
                      ? ` · read ${fmtRouterUnitPrice(ov.prices.input_cache_read)}`
                      : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {routes.length > 0 ? (
            <div role="region" tabIndex={0} aria-label="OpenRouter route snapshots" className="pb-scroll-x relative mt-3 rounded-[var(--pb-radius-md)] border border-[var(--pb-border)] bg-[var(--pb-surface)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
                    <th className="px-3 py-2">Host / Tag</th>
                    <th className="px-3 py-2">Quant</th>
                    <th className="px-3 py-2 text-right">Context</th>
                    <th className="px-3 py-2 text-right">Max Out</th>
                    <th className="px-3 py-2 text-right">In / Out (1M)</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pb-border-hairline)]">
                  {routes.slice(0, 24).map((r) => (
                    <tr key={r.tag}>
                      <td className="px-3 py-2">
                        <span className="font-medium text-[var(--pb-ink)]">{r.host}</span>
                        <span className="pb-mono block text-[10px] text-[var(--pb-ink-muted)]">
                          {r.tag}
                        </span>
                      </td>
                      <td className="pb-mono px-3 py-2 text-[var(--pb-ink-secondary)]">
                        {r.quantization ?? '—'}
                      </td>
                      <td className="pb-mono px-3 py-2 text-right text-[var(--pb-ink-secondary)]">
                        {r.context > 0 ? r.context.toLocaleString('en-US') : '—'}
                      </td>
                      <td className="pb-mono px-3 py-2 text-right text-[var(--pb-ink-secondary)]">
                        {r.maxOutput ? r.maxOutput.toLocaleString('en-US') : '—'}
                      </td>
                      <td className="pb-mono px-3 py-2 text-right text-[var(--pb-ink)]">
                        {fmtRouterUnitPrice(r.tariff.base.prompt)} /{' '}
                        {fmtRouterUnitPrice(r.tariff.base.completion)}
                      </td>
                      <td className="px-3 py-2">
                        {r.review.length > 0 ? (
                          <span className="pb-badge-estimated">
                            Quarantined ({r.review.length})
                          </span>
                        ) : (
                          <span className="pb-badge-verified">OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {routes.length > 24 ? (
            <p className="mt-2 text-[11px] text-[var(--pb-ink-muted)]">
              Showing first 24 of {routes.length} observed routes.
            </p>
          ) : null}
        </details>
      ) : null}
    </section>
  );
}
