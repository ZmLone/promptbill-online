"use client";

import React, { useMemo, useState } from "react";
import { ShareChartAction } from "@/components/models/ShareChartAction";
import { formatTokenPrice } from "@/lib/formatPrice";
import { resolveModelPricing, type HostingEndpoint, type PricingSourceMode } from "@/lib/pricingEngine";

type ModelCalculatorPanelProps = {
  modelName: string;
  providerName?: string;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
  isNonGenerative?: boolean;
  hostingEndpoints?: HostingEndpoint[];
};

function fmtSpend(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "$0.00";
  return formatTokenPrice(val, { compactLarge: true });
}

export function ModelCalculatorPanel({
  modelName,
  providerName = "",
  inputPer1M,
  cachedInputPer1M,
  outputPer1M,
  batchDiscount,
  tokPerSec,
  isNonGenerative = false,
  hostingEndpoints = [],
}: ModelCalculatorPanelProps) {
  const [sourceMode, setSourceMode] = useState<PricingSourceMode>("official");
  const [dailyCalls, setDailyCalls] = useState<number>(10000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(1200);
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(800);
  const [cacheHitRatePct, setCacheHitRatePct] = useState<number>(20);
  const [useBatchApi, setUseBatchApi] = useState<boolean>(false);

  const hasRouterEndpoints = useMemo(
    () =>
      Array.isArray(hostingEndpoints) &&
      hostingEndpoints.some(
        (ep) =>
          ep &&
          ep.providerType !== "Official API" &&
          typeof ep.inputPer1M === "number" &&
          Number.isFinite(ep.inputPer1M) &&
          typeof ep.outputPer1M === "number" &&
          Number.isFinite(ep.outputPer1M)
      ),
    [hostingEndpoints]
  );

  const resolvedPricing = useMemo(
    () =>
      resolveModelPricing(
        {
          provider: providerName,
          inputPer1M,
          cachedInputPer1M,
          outputPer1M,
          batchDiscount,
          hostingEndpoints,
        },
        sourceMode
      ),
    [providerName, inputPer1M, cachedInputPer1M, outputPer1M, batchDiscount, hostingEndpoints, sourceMode]
  );

  const effectiveOutputTokens = isNonGenerative ? 0 : outputTokensPerCall;
  const activeInputPer1M = resolvedPricing.inputPer1M;
  const activeCachedInputPer1M = resolvedPricing.cachedInputPer1M;
  const activeOutputPer1M = resolvedPricing.outputPer1M;
  const activeBatchDiscount = resolvedPricing.batchDiscount;

  const breakdown = useMemo(() => {
    const inRate = activeInputPer1M ?? 0;
    const outRate = isNonGenerative ? 0 : (activeOutputPer1M ?? 0);
    const cachedRate = activeCachedInputPer1M ?? inRate * 0.5;
    const discountMultiplier =
      useBatchApi && activeBatchDiscount && activeBatchDiscount > 0 && activeBatchDiscount < 1
        ? 1 - activeBatchDiscount
        : 1;

    const monthlyCalls = dailyCalls * 30;
    const totalInputTokens30d = monthlyCalls * inputTokensPerCall;
    const totalOutputTokens30d = monthlyCalls * effectiveOutputTokens;

    const cacheFraction = Math.min(1, Math.max(0, cacheHitRatePct / 100));
    const cachedInputTokens30d = totalInputTokens30d * cacheFraction;
    const uncachedInputTokens30d = totalInputTokens30d - cachedInputTokens30d;

    const inputSpend30d =
      ((uncachedInputTokens30d / 1_000_000) * inRate +
        (cachedInputTokens30d / 1_000_000) * cachedRate) *
      discountMultiplier;

    const outputSpend30d =
      ((totalOutputTokens30d / 1_000_000) * outRate) * discountMultiplier;

    const totalSpend30d = inputSpend30d + outputSpend30d;
    const costPer1kCalls = monthlyCalls > 0 ? (totalSpend30d / monthlyCalls) * 1000 : 0;

    const estGenSecPerCall =
      !isNonGenerative && tokPerSec && tokPerSec > 0 && effectiveOutputTokens > 0
        ? effectiveOutputTokens / tokPerSec
        : null;

    return {
      monthlyCalls,
      totalInputTokens30d,
      totalOutputTokens30d,
      inputSpend30d,
      outputSpend30d,
      totalSpend30d,
      costPer1kCalls,
      estGenSecPerCall,
    };
  }, [
    activeInputPer1M,
    activeOutputPer1M,
    activeCachedInputPer1M,
    activeBatchDiscount,
    useBatchApi,
    dailyCalls,
    inputTokensPerCall,
    effectiveOutputTokens,
    cacheHitRatePct,
    tokPerSec,
    isNonGenerative,
  ]);

  return (
    <div
      id="cost-calculator-card"
      className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-5">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Interactive Spend Estimator ·{" "}
            {sourceMode === "official" ? "Official API Rates" : `Router Rate (${resolvedPricing.endpointHost || "Endpoint"})`}
          </div>
          <h2 className="mt-0.5 text-xl font-bold text-stone-900">
            30-Day API Cost Calculator — {modelName}
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            {isNonGenerative
              ? "Single-pass model: output token generation is disabled ($0 output tokens per call)."
              : "Defaults to Official API token pricing; toggle to compare router/endpoint rates when available."}
          </p>
          {hasRouterEndpoints && (
            <div className="mt-3 inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSourceMode("official")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  sourceMode === "official"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Official API
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("router_best")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  sourceMode === "router_best"
                    ? "bg-white text-stone-900 shadow-2xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Best Router Endpoint
              </button>
            </div>
          )}
        </div>

        <ShareChartAction
          targetId="cost-calculator-card"
          fileName={`${modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-30day-cost`}
          shareTitle={`${modelName} 30-Day API Cost Estimate`}
          shareText={`Estimated 30-day API cost for ${modelName}: ${fmtSpend(breakdown.totalSpend30d)} (${dailyCalls.toLocaleString()} calls/day) on PromptBill:`}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-daily-calls" className="font-semibold text-stone-700">
                Daily API Calls
              </label>
              <span className="font-mono font-bold text-stone-900">
                {dailyCalls.toLocaleString()} / day ({breakdown.monthlyCalls.toLocaleString()} / mo)
              </span>
            </div>
            <input
              id="calc-daily-calls"
              type="range"
              min={500}
              max={250000}
              step={500}
              value={dailyCalls}
              onChange={(e) => setDailyCalls(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-amber-600"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-input-tokens" className="font-semibold text-stone-700">
                Input Tokens / Call
              </label>
              <span className="font-mono font-bold text-stone-900">
                {inputTokensPerCall.toLocaleString()} tokens
              </span>
            </div>
            <input
              id="calc-input-tokens"
              type="range"
              min={100}
              max={32000}
              step={100}
              value={inputTokensPerCall}
              onChange={(e) => setInputTokensPerCall(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-amber-600"
            />
          </div>

          {isNonGenerative ? (
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-stone-800">Output Tokens / Call</span>
                <span className="rounded-md bg-stone-200/90 px-2 py-0.5 font-mono text-[11px] font-bold text-stone-700">
                  0 tokens · Single-Pass
                </span>
              </div>
              <p className="mt-1 text-[11px] text-stone-500">
                Slider disabled because {modelName} executes in a single pass without streaming output tokens.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="calc-output-tokens" className="font-semibold text-stone-700">
                  Output Tokens / Call
                </label>
                <span className="font-mono font-bold text-stone-900">
                  {outputTokensPerCall.toLocaleString()} tokens
                </span>
              </div>
              <input
                id="calc-output-tokens"
                type="range"
                min={50}
                max={8000}
                step={50}
                value={outputTokensPerCall}
                onChange={(e) => setOutputTokensPerCall(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-amber-600"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="calc-cache-rate" className="font-semibold text-stone-700">
                Prompt Cache Hit Rate
              </label>
              <span className="font-mono font-bold text-emerald-700">{cacheHitRatePct}%</span>
            </div>
            <input
              id="calc-cache-rate"
              type="range"
              min={0}
              max={90}
              step={5}
              value={cacheHitRatePct}
              onChange={(e) => setCacheHitRatePct(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-emerald-600"
            />
          </div>

          {activeBatchDiscount !== null && activeBatchDiscount > 0 && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-stone-200 bg-stone-50/70 px-4 py-3 text-xs">
              <span className="font-semibold text-stone-800">
                Apply Batch API Discount ({Math.round(activeBatchDiscount * 100)}% off)
              </span>
              <input
                type="checkbox"
                checked={useBatchApi}
                onChange={(e) => setUseBatchApi(e.target.checked)}
                className="h-4 w-4 accent-amber-600"
              />
            </label>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-stone-50/80 p-5 lg:col-span-5">
          <div>
            <div className="text-xs font-semibold text-stone-500">Estimated 30-Day Spend</div>
            <div className="mt-1 font-mono text-4xl font-extrabold text-stone-900">
              {fmtSpend(breakdown.totalSpend30d)}
            </div>
            <div className="mt-1 font-mono text-xs text-stone-500">
              {fmtSpend(breakdown.costPer1kCalls)} per 1,000 calls
            </div>

            <div className="mt-5 space-y-2.5 border-t border-stone-200 pt-4 text-xs">
              <div className="flex justify-between">
                <span className="text-stone-600">Input Token Spend (30d)</span>
                <span className="font-mono font-semibold text-stone-900">
                  {fmtSpend(breakdown.inputSpend30d)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600">Output Token Spend (30d)</span>
                <span className="font-mono font-semibold text-stone-900">
                  {isNonGenerative ? "$0.00 (Single-pass)" : fmtSpend(breakdown.outputSpend30d)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600">Monthly Input Volume</span>
                <span className="font-mono text-stone-700">
                  {(breakdown.totalInputTokens30d / 1_000_000).toFixed(2)}M tok
                </span>
              </div>
              {!isNonGenerative && (
                <div className="flex justify-between">
                  <span className="text-stone-600">Monthly Output Volume</span>
                  <span className="font-mono text-stone-700">
                    {(breakdown.totalOutputTokens30d / 1_000_000).toFixed(2)}M tok
                  </span>
                </div>
              )}
              {breakdown.estGenSecPerCall !== null && (
                <div className="flex justify-between">
                  <span className="text-stone-600">Est. Generation Time / Call</span>
                  <span className="font-mono text-stone-700">
                    {breakdown.estGenSecPerCall.toFixed(2)}s
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
