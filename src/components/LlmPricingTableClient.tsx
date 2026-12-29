'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { ModelEntry } from '../lib/catalog';
import type { PricingTableModel } from '../lib/pricingTableData';
import {
  evaluateModelEndpoints,
  type EndpointSelectionMode,
} from '../lib/endpointPricing';
import {
  extractHostname,
  formatPricingRate,
  formatVerificationDate,
} from '../lib/pricingDisplay';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import { ModelStatusBadge } from './ModelStatusBadge';

type TierKey = 'all' | 'frontier' | 'workhorse' | 'economy' | 'open';
type SortKey = 'blended' | 'input' | 'output' | 'cached';

export function LlmPricingTableClient({
  models,
  defaultTier = 'all',
  hideTierPills = false,
}: {
  models: PricingTableModel[];
  defaultTier?: TierKey;
  hideTierPills?: boolean;
}) {
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');
  const [tier, setTier] = useState<TierKey>(defaultTier);
  const [provider, setProvider] = useState<string>('all');
  const [query, setQuery] = useState<string>('');
  const [cachePct, setCachePct] = useState<number>(50);
  const [outputPct, setOutputPct] = useState<number>(20);
  const [sortBy, setSortBy] = useState<SortKey>('blended');

  const [limit, setLimit] = useState(25);
  const [paidOnly, setPaidOnly] = useState(true);

  // Price each endpoint on the same 10k-token mix shown in the table.
  const quotes = useMemo(
    () =>
      new Map(
        models.map((m) => [
          m,
          evaluateModelEndpoints(m as unknown as ModelEntry, {
            inputTokensPerCall: (100 - outputPct) * 100,
            outputTokensPerCall: outputPct * 100,
            callsPerDay: 2000,
            cacheHitPercent: cachePct,
            batchPercent: 0,
          }),
        ]),
      ),
    [models, cachePct, outputPct],
  );

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m.provider) set.add(m.provider);
    }
    return ['all', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [models]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const outFrac = Math.max(0, Math.min(80, outputPct)) / 100;
    const inFrac = 1 - outFrac;
    const cacheFrac = Math.max(0, Math.min(100, cachePct)) / 100;

    return models
      .filter((m) => {
        if (provider !== 'all' && m.provider !== provider) return false;
        if (tier === 'open' && m.license !== 'Open') return false;

        const evaluated = quotes.get(m)!;
        const baseIn = (
          endpointMode === 'first-party'
            ? evaluated.firstPartyQuote
            : evaluated.cheapestQuote
        ).modelView.inputPer1M;
        if (
          tier === 'frontier' &&
          !((m.score ?? 0) >= 85 || (baseIn !== null && baseIn >= 3.0))
        ) {
          return false;
        }
        if (tier === 'workhorse' && (baseIn === null || baseIn < 0.5 || baseIn >= 3.0)) {
          return false;
        }
        if (tier === 'economy' && (baseIn === null || baseIn >= 0.5)) {
          return false;
        }

        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q) ||
          m.slug.toLowerCase().includes(q)
        );
      })
      .map((m) => {
        const evalRes = quotes.get(m)!;
        const quote =
          endpointMode === 'first-party'
            ? evalRes.firstPartyQuote
            : evalRes.cheapestQuote;

        const view = quote.modelView;
        const inRate =
          typeof view.inputPer1M === 'number' && Number.isFinite(view.inputPer1M)
            ? view.inputPer1M
            : null;
        const cachedRate =
          typeof view.cachedInputPer1M === 'number' && Number.isFinite(view.cachedInputPer1M)
            ? view.cachedInputPer1M
            : null;
        const outRate =
          typeof view.outputPer1M === 'number' && Number.isFinite(view.outputPer1M)
            ? view.outputPer1M
            : null;

        const effectiveIn =
          inRate !== null
            ? cachedRate !== null
              ? inRate * (1 - cacheFrac) + cachedRate * cacheFrac
              : inRate
            : null;

        const blendedRate =
          effectiveIn !== null && outRate !== null
            ? effectiveIn * inFrac + outRate * outFrac
            : Number.POSITIVE_INFINITY;

        const statusRaw =
          quote.endpoint.evidenceStatus ?? m.pricingProvenance?.status ?? 'Estimated';
        const statusLabel =
          statusRaw === 'Verified'
            ? 'Verified'
            : statusRaw === 'Estimated'
            ? 'Estimated'
            : 'Unavailable';

        return {
          model: m,
          host: quote.endpoint.host,
          inRate,
          cachedRate,
          outRate,
          blendedRate,
          statusRaw,
          statusLabel,
          verifiedDate: formatVerificationDate(m.pricingProvenance?.lastVerified),
          sourceHost: extractHostname(m.pricingProvenance?.sourceUrl),
          sourceUrl:
            m.pricingProvenance?.sourceUrl &&
            /^https?:\/\//i.test(m.pricingProvenance.sourceUrl.trim())
              ? m.pricingProvenance.sourceUrl.trim()
              : null,
        };
      })
      .filter(
        (row) =>
          !paidOnly ||
          (row.inRate !== null &&
            row.inRate > 0 &&
            row.outRate !== null &&
            row.outRate > 0),
      )
      .sort((a, b) => {
        const tieBreak = () =>
          a.model.name.localeCompare(b.model.name) ||
          a.model.slug.localeCompare(b.model.slug);

        if (sortBy === 'input') {
          return (
            (a.inRate ?? Number.POSITIVE_INFINITY) -
              (b.inRate ?? Number.POSITIVE_INFINITY) || tieBreak()
          );
        }
        if (sortBy === 'output') {
          return (
            (a.outRate ?? Number.POSITIVE_INFINITY) -
              (b.outRate ?? Number.POSITIVE_INFINITY) || tieBreak()
          );
        }
        if (sortBy === 'cached') {
          return (
            (a.cachedRate ?? Number.POSITIVE_INFINITY) -
              (b.cachedRate ?? Number.POSITIVE_INFINITY) || tieBreak()
          );
        }
        return a.blendedRate - b.blendedRate || tieBreak();
      });
  }, [models, quotes, provider, tier, query, cachePct, outputPct, endpointMode, sortBy, paidOnly]);

  const hasActiveFilters =
    query.trim() !== '' ||
    provider !== 'all' ||
    tier !== defaultTier ||
    !paidOnly;

  const resetFilters = () => {
    setQuery('');
    setProvider('all');
    setTier(defaultTier);
    setPaidOnly(true);
    setLimit(25);
  };

  const tierButtons: Array<{ id: TierKey; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'frontier', label: 'Frontier' },
    { id: 'workhorse', label: 'Workhorse' },
    { id: 'economy', label: 'Economy' },
    { id: 'open', label: 'Open' },
  ];

  const mixLabel = `${100 - outputPct}% in (${cachePct}% cached) + ${outputPct}% out`;

  return (
    <div className="space-y-4">
      {/* Uniform Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_210px] gap-2.5 items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(25);
          }}
          placeholder="Search model or provider..."
          aria-label="Search model or provider"
          className="sm:col-span-2 xl:col-span-1 h-11 min-w-0 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm text-[var(--pb-ink)] placeholder:text-[var(--pb-ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
        />

        <select
          aria-label="Filter by provider"
          value={provider}
          onChange={(e) => {
            setProvider(e.target.value);
            setLimit(25);
          }}
          className="h-11 min-w-0 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm text-[var(--pb-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
        >
          {providers.map((p) => (
            <option key={p} value={p}>
              {p === 'all' ? 'All Providers' : p}
            </option>
          ))}
        </select>

        <select
          aria-label="Endpoint selection mode"
          value={endpointMode}
          onChange={(e) => setEndpointMode(e.target.value as EndpointSelectionMode)}
          className="h-11 min-w-0 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm text-[var(--pb-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
        >
          <option value="cheapest">Cheapest Endpoint</option>
          <option value="first-party">First-Party API</option>
        </select>

        <select
          aria-label="Sort models"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="h-11 min-w-0 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm text-[var(--pb-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
        >
          <option value="blended">Sort: Blended / 1M</option>
          <option value="input">Sort: Input / 1M</option>
          <option value="cached">Sort: Cached / 1M</option>
          <option value="output">Sort: Output / 1M</option>
        </select>

        <div className="h-11 min-w-0 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 flex items-center justify-between text-xs text-[var(--pb-ink-secondary)]">
          <label className="flex items-center gap-1">
            <span>Cache</span>
            <select
              aria-label="Cache hit percentage"
              value={cachePct}
              onChange={(e) => setCachePct(Number(e.target.value))}
              className="bg-transparent font-mono font-semibold text-[var(--pb-ink)] focus:outline-none"
            >
              <option value={0}>0%</option>
              <option value={25}>25%</option>
              <option value={50}>50%</option>
              <option value={80}>80%</option>
            </select>
          </label>
          <span aria-hidden="true" className="text-[var(--pb-border-strong)]">/</span>
          <label className="flex items-center gap-1">
            <span>Out</span>
            <select
              aria-label="Output share percentage"
              value={outputPct}
              onChange={(e) => setOutputPct(Number(e.target.value))}
              className="bg-transparent font-mono font-semibold text-[var(--pb-ink)] focus:outline-none"
            >
              <option value={10}>10%</option>
              <option value={20}>20%</option>
              <option value={35}>35%</option>
              <option value={50}>50%</option>
            </select>
          </label>
        </div>
      </div>

      {/* Tier Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-[var(--pb-ink-secondary)]">
        {!hideTierPills ? (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pricing tier filter">
            {tierButtons.map((btn) => {
              const active = tier === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    setTier(btn.id);
                    setLimit(25);
                  }}
                  aria-pressed={active}
                  className={`rounded-full min-h-9 px-3 text-xs font-medium transition-colors cursor-pointer border ${
                    active
                      ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-[var(--pb-accent-ink)]'
                      : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink-secondary)] hover:bg-[var(--pb-surface-subtle)] hover:text-[var(--pb-ink)]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="font-medium text-[var(--pb-ink-secondary)]">
            Showing active text-token models strictly under $0.50 / 1M input (USD)
          </span>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex min-h-9 items-center gap-2 font-medium cursor-pointer text-[var(--pb-ink-secondary)]">
            <input
              type="checkbox"
              className="size-4 accent-[var(--pb-accent)]"
              checked={paidOnly}
              onChange={(event) => {
                setPaidOnly(event.target.checked);
                setLimit(25);
              }}
            />
            Paid input and output only
          </label>
          <span aria-live="polite" className="tabular-nums text-[var(--pb-ink-muted)]">
            {rows.length} {rows.length === 1 ? 'model' : 'models'} · {mixLabel}
          </span>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-[var(--pb-accent-text)] underline underline-offset-2 hover:text-[var(--pb-ink)] cursor-pointer"
            >
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {/* Uniform Table */}
      <div
        role="region"
        aria-label="LLM API pricing comparison table"
        tabIndex={0}
        className="pb-pricing-scroll overflow-x-auto table-scroll-x rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)]"
      >
        <table className="pb-pricing-table w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--pb-border-strong)] bg-[var(--pb-surface-subtle)] text-xs font-semibold text-[var(--pb-ink-secondary)]">
              <th scope="col" className="py-3 px-4 min-w-[220px]">Model &amp; Evidence</th>
              <th scope="col" className="py-3 px-3 hidden lg:table-cell">Endpoint</th>
              <th
                scope="col"
                aria-sort={sortBy === 'input' ? 'ascending' : undefined}
                className="py-3 px-3 text-right whitespace-nowrap"
              >
                Input / 1M
              </th>
              <th
                scope="col"
                aria-sort={sortBy === 'cached' ? 'ascending' : undefined}
                className="py-3 px-3 hidden sm:table-cell text-right whitespace-nowrap"
              >
                Cached / 1M
              </th>
              <th
                scope="col"
                aria-sort={sortBy === 'output' ? 'ascending' : undefined}
                className="py-3 px-3 text-right whitespace-nowrap"
              >
                Output / 1M
              </th>
              <th
                scope="col"
                aria-sort={sortBy === 'blended' ? 'ascending' : undefined}
                className="py-3 px-3 hidden md:table-cell text-right whitespace-nowrap"
              >
                <div>Blended / 1M</div>
                <div className="text-[10px] font-normal text-[var(--pb-ink-muted)]">
                  {100 - outputPct}%/{outputPct}% · {cachePct}% cache
                </div>
              </th>
              <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Context</th>
              <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pb-border)] font-mono">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 px-4 text-center font-sans text-sm text-[var(--pb-ink-muted)] space-y-3">
                  <p>No matching models found for the active filters.</p>
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex min-h-10 items-center rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-4 text-xs font-semibold text-[var(--pb-accent-text)] hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
                    >
                      Reset filters
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              rows.slice(0, limit).map(
                ({
                  model: m,
                  host,
                  inRate,
                  cachedRate,
                  outRate,
                  blendedRate,
                  statusRaw,
                  statusLabel,
                  verifiedDate,
                  sourceHost,
                  sourceUrl,
                }) => (
                  <tr key={m.id} className="align-middle hover:bg-[var(--pb-surface-subtle)]">
                    <th scope="row" className="py-3 px-4 font-sans font-normal text-left">
                      <div className="flex flex-wrap items-center gap-2">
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
                        <Link
                          prefetch={false}
                          href={`/models/${m.slug}`}
                          className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                        >
                          {m.name}
                        </Link>
                        <ModelStatusBadge record={m} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--pb-ink-muted)]">
                        {m.providerSlug ? (
                          <Link
                            prefetch={false}
                            href={`/providers/${encodeURIComponent(m.providerSlug)}`}
                            className="font-medium text-[var(--pb-ink-secondary)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
                          >
                            {m.provider}
                          </Link>
                        ) : (
                          <span>{m.provider}</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            statusRaw === 'Verified'
                              ? 'font-medium text-[var(--pb-verified)]'
                              : statusRaw === 'Estimated'
                              ? 'font-medium text-[var(--pb-estimated)]'
                              : 'font-medium text-[var(--pb-ink-muted)]'
                          }
                        >
                          {statusLabel}
                        </span>
                        {verifiedDate ? (
                          <span className="whitespace-nowrap tabular-nums">{verifiedDate}</span>
                        ) : null}
                        {sourceUrl && sourceHost ? (
                          <a
                            href={sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[var(--pb-accent-text)] underline underline-offset-2 hover:text-[var(--pb-ink)]"
                          >
                            {sourceHost}
                          </a>
                        ) : null}
                      </div>
                    </th>
                    <td className="py-3 px-3 font-sans text-xs text-[var(--pb-ink-secondary)] hidden lg:table-cell">
                      {host}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={
                          inRate === null
                            ? 'font-sans text-xs text-[var(--pb-ink-muted)]'
                            : 'text-[var(--pb-ink)]'
                        }
                      >
                        {formatPricingRate(inRate)}
                      </span>
                      {inRate === 0 ? (
                        <div className="font-sans text-[10px] font-medium text-[var(--pb-accent-text)]">
                          Free
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-right hidden sm:table-cell tabular-nums whitespace-nowrap">
                      <span
                        className={
                          cachedRate === null
                            ? 'font-sans text-xs text-[var(--pb-ink-muted)]'
                            : 'text-[var(--pb-verified)]'
                        }
                      >
                        {formatPricingRate(cachedRate)}
                      </span>
                      {cachedRate === 0 ? (
                        <div className="font-sans text-[10px] font-medium text-[var(--pb-accent-text)]">
                          Free
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={
                          outRate === null
                            ? 'font-sans text-xs text-[var(--pb-ink-muted)]'
                            : 'text-[var(--pb-ink)]'
                        }
                      >
                        {formatPricingRate(outRate)}
                      </span>
                      {outRate === 0 ? (
                        <div className="font-sans text-[10px] font-medium text-[var(--pb-accent-text)]">
                          Free
                        </div>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold hidden md:table-cell tabular-nums whitespace-nowrap">
                      <span
                        className={
                          Number.isFinite(blendedRate)
                            ? 'text-[var(--pb-ink)]'
                            : 'font-sans text-xs font-normal text-[var(--pb-ink-muted)]'
                        }
                      >
                        {Number.isFinite(blendedRate) ? formatPricingRate(blendedRate) : 'Unavailable'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
                      {m.contextWindow ?? 'Unavailable'}
                    </td>
                    <td className="py-3 px-4 text-right font-sans text-xs whitespace-nowrap">
                      <Link
                        prefetch={false}
                        href={`/cost/${encodeURIComponent(m.slug)}`}
                        className="font-medium text-[var(--pb-accent-text)] underline underline-offset-2 hover:text-[var(--pb-ink)]"
                      >
                        Breakdown
                      </Link>
                    </td>
                  </tr>
                ),
              )
            )}
          </tbody>
        </table>
      </div>

      {limit < rows.length && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + 25)}
          className="mx-auto block min-h-11 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-5 text-sm font-semibold text-[var(--pb-accent-text)] hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
        >
          Show {Math.min(rows.length - limit, 25)} more models ({limit} of {rows.length})
        </button>
      )}
    </div>
  );
}
