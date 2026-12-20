'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import type { ToolModelData } from '../lib/toolModelData';
import { SiteShell } from './SiteShell';
import { estimateRouting, formatCurrency } from '../lib/pricingEngine';

function fmtRateLabel(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

export default function RoutingSimulatorClient({ models }: { models: ToolModelData[] }) {
  const [simpleSharePct, setSimpleSharePct] = useState<number>(65);
  const [callsPerDay, setCallsPerDay] = useState<number>(5000);
  const [flagshipSlug, setFlagshipSlug] = useState<string>(models[0]?.slug ?? '');
  const [economySlug, setEconomySlug] = useState<string>(
    models[models.length - 1]?.slug ?? models[0]?.slug ?? ''
  );
  const [batchEnabled, setBatchEnabled] = useState<boolean>(false);

  const flagship = useMemo(
    () => models.find((m) => m.slug === flagshipSlug) ?? models[0],
    [models, flagshipSlug]
  );

  const economy = useMemo(
    () =>
      models.find((m) => m.slug === economySlug) ??
      models[models.length - 1] ??
      models[0],
    [models, economySlug]
  );

  const stats = useMemo(() => {
    if (!flagship || !economy) {
      return { baseCost: null, routedCost: null, savings: null, savingsPct: null, batchSupported: false };
    }

    return estimateRouting(flagship, economy, callsPerDay, simpleSharePct, batchEnabled);
  }, [simpleSharePct, callsPerDay, flagship, economy, batchEnabled]);

  if (!flagship || !economy) {
    return (
      <SiteShell
        title="Hybrid LLM Routing Simulator"
        subtitle="COST TOOLS · TRAFFIC SPLIT SIMULATOR"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Model data is unavailable. Visit{' '}
          <Link href="/models" className="font-semibold text-emerald-800 underline">
            /models
          </Link>
          .
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell
      title="Hybrid LLM Routing Simulator"
      subtitle="COST TOOLS · TRAFFIC SPLIT SIMULATOR"
    >
      <div className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs sm:text-sm text-slate-800 leading-relaxed">
            <strong>Routing Estimate Disclaimer:</strong> Both estimates use the same 30-day workload. Simple calls use 2,400 input and 320 output tokens. Complex calls use 6,000 input and 800 output tokens. Only simple calls switch models. Actual accuracy, latency, and API invoices depend on your workload and prompt complexity.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-slate-800 font-medium block">Primary / Complex Model</span>
              <select
                value={flagshipSlug}
                onChange={(e) => setFlagshipSlug(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.slug}>
                    {m.name} ({fmtRateLabel(m.inputPer1M)}/{fmtRateLabel(m.outputPer1M)})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-slate-800 font-medium block">Routed / Lower-Cost Model</span>
              <select
                value={economySlug}
                onChange={(e) => setEconomySlug(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.slug}>
                    {m.name} ({fmtRateLabel(m.inputPer1M)}/{fmtRateLabel(m.outputPer1M)})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-slate-800 font-medium block">
                Simple calls (%) routed to {economy.name}
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={simpleSharePct}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  const safe = Number.isFinite(parsed) ? parsed : 0;
                  setSimpleSharePct(Math.min(100, Math.max(0, safe)));
                }}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-slate-800 font-medium block">Calls / day</span>
              <input
                type="number"
                min={0}
                value={callsPerDay}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setCallsPerDay(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
                }}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {stats.batchSupported ? (
              <button
                type="button"
                onClick={() => setBatchEnabled((prev) => !prev)}
                className={`min-h-[38px] rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                  batchEnabled
                    ? 'border-emerald-800 bg-emerald-800 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                }`}
              >
                {batchEnabled ? 'Batch API Discount: ACTIVE' : 'Apply Model Batch Discount'}
              </button>
            ) : (
              <span className="text-xs text-slate-600">Batch discount: Not verified on selected models</span>
            )}

            <div className="text-xs text-slate-700">
              Primary:{' '}
              <Link href={`/models/${flagship.slug}`} className="font-semibold underline text-slate-900">
                {flagship.name}
              </Link>{' '}
              · Secondary:{' '}
              <Link href={`/models/${economy.slug}`} className="font-semibold underline text-slate-900">
                {economy.name}
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-sans text-slate-700">100% {flagship.name}</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {stats.baseCost !== null ? `${formatCurrency(stats.baseCost)}/mo` : 'N/A'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-sans text-slate-700">
                Routed Estimate ({simpleSharePct}% Secondary)
              </div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">
                {stats.routedCost !== null ? `${formatCurrency(stats.routedCost)}/mo` : 'N/A'}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="text-[11px] font-sans font-semibold text-emerald-900">
                {stats.savings === null ? 'Monthly difference' : stats.savings < 0 ? 'Monthly cost increase' : stats.savings > 0 ? 'Monthly savings' : 'No cost change'}
              </div>
              <div className="text-lg font-bold text-emerald-800 mt-0.5">
                {stats.savings !== null
                  ? `${formatCurrency(Math.abs(stats.savings))}/mo${stats.savingsPct === null ? "" : " (" + Math.abs(stats.savingsPct) + "%)"}`
                  : 'N/A'}
              </div>
            </div>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
