import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Cpu, Maximize2, Minimize2 } from 'lucide-react';
import { evaluateModelForCompareWorkload } from '@/lib/compareEngine';
import { formatCurrency } from '@/lib/pricingEngine';
import {
  Badge,
  Button,
  Card,
  ChartContainer,
  ChartTooltipCard,
  DashboardGrid,
  DataTableContainer,
  MetricCard,
  StatGrid,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  WorkspaceSection,
} from '@/design-system';
import type { AppShellSnapshot } from '../types';

export interface DashboardViewProps {
  snapshot: AppShellSnapshot;
  widthMode: 'standard' | 'wide';
  onToggleWidthMode: () => void;
  onOpenCalculator: (preset?: { slug: string; inputM: number; outputM: number; cache: number; batch: number }) => void;
  onOpenCatalog: () => void;
  onNavigateExternal: (href: string) => void;
}

const CHART_COLORS = [
  'var(--pb-chart-1)',
  'var(--pb-chart-2)',
  'var(--pb-chart-3)',
  'var(--pb-chart-4)',
  'var(--pb-chart-5)',
  'var(--pb-chart-6)',
];

const STARTER_WORKLOADS = [
  { id: 'wl-support', name: 'Customer Support Triage', inputM: 12, outputM: 3, cache: 50, batch: 0 },
  { id: 'wl-coding', name: 'Coding Assistant (Team of 10)', inputM: 25, outputM: 10, cache: 25, batch: 0 },
  { id: 'wl-batch', name: 'Nightly Document Classification', inputM: 40, outputM: 5, cache: 0, batch: 100 },
] as const;

function fmtUsd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'Unavailable';
  if (val > 0 && val < 0.01) return '< $0.01';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: val < 1 ? 4 : 2,
  }).format(val);
}

function categoryBadge(category: string): { label: string; status: 'verified' | 'estimated' | 'info' | 'neutral' } {
  if (category === 'price') return { label: 'Rate', status: 'verified' };
  if (category === 'launch') return { label: 'Release', status: 'info' };
  if (category === 'benchmark') return { label: 'Benchmark', status: 'estimated' };
  if (category === 'specification') return { label: 'Spec', status: 'neutral' };
  if (category === 'deprecation') return { label: 'Lifecycle', status: 'estimated' };
  if (category === 'endpoint') return { label: 'Endpoint', status: 'verified' };
  return { label: category.charAt(0).toUpperCase() + category.slice(1), status: 'neutral' };
}

export function DashboardView({
  snapshot,
  widthMode,
  onToggleWidthMode,
  onOpenCalculator,
  onOpenCatalog,
  onNavigateExternal,
}: DashboardViewProps) {
  const [selectedProviderSlug, setSelectedProviderSlug] = useState<string>(
    snapshot.providerBreakdown[0]?.providerSlug ?? '',
  );

  const selectedProvider =
    snapshot.providerBreakdown.find((p) => p.providerSlug === selectedProviderSlug) ??
    snapshot.providerBreakdown[0];

  const maxCount = Math.max(1, ...snapshot.providerBreakdown.map((p) => p.modelCount));

  // Evaluate 3 realistic starter workloads against top canonical models
  const workloadRows = useMemo(() => {
    const models = snapshot.calculatorModels;
    const picked = [models[0], models[1] ?? models[0], models[3] ?? models[0]].filter(Boolean);
    return STARTER_WORKLOADS.map((wl, idx) => {
      const m = picked[idx];
      if (!m) return null;
      const evalRes = evaluateModelForCompareWorkload(
        m,
        {
          monthlyInputTokens: Math.round(wl.inputM * 1_000_000),
          monthlyOutputTokens: Math.round(wl.outputM * 1_000_000),
          cacheHitPercent: wl.cache,
          batchPercent: wl.batch,
        },
        'first-party',
      );
      return {
        ...wl,
        modelName: m.name,
        modelSlug: m.slug,
        provider: m.provider,
        monthlyCost: evalRes.activeEndpoint.monthlyCost,
        effectivePerM:
          evalRes.activeEndpoint.monthlyCost !== null
            ? evalRes.activeEndpoint.monthlyCost / (wl.inputM + wl.outputM)
            : null,
      };
    }).filter((r): r is NonNullable<typeof r> => r !== null);
  }, [snapshot.calculatorModels]);

  return (
    <div className="space-y-6">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--pb-border)' }}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pb-eyebrow">Workspace Overview</span>
            <Badge variant="verified">Verified {snapshot.syncDateIso}</Badge>
          </div>
          <h1 className="pb-h2 text-[1.45rem] sm:text-[1.75rem]">Dashboard</h1>
          <p className="text-[14px]" style={{ color: 'var(--pb-ink-muted)' }}>
            Live intelligence telemetry across {snapshot.includedCount} tracked models, {snapshot.providerCount} providers, and canonical pricing projections.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="hidden xl:inline-flex">
            <Button variant="secondary" size="sm" onClick={onToggleWidthMode}>
              {widthMode === 'wide' ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
              {widthMode === 'wide' ? 'Standard Width' : 'Wide Canvas'}
            </Button>
          </span>
          <Button variant="secondary" size="sm" onClick={onOpenCatalog}>
            <Cpu size={14} aria-hidden="true" />
            Browse Models
          </Button>
          <Button variant="primary" size="sm" onClick={() => onOpenCalculator()}>
            <Calculator size={14} aria-hidden="true" />
            Open Calculator
          </Button>
        </div>
      </div>

      <StatGrid columns={4}>
        <MetricCard
          label="Active Tracked Models"
          value={String(snapshot.activeCount)}
          hint={`${snapshot.includedCount} total incl. lifecycle history`}
          badge={{ label: 'Live', variant: 'accent' }}
        />
        <MetricCard
          label="Canonical Providers"
          value={String(snapshot.providerCount)}
          hint="Official APIs, clouds & routers"
        />
        <MetricCard
          label="Verified Endpoints"
          value={String(snapshot.verifiedEndpoints)}
          hint="Audited pricing schedules"
          badge={{ label: 'Verified', variant: 'verified' }}
        />
        <MetricCard
          label="Median 3:1 Blended"
          value={snapshot.medianBlended3to1 !== null ? `${formatCurrency(snapshot.medianBlended3to1)}` : 'N/A'}
          hint="USD per 1M active text tokens"
        />
      </StatGrid>

      <DashboardGrid columns={2}>
        <ChartContainer
          title="Provider Coverage & Median Rate"
          subtitle="Top 6 provider labs by active priced text models — select a bar to inspect."
          legend={snapshot.providerBreakdown.map((p, idx) => ({
            label: p.provider,
            color: CHART_COLORS[idx % CHART_COLORS.length],
          }))}
        >
          <div className="space-y-4">
            <div className="space-y-2.5" aria-label="Provider model coverage">
              {snapshot.providerBreakdown.map((p, idx) => {
                const isSelected = selectedProvider?.providerSlug === p.providerSlug;
                const pct = Math.max(8, (p.modelCount / maxCount) * 100);
                return (
                  <button
                    key={p.providerSlug}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedProviderSlug(p.providerSlug)}
                    onFocus={() => setSelectedProviderSlug(p.providerSlug)}
                    className="w-full rounded-lg p-2 text-left transition-colors"
                    style={{
                      backgroundColor: isSelected ? 'var(--pb-accent-soft)' : 'transparent',
                      border: `1px solid ${isSelected ? 'var(--pb-accent-border)' : 'transparent'}`,
                    }}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold" style={{ color: 'var(--pb-ink)' }}>
                        {p.provider}
                      </span>
                      <span className="pb-mono text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                        {p.modelCount} models · Peak {p.topScore.toFixed(1)}
                      </span>
                    </div>
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--pb-surface-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedProvider && (
              <ChartTooltipCard
                title={`${selectedProvider.provider} Snapshot`}
                rows={[
                  { label: 'Active priced text models', value: String(selectedProvider.modelCount) },
                  { label: 'Median 3:1 blended / 1M', value: formatCurrency(selectedProvider.medianBlended) },
                  { label: 'Highest quality score', value: selectedProvider.topScore.toFixed(1) },
                ]}
              />
            )}
          </div>
        </ChartContainer>

        <Card padding="lg" className="flex flex-col">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="pb-h3">Recent Catalog Activity</h2>
              <p className="mt-0.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                Immutable release, rate &amp; benchmark observations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateExternal('/updates')}
              className="pb-link inline-flex items-center gap-1 text-[12px]"
            >
              All updates
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          </div>

          <ul className="flex-1 divide-y" style={{ borderColor: 'var(--pb-border-hairline)' }}>
            {snapshot.recentEvents.slice(0, 6).map((evt) => {
              const tag = categoryBadge(evt.category);
              return (
                <li
                  key={evt.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  style={{ borderColor: 'var(--pb-border-hairline)' }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={tag.status}>{tag.label}</Badge>
                      <span className="pb-mono text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                        {evt.date || '—'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateExternal(evt.href)}
                      className="block truncate text-left text-[13px] font-semibold hover:underline"
                      style={{ color: 'var(--pb-ink)' }}
                    >
                      {evt.title}
                    </button>
                    {evt.subtitle && (
                      <p className="line-clamp-1 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                        {evt.subtitle}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </DashboardGrid>

      <WorkspaceSection
        title="Starter Workload Snapshots"
        description="Illustrative 30-day profiles computed live via canonical evaluateModelForCompareWorkload — click to load directly in the Calculator Workspace."
      >
        <DataTableContainer label="Starter workload monthly cost projections">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Workload Profile</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">Model</TableHeaderCell>
                <TableHeaderCell className="hidden sm:table-cell">Volume / mo</TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">Cache / Batch</TableHeaderCell>
                <TableHeaderCell align="right">Est. 30-Day</TableHeaderCell>
                <TableHeaderCell align="right">Action</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {workloadRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-semibold" style={{ color: 'var(--pb-ink)' }}>
                      {row.name}
                    </p>
                    <p className="text-[12px] md:hidden" style={{ color: 'var(--pb-ink-muted)' }}>
                      {row.modelName}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="font-medium" style={{ color: 'var(--pb-ink)' }}>
                      {row.modelName}
                    </span>
                    <span className="ml-1.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      {row.provider}
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell pb-mono text-[12px]">
                    {row.inputM}M in / {row.outputM}M out
                  </TableCell>
                  <TableCell className="hidden lg:table-cell pb-mono text-[12px]">
                    {row.cache}% / {row.batch}%
                  </TableCell>
                  <TableCell align="right" className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
                    {fmtUsd(row.monthlyCost)}
                  </TableCell>
                  <TableCell align="right">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onOpenCalculator({
                          slug: row.modelSlug,
                          inputM: row.inputM,
                          outputM: row.outputM,
                          cache: row.cache,
                          batch: row.batch,
                        })
                      }
                    >
                      Load
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTableContainer>
      </WorkspaceSection>
    </div>
  );
}
