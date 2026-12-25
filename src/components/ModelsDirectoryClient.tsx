'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  Copy,
  HelpCircle,
  Scale,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatCurrency } from '../lib/pricingEngine';
import type { DirectoryModel } from '../lib/modelDirectory';
import type { ModelModality } from '../lib/modelTypes';
import { findMatchedAlias } from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';
import {
  buildDirectoryQueryString,
  countActiveDirectoryFilters,
  DEFAULT_DIRECTORY_FILTERS,
  filterAndSortDirectoryModels,
  parseDirectorySearchParams,
  type DirectoryBenchmarkFilter,
  type DirectoryCapabilityKey,
  type DirectoryConfidenceFilter,
  type DirectoryEntityKindFilter,
  type DirectoryFilterState,
  type DirectoryLicenseFilter,
  type DirectoryPricingFilter,
  type DirectorySelfHostFilter,
  type DirectorySortKey,
  type DirectoryStatusFilter,
  type DirectoryVerificationFilter,
} from '../lib/discoveryDirectory';
import {
  formatEntityKindLabel,
  formatLicenseCategoryLabel,
  formatLifecycleLabel,
  formatTriStateLabel,
  type InputModalityFilterKey,
  type OutputModalityFilterKey,
} from '../lib/discoveryFoundation';
import type { CapabilitySupportState } from '../lib/modelCapabilities';
import { CANONICAL_USE_CASE_METADATA, type CanonicalUseCaseId } from '../lib/modelUseCases';

type DirectoryModality = 'all' | ModelModality;
type TableDensity = 'comfortable' | 'compact';

const STATUS_FILTERS: { value: DirectoryStatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'preview', label: 'Preview' },
  { value: 'legacy', label: 'Legacy' },
  { value: 'deprecated', label: 'Deprecated' },
  { value: 'retired', label: 'Retired' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'unknown', label: 'Status unknown' },
];

const MODALITIES: { value: DirectoryModality; label: string }[] = [
  { value: 'all', label: 'All modalities' },
  { value: 'text', label: 'Text' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'embedding', label: 'Embeddings' },
];

const INPUT_MODALITIES: { value: 'all' | InputModalityFilterKey; label: string }[] = [
  { value: 'all', label: 'Any input' },
  { value: 'text', label: 'Text input' },
  { value: 'image', label: 'Image input' },
  { value: 'video', label: 'Video input' },
  { value: 'audio', label: 'Audio / Speech input' },
];

const OUTPUT_MODALITIES: { value: 'all' | OutputModalityFilterKey; label: string }[] = [
  { value: 'all', label: 'Any output' },
  { value: 'text', label: 'Text generation' },
  { value: 'image', label: 'Image generation' },
  { value: 'video', label: 'Video generation' },
  { value: 'audio', label: 'Audio / Speech output' },
  { value: 'embedding', label: 'Embeddings' },
  { value: 'reranking', label: 'Reranking' },
];

const CAPABILITIES: { value: DirectoryCapabilityKey; label: string }[] = [
  { value: 'reasoning', label: 'Reasoning' },
  { value: 'toolCall', label: 'Tool Calling' },
  { value: 'structuredOutput', label: 'Structured Output' },
  { value: 'caching', label: 'Prompt Caching' },
  { value: 'batch', label: 'Batch API' },
];

const SORT_OPTIONS: { value: DirectorySortKey; label: string }[] = [
  { value: 'default', label: 'Default catalog order' },
  { value: 'score_desc', label: 'Highest benchmark score' },
  { value: 'cost_asc', label: 'Lowest 3:1 token cost' },
  { value: 'value_desc', label: 'Best Score/$ value' },
  { value: 'speed_desc', label: 'Fastest throughput (tok/s)' },
  { value: 'context_desc', label: 'Largest context window' },
  { value: 'name_asc', label: 'Name (A–Z)' },
];

const PAGE_SIZE = 20;

function formatTokenRateCell(value: number | null, model: DirectoryModel): string {
  if (model.pricingUnit !== 'per_1m_tokens' || value === null) return '—';
  if (value === 0 && model.hasVerifiedFreeOffer) return '$0 (Free)';
  return formatCurrency(value);
}

function getEvidenceBadgeClass(status: DirectoryModel['evidenceStatus']): string {
  if (status === 'verified') return 'pb-badge-verified';
  if (status === 'estimated') return 'pb-badge-estimated';
  return 'pb-badge-neutral';
}

function countAdvancedFilters(filters: DirectoryFilterState): number {
  let count = 0;
  if (filters.host !== 'all') count += 1;
  if (filters.family !== 'all') count += 1;
  if (filters.useCase !== 'all') count += 1;
  if (filters.inputModality !== 'all') count += 1;
  if (filters.outputModality !== 'all') count += 1;
  if (filters.minContext > 0) count += 1;
  if (filters.pricing !== 'all') count += 1;
  if (filters.license !== 'all') count += 1;
  if (filters.selfHost !== 'all') count += 1;
  if (filters.entityKind !== 'all') count += 1;
  if (filters.benchmarks !== 'all') count += 1;
  if (filters.confidence !== 'all') count += 1;
  if (filters.verification !== 'all') count += 1;
  count += filters.requiredCaps.length;
  return count;
}

function TriStateCapabilityMark({
  state,
  label,
}: {
  state: CapabilitySupportState;
  label: string;
}) {
  const statusText = formatTriStateLabel(state);
  if (state === 'supported') {
    return (
      <span
        title={`${label}: Supported`}
        className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--pb-verified-border)] bg-[var(--pb-verified-soft)] text-[var(--pb-verified)]"
      >
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">{`${label}: ${statusText}`}</span>
      </span>
    );
  }
  if (state === 'unsupported') {
    return (
      <span
        title={`${label}: Confirmed unsupported`}
        className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--pb-danger-border)] bg-[var(--pb-danger-soft)] text-[var(--pb-danger)]"
      >
        <X aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">{`${label}: ${statusText}`}</span>
      </span>
    );
  }
  return (
    <span
      title={`${label}: Unknown (not confirmed in catalog)`}
      className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] text-[var(--pb-ink-muted)]"
    >
      <HelpCircle aria-hidden="true" className="h-3 w-3" />
      <span className="sr-only">{`${label}: ${statusText}`}</span>
    </span>
  );
}

function DirectoryUrlReader({
  validOptions,
  onParsed,
}: {
  validOptions: {
    labs: ReadonlySet<string>;
    hosts: ReadonlySet<string>;
    families: ReadonlySet<string>;
  };
  onParsed: (state: DirectoryFilterState, ignoredParams: string[], hadParams: boolean) => void;
}) {
  const searchParams = useSearchParams();
  const appliedRef = useRef<string | null>(null);

  useEffect(() => {
    const raw = searchParams.toString();
    if (appliedRef.current === raw) return;
    appliedRef.current = raw;
    if (!raw) return;
    const parsed = parseDirectorySearchParams(searchParams, validOptions);
    onParsed(parsed.state, parsed.ignoredParams, parsed.hadParams);
  }, [searchParams, validOptions, onParsed]);

  return null;
}

export function ModelsDirectoryClient({ models }: { models: DirectoryModel[] }) {
  const [filters, setFilters] = useState<DirectoryFilterState>(DEFAULT_DIRECTORY_FILTERS);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [density, setDensity] = useState<TableDensity>('comfortable');
  const [selected, setSelected] = useState<DirectoryModel[]>([]);
  const [urlNotice, setUrlNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const userInteractedRef = useRef(false);

  const filterFacets = useMemo(() => {
    const labsMap = new Map<string, string>();
    const hostsMap = new Map<string, string>();
    const familiesMap = new Map<string, string>();
    const useCasesSet = new Set<CanonicalUseCaseId>();

    for (const model of models) {
      labsMap.set(model.providerSlug, model.provider);
      for (const h of model.servingHosts) {
        hostsMap.set(h.slug, h.name);
      }
      if (model.familySlug && model.family) {
        familiesMap.set(model.familySlug, model.family);
      }
      for (const uc of model.useCases) {
        useCasesSet.add(uc);
      }
    }

    const labs = Array.from(labsMap, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const hosts = Array.from(hostsMap, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const families = Array.from(familiesMap, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const useCases = Array.from(useCasesSet)
      .map((id) => CANONICAL_USE_CASE_METADATA[id])
      .filter(Boolean)
      .sort((a, b) => a.label.localeCompare(b.label));

    return {
      labs,
      hosts,
      families,
      useCases,
      validOptions: {
        labs: new Set(labs.map((l) => l.slug)),
        hosts: new Set(hosts.map((h) => h.slug)),
        families: new Set(families.map((f) => f.slug)),
      },
    };
  }, [models]);

  const handleParsedUrl = useCallback(
    (nextState: DirectoryFilterState, ignoredParams: string[], hadParams: boolean) => {
      setFilters(nextState);
      setPage(1);
      if (hadParams && countAdvancedFilters(nextState) > 0) {
        setFiltersOpen(true);
      }
      if (ignoredParams.length > 0) {
        if (ignoredParams.includes('__query__')) {
          setUrlNotice('Shared directory URL was too long or malformed; using default filters.');
        } else {
          setUrlNotice(
            `Ignored unrecognized or invalid URL parameter(s): ${ignoredParams.join(', ')}.`,
          );
        }
      } else {
        setUrlNotice(null);
      }
    },
    [],
  );

  const updateFilters = useCallback(
    (updater: (prev: DirectoryFilterState) => DirectoryFilterState) => {
      userInteractedRef.current = true;
      setPage(1);
      setFilters(updater);
    },
    [],
  );

  useEffect(() => {
    if (!userInteractedRef.current || typeof window === 'undefined') return;
    const qs = buildDirectoryQueryString(filters);
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [filters]);

  const activeCount = countActiveDirectoryFilters(filters);
  const advancedCount = countAdvancedFilters(filters);

  const filteredModels = useMemo(
    () => filterAndSortDirectoryModels(models, filters),
    [models, filters],
  );

  const pageCount = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const visibleModels = filteredModels.slice(pageStart, pageStart + PAGE_SIZE);

  function resetFilters() {
    userInteractedRef.current = true;
    setFilters({ ...DEFAULT_DIRECTORY_FILTERS, requiredCaps: [] });
    setPage(1);
    setUrlNotice(null);
  }

  function changePage(next: number) {
    setPage(next);
    const el = document.getElementById('directory-results');
    el?.focus();
    el?.scrollIntoView({ block: 'start' });
  }

  function toggleSelection(model: DirectoryModel) {
    setSelected((items) => {
      const exists = items.some((item) => item.slug === model.slug);
      if (exists) return items.filter((item) => item.slug !== model.slug);
      if (items.length >= 6) return items;
      return [...items, model];
    });
  }

  async function copyModelId(identity: string) {
    try {
      await navigator.clipboard.writeText(identity);
      setCopiedId(identity);
      setCopyError(false);
      window.setTimeout(
        () => setCopiedId((current) => (current === identity ? null : current)),
        1600,
      );
    } catch {
      setCopyError(true);
    }
  }

  async function copyShareLink() {
    try {
      const qs = buildDirectoryQueryString(filters);
      const url = `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ''}`;
      await navigator.clipboard.writeText(url);
      setCopiedShareUrl(true);
      setCopyError(false);
      window.setTimeout(() => setCopiedShareUrl(false), 1800);
    } catch {
      setCopyError(true);
    }
  }

  const activeChips = useMemo(() => {
    const chips: {
      key: string;
      label: string;
      reset: Partial<DirectoryFilterState>;
      removeCap?: DirectoryCapabilityKey;
    }[] = [];
    if (filters.lab !== 'all') {
      const name = filterFacets.labs.find((l) => l.slug === filters.lab)?.name ?? filters.lab;
      chips.push({ key: 'lab', label: `Developer: ${name}`, reset: { lab: 'all' } });
    }
    if (filters.host !== 'all') {
      const name = filterFacets.hosts.find((h) => h.slug === filters.host)?.name ?? filters.host;
      chips.push({ key: 'host', label: `Serving host: ${name}`, reset: { host: 'all' } });
    }
    if (filters.family !== 'all') {
      const name =
        filterFacets.families.find((fm) => fm.slug === filters.family)?.name ?? filters.family;
      chips.push({ key: 'family', label: `Family: ${name}`, reset: { family: 'all' } });
    }
    if (filters.useCase !== 'all') {
      chips.push({
        key: 'useCase',
        label: `Use case: ${CANONICAL_USE_CASE_METADATA[filters.useCase]?.label ?? filters.useCase}`,
        reset: { useCase: 'all' },
      });
    }
    if (filters.modality !== 'all') {
      chips.push({
        key: 'modality',
        label: `Modality: ${filters.modality}`,
        reset: { modality: 'all' },
      });
    }
    if (filters.inputModality !== 'all') {
      chips.push({
        key: 'in',
        label: `Input: ${filters.inputModality}`,
        reset: { inputModality: 'all' },
      });
    }
    if (filters.outputModality !== 'all') {
      chips.push({
        key: 'out',
        label: `Output: ${filters.outputModality}`,
        reset: { outputModality: 'all' },
      });
    }
    for (const cap of filters.requiredCaps) {
      const label = CAPABILITIES.find((c) => c.value === cap)?.label ?? cap;
      chips.push({ key: `cap-${cap}`, label: `Requires ${label}`, reset: {}, removeCap: cap });
    }
    if (filters.minContext > 0) {
      chips.push({
        key: 'minCtx',
        label: `Context ≥ ${
          filters.minContext >= 1_000_000
            ? `${filters.minContext / 1_000_000}M`
            : `${filters.minContext / 1000}K`
        }`,
        reset: { minContext: 0 },
      });
    }
    if (filters.pricing !== 'all') {
      const map: Record<DirectoryPricingFilter, string> = {
        all: '',
        free: 'Verified Free ($0)',
        under_1: 'Under $1/1M',
        '1_to_5': '$1–$5/1M',
        over_5: 'Over $5/1M',
        missing: 'Missing / Unpriced',
      };
      chips.push({
        key: 'pricing',
        label: `Pricing: ${map[filters.pricing]}`,
        reset: { pricing: 'all' },
      });
    }
    if (filters.license !== 'all') {
      chips.push({
        key: 'license',
        label: `License: ${filters.license.replace('_', ' ')}`,
        reset: { license: 'all' },
      });
    }
    if (filters.selfHost !== 'all') {
      chips.push({
        key: 'selfHost',
        label: `Self-host: ${filters.selfHost.replace('_', ' ')}`,
        reset: { selfHost: 'all' },
      });
    }
    if (filters.status !== 'all') {
      chips.push({
        key: 'status',
        label: `Status: ${formatLifecycleLabel(filters.status)}`,
        reset: { status: 'all' },
      });
    }
    if (filters.entityKind !== 'all') {
      chips.push({
        key: 'kind',
        label: `Type: ${formatEntityKindLabel(filters.entityKind)}`,
        reset: { entityKind: 'all' },
      });
    }
    if (filters.benchmarks !== 'all') {
      chips.push({
        key: 'benchmarks',
        label: `Benchmarks: ${filters.benchmarks.replace('_', ' ')}`,
        reset: { benchmarks: 'all' },
      });
    }
    if (filters.confidence !== 'all') {
      chips.push({
        key: 'confidence',
        label: `Confidence: ${filters.confidence}`,
        reset: { confidence: 'all' },
      });
    }
    if (filters.verification !== 'all') {
      chips.push({
        key: 'verification',
        label: `Verification: ${filters.verification}`,
        reset: { verification: 'all' },
      });
    }
    return chips;
  }, [filters, filterFacets]);

  function clearChip(chip: (typeof activeChips)[number]) {
    if (chip.removeCap) {
      const targetCap = chip.removeCap;
      updateFilters((f) => ({
        ...f,
        requiredCaps: f.requiredCaps.filter((c) => c !== targetCap),
      }));
    } else {
      updateFilters((f) => ({ ...f, ...chip.reset }));
    }
  }

  const cellPad = density === 'compact' ? 'py-2.5' : 'py-3.5';

  return (
    <section aria-label="AI model catalog workspace" className="min-w-0 space-y-4">
      <Suspense fallback={null}>
        <DirectoryUrlReader
          validOptions={filterFacets.validOptions}
          onParsed={handleParsedUrl}
        />
      </Suspense>

      {urlNotice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-[var(--pb-radius-md)] border border-[var(--pb-estimated-border)] bg-[var(--pb-estimated-soft)] px-3.5 py-2.5 text-xs text-[var(--pb-estimated)]"
        >
          <span>{urlNotice}</span>
          <button
            type="button"
            onClick={() => setUrlNotice(null)}
            aria-label="Dismiss URL parameter notice"
            className="shrink-0 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Primary Search, Quick Filters & Collapsible Advanced Facets */}
      <div className="pb-card p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
          {/* Search Input */}
          <label className="relative block min-w-0 sm:col-span-2 lg:col-span-4">
            <span className="sr-only">
              Search model, slug, developer, family, or serving host
            </span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--pb-ink-muted)]"
            />
            <input
              type="search"
              value={filters.q}
              onChange={(event) => updateFilters((f) => ({ ...f, q: event.target.value }))}
              placeholder="Search models, labs, hosts, or aliases..."
              className="pb-input pb-input-search"
            />
            {filters.q ? (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => updateFilters((f) => ({ ...f, q: '' }))}
                className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-hover)] hover:text-[var(--pb-ink)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </label>

          {/* Developer Quick Filter */}
          <label className="block min-w-0 lg:col-span-2">
            <span className="sr-only">Developer (Lab)</span>
            <select
              aria-label="Developer (Lab)"
              value={filters.lab}
              onChange={(event) => updateFilters((f) => ({ ...f, lab: event.target.value }))}
              className="pb-select"
            >
              <option value="all">All developers</option>
              {filterFacets.labs.map((lab) => (
                <option key={lab.slug} value={lab.slug}>
                  {lab.name}
                </option>
              ))}
            </select>
          </label>

          {/* Modality Quick Filter */}
          <label className="block min-w-0 lg:col-span-2">
            <span className="sr-only">Modality</span>
            <select
              aria-label="Modality"
              value={filters.modality}
              onChange={(event) =>
                updateFilters((f) => ({
                  ...f,
                  modality: event.target.value as DirectoryModality,
                }))
              }
              className="pb-select"
            >
              {MODALITIES.map((modality) => (
                <option key={modality.value} value={modality.value}>
                  {modality.label}
                </option>
              ))}
            </select>
          </label>

          {/* Sort Quick Select */}
          <label className="block min-w-0 lg:col-span-2">
            <span className="sr-only">Sort models</span>
            <select
              aria-label="Sort models"
              value={filters.sort}
              onChange={(event) =>
                updateFilters((f) => ({ ...f, sort: event.target.value as DirectorySortKey }))
              }
              className="pb-select"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* More Filters Toggle */}
          <div className="flex items-stretch lg:col-span-2">
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="catalog-advanced-filters"
              onClick={() => setFiltersOpen((open) => !open)}
              className="pb-btn-secondary w-full justify-between px-3 text-xs sm:text-sm"
              style={
                filtersOpen || advancedCount > 0
                  ? {
                      borderColor: 'var(--pb-accent-border)',
                      backgroundColor: 'var(--pb-accent-soft)',
                      color: 'var(--pb-accent-text)',
                    }
                  : undefined
              }
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Filters</span>
                {advancedCount > 0 ? (
                  <span className="pb-mono inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--pb-accent)] px-1.5 text-[11px] font-semibold text-[var(--pb-accent-ink)]">
                    {advancedCount}
                  </span>
                ) : null}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  filtersOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Collapsible Advanced Filter Facets */}
        {filtersOpen ? (
          <div
            id="catalog-advanced-filters"
            className="mt-4 border-t border-[var(--pb-border)] pt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Lifecycle Status
                </span>
                <select
                  value={filters.status}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      status: event.target.value as DirectoryStatusFilter,
                    }))
                  }
                  className="pb-select"
                >
                  {STATUS_FILTERS.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Serving Provider / Host
                </span>
                <select
                  value={filters.host}
                  onChange={(event) => updateFilters((f) => ({ ...f, host: event.target.value }))}
                  className="pb-select"
                >
                  <option value="all">All serving hosts</option>
                  {filterFacets.hosts.map((host) => (
                    <option key={host.slug} value={host.slug}>
                      {host.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Min Context Window
                </span>
                <select
                  value={String(filters.minContext)}
                  onChange={(event) =>
                    updateFilters((f) => ({ ...f, minContext: Number(event.target.value) || 0 }))
                  }
                  className="pb-select"
                >
                  <option value="0">Any context window</option>
                  <option value="32000">32K+ tokens</option>
                  <option value="128000">128K+ tokens</option>
                  <option value="200000">200K+ tokens</option>
                  <option value="1000000">1M+ tokens</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Pricing &amp; Free Offers
                </span>
                <select
                  value={filters.pricing}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      pricing: event.target.value as DirectoryPricingFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All pricing tiers</option>
                  <option value="free">Verified free offers ($0)</option>
                  <option value="under_1">Under $1 / 1M (3:1 blend)</option>
                  <option value="1_to_5">$1 – $5 / 1M (3:1 blend)</option>
                  <option value="over_5">Over $5 / 1M (3:1 blend)</option>
                  <option value="missing">Missing / unpriced</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Benchmarks
                </span>
                <select
                  value={filters.benchmarks}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      benchmarks: event.target.value as DirectoryBenchmarkFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All benchmark states</option>
                  <option value="has_score">Has composite score</option>
                  <option value="has_coding">Has Coding (CO) score</option>
                  <option value="has_reasoning">Has Reasoning (RE) score</option>
                  <option value="missing_score">Score not yet listed</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Model Family
                </span>
                <select
                  value={filters.family}
                  onChange={(event) => updateFilters((f) => ({ ...f, family: event.target.value }))}
                  className="pb-select"
                >
                  <option value="all">All families</option>
                  {filterFacets.families.map((fam) => (
                    <option key={fam.slug} value={fam.slug}>
                      {fam.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Canonical Use Case
                </span>
                <select
                  value={filters.useCase}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      useCase: event.target.value as DirectoryFilterState['useCase'],
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All use cases</option>
                  {filterFacets.useCases.map((uc) => (
                    <option key={uc.id} value={uc.id}>
                      {uc.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  License Category
                </span>
                <select
                  value={filters.license}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      license: event.target.value as DirectoryLicenseFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All licenses</option>
                  <option value="open_permissive">Open-source (Permissive)</option>
                  <option value="open_restricted">Open-weight (Restricted)</option>
                  <option value="open_any">Any open weights</option>
                  <option value="closed">Proprietary / Closed</option>
                  <option value="unknown">License unknown</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Input Modality
                </span>
                <select
                  value={filters.inputModality}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      inputModality: event.target.value as DirectoryFilterState['inputModality'],
                    }))
                  }
                  className="pb-select"
                >
                  {INPUT_MODALITIES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Output Modality
                </span>
                <select
                  value={filters.outputModality}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      outputModality: event.target.value as DirectoryFilterState['outputModality'],
                    }))
                  }
                  className="pb-select"
                >
                  {OUTPUT_MODALITIES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Self-Hosting
                </span>
                <select
                  value={filters.selfHost}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      selfHost: event.target.value as DirectorySelfHostFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">Any hosting eligibility</option>
                  <option value="yes_permissive">Self-hostable (Permissive)</option>
                  <option value="yes_any">Any self-hostable</option>
                  <option value="no">Hosted API only</option>
                  <option value="unknown">Self-hosting unknown</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Verification Status
                </span>
                <select
                  value={filters.verification}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      verification: event.target.value as DirectoryVerificationFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All verification states</option>
                  <option value="verified">Verified</option>
                  <option value="estimated">Estimated</option>
                  <option value="unverified">Unverified / Unavailable</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Evidence Confidence
                </span>
                <select
                  value={filters.confidence}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      confidence: event.target.value as DirectoryConfidenceFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All confidence tiers</option>
                  <option value="high">High confidence</option>
                  <option value="medium">Medium confidence</option>
                  <option value="low">Low confidence</option>
                </select>
              </label>

              <label className="min-w-0">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                  Listing Type
                </span>
                <select
                  value={filters.entityKind}
                  onChange={(event) =>
                    updateFilters((f) => ({
                      ...f,
                      entityKind: event.target.value as DirectoryEntityKindFilter,
                    }))
                  }
                  className="pb-select"
                >
                  <option value="all">All listing types</option>
                  <option value="canonical_model">Canonical Model</option>
                  <option value="version_snapshot">Version Snapshot</option>
                  <option value="router_meta">Router / Meta</option>
                  <option value="gateway_listing">Gateway Listing</option>
                  <option value="free_offer">Free Offer</option>
                </select>
              </label>
            </div>

            {/* Required Capabilities Chip Group */}
            <div
              role="group"
              aria-label="Required confirmed capabilities"
              className="flex flex-wrap items-center gap-2 border-t border-[var(--pb-border-hairline)] pt-3"
            >
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--pb-ink-muted)]">
                Require confirmed support:
              </span>
              {CAPABILITIES.map(({ value, label }) => {
                const pressed = filters.requiredCaps.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={pressed}
                    className="pb-chip"
                    onClick={() =>
                      updateFilters((f) => ({
                        ...f,
                        requiredCaps: f.requiredCaps.includes(value)
                          ? f.requiredCaps.filter((k) => k !== value)
                          : [...f.requiredCaps, value],
                      }))
                    }
                  >
                    {pressed ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                    {label}
                  </button>
                );
              })}
              <span className="text-[11px] text-[var(--pb-ink-muted)]">
                (Excludes unknown &amp; unsupported)
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Results Count, Density Toggle, Share & Tri-state Legend */}
      <div
        id="directory-results"
        tabIndex={-1}
        className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--pb-ink-muted)] outline-none"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <p aria-live="polite" className="text-sm text-[var(--pb-ink-secondary)]">
            <strong className="pb-mono font-semibold text-[var(--pb-ink)]">
              {filteredModels.length}
            </strong>{' '}
            of <span className="pb-mono">{models.length}</span> models
          </p>
          {activeCount > 0 || filters.q || filters.sort !== 'default' ? (
            <button
              type="button"
              onClick={resetFilters}
              className="pb-btn-ghost pb-btn-sm text-xs font-semibold text-[var(--pb-accent-text)]"
            >
              Clear all
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void copyShareLink()}
            className="pb-btn-secondary pb-btn-sm text-xs"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            {copiedShareUrl ? 'Filter URL copied' : 'Share filters'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden items-center gap-2.5 text-[11px] sm:flex">
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5 text-[var(--pb-verified)]" aria-hidden="true" />
              Supported
            </span>
            <span className="inline-flex items-center gap-1">
              <X className="h-3.5 w-3.5 text-[var(--pb-danger)]" aria-hidden="true" />
              Unsupported
            </span>
            <span className="inline-flex items-center gap-1">
              <HelpCircle className="h-3.5 w-3.5 text-[var(--pb-ink-muted)]" aria-hidden="true" />
              Unknown
            </span>
          </div>

          <div
            role="group"
            aria-label="Table row density"
            className="hidden xl:inline-flex items-center rounded-[var(--pb-radius-sm)] border border-[var(--pb-border)] bg-[var(--pb-surface-subtle)] p-0.5"
          >
            <button
              type="button"
              aria-pressed={density === 'comfortable'}
              onClick={() => setDensity('comfortable')}
              className={`rounded-[var(--pb-radius-xs)] px-2.5 py-1 text-[11px] font-medium transition ${
                density === 'comfortable'
                  ? 'bg-[var(--pb-surface)] text-[var(--pb-ink)] shadow-[var(--pb-shadow-xs)]'
                  : 'text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)]'
              }`}
            >
              Comfortable
            </button>
            <button
              type="button"
              aria-pressed={density === 'compact'}
              onClick={() => setDensity('compact')}
              className={`rounded-[var(--pb-radius-xs)] px-2.5 py-1 text-[11px] font-medium transition ${
                density === 'compact'
                  ? 'bg-[var(--pb-surface)] text-[var(--pb-ink)] shadow-[var(--pb-shadow-xs)]'
                  : 'text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)]'
              }`}
            >
              Compact
            </button>
          </div>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => clearChip(chip)}
              aria-label={`Remove filter ${chip.label}`}
              className="pb-chip"
              aria-pressed="true"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}

      {/* Copy feedback */}
      {copyError ? (
        <p role="status" className="text-xs font-medium text-[var(--pb-danger)]">
          Could not copy to clipboard. Check browser permissions and try again.
        </p>
      ) : copiedId ? (
        <p role="status" className="text-xs font-medium text-[var(--pb-accent-text)]">
          Canonical ID copied: <span className="pb-mono">{copiedId}</span>
        </p>
      ) : null}

      {/* Sticky Comparison Staging Bar */}
      {selected.length > 0 ? (
        <aside
          aria-label="Selected models for comparison"
          style={{ top: 'calc(var(--pb-header-h) + var(--site-banner-offset, 0px) + 0.5rem)' }}
          className="sticky z-20 flex flex-wrap items-center gap-2 rounded-[var(--pb-radius-md)] border border-[var(--pb-accent-border)] bg-[var(--pb-surface-elevated)] px-3.5 py-2.5 shadow-[var(--pb-shadow-md)]"
        >
          <span className="text-xs font-semibold text-[var(--pb-ink-muted)]">
            Compare ({selected.length}/6):
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {selected.map((item) => (
              <button
                key={item.slug}
                type="button"
                onClick={() => toggleSelection(item)}
                aria-label={`Remove ${item.name}`}
                title={item.name}
                className="inline-flex max-w-[190px] items-center gap-1.5 rounded-full border border-[var(--pb-border-strong)] bg-[var(--pb-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--pb-ink)] transition hover:border-[var(--pb-danger-border)] hover:text-[var(--pb-danger)]"
              >
                <span className="truncate">{item.name}</span>
                <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelected([])}
              className="pb-btn-ghost pb-btn-sm text-xs"
            >
              Clear
            </button>
            {selected.length >= 2 ? (
              <Link
                prefetch={false}
                href={`/compare?models=${selected.map((m) => encodeURIComponent(m.slug)).join(',')}`}
                className="pb-btn-primary pb-btn-sm"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Compare ({selected.length})
              </Link>
            ) : (
              <span role="status" className="text-xs font-medium text-[var(--pb-ink-muted)]">
                Select 1–5 more
              </span>
            )}
          </div>
        </aside>
      ) : null}

      {/* Mobile & Tablet Analytical Cards (< xl) */}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden" aria-label="Models">
        {visibleModels.map((model) => {
          const matchedAlias = findMatchedAlias(model, filters.q);
          const isSelected = selected.some((item) => item.slug === model.slug);
          return (
            <li
              key={model.slug}
              className={`pb-card p-4 ${
                isSelected ? 'border-[var(--pb-accent-border)] bg-[var(--pb-accent-soft)]' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <label className="mt-0.5 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    className="pb-checkbox"
                    checked={isSelected}
                    disabled={!isSelected && selected.length >= 6}
                    aria-label={`Compare ${model.name}`}
                    onChange={() => toggleSelection(model)}
                  />
                </label>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      prefetch={false}
                      href={`/models/${model.slug}`}
                      className="break-words text-[15px] font-semibold tracking-tight text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline"
                    >
                      {model.name}
                    </Link>
                    <ModelStatusBadge status={model.lifecycleStatus} />
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--pb-ink-muted)]">
                    <Link
                      prefetch={false}
                      href={`/providers/${model.providerSlug}`}
                      className="font-medium text-[var(--pb-ink-secondary)] hover:text-[var(--pb-accent-text)] hover:underline"
                    >
                      {model.provider}
                    </Link>
                    {model.family ? ` · ${model.family}` : ''}
                    {model.hostingProviderCount > 0
                      ? ` · ${model.hostingProviderCount} host${model.hostingProviderCount === 1 ? '' : 's'}`
                      : ''}
                  </p>
                  {matchedAlias ? (
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--pb-accent-text)]">
                      Alias: {matchedAlias.name ?? matchedAlias.slug}
                    </p>
                  ) : null}
                </div>

                <div className="pb-mono shrink-0 text-right text-xs">
                  <span
                    className={`block font-semibold ${
                      model.inputPer1M === 0 && model.hasVerifiedFreeOffer
                        ? 'text-[var(--pb-verified)]'
                        : 'text-[var(--pb-ink)]'
                    }`}
                  >
                    {formatTokenRateCell(model.inputPer1M, model)}{' '}
                    <span className="font-sans text-[10px] font-normal text-[var(--pb-ink-muted)]">
                      in
                    </span>
                  </span>
                  <span className="block text-[var(--pb-ink-secondary)]">
                    {formatTokenRateCell(model.outputPer1M, model)}{' '}
                    <span className="font-sans text-[10px] text-[var(--pb-ink-muted)]">out</span>
                  </span>
                  <span className="mt-0.5 block font-sans text-[10px] text-[var(--pb-ink-muted)]">
                    {model.pricingUnit === 'per_1m_tokens'
                      ? '$/1M'
                      : model.pricingUnit.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-[var(--pb-radius-sm)] border border-[var(--pb-border-hairline)] bg-[var(--pb-surface-subtle)] px-3 py-2 text-xs">
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--pb-ink-muted)]">
                    Context
                  </span>
                  <span className="pb-mono font-semibold text-[var(--pb-ink)]">
                    {model.contextWindow || '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--pb-ink-muted)]">
                    Score
                  </span>
                  <span className="pb-mono font-semibold text-[var(--pb-ink)]">
                    {model.score !== null ? model.score.toFixed(1) : '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--pb-ink-muted)]">
                    Speed
                  </span>
                  <span className="pb-mono font-semibold text-[var(--pb-ink)]">
                    {model.tokPerSec !== null ? `${Math.round(model.tokPerSec)} t/s` : '—'}
                  </span>
                </div>
              </div>

              {/* Badges & Capabilities */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className={getEvidenceBadgeClass(model.evidenceStatus)}>
                  {model.evidenceStatus} · {model.evidenceConfidence}
                </span>
                <span className="pb-badge-neutral">
                  {formatLicenseCategoryLabel(model.licenseCategory)}
                </span>
                {model.entityKind !== 'canonical_model' ? (
                  <span className="pb-badge-neutral">{formatEntityKindLabel(model.entityKind)}</span>
                ) : null}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--pb-ink-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <TriStateCapabilityMark state={model.reasoningState} label="Reasoning" />
                  Reason
                </span>
                <span className="inline-flex items-center gap-1">
                  <TriStateCapabilityMark state={model.toolCallState} label="Tool Call" />
                  Tools
                </span>
                <span className="inline-flex items-center gap-1">
                  <TriStateCapabilityMark
                    state={model.structuredOutputState}
                    label="Structured Output"
                  />
                  JSON
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pb-border-hairline)] pt-2.5 text-[11px]">
                <div className="pb-mono flex min-w-0 items-center gap-1 text-[var(--pb-ink-muted)]">
                  <span className="truncate">{model.canonicalModelKey}</span>
                  <button
                    type="button"
                    aria-label={`Copy canonical model key ${model.canonicalModelKey}`}
                    title="Copy canonical model key"
                    onClick={() => void copyModelId(model.canonicalModelKey)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-hover)] hover:text-[var(--pb-ink)]"
                  >
                    {copiedId === model.canonicalModelKey ? (
                      <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--pb-verified)]" />
                    ) : (
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <Link
                  prefetch={false}
                  href={`/alternatives/${model.slug}`}
                  className="pb-link shrink-0 text-xs"
                >
                  Alternatives →
                </Link>
              </div>
            </li>
          );
        })}

        {filteredModels.length === 0 ? (
          <li className="pb-card col-span-full px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--pb-ink)]">
              No models match all active filters.
            </p>
            <p className="text-xs text-[var(--pb-ink-muted)]">
              Required capability filters exclude models with unknown or unverified capability
              metadata.
            </p>
            <div className="pt-2">
              <button type="button" onClick={resetFilters} className="pb-btn-primary pb-btn-sm">
                Reset all filters
              </button>
            </div>
          </li>
        ) : null}
      </ul>

      {/* Desktop Analytical Table (xl+) */}
      <div className="pb-card hidden overflow-hidden xl:block">
        <div className="pb-scroll-x">
          <table className="pb-table min-w-[920px]">
            <thead className="bg-[var(--pb-surface-subtle)]">
              <tr>
                <th scope="col" className="w-9 !pl-3 !pr-1">
                  <span className="sr-only">Compare</span>
                </th>
                <th scope="col" className="min-w-[200px] !px-2.5">
                  Model &amp; Identity
                </th>
                <th scope="col" className="min-w-[116px] !px-2.5">
                  Developer / Hosts
                </th>
                <th scope="col" className="min-w-[88px] !px-2.5">
                  Context / Out
                </th>
                <th scope="col" className="min-w-[112px] !px-2.5">
                  Capabilities
                </th>
                <th scope="col" className="min-w-[78px] !px-2.5 !text-right">
                  Score
                </th>
                <th scope="col" className="min-w-[68px] !px-2.5 !text-right">
                  Speed
                </th>
                <th scope="col" className="min-w-[116px] !px-2.5 !text-right">
                  In / Out · $/1M
                </th>
                <th scope="col" className="min-w-[108px] !px-2.5">
                  Evidence &amp; License
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleModels.map((model) => {
                const matchedAlias = findMatchedAlias(model, filters.q);
                const isSelected = selected.some((item) => item.slug === model.slug);
                return (
                  <tr
                    key={model.slug}
                    className={isSelected ? 'bg-[var(--pb-accent-soft)]' : undefined}
                  >
                    <td className={`!pl-3 !pr-1 align-top ${cellPad}`}>
                      <label className="mt-0.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center">
                        <input
                          type="checkbox"
                          className="pb-checkbox"
                          checked={isSelected}
                          disabled={!isSelected && selected.length >= 6}
                          aria-label={`Compare ${model.name}`}
                          onChange={() => toggleSelection(model)}
                        />
                      </label>
                    </td>

                    <td className={`!px-2.5 align-top ${cellPad}`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          prefetch={false}
                          href={`/models/${model.slug}`}
                          className="font-semibold tracking-tight text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline"
                        >
                          {model.name}
                        </Link>
                        <ModelStatusBadge status={model.lifecycleStatus} />
                        {model.entityKind !== 'canonical_model' ? (
                          <span className="pb-badge-neutral">
                            {formatEntityKindLabel(model.entityKind)}
                          </span>
                        ) : null}
                      </div>
                      {matchedAlias ? (
                        <div className="mt-0.5 text-[11px] font-medium text-[var(--pb-accent-text)]">
                          Alias: {matchedAlias.name ?? matchedAlias.slug}
                        </div>
                      ) : null}
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--pb-ink-muted)]">
                        <span className="pb-mono max-w-[140px] truncate">
                          {model.canonicalModelKey}
                        </span>
                        <button
                          type="button"
                          aria-label={`Copy canonical model key ${model.canonicalModelKey}`}
                          title="Copy canonical model key"
                          onClick={() => void copyModelId(model.canonicalModelKey)}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--pb-ink-muted)] hover:bg-[var(--pb-surface-hover)] hover:text-[var(--pb-ink)]"
                        >
                          {copiedId === model.canonicalModelKey ? (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5 text-[var(--pb-verified)]"
                            />
                          ) : (
                            <Copy aria-hidden="true" className="h-3 w-3" />
                          )}
                        </button>
                        <span aria-hidden="true" className="text-[var(--pb-border-strong)]">
                          ·
                        </span>
                        <Link
                          prefetch={false}
                          href={`/alternatives/${model.slug}`}
                          className="pb-link shrink-0 whitespace-nowrap text-[11px]"
                        >
                          Alternatives
                        </Link>
                      </div>
                    </td>

                    <td className={`!px-2.5 align-top text-xs ${cellPad}`}>
                      <Link
                        prefetch={false}
                        href={`/providers/${model.providerSlug}`}
                        className="block font-semibold text-[var(--pb-ink)] hover:text-[var(--pb-accent-text)] hover:underline"
                      >
                        {model.provider}
                      </Link>
                      {model.family ? (
                        <span className="block truncate text-[11px] text-[var(--pb-ink-muted)]">
                          {model.family}
                        </span>
                      ) : null}
                      <Link
                        prefetch={false}
                        href={`/models/${model.slug}#hosting-endpoints`}
                        className="mt-0.5 block text-[11px] font-medium text-[var(--pb-accent-text)] hover:underline"
                      >
                        {model.hostingProviderCount} serving host
                        {model.hostingProviderCount === 1 ? '' : 's'}
                      </Link>
                    </td>

                    <td className={`!px-2.5 pb-mono align-top text-xs ${cellPad}`}>
                      <span className="block font-medium text-[var(--pb-ink)]">
                        {model.contextWindow || '—'}
                      </span>
                      <span className="block text-[11px] text-[var(--pb-ink-muted)]">
                        {model.maxOutputTokens ? `${model.maxOutputTokens} out` : '— out'}
                      </span>
                    </td>

                    <td className={`!px-2.5 align-top ${cellPad}`}>
                      <div className="flex items-center gap-1.5">
                        <TriStateCapabilityMark state={model.reasoningState} label="Reasoning" />
                        <TriStateCapabilityMark state={model.toolCallState} label="Tool Calling" />
                        <TriStateCapabilityMark
                          state={model.structuredOutputState}
                          label="Structured Output"
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {model.modalities.slice(0, 3).map((modality) => (
                          <span
                            key={modality}
                            className="rounded bg-[var(--pb-surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--pb-ink-muted)]"
                          >
                            {modality === 'embedding' ? 'Embed' : modality}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className={`!px-2.5 pb-mono align-top text-right text-xs ${cellPad}`}>
                      {model.score !== null ? (
                        <div className="inline-flex flex-col items-end">
                          <span className="font-semibold text-[var(--pb-ink)]">
                            {model.score.toFixed(1)}
                          </span>
                          <div
                            aria-hidden="true"
                            className="mt-1 h-1.5 w-12 overflow-hidden rounded-full bg-[var(--pb-surface-subtle)]"
                          >
                            <div
                              className="h-full rounded-full bg-[var(--pb-accent)]"
                              style={{ width: `${Math.min(100, Math.max(4, model.score))}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-[var(--pb-ink-muted)]">—</span>
                      )}
                    </td>

                    <td className={`!px-2.5 pb-mono align-top text-right text-xs ${cellPad}`}>
                      {model.tokPerSec !== null ? (
                        <span className="font-medium text-[var(--pb-ink)]">
                          {Math.round(model.tokPerSec)}
                          <span className="ml-0.5 font-sans text-[10px] text-[var(--pb-ink-muted)]">
                            t/s
                          </span>
                        </span>
                      ) : (
                        <span className="text-[var(--pb-ink-muted)]">—</span>
                      )}
                    </td>

                    <td className={`!px-2.5 pb-mono align-top text-right text-xs whitespace-nowrap ${cellPad}`}>
                      <span
                        className={`block font-semibold ${
                          model.inputPer1M === 0 && model.hasVerifiedFreeOffer
                            ? 'text-[var(--pb-verified)]'
                            : 'text-[var(--pb-ink)]'
                        }`}
                      >
                        {formatTokenRateCell(model.inputPer1M, model)}
                        <span className="ml-1 font-sans text-[10px] font-normal text-[var(--pb-ink-muted)]">
                          in
                        </span>
                      </span>
                      <span className="block text-[var(--pb-ink-secondary)]">
                        {formatTokenRateCell(model.outputPer1M, model)}
                        <span className="ml-1 font-sans text-[10px] text-[var(--pb-ink-muted)]">
                          out
                        </span>
                      </span>
                    </td>

                    <td className={`!px-2.5 align-top text-xs ${cellPad}`}>
                      <span className={`${getEvidenceBadgeClass(model.evidenceStatus)} capitalize`}>
                        {model.evidenceStatus}
                      </span>
                      <span className="mt-1 block text-[11px] text-[var(--pb-ink-muted)]">
                        {formatLicenseCategoryLabel(model.licenseCategory)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredModels.length === 0 ? (
            <div className="px-4 py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--pb-ink)]">
                No models match all active filters.
              </p>
              <p className="text-xs text-[var(--pb-ink-muted)]">
                Try clearing a required capability, relaxing context/pricing filters, or switching
                lifecycle status.
              </p>
              <div className="pt-2">
                <button type="button" onClick={resetFilters} className="pb-btn-primary pb-btn-sm">
                  Reset all filters
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Pagination */}
      {filteredModels.length > 0 ? (
        <nav
          aria-label="Model directory pages"
          className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--pb-ink-muted)]"
        >
          <p className="pb-mono">
            Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filteredModels.length)} of{' '}
            {filteredModels.length}
          </p>
          {pageCount > 1 ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 1}
                onClick={() => changePage(safePage - 1)}
                className="pb-btn-secondary pb-btn-sm"
              >
                Previous
              </button>
              <span aria-live="polite" className="pb-mono px-1 text-[var(--pb-ink-secondary)]">
                Page {safePage} of {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage === pageCount}
                onClick={() => changePage(safePage + 1)}
                className="pb-btn-secondary pb-btn-sm"
              >
                Next
              </button>
            </div>
          ) : null}
        </nav>
      ) : null}

      <p className="text-right text-[11px] text-[var(--pb-ink-muted)]">
        Prices shown as input / output USD per 1M tokens where applicable; verified $0 free offers
        are labeled explicitly and never conflated with missing rates.
      </p>
    </section>
  );
}
