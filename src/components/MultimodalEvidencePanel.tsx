'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Info, ShieldAlert } from 'lucide-react';
import {
  BILLING_UNIT_META,
  formatMultimodalUsd,
  formatStructuredRatePrice,
  type CostLineItem,
  type MultimodalModelEvidence,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';

interface MultimodalEvidencePanelProps {
  model: MultimodalToolModelData;
  lineItems: readonly CostLineItem[];
  evidence: MultimodalModelEvidence;
  warnings: readonly string[];
  disclosures: readonly string[];
  errors?: readonly string[];
}

function formatDateShort(raw: string | null | undefined): string {
  if (!raw) return 'Not recorded';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  return trimmed;
}

function rateStatusBadge(status: CostLineItem['rateStatus']): { label: string; className: string } {
  switch (status) {
    case 'verified':
      return { label: 'Verified', className: 'bg-emerald-50 text-emerald-800 ring-emerald-200' };
    case 'estimated':
      return { label: 'Estimated', className: 'bg-sky-50 text-sky-800 ring-sky-200' };
    case 'free':
      return { label: 'Verified $0', className: 'bg-teal-50 text-teal-800 ring-teal-200' };
    case 'missing':
      return { label: 'Unknown rate', className: 'bg-amber-50 text-amber-900 ring-amber-200' };
    case 'unsupported':
      return { label: 'Unsupported', className: 'bg-rose-50 text-rose-800 ring-rose-200' };
    case 'unavailable':
      return { label: 'Unavailable', className: 'bg-slate-100 text-slate-700 ring-slate-200' };
  }
}

export default function MultimodalEvidencePanel({
  model,
  lineItems,
  evidence,
  warnings,
  disclosures,
  errors = [],
}: MultimodalEvidencePanelProps) {
  const uniqueSources = Array.from(
    new Set(
      [evidence.pricingSourceUrl, ...evidence.rateSourceUrls].filter(
        (u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u)
      )
    )
  );

  return (
    <div className="space-y-4">
      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 space-y-1.5"
        >
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>Invalid calculation input</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {errors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 space-y-1.5"
        >
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>Provider conditions &amp; notices</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 leading-relaxed">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Itemized cost breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-950">Itemized cost breakdown</h2>
          <span className="text-xs text-slate-500">Full precision internally · rounded for display</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">Component</th>
                <th className="py-2 px-3">Quantity</th>
                <th className="py-2 px-3">Unit Rate</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 pl-3 text-right">Est. Cost (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lineItems.map((item) => {
                const badge = rateStatusBadge(item.rateStatus);
                const unitSuffix = item.unit ? ` ${BILLING_UNIT_META[item.unit].rateSuffix}` : '';
                return (
                  <tr key={item.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{item.label}</div>
                      {item.pricingTier && (
                        <div className="text-[11px] text-slate-500">Tier: {item.pricingTier}</div>
                      )}
                      {item.effectiveDate && (
                        <div className="text-[11px] font-medium text-indigo-700">
                          Effective date: {item.effectiveDate}
                        </div>
                      )}
                      {item.note && (
                        <div className="mt-0.5 text-[11px] leading-snug text-slate-500">
                          {item.note}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {item.quantity !== null
                        ? `${item.quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${item.quantityUnit}`
                        : 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {item.rateAmountUsd !== null
                        ? `${formatMultimodalUsd(item.rateAmountUsd)}${unitSuffix}`
                        : 'Unknown'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-950 whitespace-nowrap">
                      {item.costUsd !== null ? formatMultimodalUsd(item.costUsd) : 'Unknown'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Verified structured schedule & evidence provenance */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-950">
              Verified pricing schedule &amp; evidence ({model.name})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>Verified: {formatDateShort(evidence.pricingVerifiedDate)}</span>
            {evidence.effectiveDates.length > 0 && (
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-800">
                Effective: {evidence.effectiveDates.join(', ')}
              </span>
            )}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium capitalize text-slate-700">
              Source tier: {evidence.pricingSourceTier}
            </span>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {model.rates.map((rate, idx) => (
            <div
              key={`${rate.metric}-${rate.unit}-${idx}`}
              className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs space-y-1"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-900">{rate.metric}</span>
                <span className="font-mono font-bold text-teal-900 whitespace-nowrap">
                  {formatStructuredRatePrice(rate)}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                {rate.pricingTier && <span>Tier: {rate.pricingTier}</span>}
                {rate.providerHost && <span>Host: {rate.providerHost}</span>}
                {rate.effectiveDate && (
                  <span className="font-semibold text-indigo-700">
                    Effective: {rate.effectiveDate}
                  </span>
                )}
              </div>
              {rate.conditions.length > 0 && (
                <p className="text-[11px] leading-snug text-slate-600">
                  {rate.conditions.map((c) => c.label).join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>

        {uniqueSources.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="font-semibold text-slate-600">Pricing sources:</span>
            {uniqueSources.map((url) => {
              let host = url;
              try {
                host = new URL(url).hostname;
              } catch {
                // Keep raw url
              }
              return (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-teal-800 hover:border-teal-400 hover:bg-teal-50"
                >
                  <span>{host}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        )}

        {disclosures.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Info className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Scope &amp; methodology disclosures</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-[11px] leading-relaxed text-slate-600">
              {disclosures.map((d, idx) => (
                <li key={idx}>{d}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
