'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, HelpCircle, X } from 'lucide-react';
import type { CatalogModel, CatalogHostingEndpoint } from '@/lib/catalog';
import { formatTokenPrice } from '@/lib/formatPrice';
import { calculateModelCost, monthlyWorkloadShape } from '@/lib/pricingEngine';

function tokenCount(raw: string): number {
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function pricePerMillion(value: number | null, model: CatalogModel, isFree: boolean): string {
  if (model.pricingUnit !== 'per_1m_tokens' || value === null) return 'Unknown';
  if (value === 0 && isFree) return '$0 (Free)';
  return formatTokenPrice(value);
}

function endpointTypeLabel(endpoint: CatalogHostingEndpoint): string {
  if (endpoint.providerType === 'Official API') return 'Direct / Official';
  if (endpoint.providerType === 'Router') return 'Router / Gateway';
  return 'Inference Cloud';
}

function endpointTypeBadgeClass(endpoint: CatalogHostingEndpoint): string {
  if (endpoint.providerType === 'Official API') return 'pb-badge-verified';
  if (endpoint.providerType === 'Router') return 'pb-badge-accent';
  return 'pb-badge-neutral';
}

function CapabilityValue({ value, label }: { value?: boolean | null; label: string }) {
  if (value === true) {
    return (
      <span
        className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--pb-verified-border)] bg-[var(--pb-verified-soft)] text-[var(--pb-verified)]"
        title={`${label}: Supported`}
      >
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">Supported</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span
        className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--pb-danger-border)] bg-[var(--pb-danger-soft)] text-[var(--pb-danger)]"
        title={`${label}: Confirmed unsupported`}
      >
        <X aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">Unsupported</span>
      </span>
    );
  }
  return (
    <span
      className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[var(--pb-ink-muted)]"
      title={`${label}: Unknown (not listed)`}
    >
      <HelpCircle aria-hidden="true" className="h-3 w-3" />
      <span className="sr-only">Unknown</span>
    </span>
  );
}

export function ProvidersAndEndpoints({ model }: { model: CatalogModel }) {
  const [monthlyInputTokens, setMonthlyInputTokens] = useState('1000000');
  const [monthlyOutputTokens, setMonthlyOutputTokens] = useState('250000');
  const [cacheHitPercent, setCacheHitPercent] = useState(0);
  const [batchPercent, setBatchPercent] = useState(0);
  const [copiedModelId, setCopiedModelId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);

  const inputTokens = tokenCount(monthlyInputTokens);
  const outputTokens = model.isNonGenerative ? 0 : tokenCount(monthlyOutputTokens);

  const estimates = useMemo(
    () =>
      model.hostingEndpoints.map((endpoint) => {
        const isFree =
          model.pricingUnit === 'per_1m_tokens' &&
          endpoint.inputPer1M === 0 &&
          endpoint.outputPer1M === 0 &&
          endpoint.evidenceStatus !== 'Unavailable';

        if (
          model.pricingUnit !== 'per_1m_tokens' ||
          endpoint.inputPer1M === null ||
          endpoint.outputPer1M === null
        ) {
          return {
            endpoint,
            total: null as number | null,
            isFree,
            tokPerSec:
              !model.isNonGenerative &&
              typeof endpoint.tokPerSec === 'number' &&
              endpoint.tokPerSec > 0
                ? endpoint.tokPerSec
                : null,
            latencyMs:
              typeof endpoint.latencyMs === 'number' && endpoint.latencyMs > 0
                ? endpoint.latencyMs
                : null,
          };
        }

        const {
          inputTokensPerCall: perCallIn,
          outputTokensPerCall: perCallOut,
          callsPerDay,
        } = monthlyWorkloadShape(inputTokens, outputTokens);

        const breakdown = calculateModelCost(
          {
            id: model.id,
            name: model.name,
            provider: model.provider,
            inputPer1M: endpoint.inputPer1M,
            outputPer1M: endpoint.outputPer1M,
            cachedInputPer1M:
              endpoint.cachedInputPer1M !== undefined
                ? endpoint.cachedInputPer1M
                : model.cachedInputPer1M,
            cacheWritePer1M:
              endpoint.cacheWritePer1M !== undefined
                ? endpoint.cacheWritePer1M
                : model.cacheWritePer1M,
            batchDiscount:
              endpoint.batchDiscount !== undefined
                ? endpoint.batchDiscount
                : model.batchDiscount,
            longContextThresholdTokens: model.longContextThresholdTokens,
            longContextMultiplierInput: model.longContextMultiplierInput,
            longContextMultiplierOutput: model.longContextMultiplierOutput,
            contextWindow: endpoint.contextWindow ?? model.contextWindow,
            score: model.score,
            qualityScore: model.qualityScore,
          },
          {
            inputTokensPerCall: perCallIn,
            outputTokensPerCall: perCallOut,
            reasoningTokensPerCall: 0,
            callsPerDay,
            cacheHitPercent,
            cacheWriteSharePercent: 0,
            batchPercent,
            retriesPercent: 0,
          },
        );

        return {
          endpoint,
          total:
            breakdown.hasPricingData && typeof breakdown.monthlyTotalCost === 'number'
              ? breakdown.monthlyTotalCost
              : null,
          isFree,
          tokPerSec:
            !model.isNonGenerative &&
            typeof endpoint.tokPerSec === 'number' &&
            endpoint.tokPerSec > 0
              ? endpoint.tokPerSec
              : null,
          latencyMs:
            typeof endpoint.latencyMs === 'number' && endpoint.latencyMs > 0
              ? endpoint.latencyMs
              : null,
        };
      }),
    [model, inputTokens, outputTokens, cacheHitPercent, batchPercent],
  );

  const lowestInput = Math.min(
    ...model.hostingEndpoints
      .map((endpoint) => endpoint.inputPer1M)
      .filter((value): value is number => value !== null),
  );
  const lowestOutput = Math.min(
    ...model.hostingEndpoints
      .map((endpoint) => endpoint.outputPer1M)
      .filter((value): value is number => value !== null),
  );
  const lowestMonthlyTotal = Math.min(
    ...estimates
      .map((estimate) => estimate.total)
      .filter((value): value is number => value !== null),
  );

  async function copyEndpointModelId(modelId: string) {
    try {
      await navigator.clipboard.writeText(modelId);
      setCopiedModelId(modelId);
      setCopyError(false);
      window.setTimeout(
        () => setCopiedModelId((current) => (current === modelId ? null : current)),
        1500,
      );
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section
      id="hosting-endpoints"
      className="pb-card min-w-0 scroll-mt-subnav p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="pb-eyebrow">
            Pricing Intelligence · {model.hostingEndpoints.length} serving deployment
            {model.hostingEndpoints.length === 1 ? '' : 's'}
          </p>
          <h2 id="providers-endpoints-heading" className="pb-h3 mt-1 text-lg sm:text-xl">
            Providers &amp; Deployments (Workload Re-Evaluation)
          </h2>
        </div>
        <p className="max-w-xl text-xs leading-relaxed text-[var(--pb-ink-muted)]">
          Compare official APIs, inference clouds, and routers hosting this model by sourced price,
          speed, latency, caching/batch discounts, and verification status. Serving hosts are shown
          separately from creator lab {model.provider}.
        </p>
      </div>

      {/* Workload Estimator Bar (token-billed models only) */}
      {model.pricingUnit === 'per_1m_tokens' ? (
      <div
        id="cost-calculator"
        className="pb-panel grid scroll-mt-subnav gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
      >
        <label className="block min-w-0">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
            Monthly input tokens
          </span>
          <input
            type="number"
            min="0"
            step="100000"
            value={monthlyInputTokens}
            onChange={(event) => setMonthlyInputTokens(event.target.value)}
            className="pb-input pb-mono"
          />
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
            Monthly output tokens
          </span>
          <input
            type="number"
            min="0"
            step="50000"
            value={monthlyOutputTokens}
            disabled={model.isNonGenerative}
            onChange={(event) => setMonthlyOutputTokens(event.target.value)}
            className="pb-input pb-mono"
          />
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
            Cache hit %
          </span>
          <select
            value={cacheHitPercent}
            onChange={(event) => setCacheHitPercent(Number(event.target.value) || 0)}
            className="pb-select pb-mono"
          >
            {[0, 25, 50, 75, 90].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
            Batch share %
          </span>
          <select
            value={batchPercent}
            onChange={(event) => setBatchPercent(Number(event.target.value) || 0)}
            className="pb-select pb-mono"
          >
            {[0, 25, 50, 75, 100].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs leading-relaxed text-[var(--pb-ink-muted)]">
          Every deployment row is re-evaluated for this workload. Missing rates stay Unknown (never
          $0).
        </p>
      </div>
      ) : (
        <div className="pb-panel p-4 text-xs text-[var(--pb-ink-secondary)]">
          This model is billed by native media units rather than monthly text tokens. Use the native
          unit schedule above or the dedicated multimodal cost calculator linked in the overview.
        </div>
      )}

      {copyError ? (
        <p role="status" className="text-xs font-medium text-[var(--pb-danger)]">
          Could not copy the endpoint model ID. Check clipboard permissions and try again.
        </p>
      ) : copiedModelId ? (
        <p role="status" className="text-xs font-medium text-[var(--pb-verified)]">
          Endpoint model ID copied: <span className="pb-mono">{copiedModelId}</span>
        </p>
      ) : null}

      {/* Deployment Comparison Table */}
      <div className="overflow-hidden rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
        <div role="region" tabIndex={0} aria-label="Deployment comparison rates" className="pb-scroll-x">
          <table className="pb-table min-w-[960px]">
            <thead className="bg-[var(--pb-surface-subtle)]">
              <tr>
                <th scope="col">Serving Provider</th>
                <th scope="col">Type &amp; Evidence</th>
                <th scope="col">Endpoint Model ID</th>
                <th scope="col">Context / Speed / Latency</th>
                <th scope="col" className="!text-right">
                  Input / Output · $/1M
                </th>
                <th scope="col" className="!text-center">
                  Capabilities
                </th>
                <th scope="col" className="!text-right">
                  Workload Estimate
                </th>
              </tr>
            </thead>
            <tbody>
              {estimates.map(({ endpoint, total, isFree, tokPerSec, latencyMs }, index) => {
                const modelId = endpoint.modelId || model.id;
                const inputIsLowest =
                  endpoint.inputPer1M !== null && endpoint.inputPer1M === lowestInput;
                const outputIsLowest =
                  endpoint.outputPer1M !== null && endpoint.outputPer1M === lowestOutput;
                const totalIsLowest = total !== null && total === lowestMonthlyTotal;
                const effectiveCache =
                  endpoint.cachedInputPer1M !== undefined
                    ? endpoint.cachedInputPer1M
                    : model.cachedInputPer1M;
                const effectiveBatch =
                  endpoint.batchDiscount !== undefined
                    ? endpoint.batchDiscount
                    : model.batchDiscount;

                return (
                  <tr key={`${endpoint.host}-${modelId}-${index}`}>
                    <td className="align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[var(--pb-ink)]">{endpoint.host}</span>
                        {isFree ? (
                          <span className="pb-badge-verified">Free offer</span>
                        ) : null}
                      </div>
                      {endpoint.sourceUrl?.startsWith('https://') ? (
                        <a
                          href={endpoint.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pb-link mt-1 inline-flex items-center gap-1 text-[11px]"
                        >
                          Source
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </td>

                    <td className="align-top space-y-1">
                      <span className={endpointTypeBadgeClass(endpoint)}>
                        {endpointTypeLabel(endpoint)}
                      </span>
                      <span className="block text-[11px] text-[var(--pb-ink-muted)]">
                        {endpoint.evidenceStatus ?? model.pricingProvenance.status}
                        {endpoint.lastVerified ? ` · ${endpoint.lastVerified.slice(0, 10)}` : ''}
                      </span>
                    </td>

                    <td className="align-top">
                      <div className="flex max-w-[210px] items-center gap-1">
                        <code className="pb-mono truncate text-[11px] text-[var(--pb-ink-secondary)]">
                          {modelId}
                        </code>
                        <button
                          type="button"
                          aria-label={`Copy ${endpoint.host} endpoint model ID`}
                          title="Copy endpoint model ID"
                          onClick={() => void copyEndpointModelId(modelId)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-hover)] hover:text-[var(--pb-ink)]"
                        >
                          {copiedModelId === modelId ? (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5 text-[var(--pb-verified)]"
                            />
                          ) : (
                            <Copy aria-hidden="true" className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="align-top text-xs leading-5">
                      <span className="pb-mono block text-[var(--pb-ink)]">
                        {endpoint.contextWindow || model.contextWindow || 'Unknown'} ctx ·{' '}
                        {endpoint.maxOutputTokens || model.maxOutputTokens || '—'} out
                      </span>
                      <span className="pb-mono block text-[11px] text-[var(--pb-ink-muted)]">
                        {tokPerSec !== null ? `${tokPerSec} tok/s` : 'Speed N/A'} ·{' '}
                        {latencyMs !== null ? `${latencyMs} ms` : 'Latency N/A'}
                      </span>
                    </td>

                    <td className="pb-mono align-top text-right text-xs whitespace-nowrap">
                      <div>
                        <span
                          className={
                            inputIsLowest
                              ? 'rounded bg-[var(--pb-verified-soft)] px-1.5 py-0.5 font-semibold text-[var(--pb-verified)]'
                              : 'text-[var(--pb-ink)]'
                          }
                        >
                          {pricePerMillion(endpoint.inputPer1M, model, isFree)}
                        </span>
                        <span className="px-1 text-[var(--pb-ink-muted)]">/</span>
                        <span
                          className={
                            outputIsLowest
                              ? 'rounded bg-[var(--pb-verified-soft)] px-1.5 py-0.5 font-semibold text-[var(--pb-verified)]'
                              : 'text-[var(--pb-ink)]'
                          }
                        >
                          {pricePerMillion(endpoint.outputPer1M, model, isFree)}
                        </span>
                      </div>
                      {effectiveCache !== null || effectiveBatch !== null ? (
                        <div className="mt-1 font-sans text-[10px] text-[var(--pb-ink-muted)]">
                          {effectiveCache !== null ? `Cache ${formatTokenPrice(effectiveCache)}` : null}
                          {effectiveCache !== null && effectiveBatch !== null ? ' · ' : null}
                          {effectiveBatch !== null
                            ? `Batch -${Math.round(effectiveBatch * 100)}%`
                            : null}
                        </div>
                      ) : null}
                    </td>

                    <td className="align-top">
                      <div className="flex items-center justify-center gap-1.5">
                        <CapabilityValue value={endpoint.reasoning} label="Reasoning" />
                        <CapabilityValue value={endpoint.toolCall} label="Tool Call" />
                        <CapabilityValue
                          value={endpoint.structuredOutput}
                          label="Structured Output"
                        />
                      </div>
                    </td>

                    <td className="pb-mono align-top text-right text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          totalIsLowest
                            ? 'text-[var(--pb-verified)]'
                            : 'text-[var(--pb-ink)]'
                        }
                      >
                        {total === null
                          ? 'Unavailable'
                          : total === 0 && isFree
                            ? '$0 (Free)'
                            : formatTokenPrice(total)}
                      </span>
                      {totalIsLowest ? (
                        <span className="ml-1.5 rounded bg-[var(--pb-verified-soft)] px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-[var(--pb-verified)]">
                          Lowest
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {estimates.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[var(--pb-ink-muted)]">
                    No serving deployment data is available for this model yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pricing History (only rendered when catalog records exist) */}
      {model.priceHistory && model.priceHistory.length > 0 ? (
        <div className="pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--pb-ink-muted)]">
            Recorded Pricing History ({model.priceHistory.length})
          </h3>
          <div className="mt-2.5 overflow-hidden rounded-[var(--pb-radius-md)] border border-[var(--pb-border)]">
            <div role="region" tabIndex={0} aria-label="Recorded pricing history" className="pb-scroll-x">
              <table className="pb-table min-w-[540px]">
                <thead className="bg-[var(--pb-surface-subtle)]">
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col" className="!text-right">
                      Input / 1M
                    </th>
                    <th scope="col" className="!text-right">
                      Output / 1M
                    </th>
                    <th scope="col">Note &amp; Source</th>
                  </tr>
                </thead>
                <tbody>
                  {model.priceHistory.map((entry, idx) => (
                    <tr key={`${entry.date}-${idx}`}>
                      <td className="pb-mono text-xs text-[var(--pb-ink)]">
                        {entry.date.slice(0, 10)}
                      </td>
                      <td className="pb-mono text-right text-xs text-[var(--pb-ink)]">
                        {formatTokenPrice(entry.inputPer1M)}
                      </td>
                      <td className="pb-mono text-right text-xs text-[var(--pb-ink)]">
                        {formatTokenPrice(entry.outputPer1M)}
                      </td>
                      <td className="text-xs text-[var(--pb-ink-secondary)]">
                        <span>{entry.note || 'Recorded catalog pricing snapshot'}</span>
                        {entry.sourceUrl?.startsWith('https://') ? (
                          <a
                            href={entry.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="pb-link ml-2 inline-flex items-center gap-0.5 text-[11px]"
                          >
                            Source
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
