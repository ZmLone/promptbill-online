import React, { useMemo, useState } from 'react';
import { ArrowRight, Scale } from 'lucide-react';
import {
  evaluateModelForCompareWorkload,
  type CompareModelProjection,
} from '@/lib/compareEngine';
import { formatCurrency } from '@/lib/pricingEngine';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTableContainer,
  MetricCard,
  RangeSlider,
  SegmentedControl,
  Select,
  StatGrid,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/design-system';

export interface CalculatorPreset {
  slug: string;
  inputM: number;
  outputM: number;
  cache: number;
  batch: number;
}

export interface CalculatorWorkspaceViewProps {
  models: CompareModelProjection[];
  initialPreset?: CalculatorPreset | null;
  onNavigateExternal: (href: string) => void;
}

const PRESETS = [
  { id: '1m', label: '1M Starter', inputM: 0.75, outputM: 0.25 },
  { id: '10m', label: '10M Prod', inputM: 7.5, outputM: 2.5 },
  { id: '50m', label: '50M Scale', inputM: 35, outputM: 15 },
  { id: '250m', label: '250M Enterprise', inputM: 180, outputM: 70 },
] as const;

function fmtUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  if (value > 0 && value < 0.01) return '< $0.01';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value < 1 ? 4 : 2,
  }).format(value);
}

export function CalculatorWorkspaceView({
  models,
  initialPreset,
  onNavigateExternal,
}: CalculatorWorkspaceViewProps) {
  const defaultSlug =
    (initialPreset?.slug && models.some((m) => m.slug === initialPreset.slug)
      ? initialPreset.slug
      : models[0]?.slug) ?? '';

  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  const [endpointMode, setEndpointMode] = useState<'first-party' | 'cheapest'>('first-party');
  const [inputM, setInputM] = useState(initialPreset?.inputM ?? 7.5);
  const [outputM, setOutputM] = useState(initialPreset?.outputM ?? 2.5);
  const [cacheHitPercent, setCacheHitPercent] = useState(initialPreset?.cache ?? 0);
  const [batchPercent, setBatchPercent] = useState(initialPreset?.batch ?? 0);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? models[0] ?? null,
    [models, selectedSlug],
  );

  const workload = useMemo(
    () => ({
      monthlyInputTokens: Math.round(inputM * 1_000_000),
      monthlyOutputTokens: Math.round(outputM * 1_000_000),
      cacheHitPercent,
      batchPercent,
    }),
    [inputM, outputM, cacheHitPercent, batchPercent],
  );

  const evaluation = useMemo(() => {
    if (!selectedModel) return null;
    return evaluateModelForCompareWorkload(selectedModel, workload, endpointMode);
  }, [selectedModel, workload, endpointMode]);

  const baselineEval = useMemo(() => {
    if (!selectedModel) return null;
    return evaluateModelForCompareWorkload(
      selectedModel,
      { ...workload, cacheHitPercent: 0, batchPercent: 0 },
      endpointMode,
    );
  }, [selectedModel, workload, endpointMode]);

  const peerComparisons = useMemo(() => {
    return models
      .map((m) => {
        const res = evaluateModelForCompareWorkload(m, workload, endpointMode);
        return {
          slug: m.slug,
          name: m.name,
          provider: m.provider,
          score: m.score,
          monthlyCost: res.activeEndpoint.monthlyCost,
          endpointLabel: res.activeEndpoint.host,
        };
      })
      .filter((r) => r.monthlyCost !== null && Number.isFinite(r.monthlyCost))
      .sort((a, b) => (a.monthlyCost ?? Infinity) - (b.monthlyCost ?? Infinity))
      .slice(0, 5);
  }, [models, workload, endpointMode]);

  if (!selectedModel || !evaluation) return null;

  const ep = evaluation.activeEndpoint;
  const monthlyCost = ep.monthlyCost;
  const baselineCost = baselineEval?.activeEndpoint.monthlyCost ?? null;
  const savings =
    monthlyCost !== null && baselineCost !== null ? Math.max(0, baselineCost - monthlyCost) : null;
  const totalTokensM = inputM + outputM;
  const effectivePerM = monthlyCost !== null && totalTokensM > 0 ? monthlyCost / totalTokensM : null;

  const cacheSupported = ep.cachedInputPer1M !== null;
  const batchSupported = ep.batchDiscount !== null && ep.batchDiscount > 0;
  const compareHref = `/compare?models=${encodeURIComponent(selectedModel.slug)}&workloadInput=${workload.monthlyInputTokens}&workloadOutput=${workload.monthlyOutputTokens}&cache=${cacheHitPercent}&batch=${batchPercent}`;

  return (
    <div className="space-y-6">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--pb-border)' }}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pb-eyebrow">Cost Tool Workspace</span>
            <Badge variant="accent">Canonical Pricing Engine</Badge>
          </div>
          <h1 className="pb-h2 text-[1.45rem] sm:text-[1.75rem]">Monthly Cost Calculator</h1>
          <p className="text-[14px]" style={{ color: 'var(--pb-ink-muted)' }}>
            Powered directly by <code className="pb-mono text-[12px]">evaluateModelForCompareWorkload</code> — honest discount disclosures with zero hardcoded rates.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => onNavigateExternal(compareHref)}>
          <Scale size={14} aria-hidden="true" />
          Open in /compare
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        {/* Parameter Panel */}
        <Card padding="lg" className="space-y-5 self-start">
          <div className="space-y-3">
            <Select
              label="Primary Model"
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              options={models.map((m) => ({
                value: m.slug,
                label: `${m.name} (${m.provider})`,
              }))}
            />

            <div className="space-y-1.5">
              <span className="block text-[13px] font-medium" style={{ color: 'var(--pb-ink)' }}>
                Endpoint selection
              </span>
              <SegmentedControl
                label="Endpoint selection"
                value={endpointMode}
                onChange={(val) => setEndpointMode(val)}
                options={[
                  { id: 'first-party' as const, label: 'Official API' },
                  { id: 'cheapest' as const, label: 'Cheapest Verified' },
                ]}
              />
            </div>
          </div>

          <div
            className="space-y-2 pt-4"
            style={{ borderTop: '1px solid var(--pb-border)' }}
          >
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
              Traffic Presets
            </p>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map((p) => {
                const active = inputM === p.inputM && outputM === p.outputM;
                return (
                  <Button
                    key={p.id}
                    variant={active ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setInputM(p.inputM);
                      setOutputM(p.outputM);
                    }}
                  >
                    {p.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div
            className="space-y-4 pt-4"
            style={{ borderTop: '1px solid var(--pb-border)' }}
          >
            <RangeSlider
              label="Monthly Input Tokens"
              valueLabel={`${inputM.toFixed(inputM >= 10 ? 0 : 2)}M`}
              min={0.1}
              max={200}
              step={0.1}
              value={inputM}
              onChange={(val) => setInputM(val)}
            />

            <RangeSlider
              label="Monthly Output Tokens"
              valueLabel={`${outputM.toFixed(outputM >= 10 ? 0 : 2)}M`}
              min={0.1}
              max={100}
              step={0.1}
              value={outputM}
              onChange={(val) => setOutputM(val)}
            />

            <RangeSlider
              label="Prompt Cache Hit Share"
              valueLabel={`${cacheHitPercent}%`}
              min={0}
              max={90}
              step={5}
              value={cacheHitPercent}
              onChange={(val) => setCacheHitPercent(val)}
            />

            <RangeSlider
              label="Batch API Share"
              valueLabel={`${batchPercent}%`}
              min={0}
              max={100}
              step={10}
              value={batchPercent}
              onChange={(val) => setBatchPercent(val)}
            />
          </div>
        </Card>

        {/* Live Analytical Results */}
        <div className="min-w-0 space-y-5">
          <StatGrid columns={2}>
            <MetricCard
              label="Estimated 30-Day Spend"
              value={fmtUsd(monthlyCost)}
              hint={`Routed via ${ep.host}`}
              badge={{ label: endpointMode === 'cheapest' ? 'Cheapest' : 'Official', variant: endpointMode === 'cheapest' ? 'verified' : 'neutral' }}
            />
            <MetricCard
              label="Annualized Run Rate"
              value={monthlyCost !== null ? fmtUsd(monthlyCost * 12) : 'Unavailable'}
              hint={`${totalTokensM.toFixed(1)}M total tokens / month`}
            />
            <MetricCard
              label="Effective Rate / 1M"
              value={effectivePerM !== null ? formatCurrency(effectivePerM) : 'Unavailable'}
              hint={`List In ${ep.inputPer1M !== null ? formatCurrency(ep.inputPer1M) : 'N/A'} · Out ${ep.outputPer1M !== null ? formatCurrency(ep.outputPer1M) : 'N/A'}`}
            />
            <MetricCard
              label="Cache + Batch Savings"
              value={savings !== null && savings > 0 ? fmtUsd(savings) : '$0.00'}
              hint={baselineCost && savings && savings > 0 ? `${((savings / baselineCost) * 100).toFixed(1)}% vs uncached` : 'Adjust cache/batch sliders to model discounts'}
              badge={savings && savings > 0 ? { label: 'Active', variant: 'verified' } : undefined}
            />
          </StatGrid>

          {(cacheHitPercent > 0 && !cacheSupported) || (batchPercent > 0 && !batchSupported) ? (
            <Alert variant="estimated" title="Unsupported discount disclosure">
              {cacheHitPercent > 0 && !cacheSupported && (
                <span>
                  {selectedModel.name} ({ep.host}) has no verified cached-input rate — cache share is not discounted.{' '}
                </span>
              )}
              {batchPercent > 0 && !batchSupported && (
                <span>
                  {selectedModel.name} ({ep.host}) has no verified Batch API discount — batch share is billed at list rates.
                </span>
              )}
            </Alert>
          ) : null}

          <Card padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="pb-h3">Top-5 Cost-Ranked Peer Models</h2>
                <p className="mt-0.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Same workload ({inputM.toFixed(1)}M in / {outputM.toFixed(1)}M out, {cacheHitPercent}% cache, {batchPercent}% batch) across top 40 active models.
                </p>
              </div>
              <span className="pb-mono text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                {endpointMode === 'cheapest' ? 'Cheapest verified' : 'Official API'}
              </span>
            </div>

            <DataTableContainer label="Cost-ranked peer models for current workload">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>Model</TableHeaderCell>
                    <TableHeaderCell className="hidden sm:table-cell">Endpoint</TableHeaderCell>
                    <TableHeaderCell align="right" className="hidden md:table-cell">Score</TableHeaderCell>
                    <TableHeaderCell align="right">30-Day Est.</TableHeaderCell>
                    <TableHeaderCell align="right">Select</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {peerComparisons.map((peer) => {
                    const isCurrent = peer.slug === selectedModel.slug;
                    return (
                      <TableRow key={peer.slug}>
                        <TableCell>
                          <p className="font-semibold" style={{ color: 'var(--pb-ink)' }}>
                            {peer.name}
                            {isCurrent && <span className="ml-2 pb-badge-accent">Current</span>}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                            {peer.provider}
                          </p>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-[12px]">
                          {peer.endpointLabel}
                        </TableCell>
                        <TableCell align="right" className="hidden md:table-cell pb-mono">
                          {peer.score !== null ? peer.score.toFixed(1) : '—'}
                        </TableCell>
                        <TableCell align="right" className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
                          {fmtUsd(peer.monthlyCost)}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            variant={isCurrent ? 'ghost' : 'secondary'}
                            size="sm"
                            disabled={isCurrent}
                            onClick={() => setSelectedSlug(peer.slug)}
                          >
                            {isCurrent ? 'Active' : 'Use'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </DataTableContainer>
          </Card>
        </div>
      </div>
    </div>
  );
}
