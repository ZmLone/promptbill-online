'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { CatalogModel, CatalogHostingEndpoint } from '@/lib/catalog';
import { formatTokenPrice } from '@/lib/formatPrice';

function tokenCount(raw: string): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function pricePerMillion(value: number | null, model: CatalogModel): string {
  return model.pricingUnit === 'per_1m_tokens' && value !== null
    ? formatTokenPrice(value)
    : 'N/A';
}

function endpointTypeLabel(endpoint: CatalogHostingEndpoint): string {
  if (endpoint.providerType === 'Official API') return 'Direct / Official';
  if (endpoint.providerType === 'Router') return 'Router / Gateway';
  return 'Inference Cloud';
}

function CapabilityValue({ value, label }: { value?: boolean | null; label: string }) {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-800" title={`${label}: supported`}>
        <Check aria-hidden="true" className="h-4 w-4" />
        <span className="sr-only">Supported</span>
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-400" title={`${label}: not supported`}>
        <X aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">Not supported</span>
      </span>
    );
  }
  return (
    <span className="text-slate-300" title={`${label}: not listed`}>
      —
      <span className="sr-only">Not listed</span>
    </span>
  );
}

export function ProvidersAndEndpoints({ model }: { model: CatalogModel }) {
  const [monthlyInputTokens, setMonthlyInputTokens] = useState('1000000');
  const [monthlyOutputTokens, setMonthlyOutputTokens] = useState('250000');
  const [copiedModelId, setCopiedModelId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);

  const inputTokens = tokenCount(monthlyInputTokens);
  const outputTokens = model.isNonGenerative ? 0 : tokenCount(monthlyOutputTokens);

  const estimates = useMemo(
    () =>
      model.hostingEndpoints.map((endpoint) => {
        const total =
          model.pricingUnit === 'per_1m_tokens' &&
          endpoint.inputPer1M !== null &&
          endpoint.outputPer1M !== null
            ? (inputTokens * endpoint.inputPer1M +
                outputTokens * endpoint.outputPer1M) /
              1_000_000
            : null;
        return { endpoint, total };
      }),
    [model.hostingEndpoints, model.pricingUnit, inputTokens, outputTokens]
  );

  const lowestInput = Math.min(
    ...model.hostingEndpoints
      .map((endpoint) => endpoint.inputPer1M)
      .filter((value): value is number => value !== null)
  );
  const lowestOutput = Math.min(
    ...model.hostingEndpoints
      .map((endpoint) => endpoint.outputPer1M)
      .filter((value): value is number => value !== null)
  );
  const lowestMonthlyTotal = Math.min(
    ...estimates
      .map((estimate) => estimate.total)
      .filter((value): value is number => value !== null)
  );

  async function copyEndpointModelId(modelId: string) {
    try {
      await navigator.clipboard.writeText(modelId);
      setCopiedModelId(modelId);
      setCopyError(false);
      window.setTimeout(
        () => setCopiedModelId((current) => (current === modelId ? null : current)),
        1500
      );
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section
      id="hosting-endpoints"
      aria-labelledby="providers-endpoints-heading"
      className="min-w-0 scroll-mt-28 border-y border-stone-300/80 py-8 sm:py-10"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone-500">
            {model.hostingEndpoints.length} provider
            {model.hostingEndpoints.length === 1 ? '' : 's'}
          </p>
          <h2 id="providers-endpoints-heading" className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">
            Providers &amp; Endpoints
          </h2>
        </div>
        <p className="max-w-xl text-xs leading-5 text-stone-500">
          Compare direct APIs, inference platforms, and router listings. Endpoint prices are shown
          separately from the model&apos;s creator lab.
        </p>
      </div>

      <div
        id="cost-calculator"
        className="my-6 grid scroll-mt-28 gap-4 border-y border-stone-200 bg-white/55 px-4 py-4 sm:grid-cols-[minmax(160px,1fr)_minmax(160px,1fr)_minmax(200px,1.4fr)] sm:items-end"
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
        <p className="text-xs leading-5 text-stone-500">
          Estimated monthly token spend is calculated for every provider row below. Lowest input,
          output, and total estimates are highlighted.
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

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1320px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-300 text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
              <th scope="col" className="py-3 pr-4">Provider</th>
              <th scope="col" className="px-3 py-3">Type</th>
              <th scope="col" className="px-3 py-3">Endpoint Model ID</th>
              <th scope="col" className="px-3 py-3">Context / Max Output</th>
              <th scope="col" className="px-3 py-3 text-right">Input / Output · $/1M</th>
              <th scope="col" className="px-2 py-3 text-center">Reasoning</th>
              <th scope="col" className="px-2 py-3 text-center">Tool Call</th>
              <th scope="col" className="px-2 py-3 text-center">Structured Output</th>
              <th scope="col" className="px-2 py-3 text-center">Temperature</th>
              <th scope="col" className="py-3 pl-3 text-right">Monthly Estimate</th>
            </tr>
          </thead>
          <tbody>
            {estimates.map(({ endpoint, total }, index) => {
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
                  </th>
                  <td className="px-3 py-4">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-semibold ${
                        endpoint.providerType === 'Official API'
                          ? 'bg-emerald-50 text-emerald-800'
                          : endpoint.providerType === 'Router'
                          ? 'bg-violet-50 text-violet-800'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {endpointTypeLabel(endpoint)}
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
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-stone-400 hover:bg-stone-200/70 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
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
                    <span className="block">{endpoint.contextWindow || model.contextWindow || '—'}</span>
                    <span className="block text-stone-400">
                      {endpoint.maxOutputTokens || model.maxOutputTokens || '—'} max output
                    </span>
                  </td>
                  <td className="px-3 py-4 text-right font-mono tabular-nums">
                    <span className={inputIsLowest ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-800' : 'text-stone-700'}>
                      {pricePerMillion(endpoint.inputPer1M, model)}
                    </span>
                    <span className="px-1 text-stone-300">/</span>
                    <span className={outputIsLowest ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold text-emerald-800' : 'text-stone-700'}>
                      {pricePerMillion(endpoint.outputPer1M, model)}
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
                  <td className="px-2 py-4 text-center">
                    <CapabilityValue value={endpoint.temperature} label="Temperature" />
                  </td>
                  <td className={`py-4 pl-3 text-right font-mono font-semibold tabular-nums ${totalIsLowest ? 'text-emerald-800' : 'text-stone-700'}`}>
                    {total === null ? 'N/A' : formatTokenPrice(total)}
                    {totalIsLowest ? <span className="ml-1 text-[9px] uppercase tracking-wide">lowest</span> : null}
                  </td>
                </tr>
              );
            })}
            {estimates.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-sm text-stone-500">
                  No provider endpoint data is available for this model yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
