'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Info, Scale } from 'lucide-react';
import {
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
} from '@/lib/compareEngine';
import { formatCurrency } from '@/lib/pricingEngine';

interface InteractiveCostEstimatorProps {
  models: CompareModelProjection[];
}

const WORKLOAD_PRESETS = [
  { id: 'starter', label: '1M', input: 750_000, output: 250_000, hint: 'Starter' },
  { id: 'prod', label: '10M', input: 7_500_000, output: 2_500_000, hint: 'Production' },
  { id: 'scale', label: '50M', input: 35_000_000, output: 15_000_000, hint: 'Scale' },
] as const;

const CACHE_OPTIONS = [0, 25, 50, 75] as const;
const BATCH_OPTIONS = [0, 50, 100] as const;

const SLIDER_MIN = 0.1;
const SLIDER_MAX = 50;

function formatTokensShort(tokens: number): string {
  const m = tokens / 1_000_000;
  return m >= 10 ? `${m.toFixed(0)}M` : `${m.toFixed(1)}M`;
}

function sliderProgress(val: number): string {
  const pct = ((val - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN)) * 100;
  return `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
}

function fmtUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  if (value > 0 && value < 0.01) return '< $0.01';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value < 10 ? 2 : 2,
    maximumFractionDigits: value < 1 ? 4 : 2,
  }).format(value);
}

export function InteractiveCostEstimator({ models }: InteractiveCostEstimatorProps) {
  const defaultSlug = models[0]?.slug ?? '';
  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  const [endpointMode, setEndpointMode] = useState<'first-party' | 'cheapest'>('first-party');
  const [inputM, setInputM] = useState(7.5);
  const [outputM, setOutputM] = useState(2.5);
  const [cacheHitPercent, setCacheHitPercent] = useState<number>(0);
  const [batchPercent, setBatchPercent] = useState<number>(0);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? models[0] ?? null,
    [models, selectedSlug],
  );

  const quickPicks = useMemo(() => models.slice(0, 4), [models]);

  const evaluation = useMemo(() => {
    if (!selectedModel) return null;
    return evaluateModelForCompareWorkload(
      selectedModel,
      {
        monthlyInputTokens: Math.round(inputM * 1_000_000),
        monthlyOutputTokens: Math.round(outputM * 1_000_000),
        cacheHitPercent,
        batchPercent,
      },
      endpointMode,
    );
  }, [selectedModel, inputM, outputM, cacheHitPercent, batchPercent, endpointMode]);

  if (!selectedModel || !evaluation) return null;

  const ep = evaluation.activeEndpoint;
  const monthlyCost = ep.monthlyCost;
  const totalTokens = inputM + outputM;
  const effectivePerM =
    monthlyCost !== null && totalTokens > 0 ? monthlyCost / totalTokens : null;

  const cacheSupported = ep.cachedInputPer1M !== null;
  const batchSupported = ep.batchDiscount !== null && ep.batchDiscount > 0;

  const compareHref = `/compare?models=${encodeURIComponent(selectedModel.slug)}&workloadInput=${Math.round(
    inputM * 1_000_000,
  )}&workloadOutput=${Math.round(outputM * 1_000_000)}&cache=${cacheHitPercent}&batch=${batchPercent}`;

  const activePreset = WORKLOAD_PRESETS.find(
    (p) =>
      Math.round(inputM * 1_000_000) === p.input &&
      Math.round(outputM * 1_000_000) === p.output,
  )?.id;

  return (
    <section
      id="estimator"
      aria-labelledby="estimator-heading"
      className="pb-card scroll-mt-24 p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="pb-eyebrow">Canonical Estimator</p>
          <h2 id="estimator-heading" className="pb-h3 mt-1.5">
            Monthly Token Cost Simulator
          </h2>
        </div>
        <div
          role="group"
          aria-label="Endpoint pricing mode"
          className="pb-tablist"
        >
          <button
            type="button"
            aria-pressed={endpointMode === 'first-party'}
            onClick={() => setEndpointMode('first-party')}
            className="pb-tab text-[12px]"
            style={{ minHeight: '30px', paddingInline: '0.625rem' }}
          >
            Official API
          </button>
          <button
            type="button"
            aria-pressed={endpointMode === 'cheapest'}
            onClick={() => setEndpointMode('cheapest')}
            className="pb-tab text-[12px]"
            style={{ minHeight: '30px', paddingInline: '0.625rem' }}
          >
            Cheapest host
          </button>
        </div>
      </div>

      {/* Model Selector + Quick Picks */}
      <div className="mt-4 space-y-2.5">
        <label htmlFor="pb-estimator-model" className="block text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
          Model ({models.length} active text models)
        </label>
        <select
          id="pb-estimator-model"
          value={selectedModel.slug}
          onChange={(e) => setSelectedSlug(e.target.value)}
          className="pb-select"
        >
          {models.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name} — {m.provider}
            </option>
          ))}
        </select>

        {quickPicks.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Quick select flagship models">
            {quickPicks.map((m) => (
              <button
                key={m.slug}
                type="button"
                aria-pressed={m.slug === selectedModel.slug}
                onClick={() => setSelectedSlug(m.slug)}
                className="pb-chip justify-center truncate"
                style={{ minHeight: '30px', paddingInline: '0.5rem', fontSize: '0.6875rem' }}
              >
                <span className="truncate">{m.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Workload Presets & Sliders */}
      <div className="mt-5 space-y-3.5 pt-4" style={{ borderTop: '1px solid var(--pb-border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
            Monthly token volume
          </span>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Workload presets">
            {WORKLOAD_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={activePreset === preset.id}
                onClick={() => {
                  setInputM(preset.input / 1_000_000);
                  setOutputM(preset.output / 1_000_000);
                }}
                className="pb-chip pb-mono"
                style={{ minHeight: '28px', paddingInline: '0.55rem', fontSize: '0.6875rem' }}
              >
                {preset.label} · {preset.hint}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="flex items-center justify-between text-[12px]" style={{ color: 'var(--pb-ink-secondary)' }}>
            <span>Input tokens / month</span>
            <strong className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {formatTokensShort(inputM * 1_000_000)}
            </strong>
          </span>
          <input
            type="range"
            className="pb-slider"
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={0.1}
            value={inputM}
            aria-label="Input tokens per month in millions"
            aria-valuetext={`${inputM.toFixed(1)} million input tokens`}
            style={{ ['--pb-progress' as string]: sliderProgress(inputM) }}
            onChange={(e) => setInputM(e.currentTarget.valueAsNumber)}
          />
        </label>

        <label className="block space-y-1">
          <span className="flex items-center justify-between text-[12px]" style={{ color: 'var(--pb-ink-secondary)' }}>
            <span>Output tokens / month</span>
            <strong className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {formatTokensShort(outputM * 1_000_000)}
            </strong>
          </span>
          <input
            type="range"
            className="pb-slider"
            min={SLIDER_MIN}
            max={SLIDER_MAX}
            step={0.1}
            value={outputM}
            aria-label="Output tokens per month in millions"
            aria-valuetext={`${outputM.toFixed(1)} million output tokens`}
            style={{ ['--pb-progress' as string]: sliderProgress(outputM) }}
            onChange={(e) => setOutputM(e.currentTarget.valueAsNumber)}
          />
        </label>

        {/* Cache & Batch */}
        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="flex items-center justify-between text-[12px]" style={{ color: 'var(--pb-ink-secondary)' }}>
              <span>Cache hit rate</span>
              <span className="pb-mono text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                {cacheSupported && ep.cachedInputPer1M !== null
                  ? `${formatCurrency(ep.cachedInputPer1M)}/M`
                  : 'Not listed'}
              </span>
            </span>
            <div className="grid grid-cols-4 gap-1" role="group" aria-label="Prompt cache hit percentage">
              {CACHE_OPTIONS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  aria-pressed={cacheHitPercent === pct}
                  onClick={() => setCacheHitPercent(pct)}
                  className="pb-chip pb-mono justify-center px-0"
                  style={{ minHeight: '30px', fontSize: '0.6875rem' }}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="flex items-center justify-between text-[12px]" style={{ color: 'var(--pb-ink-secondary)' }}>
              <span>Batch API share</span>
              <span className="pb-mono text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                {batchSupported && ep.batchDiscount !== null
                  ? `-${Math.round(ep.batchDiscount * 100)}% off`
                  : 'Not listed'}
              </span>
            </span>
            <div className="grid grid-cols-3 gap-1" role="group" aria-label="Batch API percentage">
              {BATCH_OPTIONS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  aria-pressed={batchPercent === pct}
                  onClick={() => setBatchPercent(pct)}
                  className="pb-chip pb-mono justify-center px-0"
                  style={{ minHeight: '30px', fontSize: '0.6875rem' }}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Output Readout */}
      <div
        className="pb-panel mt-5 p-4"
        style={{ backgroundColor: 'var(--pb-surface-subtle)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
              Estimated 30-day spend (USD)
            </p>
            <output
              data-testid="estimator-monthly-cost"
              className="pb-mono mt-1 block text-[2rem] font-semibold leading-none tracking-[-0.03em]"
              style={{ color: 'var(--pb-ink)' }}
            >
              {fmtUsd(monthlyCost)}
            </output>
          </div>
          <span
            className={
              ep.evidenceStatus === 'Verified'
                ? 'pb-badge-verified'
                : ep.evidenceStatus === 'Estimated'
                  ? 'pb-badge-estimated'
                  : 'pb-badge-neutral'
            }
          >
            {ep.evidenceStatus === 'Verified' ? (
              <CheckCircle2 size={12} aria-hidden="true" />
            ) : (
              <Info size={12} aria-hidden="true" />
            )}
            {ep.evidenceStatus}
          </span>
        </div>

        <dl
          className="mt-3.5 grid grid-cols-3 gap-2 pt-3 text-[12px]"
          style={{ borderTop: '1px solid var(--pb-border)' }}
        >
          <div>
            <dt style={{ color: 'var(--pb-ink-muted)' }}>Input / 1M</dt>
            <dd className="pb-mono mt-0.5 font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {ep.inputPer1M !== null ? formatCurrency(ep.inputPer1M) : 'N/A'}
            </dd>
          </div>
          <div>
            <dt style={{ color: 'var(--pb-ink-muted)' }}>Output / 1M</dt>
            <dd className="pb-mono mt-0.5 font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {ep.outputPer1M !== null ? formatCurrency(ep.outputPer1M) : 'N/A'}
            </dd>
          </div>
          <div>
            <dt style={{ color: 'var(--pb-ink-muted)' }}>Eff. / 1M</dt>
            <dd className="pb-mono mt-0.5 font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {effectivePerM !== null ? formatCurrency(effectivePerM) : 'N/A'}
            </dd>
          </div>
        </dl>

        <p className="mt-2.5 text-[11px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
          Endpoint: <strong style={{ color: 'var(--pb-ink-secondary)' }}>{ep.host}</strong> ({ep.providerType})
          {!cacheSupported && cacheHitPercent > 0 ? ' · No documented cache rate; standard input rate used.' : ''}
          {!batchSupported && batchPercent > 0 ? ' · No documented batch discount applied.' : ''}
        </p>
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href={compareHref} className="pb-btn-primary flex-1 sm:flex-initial">
          <Scale size={15} aria-hidden="true" />
          Compare workload
        </Link>
        <div className="flex items-center gap-3 text-[13px]">
          <Link prefetch={false} href={`/models/${selectedModel.slug}`} className="pb-link inline-flex items-center gap-1">
            Model spec <ArrowRight size={13} aria-hidden="true" />
          </Link>
          <Link prefetch={false} href="/tools" className="pb-btn-ghost text-[13px]">
            All tools
          </Link>
        </div>
      </div>
    </section>
  );
}
