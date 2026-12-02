"use client";

import React, { useMemo, useState } from "react";
import { ShareChartAction } from "./ShareChartAction";

interface ModelCalculatorPanelProps {
  modelName: string;
  inputPer1M: number | null;
  cachedInputPer1M: number | null;
  outputPer1M: number | null;
  batchDiscount: number | null;
  tokPerSec: number | null;
}

function fmtUsd(val: number): string {
  if (!Number.isFinite(val)) return "$0.00";
  if (val === 0) return "$0.00";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  if (val < 100) return `$${val.toFixed(2)}`;
  return `$${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function ModelCalculatorPanel({
  modelName,
  inputPer1M,
  cachedInputPer1M,
  outputPer1M,
  batchDiscount,
  tokPerSec,
}: ModelCalculatorPanelProps) {
  const [dailyCalls, setDailyCalls] = useState<number>(5000);
  const [inputTokens, setInputTokens] = useState<number>(3000);
  const [outputTokens, setOutputTokens] = useState<number>(800);
  const [cacheHitPct, setCacheHitPct] = useState<number>(20);
  const [batchSharePct, setBatchSharePct] = useState<number>(0);

  const calc = useMemo(() => {
    const inRate = inputPer1M ?? 0;
    const cachedRate = cachedInputPer1M ?? inRate * 0.25;
    const outRate = outputPer1M ?? 0;
    const batchMult = batchDiscount && batchDiscount > 0 ? Math.max(0.1, 1 - batchDiscount) : 0.5;

    const monthlyCalls = dailyCalls * 30;
    const totalInTokens = monthlyCalls * inputTokens;
    const totalOutTokens = monthlyCalls * outputTokens;

    const cacheFraction = Math.min(1, Math.max(0, cacheHitPct / 100));
    const batchFraction = Math.min(1, Math.max(0, batchSharePct / 100));

    const cachedInTokens = totalInTokens * cacheFraction;
    const uncachedInTokens = totalInTokens - cachedInTokens;

    const rawInputCost =
      (uncachedInTokens / 1_000_000) * inRate + (cachedInTokens / 1_000_000) * cachedRate;
    const rawOutputCost = (totalOutTokens / 1_000_000) * outRate;

    const discountedFraction = batchFraction * (1 - batchMult);
    const monthlyCost = (rawInputCost + rawOutputCost) * (1 - discountedFraction);
    const dailyCost = monthlyCost / 30;
    const perCallCost = monthlyCalls > 0 ? monthlyCost / monthlyCalls : 0;

    return {
      monthlyCalls,
      totalInTokens,
      totalOutTokens,
      dailyCost,
      monthlyCost,
      perCallCost,
      hasPricing: inputPer1M !== null || outputPer1M !== null,
    };
  }, [dailyCalls, inputTokens, outputTokens, cacheHitPct, batchSharePct, inputPer1M, cachedInputPer1M, outputPer1M, batchDiscount]);

  return (
    <div
      id="calculator-panel-card"
      className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Interactive Spend Estimator
          </span>
          <h2 className="mt-0.5 text-lg font-bold text-stone-900">
            30-Day API Cost Calculator — {modelName}
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Adjust daily volume, token lengths, prompt caching hit rate, and batch share.
          </p>
        </div>
        <ShareChartAction
          targetId="calculator-panel-card"
          fileName={`${modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-30day-estimate`}
          shareTitle={`${modelName} 30-Day API Cost Estimate`}
          shareText={`Estimated 30-day API cost for ${modelName}: ${fmtUsd(calc.monthlyCost)}/mo (${dailyCalls.toLocaleString()} calls/day)`}
        />
      </div>

      {!calc.hasPricing ? (
        <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-600">
          Token pricing for {modelName} is currently marked N/A in the catalog.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <label className="block space-y-1.5 text-xs">
              <div className="flex justify-between font-semibold text-stone-700">
                <span>Requests per Day</span>
                <span className="font-mono text-stone-900">{dailyCalls.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={100}
                max={200000}
                step={100}
                value={dailyCalls}
                onChange={(e) => setDailyCalls(Number(e.target.value))}
                className="w-full accent-amber-700"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-stone-700">
                  <span>Input Tokens / Call</span>
                  <span className="font-mono text-stone-900">{inputTokens.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={64000}
                  step={100}
                  value={inputTokens}
                  onChange={(e) => setInputTokens(Number(e.target.value))}
                  className="w-full accent-amber-700"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-stone-700">
                  <span>Output Tokens / Call</span>
                  <span className="font-mono text-stone-900">{outputTokens.toLocaleString()}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={16000}
                  step={50}
                  value={outputTokens}
                  onChange={(e) => setOutputTokens(Number(e.target.value))}
                  className="w-full accent-amber-700"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-stone-700">
                  <span>Prompt Cache Hit Rate</span>
                  <span className="font-mono text-stone-900">{cacheHitPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={cacheHitPct}
                  onChange={(e) => setCacheHitPct(Number(e.target.value))}
                  className="w-full accent-amber-700"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold text-stone-700">
                  <span>Batch API Share</span>
                  <span className="font-mono text-stone-900">{batchSharePct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={batchSharePct}
                  onChange={(e) => setBatchSharePct(Number(e.target.value))}
                  className="w-full accent-amber-700"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-amber-50/40 p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Estimated 30-Day Spend
              </div>
              <div className="font-mono text-3xl font-extrabold text-stone-900">
                {fmtUsd(calc.monthlyCost)}
              </div>

              <div className="space-y-2 border-t border-amber-200/60 pt-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-600">Daily Spend</span>
                  <span className="font-mono font-bold text-stone-900">{fmtUsd(calc.dailyCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Cost per Call</span>
                  <span className="font-mono font-bold text-stone-900">{fmtUsd(calc.perCallCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Monthly Volume</span>
                  <span className="font-mono text-stone-800">
                    {((calc.totalInTokens + calc.totalOutTokens) / 1_000_000).toFixed(1)}M tok
                  </span>
                </div>
                {tokPerSec && tokPerSec > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-stone-600">Est. Gen Time / Call</span>
                    <span className="font-mono text-stone-800">
                      {(outputTokens / tokPerSec).toFixed(2)}s
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
