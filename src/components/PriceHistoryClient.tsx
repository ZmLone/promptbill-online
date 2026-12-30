'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import type { CatalogModel } from '../lib/catalog';
import {
  formatProviderName,
  toModelHistoryRecords,
  type ModelHistoryRecord,
  type PriceMetricKey,
} from '../lib/openrouterHistory';
import {
  classifyHistorySources,
  formatPriceChangePct,
  formatPricingRate,
  historySourceLabel,
} from '../lib/pricingDisplay';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';

const CHART_WIDTH = 940;
const CHART_HEIGHT = 310;
const CHART_PAD_LEFT = 60;
const CHART_PAD_RIGHT = 24;
const CHART_PAD_TOP = 24;
const CHART_PAD_BOTTOM = 40;
const CHART_PLOT_W = CHART_WIDTH - CHART_PAD_LEFT - CHART_PAD_RIGHT;
const CHART_PLOT_H = CHART_HEIGHT - CHART_PAD_TOP - CHART_PAD_BOTTOM;

function fmtShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (m < 0 || m > 11 || !Number.isFinite(d)) return iso;
  return `${months[m]} ${d}`;
}

export function PriceHistoryClient({
  models = [],
  initialRecords,
  catalogSlugs = [],
}: {
  models?: CatalogModel[];
  initialRecords?: ModelHistoryRecord[];
  catalogSlugs?: string[];
}) {
  const fallbackRecords = useMemo(
    () =>
      initialRecords && initialRecords.length > 0
        ? initialRecords
        : toModelHistoryRecords({}, models),
    [initialRecords, models],
  );

  const catalogSlugSet = useMemo(() => new Set(catalogSlugs), [catalogSlugs]);

  const [records, setRecords] = useState<ModelHistoryRecord[]>(fallbackRecords);
  const [selectedProvider, setSelectedProvider] = useState<string>('all');
  const [metric, setMetric] = useState<PriceMetricKey>('input');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterText, setFilterText] = useState<string>('');
  const [onlyChanged, setOnlyChanged] = useState<boolean>(false);
  const [showAllRows, setShowAllRows] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadHistory = useCallback(() => {
    fetch('/api/pricing-history')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload) => {
        if (!payload || !Array.isArray(payload.series)) {
          throw new Error('Malformed history response');
        }
        setRecords(payload.series);
        setLoadError(null);
      })
      .catch(() => {
        setLoadError(
          'Live price history endpoint is currently unavailable. Showing the retained snapshot.',
        );
      });
  }, []);

  useEffect(() => {
    if (!initialRecords || initialRecords.length === 0) {
      loadHistory();
    }
  }, [initialRecords, loadHistory]);

  const handleManualSync = async () => {
    setSyncing(true);
    setSyncStatus(null);
    setSyncError(false);
    try {
      const res = await fetch('/api/cron/sync-openrouter-prices?source=ui');
      const data = await res.json();
      if (res.ok && data.ok) {
        setSyncStatus(
          `Synced ${data.trackedModels} models · ${data.changesDetected} rate updates · ${data.newModelsAdded} new`,
        );
        setSyncError(false);
        loadHistory();
      } else {
        setSyncStatus(data.error || 'Sync failed');
        setSyncError(true);
      }
    } catch {
      setSyncStatus('Network error during OpenRouter sync');
      setSyncError(true);
    } finally {
      setSyncing(false);
    }
  };

  // Deduplicate provider names through canonical normalization so ~anthropic / anthropic never appear twice
  const providers = useMemo(() => {
    const names = new Set<string>();
    for (const r of records) {
      const canonical = formatProviderName(r.provider || 'Other');
      if (canonical) names.add(canonical);
    }
    return ['all', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [records]);

  const computedSeries = useMemo(() => {
    return records
      .filter(
        (r) =>
          selectedProvider === 'all' ||
          formatProviderName(r.provider) === selectedProvider,
      )
      .map((r) => {
        const sortedPoints = [...(r.points ?? [])].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        const pts = sortedPoints.map((pt) => {
          const val = metric === 'input' ? pt.inputPer1M : pt.outputPer1M;
          return {
            date: pt.date,
            val: typeof val === 'number' && Number.isFinite(val) ? val : null,
            source: pt.source,
            host: pt.host,
          };
        });

        const validPts = pts.filter(
          (p): p is { date: string; val: number; source: typeof p.source; host: string | undefined } =>
            p.val !== null,
        );
        const firstVal = validPts[0]?.val ?? null;
        const lastVal = validPts[validPts.length - 1]?.val ?? null;
        const change =
          validPts.length > 1
            ? formatPriceChangePct(firstVal, lastVal, { clampMin: -100, clampMax: 300 })
            : formatPriceChangePct(null, null);

        const isSinglePoint = validPts.length <= 1;
        const canPlotPct = validPts.length > 0 && firstVal !== null && firstVal > 0;

        const normalizedPts = canPlotPct
          ? validPts.map((pt) => {
              const ptChange = formatPriceChangePct(firstVal, pt.val, {
                clampMin: -100,
                clampMax: 300,
              });
              return {
                date: pt.date,
                val: pt.val,
                source: pt.source,
                host: pt.host,
                pctFromStart: ptChange.displayPct ?? 0,
                clamped: ptChange.clamped,
              };
            })
          : [];

        const sourceInfo = classifyHistorySources(sortedPoints);

        return {
          ...r,
          provider: formatProviderName(r.provider),
          points: sortedPoints,
          metricStart: firstVal,
          metricCurrent: lastVal,
          metricChange: change,
          metricPctSort:
            change.displayPct !== null
              ? change.displayPct
              : change.kind === 'from-zero'
              ? Number.POSITIVE_INFINITY
              : Number.POSITIVE_INFINITY,
          isSinglePoint,
          observationCount: validPts.length,
          normalizedPts,
          sourceInfo,
        };
      });
  }, [records, selectedProvider, metric]);

  const totalDataPoints = useMemo(
    () => computedSeries.reduce((acc, s) => acc + s.observationCount, 0),
    [computedSeries],
  );

  const comparableSeries = useMemo(
    () =>
      computedSeries.filter(
        (s) => !s.isSinglePoint && s.metricChange.displayPct !== null,
      ),
    [computedSeries],
  );

  const avgChange = useMemo(() => {
    if (comparableSeries.length === 0) return null;
    const sum = comparableSeries.reduce(
      (acc, s) => acc + (s.metricChange.displayPct ?? 0),
      0,
    );
    return sum / comparableSeries.length;
  }, [comparableSeries]);

  const zeroStartCount = useMemo(
    () => computedSeries.filter((s) => s.metricChange.kind === 'from-zero').length,
    [computedSeries],
  );

  const timelineDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of computedSeries) {
      for (const pt of s.normalizedPts) {
        set.add(pt.date);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [computedSeries]);

  const hasChartData = timelineDates.length > 0 && computedSeries.some((s) => s.normalizedPts.length > 0);

  const dateIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    timelineDates.forEach((d, idx) => map.set(d, idx));
    return map;
  }, [timelineDates]);

  const { yMin, yMax, yTicks } = useMemo(() => {
    let minVal = 0;
    let maxVal = 0;
    for (const s of computedSeries) {
      for (const pt of s.normalizedPts) {
        if (pt.pctFromStart < minVal) minVal = pt.pctFromStart;
        if (pt.pctFromStart > maxVal) maxVal = pt.pctFromStart;
      }
    }
    const lower = minVal < 0 ? Math.max(-100, Math.floor(minVal / 20) * 20) : 0;
    const upper = maxVal > 0 ? Math.min(300, Math.ceil(maxVal / 20) * 20) : lower === 0 ? 100 : 0;
    const finalUpper = upper === lower ? lower + 20 : upper;

    const steps = 5;
    const stepSize = (finalUpper - lower) / steps;
    const ticks: number[] = [];
    for (let i = 0; i <= steps; i++) {
      ticks.push(Math.round(lower + i * stepSize));
    }
    return { yMin: lower, yMax: finalUpper, yTicks: ticks };
  }, [computedSeries]);

  const width = CHART_WIDTH;
  const height = CHART_HEIGHT;
  const padLeft = CHART_PAD_LEFT;
  const padRight = CHART_PAD_RIGHT;
  const padTop = CHART_PAD_TOP;
  const plotW = CHART_PLOT_W;
  const plotH = CHART_PLOT_H;

  const getX = (dateStr: string) => {
    const idx = dateIndexMap.get(dateStr) ?? 0;
    if (timelineDates.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (timelineDates.length - 1)) * plotW;
  };

  const getY = (pct: number) => {
    const ratio = (pct - yMin) / (yMax - yMin || 1);
    return padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const visibleAxisDates = useMemo(() => {
    if (timelineDates.length <= 7) return timelineDates;
    const result: string[] = [];
    const step = (timelineDates.length - 1) / 6;
    for (let i = 0; i < 7; i++) {
      result.push(timelineDates[Math.round(i * step)]);
    }
    return Array.from(new Set(result));
  }, [timelineDates]);

  const activeId = selectedId ?? hoveredId;
  const activeItem = useMemo(
    () => computedSeries.find((s) => s.id === activeId) ?? null,
    [computedSeries, activeId],
  );
  const pinnedItem = useMemo(
    () => computedSeries.find((s) => s.id === selectedId) ?? null,
    [computedSeries, selectedId],
  );

  const tableRows = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return computedSeries
      .filter((s) => {
        if (
          onlyChanged &&
          s.metricChange.kind !== 'decrease' &&
          s.metricChange.kind !== 'increase' &&
          s.metricChange.kind !== 'from-zero' &&
          s.changeCount === 0
        ) {
          return false;
        }
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.provider.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          a.metricPctSort - b.metricPctSort ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id),
      );
  }, [computedSeries, filterText, onlyChanged]);

  const visibleRows = showAllRows ? tableRows : tableRows.slice(0, 150);

  const providerTitle = selectedProvider === 'all' ? 'All Providers' : selectedProvider;
  const metricTitle = metric === 'input' ? 'Input Price' : 'Output Price';

  const avgLabel =
    avgChange === null
      ? 'Unavailable'
      : `${avgChange > 0 ? '+' : ''}${avgChange.toFixed(1)}%`;
  const avgColor =
    avgChange === null
      ? 'text-[var(--pb-ink-muted)]'
      : avgChange < -0.05
      ? 'text-[var(--pb-verified)]'
      : avgChange > 0.05
      ? 'text-[var(--pb-danger)]'
      : 'text-[var(--pb-ink)]';

  const allChartableSeries = useMemo(
    () => computedSeries.filter((s) => s.normalizedPts.length > 0),
    [computedSeries],
  );
  const totalChartableCount = allChartableSeries.length;

  const chartSeries = useMemo(
    () => allChartableSeries.slice(0, 80),
    [allChartableSeries],
  );

  const chartScales = useMemo(() => {
    const totalDates = timelineDates.length;
    const xOf = (dateStr: string) => {
      const idx = dateIndexMap.get(dateStr) ?? 0;
      if (totalDates <= 1) return CHART_PAD_LEFT + CHART_PLOT_W / 2;
      return CHART_PAD_LEFT + (idx / (totalDates - 1)) * CHART_PLOT_W;
    };
    const ySpan = yMax - yMin || 1;
    const yOf = (pct: number) => {
      const ratio = (pct - yMin) / ySpan;
      return CHART_PAD_TOP + CHART_PLOT_H - Math.max(0, Math.min(1, ratio)) * CHART_PLOT_H;
    };
    return { xOf, yOf };
  }, [dateIndexMap, timelineDates.length, yMin, yMax]);

  const chartLines = useMemo<ChartLineData[]>(
    () => chartSeries.map((series, sIdx) => buildChartLineData(series, sIdx, chartScales.xOf, chartScales.yOf)),
    [chartSeries, chartScales],
  );

  const activeChartLine = useMemo(() => {
    if (!activeId) return null;
    const baseMatch = chartLines.find((l) => l.id === activeId);
    if (baseMatch) return baseMatch;
    const idx = allChartableSeries.findIndex((s) => s.id === activeId);
    if (idx === -1) return null;
    return buildChartLineData(allChartableSeries[idx], idx, chartScales.xOf, chartScales.yOf);
  }, [chartLines, allChartableSeries, activeId, chartScales]);

  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const handleToggleInspect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const handleHoverEnter = useCallback((id: string) => {
    if (selectedIdRef.current !== null) return;
    setHoveredId(id);
  }, []);

  const handleHoverLeave = useCallback(() => {
    if (selectedIdRef.current !== null) return;
    setHoveredId(null);
  }, []);

  return (
    <div className="space-y-4 sm:space-y-5">
      {loadError ? (
        <div role="status" className="pb-pricing-callout pb-pricing-callout-warn">
          {loadError}
        </div>
      ) : null}

      <section className="pb-pricing-panel p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--pb-border)]">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--pb-ink)] tracking-tight">
              Recorded Token Rate Timeline
            </h2>
            <p aria-live="polite" className="text-xs min-h-[1rem]">
              {syncStatus ? (
                <span
                  className={
                    syncError
                      ? 'font-medium text-[var(--pb-danger)]'
                      : 'font-medium text-[var(--pb-verified)]'
                  }
                >
                  {syncStatus}
                </span>
              ) : (
                <span className="text-[var(--pb-ink-muted)]">
                  Manual refresh fetches OpenRouter rates using the existing sync contract.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select provider"
              value={selectedProvider}
              onChange={(e) => {
                setSelectedProvider(e.target.value);
                setSelectedId(null);
              }}
              className="h-10 min-w-[160px] rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm font-medium text-[var(--pb-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
            >
              {providers.map((p) => (
                <option key={p} value={p}>
                  {p === 'all' ? 'All Providers' : p}
                </option>
              ))}
            </select>

            <select
              aria-label="Select price metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as PriceMetricKey)}
              className="h-10 min-w-[145px] rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm font-medium text-[var(--pb-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
            >
              <option value="input">Input Price</option>
              <option value="output">Output Price</option>
            </select>

            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              className="h-10 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface-subtle)] hover:bg-[var(--pb-surface-hover)] disabled:opacity-50 px-3.5 text-xs font-semibold text-[var(--pb-ink)] transition-colors cursor-pointer"
            >
              {syncing ? 'Syncing...' : 'Sync OpenRouter Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 py-0.5 text-center">
          <div>
            <div className="text-xl sm:text-2xl font-semibold text-[var(--pb-ink)] tabular-nums font-mono">
              {computedSeries.length}
            </div>
            <div className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">Tracked Series</div>
          </div>

          <div>
            <div className="text-xl sm:text-2xl font-semibold text-[var(--pb-ink)] tabular-nums font-mono">
              {totalDataPoints}
            </div>
            <div className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">Observations</div>
          </div>

          <div>
            <div className={`text-xl sm:text-2xl font-semibold tabular-nums font-mono ${avgColor}`}>
              {avgLabel}
            </div>
            <div className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
              Avg Change ({comparableSeries.length} comparable)
            </div>
          </div>
        </div>

        <div className="space-y-1 text-center">
          <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
            {providerTitle} — {metricTitle} Change from Earliest Recorded Snapshot
          </h3>
          <p className="text-xs text-[var(--pb-ink-muted)] min-h-[1.25rem]">
            {activeItem
              ? `${activeItem.name} (${activeItem.provider}): ${formatPricingRate(
                  activeItem.metricStart,
                )} → ${formatPricingRate(activeItem.metricCurrent)} / 1M tokens (${
                  activeItem.isSinglePoint ? 'Single snapshot' : activeItem.metricChange.label
                })`
              : 'Hover a line or use Inspect on any table row for exact observation dates and USD / 1M rates.'}
          </p>
        </div>

        {!hasChartData ? (
          <div className="rounded-xl border border-dashed border-[var(--pb-border-strong)] bg-[var(--pb-surface-subtle)] py-12 px-4 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[var(--pb-ink)]">
              No chartable positive-baseline price history available
            </p>
            <p className="text-xs text-[var(--pb-ink-muted)] max-w-xl mx-auto">
              Percentage-change lines require at least one recorded observation with a positive starting rate.
              Zero-priced and missing records remain listed in the table below without fabricated dates or points.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div
              role="region"
              aria-label={`${providerTitle} ${metricTitle} historical chart`}
              tabIndex={0}
              className="pb-history-chart w-full overflow-x-auto table-scroll-x rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
            >
              <svg
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label={`${providerTitle} ${metricTitle} discrete price change observations over time`}
                className="h-auto w-full min-w-[620px] max-w-none select-none sm:min-w-0 sm:max-w-full"
              >
                <text
                  x={15}
                  y={padTop + plotH / 2}
                  transform={`rotate(-90 15 ${padTop + plotH / 2})`}
                  textAnchor="middle"
                  style={{ fill: 'var(--pb-hist-axis)' }}
                  className="text-[11px]"
                >
                  Change (%)
                </text>

                {yTicks.map((tick) => {
                  const y = getY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={width - padRight}
                        y2={y}
                        style={{
                          stroke: tick === 0 ? 'var(--pb-hist-zero)' : 'var(--pb-hist-grid)',
                        }}
                        strokeWidth={tick === 0 ? 1.25 : 1}
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        style={{ fill: 'var(--pb-hist-axis)' }}
                        className="text-[11px] font-mono"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {visibleAxisDates.map((d) => {
                  const x = getX(d);
                  return (
                    <text
                      key={d}
                      x={x}
                      y={height - 10}
                      textAnchor="middle"
                      style={{ fill: 'var(--pb-hist-axis)' }}
                      className="text-[11px]"
                    >
                      {fmtShortDate(d)}
                    </text>
                  );
                })}

                <g style={{ opacity: activeChartLine ? 0.2 : 1 }}>
                  <HistoryChartBaseLayer
                    lines={chartLines}
                    onHoverEnter={handleHoverEnter}
                    onHoverLeave={handleHoverLeave}
                    onToggleInspect={handleToggleInspect}
                  />
                </g>

                {activeChartLine ? (
                  <g
                    onClick={() => handleToggleInspect(activeChartLine.id)}
                    className="cursor-pointer"
                  >
                    {activeChartLine.pathD ? (
                      <path
                        d={activeChartLine.pathD}
                        fill="none"
                        stroke={activeChartLine.color}
                        strokeWidth={3}
                        strokeOpacity={1}
                      />
                    ) : null}
                    {activeChartLine.points.map((pt) => (
                      <circle
                        key={`active-${activeChartLine.id}-${pt.date}`}
                        cx={pt.cx}
                        cy={pt.cy}
                        r={4.5}
                        fill={activeChartLine.color}
                        fillOpacity={1}
                      />
                    ))}
                  </g>
                ) : null}
              </svg>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--pb-ink-muted)]">
              Discrete recorded snapshots only — missing dates are not interpolated. Chart y-axis shows
              percentage change from each model&apos;s earliest positive observation (clamped to -100%..+300%
              for readability).
              {zeroStartCount > 0
                ? ` ${zeroStartCount} series starting at $0.00 are excluded from percentage lines and shown in the table below.`
                : ''}
              {totalChartableCount > 80
                ? ' Base chart renders the first 80 chartable series; use Inspect on any table row to highlight its line.'
                : ''}
            </p>
          </div>
        )}
      </section>

      {/* Keyboard-accessible observation detail panel */}
      {pinnedItem ? (
        <section
          aria-label={`Recorded observations for ${pinnedItem.name}`}
          className="pb-pricing-panel p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-[var(--pb-ink)]">
                Observation History — {pinnedItem.name} ({pinnedItem.provider})
              </h3>
              <p className="text-xs text-[var(--pb-ink-muted)]">
                Sources: {pinnedItem.sourceInfo.labels.join(' · ') || 'Catalog snapshot'} ·{' '}
                {pinnedItem.isSinglePoint
                  ? 'Single recorded snapshot'
                  : `${pinnedItem.metricChange.label} (${metricTitle})`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="min-h-9 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-xs font-semibold text-[var(--pb-ink-secondary)] hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
            >
              Clear selection
            </button>
          </div>

          <div
            role="region"
            aria-label={`${pinnedItem.name} chronological price observations`}
            tabIndex={0}
            className="pb-pricing-scroll"
          >
            <table className="pb-pricing-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col" className="text-right">Input (USD / 1M)</th>
                  <th scope="col" className="text-right">Output (USD / 1M)</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>
                {pinnedItem.points.map((pt) => (
                  <tr key={`${pt.date}-${pt.source}-${pt.host ?? ''}`}>
                    <td className="font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink)]">
                      {pt.date}
                    </td>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink)]">
                      {formatPricingRate(pt.inputPer1M)}
                    </td>
                    <td className="text-right font-mono tabular-nums whitespace-nowrap text-[var(--pb-ink)]">
                      {formatPricingRate(pt.outputPer1M)}
                    </td>
                    <td className="text-xs text-[var(--pb-ink-secondary)]">
                      {historySourceLabel(pt.source)}
                      {pt.host ? ` · ${pt.host}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Filterable Data Table */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-semibold text-[var(--pb-ink)]">
              Tracked Models ({tableRows.length})
            </h2>
            <label className="inline-flex min-h-9 items-center gap-1.5 text-xs text-[var(--pb-ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyChanged}
                onChange={(e) => setOnlyChanged(e.target.checked)}
                className="size-4 accent-[var(--pb-accent)]"
              />
              <span>Price changes only</span>
            </label>
          </div>

          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by model, ID, or provider..."
            aria-label="Filter by model, ID, or provider"
            className="h-10 w-full sm:w-72 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-3 text-sm text-[var(--pb-ink)] placeholder:text-[var(--pb-ink-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pb-accent-text)]"
          />
        </div>

        <div
          role="region"
          aria-label="Tracked model price history table"
          tabIndex={0}
          className="pb-pricing-scroll"
        >
          <table className="pb-pricing-table font-mono">
            <thead>
              <tr className="font-sans">
                <th scope="col" className="min-w-[230px]">Model</th>
                <th scope="col">Provider</th>
                <th scope="col" className="text-right whitespace-nowrap">
                  Initial {metricTitle}
                  <div className="text-[10px] font-normal text-[var(--pb-ink-muted)]">USD / 1M</div>
                </th>
                <th scope="col" className="text-right whitespace-nowrap">
                  Current {metricTitle}
                  <div className="text-[10px] font-normal text-[var(--pb-ink-muted)]">USD / 1M</div>
                </th>
                <th scope="col" className="text-right whitespace-nowrap">Change</th>
                <th scope="col" className="text-right whitespace-nowrap">Points</th>
                <th scope="col" className="text-right whitespace-nowrap">Last Checked</th>
                <th scope="col" className="text-right whitespace-nowrap">History</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 px-4 text-center font-sans text-sm text-[var(--pb-ink-muted)]"
                  >
                    No matching model history records found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <HistoryTableRow
                    key={row.id}
                    row={row}
                    isPinned={selectedId === row.id}
                    canLinkModel={catalogSlugSet.has(row.slug)}
                    onHoverEnter={handleHoverEnter}
                    onHoverLeave={handleHoverLeave}
                    onToggleInspect={handleToggleInspect}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {tableRows.length > 150 ? (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowAllRows((prev) => !prev)}
              className="min-h-10 rounded-lg border border-[var(--pb-border-strong)] bg-[var(--pb-surface)] px-4 text-xs font-semibold text-[var(--pb-accent-text)] hover:bg-[var(--pb-surface-subtle)] cursor-pointer"
            >
              {showAllRows
                ? 'Show first 150 models'
                : `Show all ${tableRows.length} tracked models`}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

interface ChartLineData {
  id: string;
  color: string;
  pathD: string | null;
  points: Array<{ date: string; cx: number; cy: number }>;
}

function buildChartLineData(
  series: {
    id: string;
    color: string;
    metricChange: { kind: string };
    normalizedPts: Array<{ date: string; pctFromStart: number }>;
  },
  sIdx: number,
  xOf: (dateStr: string) => number,
  yOf: (pct: number) => number,
): ChartLineData {
  const microOffset = series.metricChange.kind === 'flat' ? ((sIdx % 5) - 2) * 0.6 : 0;
  const cmds: string[] = [];
  if (series.normalizedPts.length > 1) {
    series.normalizedPts.forEach((pt, idx) => {
      const x = xOf(pt.date);
      const y = yOf(pt.pctFromStart) + microOffset;
      if (idx === 0) {
        cmds.push(`M ${x.toFixed(1)} ${y.toFixed(1)}`);
      } else {
        const prevY = yOf(series.normalizedPts[idx - 1].pctFromStart) + microOffset;
        cmds.push(`L ${x.toFixed(1)} ${prevY.toFixed(1)}`);
        cmds.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
    });
  }
  const points = series.normalizedPts.map((pt) => ({
    date: pt.date,
    cx: xOf(pt.date),
    cy: yOf(pt.pctFromStart) + microOffset,
  }));
  return {
    id: series.id,
    color: series.color,
    pathD: cmds.length > 0 ? cmds.join(' ') : null,
    points,
  };
}

const HistoryChartBaseLayer = React.memo(function HistoryChartBaseLayer({
  lines,
  onHoverEnter,
  onHoverLeave,
  onToggleInspect,
}: {
  lines: ChartLineData[];
  onHoverEnter: (id: string) => void;
  onHoverLeave: () => void;
  onToggleInspect: (id: string) => void;
}) {
  return (
    <>
      {lines.map((line) => (
        <g
          key={line.id}
          onMouseEnter={() => onHoverEnter(line.id)}
          onMouseLeave={onHoverLeave}
          onClick={() => onToggleInspect(line.id)}
          className="cursor-pointer"
        >
          {line.pathD ? (
            <path
              d={line.pathD}
              fill="none"
              stroke={line.color}
              strokeWidth={1.75}
              strokeDasharray="4 3"
              strokeOpacity={0.72}
            />
          ) : null}
          {line.points.map((pt) => (
            <circle
              key={`${line.id}-${pt.date}`}
              cx={pt.cx}
              cy={pt.cy}
              r={2.8}
              fill={line.color}
              fillOpacity={1}
            />
          ))}
        </g>
      ))}
    </>
  );
});

interface HistoryTableRowData {
  id: string;
  slug: string;
  name: string;
  provider: string;
  color: string;
  metricStart: number | null;
  metricCurrent: number | null;
  metricChange: ReturnType<typeof formatPriceChangePct>;
  isSinglePoint: boolean;
  observationCount: number;
  lastUpdated: string;
  sourceInfo: ReturnType<typeof classifyHistorySources>;
}

const HistoryTableRow = React.memo(function HistoryTableRow({
  row,
  isPinned,
  canLinkModel,
  onHoverEnter,
  onHoverLeave,
  onToggleInspect,
}: {
  row: HistoryTableRowData;
  isPinned: boolean;
  canLinkModel: boolean;
  onHoverEnter: (id: string) => void;
  onHoverLeave: () => void;
  onToggleInspect: (id: string) => void;
}) {
  return (
    <tr
      data-selected={isPinned ? 'true' : undefined}
      onMouseEnter={() => onHoverEnter(row.id)}
      onMouseLeave={onHoverLeave}
    >
      <th scope="row" className="font-sans font-normal text-left">
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-1.5 inline-block h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: row.color }}
          />
          <span className="pb-logo-chip-inline inline-flex shrink-0 mt-0.5">
            <ProviderLogo
              provider={row.provider}
              modelId={row.id}
              modelSlug={row.slug}
              modelName={row.name}
              size="sm"
            />
          </span>
          <div className="min-w-0">
            {canLinkModel ? (
              <Link
                prefetch={false}
                href={`/models/${row.slug}`}
                className="font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline underline-offset-2"
              >
                {row.name}
              </Link>
            ) : (
              <span className="font-semibold text-[var(--pb-ink)]">{row.name}</span>
            )}
            <div className="mt-0.5 text-[11px] text-[var(--pb-ink-muted)]">
              <span className="font-mono">{row.id}</span> ·{' '}
              {row.sourceInfo.labels.join(', ') || 'Catalog snapshot'}
            </div>
          </div>
        </div>
      </th>
      <td className="font-sans text-xs text-[var(--pb-ink-secondary)] whitespace-nowrap">
        {row.provider}
      </td>
      <td className="text-right text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
        {formatPricingRate(row.metricStart)}
      </td>
      <td className="text-right font-semibold text-[var(--pb-ink)] tabular-nums whitespace-nowrap">
        {formatPricingRate(row.metricCurrent)}
      </td>
      <td className="text-right font-sans text-xs tabular-nums whitespace-nowrap">
        {row.isSinglePoint ? (
          <span className="text-[var(--pb-ink-muted)]">Single snapshot</span>
        ) : (
          <span
            className={
              row.metricChange.kind === 'decrease'
                ? 'font-semibold text-[var(--pb-verified)]'
                : row.metricChange.kind === 'increase'
                ? 'font-semibold text-[var(--pb-danger)]'
                : row.metricChange.kind === 'from-zero'
                ? 'font-semibold text-[var(--pb-estimated)]'
                : 'text-[var(--pb-ink-muted)]'
            }
          >
            {row.metricChange.label}
          </span>
        )}
      </td>
      <td className="text-right text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
        {row.observationCount}
      </td>
      <td className="text-right text-xs text-[var(--pb-ink-secondary)] tabular-nums whitespace-nowrap">
        {row.lastUpdated}
      </td>
      <td className="text-right font-sans whitespace-nowrap">
        <button
          type="button"
          aria-pressed={isPinned}
          onClick={() => onToggleInspect(row.id)}
          className={`min-h-8 rounded-md border px-2.5 text-xs font-medium cursor-pointer transition-colors ${
            isPinned
              ? 'border-[var(--pb-accent)] bg-[var(--pb-accent)] text-[var(--pb-accent-ink)]'
              : 'border-[var(--pb-border-strong)] bg-[var(--pb-surface)] text-[var(--pb-ink-secondary)] hover:bg-[var(--pb-surface-subtle)]'
          }`}
        >
          {isPinned ? 'Pinned' : 'Inspect'}
        </button>
      </td>
    </tr>
  );
});
