'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { EndpointSelectionMode } from '../lib/endpointPricing';
import type { CompareModelProjection } from '../lib/compareEngine';
import {
  DEFAULT_ALTERNATIVES_WORKLOAD,
  evaluateAlternatives,
  type AlternativeFilterPreset,
} from '../lib/alternativesEngine';
import {
  formatLicenseCategoryLabel,
  formatLifecycleLabel,
  formatSelfHostabilityLabel,
} from '../lib/discoveryFoundation';
import { formatTokenPrice } from '../lib/formatPrice';
import { EndpointModeSwitcher } from './EndpointModeSwitcher';
import { ModelStatusBadge } from './ModelStatusBadge';

interface AlternativesDetailClientProps {
  target: CompareModelProjection;
  candidates: CompareModelProjection[];
  validProviderSlugs?: string[];
}

const PRESETS: { id: AlternativeFilterPreset; label: string }[] = [
  { id: 'all', label: 'All compatible' },
  { id: 'cheaper', label: 'Lower cost' },
  { id: 'same_or_higher_score', label: 'Same or higher score' },
  { id: 'faster', label: 'Faster (tok/s)' },
  { id: 'open_weight', label: 'Open weights' },
  { id: 'longer_context', label: 'Equal or larger context' },
];

function fmtUsd(val: number | null, isFree = false): string {
  if (val === 0 && isFree) return '$0.00 (Free)';
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'Unavailable';
  return formatTokenPrice(val);
}

export function AlternativesDetailClient({
  target,
  candidates,
  validProviderSlugs,
}: AlternativesDetailClientProps) {
  const validProviderSet = useMemo(
    () => (validProviderSlugs ? new Set(validProviderSlugs) : null),
    [validProviderSlugs],
  );
  const canLinkProvider = (slug: string | null | undefined) =>
    Boolean(slug && slug !== 'router-meta' && (!validProviderSet || validProviderSet.has(slug)));
  const [endpointMode, setEndpointMode] = useState<EndpointSelectionMode>('cheapest');
  const [preset, setPreset] = useState<AlternativeFilterPreset>('all');
  const [monthlyCalls, setMonthlyCalls] = useState<number>(10_000);
  const [inputTokensPerCall, setInputTokensPerCall] = useState<number>(
    DEFAULT_ALTERNATIVES_WORKLOAD.inputTokensPerCall ?? 3_500,
  );
  const [outputTokensPerCall, setOutputTokensPerCall] = useState<number>(
    DEFAULT_ALTERNATIVES_WORKLOAD.outputTokensPerCall ?? 500,
  );
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(0);
  const [batchPercent, setBatchPercent] = useState<number>(0);
  const [requireAllTargetCaps, setRequireAllTargetCaps] = useState<boolean>(false);

  const workload = useMemo(
    () => ({
      monthlyInputTokens: monthlyCalls * inputTokensPerCall,
      monthlyOutputTokens: target.isNonGenerative ? 0 : monthlyCalls * outputTokensPerCall,
      inputTokensPerCall,
      outputTokensPerCall: target.isNonGenerative ? 0 : outputTokensPerCall,
      cacheHitPercent,
      batchPercent,
    }),
    [
      monthlyCalls,
      inputTokensPerCall,
      outputTokensPerCall,
      cacheHitPercent,
      batchPercent,
      target.isNonGenerative,
    ],
  );

  const { evaluatedTarget, alternatives } = useMemo(
    () =>
      evaluateAlternatives(target, candidates, {
        workload,
        endpointMode,
        preset,
        requireAllTargetCapabilities: requireAllTargetCaps,
      }),
    [target, candidates, workload, endpointMode, preset, requireAllTargetCaps],
  );

  return (
    <div className="space-y-6">
      {/* Evaluation disclaimer banner (P03-03 requirement) */}
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] px-4 py-3 text-xs sm:text-sm text-[var(--pb-estimated)]"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[var(--pb-estimated)]" aria-hidden="true" />
        <p>
          <strong>Evaluation required before switching:</strong> Lower API cost or a similar
          composite benchmark score never guarantees equivalent task success on your prompts.
          Check required-capability gaps, context limits, and license terms below, then validate
          finalists on your own evaluation set.
        </p>
      </div>

      {/* Workload & Endpoint Controls */}
      <section className="pb-panel p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pb-border)] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--pb-accent-text)]">
              Baseline Target Model
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[var(--pb-ink)]">{target.name}</h2>
              <ModelStatusBadge record={target} />
              <span className="text-xs text-[var(--pb-ink-muted)]">
                by{' '}
                {canLinkProvider(target.providerSlug) ? (
                  <Link prefetch={false} href={`/providers/${target.providerSlug}`} className="font-semibold underline">
                    {target.provider}
                  </Link>
                ) : (
                  <span className="font-semibold text-[var(--pb-ink)]">{target.provider}</span>
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--pb-ink-muted)]">
              Active endpoint: <strong>{evaluatedTarget.activeEndpoint.host}</strong> (
              {evaluatedTarget.activeEndpoint.providerType}) · Est. workload cost:{' '}
              <strong className="font-mono text-[var(--pb-ink)]">
                {fmtUsd(
                  evaluatedTarget.activeEndpoint.monthlyCost,
                  evaluatedTarget.activeEndpoint.isFreeOffer,
                )}
                /mo
              </strong>{' '}
              · Score:{' '}
              <strong className="font-mono text-[var(--pb-ink)]">
                {target.score !== null ? target.score.toFixed(1) : 'N/A'}
              </strong>{' '}
              · Context: <strong>{target.contextWindow ?? 'Unknown'}</strong>
            </p>
          </div>
          <EndpointModeSwitcher mode={endpointMode} onChange={setEndpointMode} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
          <label className="block">
            <span className="font-semibold text-[var(--pb-ink-muted)]">Monthly requests</span>
            <input
              type="number"
              min={100}
              max={50_000_000}
              step={1000}
              value={monthlyCalls}
              onChange={(e) => setMonthlyCalls(Math.max(100, Number(e.target.value) || 0))}
              className="mt-1 min-h-10 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-mono text-xs text-[var(--pb-ink)]"
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[var(--pb-ink-muted)]">Input tokens / req</span>
            <input
              type="number"
              min={0}
              max={2_000_000}
              step={500}
              value={inputTokensPerCall}
              onChange={(e) => setInputTokensPerCall(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 min-h-10 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-mono text-xs text-[var(--pb-ink)]"
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[var(--pb-ink-muted)]">Output tokens / req</span>
            <input
              type="number"
              min={0}
              max={500_000}
              step={100}
              disabled={target.isNonGenerative}
              value={outputTokensPerCall}
              onChange={(e) => setOutputTokensPerCall(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 min-h-10 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-mono text-xs text-[var(--pb-ink)] disabled:bg-[var(--pb-surface-subtle)]"
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[var(--pb-ink-muted)]">Cache hit %</span>
            <select
              value={cacheHitPercent}
              onChange={(e) => setCacheHitPercent(Number(e.target.value) || 0)}
              className="mt-1 min-h-10 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-mono text-xs text-[var(--pb-ink)]"
            >
              {[0, 25, 50, 75, 90].map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-semibold text-[var(--pb-ink-muted)]">Batch share %</span>
            <select
              value={batchPercent}
              onChange={(e) => setBatchPercent(Number(e.target.value) || 0)}
              className="mt-1 min-h-10 w-full rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-2.5 font-mono text-xs text-[var(--pb-ink)]"
            >
              {[0, 25, 50, 75, 100].map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--pb-border)] text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Alternative filter presets">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={preset === p.id}
                onClick={() => setPreset(p.id)}
                className={`min-h-9 rounded-full px-3 py-1 font-semibold transition-colors ${
                  preset === p.id
                    ? 'bg-[var(--pb-accent)] text-white'
                    : 'border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-subtle)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 font-medium text-[var(--pb-ink-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={requireAllTargetCaps}
              onChange={(e) => setRequireAllTargetCaps(e.target.checked)}
              className="h-4 w-4 accent-[var(--pb-accent)]"
            />
            Require zero capability gaps (confirmed support only)
          </label>
        </div>
      </section>

      {/* P03-04: Same-Model Alternative Deployments */}
      {evaluatedTarget.deployments.length > 1 ? (
        <section className="pb-panel p-4 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--pb-ink-muted)]">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                Same-Model Deployments (No Model Change Required)
              </p>
              <h2 className="text-base font-bold text-[var(--pb-ink)]">
                Compare {evaluatedTarget.deployments.length} hosting endpoints for {target.name}
              </h2>
            </div>
            <Link prefetch={false}
              href={`/models/${target.slug}#hosting-endpoints`}
              className="text-xs font-semibold text-[var(--pb-accent-text)] hover:underline"
            >
              Inspect all endpoint specs →
            </Link>
          </div>

          <div className="pb-scroll-x rounded-xl border border-[var(--pb-border)]" role="region" aria-label="Same-model hosting endpoints" tabIndex={0}>
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead className="bg-[var(--pb-surface-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--pb-ink-muted)]">
                <tr>
                  <th scope="col" className="px-3 py-2.5">Serving Provider</th>
                  <th scope="col" className="px-3 py-2.5">Type</th>
                  <th scope="col" className="px-3 py-2.5 text-right">In / Out ($/1M)</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Speed / Latency</th>
                  <th scope="col" className="px-3 py-2.5">Evidence</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Workload Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pb-border)]">
                {evaluatedTarget.deployments.map((dep, idx) => (
                  <tr key={`${dep.host}-${idx}`} className="bg-[var(--pb-surface)]">
                    <th scope="row" className="px-3 py-2.5 font-semibold text-[var(--pb-ink)]">
                      {dep.host}
                    </th>
                    <td className="px-3 py-2.5 text-[var(--pb-ink-muted)]">{dep.providerType}</td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {dep.inputPer1M !== null && dep.outputPer1M !== null
                        ? `${fmtUsd(dep.inputPer1M, dep.isFreeOffer)} / ${fmtUsd(dep.outputPer1M, dep.isFreeOffer)}`
                        : 'Unknown'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[var(--pb-ink-muted)]">
                      {dep.tokPerSec !== null ? `${dep.tokPerSec} tok/s` : '—'} ·{' '}
                      {dep.latencyMs !== null ? `${dep.latencyMs} ms` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--pb-ink-muted)]">{dep.evidenceStatus}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-[var(--pb-ink)]">
                      {fmtUsd(dep.monthlyCost, dep.isFreeOffer)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Alternative Models List */}
      <section aria-label="Alternative models" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--pb-ink)]">
            {alternatives.length} Compatible Active Alternative
            {alternatives.length === 1 ? '' : 's'} to {target.name}
          </h2>
          <Link prefetch={false}
            href={`/tools/llm-selector`}
            className="text-xs font-semibold text-[var(--pb-accent-text)] hover:underline"
          >
            Run custom workload finder →
          </Link>
        </div>

        {alternatives.length === 0 ? (
          <div className="rounded-xl border border-[var(--pb-border)] bg-[var(--pb-surface)] p-8 text-center text-sm text-[var(--pb-ink-muted)] space-y-2">
            <p className="font-semibold text-[var(--pb-ink)]">
              No compatible alternatives matched the selected filter preset.
            </p>
            <button
              type="button"
              onClick={() => {
                setPreset('all');
                setRequireAllTargetCaps(false);
              }}
              className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-[var(--pb-accent)] px-4 py-1.5 text-xs font-semibold text-white"
            >
              Show all compatible alternatives
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
            {alternatives.map((alt) => {
              const cand = alt.candidate.model;
              const ep = alt.candidate.activeEndpoint;
              return (
                <li
                  key={cand.slug}
                  className="pb-panel p-4 sm:p-5 shadow-2xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link prefetch={false}
                          href={`/models/${cand.slug}`}
                          className="text-base font-bold text-[var(--pb-ink)] hover:underline"
                        >
                          {cand.name}
                        </Link>
                        {alt.isDirectSuccessor ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--pb-accent)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            Direct Successor
                          </span>
                        ) : null}
                        {alt.qualifiesAsCheaperAlternative ? (
                          <span className="rounded-full bg-[var(--pb-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--pb-accent-text)]">
                            Lower cost on this workload
                          </span>
                        ) : null}
                        <ModelStatusBadge record={cand} />
                      </div>
                      <p className="text-xs text-[var(--pb-ink-muted)]">
                        Developer:{' '}
                        {canLinkProvider(cand.providerSlug) ? (
                          <Link prefetch={false}
                            href={`/providers/${cand.providerSlug}`}
                            className="font-semibold text-[var(--pb-ink)] hover:underline"
                          >
                            {cand.provider}
                          </Link>
                        ) : (
                          <span className="font-semibold text-[var(--pb-ink)]">{cand.provider}</span>
                        )}
                        {' · '}Active endpoint: <strong>{ep.host}</strong> ({ep.providerType}) ·{' '}
                        {formatLicenseCategoryLabel(cand.licenseCategory)} ·{' '}
                        {formatSelfHostabilityLabel(cand.selfHostable)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:gap-5 text-right font-mono text-xs">
                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wide text-[var(--pb-ink-muted)]">
                          Est. Monthly
                        </div>
                        <div className="text-sm font-bold text-[var(--pb-ink)]">
                          {fmtUsd(ep.monthlyCost, ep.isFreeOffer)}
                        </div>
                        {alt.costDeltaPercent !== null ? (
                          <div
                            className={`text-[11px] font-semibold ${
                              alt.costDeltaPercent < 0 ? 'text-[var(--pb-accent-text)]' : 'text-[var(--pb-danger)]'
                            }`}
                          >
                            {alt.costDeltaPercent > 0 ? '+' : ''}
                            {Math.round(alt.costDeltaPercent)}% vs target
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wide text-[var(--pb-ink-muted)]">
                          Score
                        </div>
                        <div className="text-sm font-bold text-[var(--pb-ink)]">
                          {cand.score !== null ? cand.score.toFixed(1) : 'Unavailable'}
                        </div>
                        {cand.score !== null && (
                          <p className="text-[11px] text-[var(--pb-ink-muted)]">{cand.benchmarkStatus} evidence</p>
                        )}
                        {alt.scoreDelta !== null ? (
                          <div className="text-[11px] text-[var(--pb-ink-muted)]">
                            {alt.scoreDelta > 0 ? '+' : ''}
                            {alt.scoreDelta.toFixed(1)} pts
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <div className="text-[10px] font-sans uppercase tracking-wide text-[var(--pb-ink-muted)]">
                          Speed / Context
                        </div>
                        <div className="text-sm font-bold text-[var(--pb-ink)]">
                          {ep.tokPerSec !== null ? `${ep.tokPerSec} tok/s` : 'N/A'}
                        </div>
                        <div className="text-[11px] text-[var(--pb-ink-muted)]">
                          {cand.contextWindow ?? 'Unknown'} ctx
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Advantages & Explicit Trade-Offs */}
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs">
                    {alt.advantages.length > 0 ? (
                      <div className="rounded-lg bg-[var(--pb-accent-soft)] p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--pb-accent-text)]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--pb-accent-text)]" aria-hidden="true" />
                          Potential advantages
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-[var(--pb-ink-muted)]">
                          {alt.advantages.map((adv) => (
                            <li key={adv}>{adv}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {alt.tradeoffs.length > 0 ? (
                      <div className="rounded-lg bg-[var(--pb-surface-subtle)] p-3 space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--pb-ink)]">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                          Explicit trade-offs &amp; verification gaps
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-[var(--pb-ink-muted)]">
                          {alt.tradeoffs.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pb-border)] pt-2.5 text-xs">
                    <span className="text-[11px] text-[var(--pb-ink-muted)]">
                      Status: {formatLifecycleLabel(cand.lifecycleKey)} · Evidence:{' '}
                      {cand.evidenceStatus} ({cand.evidenceConfidence})
                    </span>
                    <div className="flex flex-wrap items-center gap-3 font-semibold">
                      <Link
                        href={`/compare?a=${encodeURIComponent(target.slug)}&b=${encodeURIComponent(cand.slug)}&mode=${endpointMode}&workloadInput=${workload.monthlyInputTokens}&workloadOutput=${workload.monthlyOutputTokens}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 text-[var(--pb-accent-text)] hover:underline"
                      >
                        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                        Compare with {target.name}
                      </Link>
                      <Link
                        href={`/models/${cand.slug}`}
                        prefetch={false}
                        className="inline-flex items-center gap-1 text-[var(--pb-ink)] hover:underline"
                      >
                        Specs &amp; endpoints <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
