'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, HelpCircle, X } from 'lucide-react';
import type { CatalogModel, CatalogHostingEndpoint } from '@/lib/catalog';
import { formatTokenPrice } from '@/lib/formatPrice';
import { calculateModelCost } from '@/lib/pricingEngine';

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

function CapabilityValue({ value, label }: { value?: boolean | null; label: string }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-800" title={`${label}: Supported`}>
        <Check aria-hidden="true" className="h-4 w-4" />
        <span className="sr-only">Supported</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1 text-rose-700" title={`${label}: Confirmed unsupported`}>
        <X aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">Unsupported</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-slate-400" title={`${label}: Unknown (not listed)`}>
      <HelpCircle aria-hidden="true" className="h-3.5 w-3.5" />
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
            tokPerSec: !model.isNonGenerative && typeof endpoint.tokPerSec === 'number' && endpoint.tokPerSec > 0 ? endpoint.tokPerSec : null,
            latencyMs: typeof endpoint.latencyMs === 'number' && endpoint.latencyMs > 0 ? endpoint.latencyMs : null,
          };
        }

        const totalTokens = inputTokens + outputTokens;
        const perCallIn = totalTokens > 0 ? Math.min(inputTokens, 3500) : 3500;
        const perCallOut = model.isNonGenerative ? 0 : totalTokens > 0 ? Math.min(outputTokens, 500) : 500;
        const callsPerDay = perCallIn + perCallOut > 0 ? totalTokens / (perCallIn + perCallOut) / 30 : 0;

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
          tokPerSec: !model.isNonGenerative && typeof endpoint.tokPerSec === 'number' && endpoint.tokPerSec > 0 ? endpoint.tokPerSec : null,
          latencyMs: typeof endpoint.latencyMs === 'number' && endpoint.latencyMs > 0 ? endpoint.latencyMs : null,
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
      className="min-w-0 scroll-mt-subnav border-y border-stone-300/80 py-8 sm:py-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
            {model.hostingEndpoints.length} serving deployment
            {model.hostingEndpoints.length === 1 ? '' : 's'}
          </p>
          <h2 id="providers-endpoints-heading" className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">
            Providers &amp; Deployments (Workload Re-Evaluation)
          </h2>
        </div>
        <p className="max-w-xl text-xs leading-5 text-stone-500">
          Compare official APIs, inference clouds, and routers hosting this model by sourced price,
          speed, latency, caching/batch discounts, and verification status. Serving hosts are shown
          separately from the model&apos;s developer ({model.provider}).
        </p>
      </div>

      <div
        id="cost-calculator"
        className="my-6 grid scroll-mt-subnav gap-3 border-y border-stone-200 bg-white/55 px-4 py-4 sm:grid-cols-2 lg:grid-cols-5 sm:items-end"
      >
        <label className="block">
          <span className="block text-xs font-medium text-stone-600">Monthly input tokens</span>
          <input
            type="number"
            min="0"
            step="100000"
            value={monthlyInputTokens}
            onChange={(event) => setMonthlyInputTokens(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/15"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-stone-600">Monthly output tokens</span>
          <input
            type="number"
            min="0"
            step="50000"
            value={monthlyOutputTokens}
            disabled={model.isNonGenerative}
            onChange={(event) => setMonthlyOutputTokens(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/15 disabled:bg-stone-100 disabled:text-stone-400"
          />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-stone-600">Cache hit %</span>
          <select
            value={cacheHitPercent}
            onChange={(event) => setCacheHitPercent(Number(event.target.value) || 0)}
            className="mt-1.5 h-10 w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900"
          >
            {[0, 25, 50, 75, 90].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-stone-600">Batch share %</span>
          <select
            value={batchPercent}
            onChange={(event) => setBatchPercent(Number(event.target.value) || 0)}
            className="mt-1.5 h-10 w-full rounded-lg border border-stone-300 bg-white px-3 font-mono text-sm text-stone-900"
          >
            {[0, 25, 50, 75, 100].map((v) => (
              <option key={v} value={v}>
                {v}%
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs leading-5 text-stone-500">
          Every deployment row is re-evaluated for this workload. Missing rates stay Unknown (never $0).
        </p>
      </div>

      {copyError ? (
        <p role="status" className="mb-3 text-xs text-rose-700">
          Could not copy the endpoint model ID. Check clipboard permissions and try again.
        </p>
      ) : copiedModelId ? (
        <p role="status" className="mb-3 text-xs text-emerald-800">
          Endpoint model ID copied.
        </p>
      ) : null}

      <div className="table-scroll-x">
        <table className="w-full min-w-[1320px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-300 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
              <th scope="col" className="py-3 pr-4">Serving Provider</th>
              <th scope="col" className="px-3 py-3">Type &amp; Evidence</th>
              <th scope="col" className="px-3 py-3">Endpoint Model ID</th>
              <th scope="col" className="px-3 py-3">Context / Speed / Latency</th>
              <th scope="col" className="px-3 py-3 text-right">Input / Output · $/1M</th>
              <th scope="col" className="px-2 py-3 text-center">Reasoning</th>
              <th scope="col" className="px-2 py-3 text-center">Tool Call</th>
              <th scope="col" className="px-2 py-3 text-center">Structured</th>
              <th scope="col" className="py-3 pl-3 text-right">Workload Estimate</th>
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
              return (
                <tr
                  key={`${endpoint.host}-${modelId}-${index}`}
                  className="border-b border-stone-200/80 align-top hover:bg-white/70"
                >
                  <th scope="row" className="py-4 pr-4 font-semibold text-stone-900">
                    {endpoint.host}
                    {isFree ? (
                      <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                        Free offer
                      </span>
                    ) : null}
                  </th>
                  <td className="px-3 py-4 space-y-1">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        endpoint.providerType === 'Official API'
                          ? 'bg-emerald-50 text-emerald-800'
                          : endpoint.providerType === 'Router'
                          ? 'bg-violet-50 text-violet-800'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {endpointTypeLabel(endpoint)}
                    </span>
                    <span className="block text-[10px] text-stone-500">
                      {endpoint.evidenceStatus ?? model.pricingProvenance.status}
                      {endpoint.lastVerified ? ` · ${endpoint.lastVerified.slice(0, 10)}` : ''}
                    </span>
                  </td>
                  <td className="px-3 py-4">
                    <div className="flex max-w-[230px] items-center gap-1">
                      <code className="truncate font-mono text-[11px] text-stone-600">{modelId}</code>
                      <button
                        type="button"
                        aria-label={`Copy ${endpoint.host} endpoint model ID`}
                        title="Copy endpoint model ID"
                        onClick={() => void copyEndpointModelId(modelId)}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
                      >
                        {copiedModelId === modelId ? (
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                        ) : (
                          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-4 leading-5 text-stone-600">
                    <span className="block">
                      {endpoint.contextWindow || model.contextWindow || 'Unknown'} ctx ·{' '}
                      {endpoint.maxOutputTokens || model.maxOutputTokens || '—'} out
                    </span>
                    <span className="block font-mono text-[11px] text-stone-500">
                      {tokPerSec !== null ? `${tokPerSec} tok/s` : 'Speed N/A'} ·{' '}
                      {latencyMs !== null ? `${latencyMs} ms` : 'Latency N/A'}
                    </span>
                  </td>
                  <td className="px-3 py-4 text-right font-mono tabular-nums">
                    <span className={inputIsLowest ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-800' : 'text-stone-700'}>
                      {pricePerMillion(endpoint.inputPer1M, model, isFree)}
                    </span>
                    <span className="px-1 text-stone-300">/</span>
                    <span className={outputIsLowest ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-800' : 'text-stone-700'}>
                      {pricePerMillion(endpoint.outputPer1M, model, isFree)}
                    </span>
                  </td>
                  <td className="px-2 py-4 text-center">
                    <CapabilityValue value={endpoint.reasoning} label="Reasoning" />
                  </td>
                  <td className="px-2 py-4 text-center">
                    <CapabilityValue value={endpoint.toolCall} label="Tool Call" />
                  </td>
                  <td className="px-2 py-4 text-center">
                    <CapabilityValue value={endpoint.structuredOutput} label="Structured Output" />
                  </td>
                  <td className={`py-4 pl-3 text-right font-mono font-semibold tabular-nums ${totalIsLowest ? 'text-emerald-800' : 'text-stone-700'}`}>
                    {total === null
                      ? 'Unavailable'
                      : total === 0 && isFree
                        ? '$0 (Free)'
                        : formatTokenPrice(total)}
                    {totalIsLowest ? <span className="ml-1 text-[9px] uppercase tracking-wide">lowest</span> : null}
                  </td>
                </tr>
              );
            })}
            {estimates.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-sm text-stone-500">
                  No serving deployment data is available for this model yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
