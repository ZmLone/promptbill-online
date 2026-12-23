'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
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
import {
  findMatchedAlias,
} from '../lib/catalogClient';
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

const MODALITY_THEME: Record<DirectoryModality, { accent: string }> = {
  all: { accent: '#475569' },
  text: { accent: '#047857' },
  image: { accent: '#a21caf' },
  video: { accent: '#4f46e5' },
  audio: { accent: '#0e7490' },
  embedding: { accent: '#b45309' },
};

const PAGE_SIZE = 20;

function formatTokenRateCell(value: number | null, model: DirectoryModel): string {
  if (model.pricingUnit !== 'per_1m_tokens' || value === null) return '—';
  if (value === 0 && model.hasVerifiedFreeOffer) return '$0 (Free)';
  return formatCurrency(value);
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
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--models-accent)]/10 text-[var(--models-accent)]"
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
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700"
      >
        <X aria-hidden="true" className="h-3.5 w-3.5" />
        <span className="sr-only">{`${label}: ${statusText}`}</span>
      </span>
    );
  }
  return (
    <span
      title={`${label}: Unknown (not confirmed in catalog)`}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400"
    >
      <HelpCircle aria-hidden="true" className="h-3.5 w-3.5" />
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
      if (hadParams && countActiveDirectoryFilters(nextState) > 0) {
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

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.modality = filters.modality;
    root.style.setProperty('--models-accent', MODALITY_THEME[filters.modality].accent);
    return () => {
      delete root.dataset.modality;
      root.style.removeProperty('--models-accent');
    };
  }, [filters.modality]);

  const activeCount = countActiveDirectoryFilters(filters);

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
    document.getElementById('directory-results')?.focus();
    document.getElementById('directory-results')?.scrollIntoView({ block: 'start' });
  }

  function selection(model: DirectoryModel) {
    const checked = selected.some((item) => item.slug === model.slug);
    return (
      <label className="pick-model">
        <input
          type="checkbox"
          checked={checked}
          disabled={!checked && selected.length >= 6}
          aria-label={`Compare ${model.name}`}
          onChange={() =>
            setSelected((items) =>
              checked ? items.filter((item) => item.slug !== model.slug) : [...items, model],
            )
          }
        />
      </label>
    );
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
    const chips: { key: string; label: string; reset: Partial<DirectoryFilterState>; removeCap?: DirectoryCapabilityKey }[] = [];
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
      chips.push({ key: 'modality', label: `Modality: ${filters.modality}`, reset: { modality: 'all' } });
    }
    if (filters.inputModality !== 'all') {
      chips.push({ key: 'in', label: `Input: ${filters.inputModality}`, reset: { inputModality: 'all' } });
    }
    if (filters.outputModality !== 'all') {
      chips.push({ key: 'out', label: `Output: ${filters.outputModality}`, reset: { outputModality: 'all' } });
    }
    for (const cap of filters.requiredCaps) {
      const label = CAPABILITIES.find((c) => c.value === cap)?.label ?? cap;
      chips.push({ key: `cap-${cap}`, label: `Requires ${label}`, reset: {}, removeCap: cap });
    }
    if (filters.minContext > 0) {
      chips.push({
        key: 'minCtx',
        label: `Context ≥ ${filters.minContext >= 1_000_000 ? `${filters.minContext / 1_000_000}M` : `${filters.minContext / 1000}K`}`,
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
      chips.push({ key: 'pricing', label: `Pricing: ${map[filters.pricing]}`, reset: { pricing: 'all' } });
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

  return (
    <section className="directory">
      <Suspense fallback={null}>
        <DirectoryUrlReader
          validOptions={filterFacets.validOptions}
          onParsed={handleParsedUrl}
        />
      </Suspense>

      <div>
        {urlNotice ? (
          <div
            role="status"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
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

        <div className="directory-controls">
          <label className="relative block min-w-0">
            <span className="sr-only">Search model, slug, developer, family, or serving host</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600"
            />
            <input
              type="search"
              value={filters.q}
              onChange={(event) => updateFilters((f) => ({ ...f, q: event.target.value }))}
              placeholder="Search models, labs, hosts, families, or aliases"
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 pl-10 pr-4 text-sm text-slate-950 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            />
          </label>

          <label className="block min-w-0 sm:w-56">
            <span className="sr-only">Sort models</span>
            <select
              aria-label="Sort models"
              value={filters.sort}
              onChange={(event) =>
                updateFilters((f) => ({ ...f, sort: event.target.value as DirectorySortKey }))
              }
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls="catalog-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} /> Filters{activeCount > 0 ? ` (${activeCount})` : ''}
          </button>

          <div
            id="catalog-filters"
            data-open={filtersOpen}
            className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Developer (Lab)</span>
              <select
                value={filters.lab}
                onChange={(event) => updateFilters((f) => ({ ...f, lab: event.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All developers</option>
                {filterFacets.labs.map((lab) => (
                  <option key={lab.slug} value={lab.slug}>
                    {lab.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Serving Provider / Host</span>
              <select
                value={filters.host}
                onChange={(event) => updateFilters((f) => ({ ...f, host: event.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All serving hosts</option>
                {filterFacets.hosts.map((host) => (
                  <option key={host.slug} value={host.slug}>
                    {host.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Model Family</span>
              <select
                value={filters.family}
                onChange={(event) => updateFilters((f) => ({ ...f, family: event.target.value }))}
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All families</option>
                {filterFacets.families.map((fam) => (
                  <option key={fam.slug} value={fam.slug}>
                    {fam.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Canonical Use Case</span>
              <select
                value={filters.useCase}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    useCase: event.target.value as DirectoryFilterState['useCase'],
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All use cases</option>
                {filterFacets.useCases.map((uc) => (
                  <option key={uc.id} value={uc.id}>
                    {uc.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Modality</span>
              <select
                value={filters.modality}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    modality: event.target.value as DirectoryModality,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                {MODALITIES.map((modality) => (
                  <option key={modality.value} value={modality.value}>
                    {modality.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Input Modality</span>
              <select
                value={filters.inputModality}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    inputModality: event.target.value as DirectoryFilterState['inputModality'],
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                {INPUT_MODALITIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Output Modality</span>
              <select
                value={filters.outputModality}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    outputModality: event.target.value as DirectoryFilterState['outputModality'],
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                {OUTPUT_MODALITIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Min Context Window</span>
              <select
                value={String(filters.minContext)}
                onChange={(event) =>
                  updateFilters((f) => ({ ...f, minContext: Number(event.target.value) || 0 }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="0">Any context window</option>
                <option value="32000">32K+ tokens</option>
                <option value="128000">128K+ tokens</option>
                <option value="200000">200K+ tokens</option>
                <option value="1000000">1M+ tokens</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Pricing &amp; Free Offers</span>
              <select
                value={filters.pricing}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    pricing: event.target.value as DirectoryPricingFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All pricing tiers</option>
                <option value="free">Verified free offers ($0)</option>
                <option value="under_1">Under $1 / 1M (3:1 blend)</option>
                <option value="1_to_5">$1 – $5 / 1M (3:1 blend)</option>
                <option value="over_5">Over $5 / 1M (3:1 blend)</option>
                <option value="missing">Missing / unpriced</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">License Category</span>
              <select
                value={filters.license}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    license: event.target.value as DirectoryLicenseFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All licenses</option>
                <option value="open_permissive">Open-source (Permissive)</option>
                <option value="open_restricted">Open-weight (Restricted)</option>
                <option value="open_any">Any open weights</option>
                <option value="closed">Proprietary / Closed</option>
                <option value="unknown">License unknown</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Self-Hosting</span>
              <select
                value={filters.selfHost}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    selfHost: event.target.value as DirectorySelfHostFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">Any hosting eligibility</option>
                <option value="yes_permissive">Self-hostable (Permissive)</option>
                <option value="yes_any">Any self-hostable</option>
                <option value="no">Hosted API only</option>
                <option value="unknown">Self-hosting unknown</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Lifecycle Status</span>
              <select
                value={filters.status}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    status: event.target.value as DirectoryStatusFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                {STATUS_FILTERS.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Listing Type</span>
              <select
                value={filters.entityKind}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    entityKind: event.target.value as DirectoryEntityKindFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All listing types</option>
                <option value="canonical_model">Canonical Model</option>
                <option value="version_snapshot">Version Snapshot</option>
                <option value="router_meta">Router / Meta</option>
                <option value="gateway_listing">Gateway Listing</option>
                <option value="free_offer">Free Offer</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Benchmarks</span>
              <select
                value={filters.benchmarks}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    benchmarks: event.target.value as DirectoryBenchmarkFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All benchmark states</option>
                <option value="has_score">Has composite score</option>
                <option value="has_coding">Has Coding (CO) score</option>
                <option value="has_reasoning">Has Reasoning (RE) score</option>
                <option value="missing_score">Score not yet listed</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Evidence Confidence</span>
              <select
                value={filters.confidence}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    confidence: event.target.value as DirectoryConfidenceFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All confidence tiers</option>
                <option value="high">High confidence</option>
                <option value="medium">Medium confidence</option>
                <option value="low">Low confidence</option>
              </select>
            </label>

            <label>
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">Verification Status</span>
              <select
                value={filters.verification}
                onChange={(event) =>
                  updateFilters((f) => ({
                    ...f,
                    verification: event.target.value as DirectoryVerificationFilter,
                  }))
                }
                className="h-11 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)]"
              >
                <option value="all">All verification states</option>
                <option value="verified">Verified</option>
                <option value="estimated">Estimated</option>
                <option value="unverified">Unverified / Unavailable</option>
              </select>
            </label>

            <div
              role="group"
              aria-label="Required confirmed capabilities"
              className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm"
            >
              <span className="text-xs font-semibold text-slate-600">
                Require confirmed support (excludes unknown &amp; unsupported):
              </span>
              {CAPABILITIES.map(({ value, label }) => {
                const pressed = filters.requiredCaps.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={pressed}
                    className="inline-flex min-h-11 items-center gap-2 text-slate-700 aria-pressed:font-semibold aria-pressed:text-emerald-800"
                    onClick={() =>
                      updateFilters((f) => ({
                        ...f,
                        requiredCaps: f.requiredCaps.includes(value)
                          ? f.requiredCaps.filter((k) => k !== value)
                          : [...f.requiredCaps, value],
                      }))
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-5 place-items-center rounded border border-current"
                    >
                      {pressed ? <Check className="size-4" /> : null}
                    </span>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          id="directory-results"
          tabIndex={-1}
          className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm text-slate-600"
        >
          <div className="flex flex-wrap items-center gap-3">
            <p aria-live="polite">
              <strong>{filteredModels.length}</strong> of {models.length} models
            </p>
            {activeCount > 0 || filters.q || filters.sort !== 'default' ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 font-semibold text-emerald-800 hover:underline"
              >
                Reset all
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void copyShareLink()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              {copiedShareUrl ? 'Filter URL copied' : 'Share filters'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> Supported
            </span>
            <span className="inline-flex items-center gap-1">
              <X className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" /> Unsupported
            </span>
            <span className="inline-flex items-center gap-1">
              <HelpCircle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> Unknown
            </span>
            <Link
              href="/tools/llm-selector"
              className="font-semibold text-emerald-800 hover:underline"
            >
              Need workload recommendations? →
            </Link>
          </div>
        </div>

        {activeChips.length > 0 ? (
          <div className="mb-3 flex flex-wrap items-center gap-1.5" aria-label="Active filters">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => clearChip(chip)}
                aria-label={`Remove filter ${chip.label}`}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : null}

        {copyError ? (
          <p role="status" className="mb-2 text-xs text-rose-700">
            Could not copy to clipboard. Check browser permissions and try again.
          </p>
        ) : copiedId ? (
          <p role="status" className="mb-2 text-xs text-[var(--models-accent)]">
            Canonical ID copied: {copiedId}
          </p>
        ) : null}

        {selected.length > 0 && (
          <aside className="selection-bar" aria-label="Selected models for comparison">
            {selected.map((item) => (
              <button
                key={item.slug}
                type="button"
                onClick={() => setSelected((items) => items.filter((v) => v.slug !== item.slug))}
                aria-label={`Remove ${item.name}`}
                title={item.name}
              >
                <span className="truncate">{item.name}</span>
                <X size={15} className="shrink-0" />
              </button>
            ))}
            {selected.length >= 2 ? (
              <Link
                prefetch={false}
                href={`/compare?models=${selected.map((m) => encodeURIComponent(m.slug)).join(',')}`}
              >
                <Scale size={16} /> Compare ({selected.length})
              </Link>
            ) : (
              <span role="status">Select 1–5 more</span>
            )}
          </aside>
        )}

        {/* Mobile and tablet card list */}
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden" aria-label="Models">
          {visibleModels.map((model) => {
            const matchedAlias = findMatchedAlias(model, filters.q);
            return (
              <li
                key={model.slug}
                className="rounded-2xl border border-slate-300/70 bg-white/80 p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  {selection(model)}
                  <div className="min-w-0 flex-1">
                    <Link
                      prefetch={false}
                      href={`/models/${model.slug}`}
                      className="block break-words text-[15px] font-semibold tracking-tight text-slate-950 decoration-[var(--models-accent)] underline-offset-4 active:underline"
                    >
                      {model.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-600">
                      <Link
                        prefetch={false}
                        href={`/providers/${model.providerSlug}`}
                        className="font-medium hover:underline"
                      >
                        {model.provider}
                      </Link>
                      {model.family ? ` · ${model.family}` : ''}
                      {model.hostingProviderCount > 0
                        ? ` · ${model.hostingProviderCount} host${model.hostingProviderCount === 1 ? '' : 's'}`
                        : ''}
                    </p>
                    {matchedAlias ? (
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--models-accent)]">
                        Alias: {matchedAlias.name ?? matchedAlias.slug}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-800">
                    <span className="block font-semibold text-slate-950">
                      {formatTokenRateCell(model.inputPer1M, model)}{' '}
                      <span className="font-normal text-slate-500">in</span>
                    </span>
                    <span className="block text-slate-600">
                      {formatTokenRateCell(model.outputPer1M, model)}{' '}
                      <span className="text-slate-500">out</span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">
                      {model.pricingUnit === 'per_1m_tokens' ? '$/1M' : model.pricingUnit.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <ModelStatusBadge status={model.lifecycleStatus} />
                  {model.entityKind !== 'canonical_model' ? (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                      {formatEntityKindLabel(model.entityKind)}
                    </span>
                  ) : null}
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                    {formatLicenseCategoryLabel(model.licenseCategory)}
                  </span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] capitalize text-slate-600">
                    {model.evidenceStatus} · {model.evidenceConfidence}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
                  <span>
                    {model.contextWindow || 'Unknown'} ctx
                    {model.maxOutputTokens ? ` · ${model.maxOutputTokens} out` : ''}
                  </span>
                  {model.score !== null ? (
                    <span className="font-mono font-semibold text-slate-800">
                      Score {model.score.toFixed(1)}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1">
                    <TriStateCapabilityMark state={model.reasoningState} label="Reasoning" /> Reason
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <TriStateCapabilityMark state={model.toolCallState} label="Tool Call" /> Tools
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <TriStateCapabilityMark state={model.structuredOutputState} label="Structured Output" /> JSON
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5 font-mono text-slate-600">
                    <span className="truncate">{model.canonicalModelKey}</span>
                    <button
                      type="button"
                      aria-label={`Copy canonical model key ${model.canonicalModelKey}`}
                      title="Copy canonical model key"
                      onClick={() => void copyModelId(model.canonicalModelKey)}
                      className="inline-flex h-7 w-7 shrink-0 touch-manipulation items-center justify-center rounded-md text-slate-600 active:bg-slate-200/70"
                    >
                      {copiedId === model.canonicalModelKey ? (
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                      ) : (
                        <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <Link
                    prefetch={false}
                    href={`/alternatives/${model.slug}`}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    Alternatives →
                  </Link>
                </div>
              </li>
            );
          })}
          {filteredModels.length === 0 ? (
            <li className="col-span-full rounded-2xl border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-600 space-y-2">
              <p className="font-semibold text-slate-900">No models match all active filters.</p>
              <p className="text-xs text-slate-500">
                Required capability filters exclude models with unknown or unverified capability metadata.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Reset all filters
              </button>
            </li>
          ) : null}
        </ul>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto table-scroll-x border-y border-slate-300/80 xl:block">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <colgroup>
              {[25, 11, 10, 10, 9, 6, 6, 6, 7, 10].map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-300/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <th scope="col" className="py-3 pl-12 pr-4">Model &amp; Identity</th>
                <th scope="col" className="px-3 py-3">Developer / Hosts</th>
                <th scope="col" className="px-3 py-3">Context / Output</th>
                <th scope="col" className="px-3 py-3">License &amp; Evidence</th>
                <th scope="col" className="px-3 py-3">Modalities</th>
                <th scope="col" className="px-2 py-3 text-center">Reason</th>
                <th scope="col" className="px-2 py-3 text-center">Tools</th>
                <th scope="col" className="px-2 py-3 text-center">JSON</th>
                <th scope="col" className="px-2 py-3 text-right">Score</th>
                <th scope="col" className="py-3 pl-3 text-right">In / out · $/1M</th>
              </tr>
            </thead>
            <tbody>
              {visibleModels.map((model) => {
                const matchedAlias = findMatchedAlias(model, filters.q);
                return (
                  <tr
                    key={model.slug}
                    className="group border-b border-slate-200/80 transition-colors hover:bg-white/65"
                  >
                    <th scope="row" className="relative py-4 pl-12 pr-4 align-top font-normal">
                      {selection(model)}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          prefetch={false}
                          href={`/models/${model.slug}`}
                          className="font-semibold tracking-tight text-slate-950 decoration-[var(--models-accent)] underline-offset-4 group-hover:underline"
                        >
                          {model.name}
                        </Link>
                        <ModelStatusBadge status={model.lifecycleStatus} />
                        {model.entityKind !== 'canonical_model' ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {formatEntityKindLabel(model.entityKind)}
                          </span>
                        ) : null}
                      </div>
                      {matchedAlias ? (
                        <div className="mt-1 text-[11px] font-medium text-[var(--models-accent)]">
                          Alias: {matchedAlias.name ?? matchedAlias.slug}
                        </div>
                      ) : null}
                      <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                        <span className="truncate">{model.canonicalModelKey}</span>
                        <button
                          type="button"
                          aria-label={`Copy canonical model key ${model.canonicalModelKey}`}
                          title="Copy canonical model key"
                          onClick={() => void copyModelId(model.canonicalModelKey)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          {copiedId === model.canonicalModelKey ? (
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          ) : (
                            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <Link
                          prefetch={false}
                          href={`/alternatives/${model.slug}`}
                          className="ml-1 font-sans text-[11px] font-semibold text-emerald-800 hover:underline"
                        >
                          Alternatives
                        </Link>
                      </div>
                    </th>
                    <td className="px-3 py-4 align-top text-xs">
                      <Link
                        prefetch={false}
                        href={`/providers/${model.providerSlug}`}
                        className="font-semibold text-slate-800 hover:underline"
                      >
                        {model.provider}
                      </Link>
                      {model.family ? (
                        <span className="block text-[11px] text-slate-500">{model.family}</span>
                      ) : null}
                      <Link
                        prefetch={false}
                        href={`/models/${model.slug}#hosting-endpoints`}
                        className="mt-0.5 inline-block text-[11px] font-medium text-[var(--models-accent)] hover:underline"
                      >
                        {model.hostingProviderCount} serving host
                        {model.hostingProviderCount === 1 ? '' : 's'}
                      </Link>
                    </td>
                    <td className="px-3 py-4 align-top text-xs leading-5 text-slate-600">
                      <span className="block">{model.contextWindow || 'Unknown'} ctx</span>
                      <span className="block text-slate-500">
                        {model.maxOutputTokens ? `${model.maxOutputTokens} out` : '— out'}
                      </span>
                    </td>
                    <td className="px-3 py-4 align-top text-xs leading-5">
                      <span className="block font-medium text-slate-800">
                        {formatLicenseCategoryLabel(model.licenseCategory)}
                      </span>
                      <span className="block text-[11px] capitalize text-slate-500">
                        {model.evidenceStatus} · {model.evidenceConfidence}
                      </span>
                    </td>
                    <td className="px-3 py-4 align-top">
                      <div className="flex flex-wrap gap-1">
                        {model.modalities.map((modality) => (
                          <span
                            key={modality}
                            className="rounded-md bg-slate-100/80 px-1.5 py-0.5 text-[10px] capitalize text-slate-600"
                          >
                            {modality === 'embedding' ? 'Embeddings' : modality}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2 py-4 text-center">
                      <TriStateCapabilityMark state={model.reasoningState} label="Reasoning" />
                    </td>
                    <td className="px-2 py-4 text-center">
                      <TriStateCapabilityMark state={model.toolCallState} label="Tool Calling" />
                    </td>
                    <td className="px-2 py-4 text-center">
                      <TriStateCapabilityMark state={model.structuredOutputState} label="Structured Output" />
                    </td>
                    <td className="px-2 py-4 text-right font-mono text-xs tabular-nums text-slate-800">
                      {model.score !== null ? model.score.toFixed(1) : '—'}
                    </td>
                    <td className="py-4 pl-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      <span>{formatTokenRateCell(model.inputPer1M, model)}</span>
                      <span className="px-1 text-slate-400">/</span>
                      <span>{formatTokenRateCell(model.outputPer1M, model)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredModels.length === 0 ? (
            <div className="px-4 py-14 text-center text-sm text-slate-600 space-y-2">
              <p className="font-semibold text-slate-900">No models match all active filters.</p>
              <p className="text-xs text-slate-500">
                Try clearing a required capability, relaxing context/pricing filters, or switching lifecycle status.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Reset all filters
              </button>
            </div>
          ) : null}
        </div>

        {filteredModels.length > 0 ? (
          <nav
            aria-label="Model directory pages"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"
          >
            <p>
              Showing {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filteredModels.length)} of{' '}
              {filteredModels.length}
            </p>
            {pageCount > 1 ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => changePage(safePage - 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span aria-live="polite">
                  Page {safePage} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage === pageCount}
                  onClick={() => changePage(safePage + 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : null}
          </nav>
        ) : null}

        <p className="mt-3 text-right text-[11px] text-slate-600">
          Prices shown as input / output USD per 1M tokens where applicable; verified $0 free offers are labeled explicitly and never conflated with missing rates.
        </p>
      </div>
    </section>
  );
}
