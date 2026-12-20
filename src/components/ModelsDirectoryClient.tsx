'use client';

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Search, SlidersHorizontal, Scale, X } from 'lucide-react';
import { formatCurrency } from '../lib/pricingEngine';
import type { DirectoryModel } from '../lib/modelDirectory';
import type { ModelModality } from '../lib/modelTypes';
import {
  findMatchedAlias,
  getModelLifecycleKey,
  getModelStatusBadge,
  type ModelLifecycleKey,
} from '../lib/catalogClient';
import { ModelStatusBadge } from './ModelStatusBadge';

type Capability = 'reasoning' | 'toolCall' | 'structuredOutput';
type DirectoryModality = 'all' | ModelModality;
type StatusFilter = 'all' | ModelLifecycleKey;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'preview', label: 'Preview' },
  { value: 'deprecated', label: 'Deprecated' },
  { value: 'retired', label: 'Retired' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'legacy', label: 'Legacy' },
];

function statusKeyOf(model: DirectoryModel): ModelLifecycleKey | null {
  return getModelLifecycleKey({
    lifecycleStatus: model.lifecycleStatus,
    successorSlug: model.successorSlug,
  });
}

const MODALITIES: { value: DirectoryModality; label: string }[] = [
  { value: 'all', label: 'All modalities' },
  { value: 'text', label: 'Text' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'embedding', label: 'Embeddings' },
];

const CAPABILITIES: { value: Capability; label: string }[] = [
  { value: 'reasoning', label: 'Reasoning' },
  { value: 'toolCall', label: 'Tool Call' },
  { value: 'structuredOutput', label: 'Structured Output' },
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

const GATEWAY_SLUG_PREFIX =
  /^(?:openrouter|vercel|kilo|venice|nano-?gpt|opencode(?:-go)?|llm-gateway|llmgateway|aimlapi|chutes)-/i;

function canonicalModelId(model: DirectoryModel): string {
  let id = String(model.slug || model.id).trim();
  while (GATEWAY_SLUG_PREFIX.test(id)) id = id.replace(GATEWAY_SLUG_PREFIX, '');

  const labPrefix = new RegExp(`^${model.providerSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[-/]`, 'i');
  id = id.replace(labPrefix, '');
  return `${model.providerSlug}/${id || model.slug || model.id}`;
}

function price(value: number | null, model: DirectoryModel): string {
  if (model.pricingUnit !== 'per_1m_tokens' || value === null) return '—';
  return formatCurrency(value);
}

function CapabilityMark({ enabled, label }: { enabled: boolean; label: string }) {
  const status = enabled ? 'available' : 'not listed';
  return (
    <span
      title={`${label}: ${status}`}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
        enabled ? 'bg-[var(--models-accent)]/10 text-[var(--models-accent)]' : 'text-slate-600'
      }`}
    >
      <span aria-hidden="true" className="inline-flex h-3.5 w-3.5 items-center justify-center">
        {enabled ? <Check className="h-3.5 w-3.5" /> : '—'}
      </span>
      <span className="sr-only">{`${label}: ${status}`}</span>
    </span>
  );
}

function DirectoryQuery({ apply }: { apply: (value: string) => void }) {
  const query = useSearchParams().get('q') ?? '';
  useEffect(() => { apply(query); }, [apply, query]);
  return null;
}

export function ModelsDirectoryClient({ models }: { models: DirectoryModel[] }) {
  const [query, setQuery] = useState('');
  const [labFilter, setLabFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState<DirectoryModality>('all');
  const [required, setRequired] = useState<Capability[]>([]);
  const [access, setAccess] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<DirectoryModel[]>([]);
  const count = [labFilter, modalityFilter, access, statusFilter].filter(v => v !== 'all').length + required.length;
  function resetFilters() {
    setQuery('');
    setLabFilter('all');
    setModalityFilter('all');
    setRequired([]);
    setAccess('all');
    setStatusFilter('all');
    setPage(1);
  }

  function selection(model: DirectoryModel) {
    const checked = selected.some(item => item.slug === model.slug);
    return (
      <label className="pick-model">
        <input type="checkbox" checked={checked} disabled={!checked && selected.length === 2}
          aria-label={`Compare ${model.name}`}
          onChange={() => setSelected(items => checked
            ? items.filter(item => item.slug !== model.slug)
            : [...items, model])}/>
      </label>
    );
  }

  function changePage(next: number) {
    setPage(next);
    document.getElementById('directory-results')?.focus();
    document.getElementById('directory-results')?.scrollIntoView({ block: 'start' });
  }

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.modality = modalityFilter;
    root.style.setProperty('--models-accent', MODALITY_THEME[modalityFilter].accent);
    return () => {
      delete root.dataset.modality;
      root.style.removeProperty('--models-accent');
    };
  }, [modalityFilter]);

  const labs = useMemo(() => {
    const unique = new Map<string, string>();
    for (const model of models) unique.set(model.providerSlug, model.provider);
    return Array.from(unique, ([slug, name]) => ({ slug, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [models]);

  const filteredModels = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matched = models.filter((model) => {
      if (statusFilter !== 'all') {
        const key = statusKeyOf(model);
        if (statusFilter === 'active') {
          if (key && key !== 'active') return false;
        } else if (key !== statusFilter) {
          return false;
        }
      }
      if (labFilter !== 'all' && model.providerSlug !== labFilter) return false;
      if (
        modalityFilter !== 'all' &&
        !model.modalities.includes(modalityFilter)
      ) {
        return false;
      }

      if (access !== 'all' && model.access !== access) return false;
      if (!required.every(key => model[key])) return false;

      if (!needle) return true;
      const identity = canonicalModelId(model);
      const badge = getModelStatusBadge({ lifecycleStatus: model.lifecycleStatus });
      // Canonical aliases are searchable metadata on the keeper: alias
      // name/slug/openrouterId match the keeper card (badged below) instead
      // of surfacing a duplicate card for the archived variant record.
      const aliasHaystack = (model.aliases ?? [])
        .map((alias) => `${alias.name ?? ''} ${alias.slug} ${alias.openrouterId ?? ''}`)
        .join(' ')
        .toLowerCase();
      return [
        model.name,
        model.slug,
        model.id,
        model.provider,
        model.providerSlug,
        identity,
        model.lifecycleStatus ?? '',
        badge?.label ?? '',
        aliasHaystack,
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
    if (!needle) return matched;
    // Drop an alias record's own row/card when its canonical keeper is also
    // in the results (the keeper already represents it, with an "Alias:"
    // caption). Alias records keep their row when the keeper is filtered out.
    const keeperByAliasSlug = new Map<string, string>();
    for (const model of matched) {
      for (const alias of model.aliases ?? []) {
        if (!keeperByAliasSlug.has(alias.slug)) keeperByAliasSlug.set(alias.slug, model.slug);
      }
    }
    const presentSlugs = new Set(matched.map((model) => model.slug));
    return matched.filter((model) => {
      const keeperSlug = keeperByAliasSlug.get(model.slug);
      return !(keeperSlug && keeperSlug !== model.slug && presentSlugs.has(keeperSlug));
    });
  }, [models, query, labFilter, modalityFilter, required, access, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE));
  const pageStart = (page - 1) * PAGE_SIZE;
  const visibleModels = filteredModels.slice(pageStart, pageStart + PAGE_SIZE);

  async function copyModelId(identity: string) {
    try {
      await navigator.clipboard.writeText(identity);
      setCopiedId(identity);
      setCopyError(false);
      window.setTimeout(() => setCopiedId((current) => (current === identity ? null : current)), 1600);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section className="directory">
      <Suspense fallback={null}><DirectoryQuery apply={setQuery} /></Suspense>
      <div>
        <div className="directory-controls">
          <label className="relative block min-w-0">
            <span className="sr-only">Search model, slug, or lab</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setPage(1);
                setQuery(event.target.value);
              }}
              placeholder="Search models"
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 pl-10 pr-4 text-sm text-slate-950 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            />
          </label>

          <button type="button" className="filter-toggle" aria-expanded={filtersOpen}
            aria-controls="catalog-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal size={16}/> Filters{count > 0 && ` (${count})`}
          </button>
          <div id="catalog-filters" data-open={filtersOpen}>
          <label>
            <span className="sr-only">Filter by lab</span>
            <select
              value={labFilter}
              onChange={(event) => {
                setPage(1);
                setLabFilter(event.target.value);
              }}
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            >
              <option value="all">All labs</option>
              {labs.map((lab) => (
                <option key={lab.slug} value={lab.slug}>
                  {lab.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="sr-only">Filter by modality</span>
            <select
              value={modalityFilter}
              onChange={(event) => {
                setPage(1);
                setModalityFilter(event.target.value as DirectoryModality);
              }}
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            >
              {MODALITIES.map((modality) => (
                <option key={modality.value} value={modality.value}>
                  {modality.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="sr-only">Filter by weight access</span>
            <select value={access} onChange={event => { setPage(1); setAccess(event.target.value); }}
              className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800">
              <option value="all">All weight access</option>
              <option value="Open">Open weights</option>
              <option value="Closed">Closed weights</option>
              <option value="Unknown">Access unknown</option>
            </select>
          </label>

          <label>
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(event) => {
                setPage(1);
                setStatusFilter(event.target.value as StatusFilter);
              }}
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            >
              {STATUS_FILTERS.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
          <div role="group" aria-label="Required capabilities" className="col-span-full flex flex-wrap items-center gap-x-3 text-sm">
            <span className="font-medium text-slate-600">Require all selected</span>
            {CAPABILITIES.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={required.includes(value)}
                className="inline-flex min-h-11 items-center gap-2 text-slate-700 aria-pressed:font-semibold aria-pressed:text-emerald-800"
                onClick={() => {
                  setPage(1);
                  setRequired(current => current.includes(value) ? current.filter(k => k !== value) : [...current, value]);
                }}>
                <span aria-hidden="true" className="grid size-5 place-items-center rounded border border-current">
                  {required.includes(value) && <Check className="size-4" />}
                </span> {label}
              </button>
            ))}
          </div>
          </div>
        </div>

        <div id="directory-results" tabIndex={-1} className="flex flex-wrap items-center gap-3 py-3 text-sm text-slate-600">
          <p aria-live="polite"><strong>{filteredModels.length}</strong> models</p>
          {(count > 0 || query) && (
            <button type="button" onClick={resetFilters} className="min-h-10 font-semibold text-emerald-800 hover:underline">Clear filters</button>
          )}
          {copyError ? (
            <p role="status" className="text-rose-700">
              Could not copy model ID. Check clipboard permissions and try again.
            </p>
          ) : copiedId ? (
            <p role="status" className="text-[var(--models-accent)]">Canonical ID copied</p>
          ) : null}
        </div>

        {selected.length > 0 && (
          <aside className="selection-bar" aria-label="Selected models">
            {selected.map(item => (
              <button key={item.slug} onClick={() => setSelected(items => items.filter(v => v.slug !== item.slug))}
                aria-label={`Remove ${item.name}`} title={item.name}>
                <span className="truncate">{item.name}</span><X size={15} className="shrink-0"/>
              </button>
            ))}
            {selected.length === 2
              ? <Link prefetch={false} href={`/compare?models=${selected.map(m => encodeURIComponent(m.slug)).join(',')}`}><Scale size={16}/> Compare</Link>
              : <span role="status">Select one more</span>}
          </aside>
        )}

        {/* Mobile and tablet card list: the desktop table is
            unreadable at 375px, so each model becomes a stacked card
            with name, lab, price and capabilities — no sideways swipe
            needed. The table still serves xl+ (and stays crawlable
            underneath via DOM order). */}
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden" aria-label="Models">
          {visibleModels.map((model) => {
            const identity = canonicalModelId(model);
            const matchedAlias = findMatchedAlias(model, query);
            return (
              <li
                key={model.slug}
                className="rounded-2xl border border-slate-300/70 bg-white/80 p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  {selection(model)}
                  <div className="min-w-0 flex-1">
                    <Link prefetch={false}
                      href={`/models/${model.slug}`}
                      className="block break-words text-[15px] font-semibold tracking-tight text-slate-950 decoration-[var(--models-accent)] underline-offset-4 active:underline"
                    >
                      {model.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {model.provider}
                      {model.hostingProviderCount > 0 ? ` · ${model.hostingProviderCount} provider${model.hostingProviderCount === 1 ? '' : 's'}` : ''}
                    </p>
                    {matchedAlias ? (
                      <p className="mt-0.5 text-[11px] font-medium text-[var(--models-accent)]">
                        Alias: {matchedAlias.name ?? matchedAlias.slug}
                      </p>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-800">
                    <span className="block font-semibold text-slate-950">
                      {price(model.inputPer1M, model)} <span className="font-normal text-slate-500">in</span>
                    </span>
                    <span className="block text-slate-600">
                      {price(model.outputPer1M, model)} <span className="text-slate-500">out</span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">$/1M</span>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
                  <span>
                    {model.contextWindow || '—'} ctx
                    {model.maxOutputTokens ? ` · ${model.maxOutputTokens} out` : ''}
                  </span>
                  <ModelStatusBadge status={model.lifecycleStatus} />
                  <span className="inline-flex items-center gap-1">
                    <CapabilityMark enabled={model.reasoning} label="Reasoning" /> Reason
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CapabilityMark enabled={model.toolCall} label="Tool Call" /> Tools
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CapabilityMark enabled={model.structuredOutput} label="Structured Output" /> JSON
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                  <span className="min-w-0 truncate">{identity}</span>
                  <button
                    type="button"
                    aria-label={`Copy canonical model ID ${identity}`}
                    title="Copy canonical model ID"
                    onClick={() => void copyModelId(identity)}
                    className="inline-flex h-7 w-7 shrink-0 touch-manipulation items-center justify-center rounded-md text-slate-600 transition active:bg-slate-200/70 active:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--models-accent)]"
                  >
                    {copiedId === identity ? (
                      <Check aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                {model.modalities.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {model.modalities.map((modality) => (
                      <span
                        key={modality}
                        className="rounded-md bg-slate-100/80 px-1.5 py-0.5 text-[10px] capitalize text-slate-600"
                      >
                        {modality === 'embedding' ? 'Embeddings' : modality}
                      </span>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
          {filteredModels.length === 0 ? (
            <li className="px-4 py-16 text-center text-sm text-slate-500">
              No models match these filters.
            </li>
          ) : null}
        </ul>

        <div className="hidden overflow-x-auto table-scroll-x border-y border-slate-300/80 xl:block">
          <table className="w-full table-fixed border-collapse text-left text-sm">
            <colgroup>
              {[26, 11, 9, 11, 9, 8, 7, 8, 11].map((width, index) => (
                <col key={index} style={{ width: width + '%' }} />
              ))}
            </colgroup>
            <thead>
              <tr className="border-b border-slate-300/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <th scope="col" className="py-3 pl-12 pr-5">Model</th>
                <th scope="col" className="px-4 py-3">Lab</th>
                <th scope="col" className="px-4 py-3 text-center">Providers</th>
                <th scope="col" className="px-4 py-3">Context / Output</th>
                <th scope="col" className="px-4 py-3">Input</th>
                <th scope="col" className="px-3 py-3 text-center">Reasoning</th>
                <th scope="col" className="px-3 py-3 text-center">Tool Call</th>
                <th scope="col" className="px-3 py-3 text-center">JSON</th>
                <th scope="col" className="py-3 pl-4 text-right">In / out · $/1M</th>
              </tr>
            </thead>
            <tbody>
              {visibleModels.map((model) => {
                const identity = canonicalModelId(model);
                const matchedAlias = findMatchedAlias(model, query);

                return (
                  <tr
                    key={model.slug}
                    className="group border-b border-slate-200/80 transition-colors hover:bg-white/65"
                  >
                    <th scope="row" className="relative py-4 pl-12 pr-5 align-top font-normal">
                      {selection(model)}
                      <div className="flex flex-wrap items-center gap-2">
                        <Link prefetch={false}
                          href={`/models/${model.slug}`}
                          className="font-semibold tracking-tight text-slate-950 decoration-[var(--models-accent)] underline-offset-4 group-hover:underline"
                        >
                          {model.name}
                        </Link>
                        <ModelStatusBadge status={model.lifecycleStatus} />
                      </div>
                      {matchedAlias ? (
                        <div className="mt-1 text-[11px] font-medium text-[var(--models-accent)]">
                          Alias: {matchedAlias.name ?? matchedAlias.slug}
                        </div>
                      ) : null}
                      <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-slate-600">
                        <span className="truncate">{identity}</span>
                        <button
                          type="button"
                          aria-label={`Copy canonical model ID ${identity}`}
                          title="Copy canonical model ID"
                          onClick={() => void copyModelId(identity)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--models-accent)]"
                        >
                          {copiedId === identity ? (
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          ) : (
                            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </th>
                    <td className="px-4 py-4 align-top text-slate-700">{model.provider}</td>
                    <td className="px-4 py-4 align-top text-center">
                      <Link prefetch={false}
                        href={`/models/${model.slug}#hosting-endpoints`}
                        aria-label={`${model.hostingProviderCount} hosting providers for ${model.name}`}
                        className="font-mono font-semibold tabular-nums text-[var(--models-accent)] underline decoration-transparent underline-offset-4 transition hover:decoration-current"
                      >
                        {model.hostingProviderCount}
                      </Link>
                    </td>
                    <td className="px-4 py-4 align-top text-xs leading-5 text-slate-600">
                      <span className="block">{model.contextWindow || '—'} context</span>
                      <span className="block text-slate-600">
                        {model.maxOutputTokens ? `${model.maxOutputTokens} output` : '— output'}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="flex max-w-36 flex-wrap gap-1">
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
                    <td className="px-3 py-4 text-center">
                      <CapabilityMark enabled={model.reasoning} label="Reasoning" />
                    </td>
                    <td className="px-3 py-4 text-center">
                      <CapabilityMark enabled={model.toolCall} label="Tool Call" />
                    </td>
                    <td className="px-3 py-4 text-center">
                      <CapabilityMark enabled={model.structuredOutput} label="Structured Output" />
                    </td>
                    <td className="py-4 pl-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      <span>{price(model.inputPer1M, model)}</span>
                      <span className="px-1 text-slate-600">/</span>
                      <span>{price(model.outputPer1M, model)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredModels.length === 0 ? (
            <p className="px-4 py-16 text-center text-sm text-slate-500">
              No models match these filters.
            </p>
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
                  disabled={page === 1}
                  onClick={() => changePage(page - 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span aria-live="polite">
                  Page {page} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={page === pageCount}
                  onClick={() => changePage(page + 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : null}
          </nav>
        ) : null}

        <p className="mt-3 text-right text-[11px] text-slate-600">
          Prices shown as input / output USD per 1M tokens where available.
        </p>
      </div>
    </section>
  );
}
