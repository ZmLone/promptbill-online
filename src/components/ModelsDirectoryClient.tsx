'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Search } from 'lucide-react';
import { formatCurrency } from '../lib/pricingEngine';
import {
  modelSupportsModality,
  normalizeModelModalities,
  type ModelModality,
} from '../lib/modelTypes';
import type { CatalogModel } from '../lib/catalog';

type DirectoryModel = CatalogModel & {
  reasoning?: unknown;
  supportsReasoning?: unknown;
  toolCall?: unknown;
  tool_call?: unknown;
  toolCalling?: unknown;
  supportsTools?: unknown;
  structuredOutput?: unknown;
  structured_output?: unknown;
  supportsStructuredOutput?: unknown;
  jsonMode?: unknown;
  jsonSchema?: unknown;
  capabilities?: unknown;
  tags?: unknown;
};

type Capability = 'all' | 'reasoning' | 'tool-call' | 'structured-output';
type DirectoryModality = 'all' | ModelModality;

const MODALITIES: { value: DirectoryModality; label: string }[] = [
  { value: 'all', label: 'All modalities' },
  { value: 'text', label: 'Text' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'embedding', label: 'Embeddings' },
];

const CAPABILITIES: { value: Capability; label: string }[] = [
  { value: 'all', label: 'All capabilities' },
  { value: 'reasoning', label: 'Reasoning' },
  { value: 'tool-call', label: 'Tool Call' },
  { value: 'structured-output', label: 'Structured Output' },
];

const MODALITY_THEME: Record<DirectoryModality, { accent: string }> = {
  all: { accent: '#475569' },
  text: { accent: '#047857' },
  image: { accent: '#a21caf' },
  video: { accent: '#4f46e5' },
  audio: { accent: '#0e7490' },
  embedding: { accent: '#b45309' },
};

const GATEWAY_SLUG_PREFIX =
  /^(?:openrouter|vercel|kilo|venice|nano-?gpt|opencode(?:-go)?|llm-gateway|llmgateway|aimlapi|chutes)-/i;

function canonicalModelId(model: CatalogModel): string {
  let id = String(model.slug || model.id).trim();
  while (GATEWAY_SLUG_PREFIX.test(id)) id = id.replace(GATEWAY_SLUG_PREFIX, '');

  const labPrefix = new RegExp(`^${model.providerSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[-/]`, 'i');
  id = id.replace(labPrefix, '');
  return `${model.providerSlug}/${id || model.slug || model.id}`;
}

function capabilityValues(model: DirectoryModel, fields: (keyof DirectoryModel)[]): unknown[] {
  return fields.map((field) => model[field]).filter((value) => value !== undefined && value !== null);
}

function supportsCapability(model: DirectoryModel, capability: Exclude<Capability, 'all'>): boolean {
  const text = [
    model.name,
    model.family,
    model.bestFor,
    model.notes,
    Array.isArray(model.tags) ? model.tags.join(' ') : model.tags,
    Array.isArray(model.capabilities) ? model.capabilities.join(' ') : model.capabilities,
  ]
    .filter((value) => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  if (capability === 'reasoning') {
    const flags = capabilityValues(model, ['reasoning', 'supportsReasoning']);
    if (flags.includes(true)) return true;
    if (flags.includes(false)) return false;
    return model.re !== null || /\b(reason(?:ing)?|thinking)\b/.test(text);
  }

  if (capability === 'tool-call') {
    const flags = capabilityValues(model, ['toolCall', 'tool_call', 'toolCalling', 'supportsTools']);
    if (flags.includes(true)) return true;
    if (flags.includes(false)) return false;
    return /\b(tool[- ]?(?:call|use|calling)|function[- ]?call|agentic)\b/.test(text);
  }

  const flags = capabilityValues(model, [
    'structuredOutput',
    'structured_output',
    'supportsStructuredOutput',
    'jsonMode',
    'jsonSchema',
  ]);
  if (flags.includes(true)) return true;
  if (flags.includes(false)) return false;
  return /\b(structured[- ]output|json[- ]mode|json[- ]schema)\b/.test(text);
}

function price(value: number | null, model: CatalogModel): string {
  if (model.pricingUnit !== 'per_1m_tokens' || value === null) return '—';
  return formatCurrency(value);
}

function CapabilityMark({ enabled, label }: { enabled: boolean; label: string }) {
  return (
    <span
      aria-label={`${label}: ${enabled ? 'available' : 'not listed'}`}
      title={`${label}: ${enabled ? 'available' : 'not listed'}`}
      className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
        enabled ? 'bg-[var(--models-accent)]/10 text-[var(--models-accent)]' : 'text-slate-300'
      }`}
    >
      {enabled ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <span aria-hidden="true">—</span>}
    </span>
  );
}

export function ModelsDirectoryClient({ models }: { models: CatalogModel[] }) {
  const [query, setQuery] = useState('');
  const [labFilter, setLabFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState<DirectoryModality>('all');
  const [capabilityFilter, setCapabilityFilter] = useState<Capability>('all');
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
    return models.filter((model) => {
      if (labFilter !== 'all' && model.providerSlug !== labFilter) return false;
      if (
        modalityFilter !== 'all' &&
        !modelSupportsModality(model, modalityFilter)
      ) {
        return false;
      }

      const directoryModel = model as DirectoryModel;
      if (
        capabilityFilter !== 'all' &&
        !supportsCapability(directoryModel, capabilityFilter)
      ) {
        return false;
      }

      if (!needle) return true;
      const identity = canonicalModelId(model);
      return [model.name, model.slug, model.id, model.provider, model.providerSlug, identity]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [models, query, labFilter, modalityFilter, capabilityFilter]);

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
    <section
      aria-label="Searchable AI model directory"
      className="px-4 py-8 sm:px-8 sm:py-10 lg:px-12"
    >
      <div className="mx-auto max-w-[1800px]">
        <div className="grid gap-3 border-b border-slate-300/70 pb-5 lg:grid-cols-[minmax(260px,1fr)_220px_200px_220px]">
          <label className="relative block">
            <span className="sr-only">Search model, slug, or lab</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search model, slug, or lab"
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 pl-10 pr-4 text-sm text-slate-950 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            />
          </label>

          <label>
            <span className="sr-only">Filter by lab</span>
            <select
              value={labFilter}
              onChange={(event) => setLabFilter(event.target.value)}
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
              onChange={(event) => setModalityFilter(event.target.value as DirectoryModality)}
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
            <span className="sr-only">Filter by capability</span>
            <select
              value={capabilityFilter}
              onChange={(event) => setCapabilityFilter(event.target.value as Capability)}
              className="h-12 w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 text-sm text-slate-800 outline-none transition focus:border-[var(--models-accent)] focus:ring-2 focus:ring-[var(--models-accent)]/15"
            >
              {CAPABILITIES.map((capability) => (
                <option key={capability.value} value={capability.value}>
                  {capability.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between gap-3 py-4 text-xs text-slate-500">
          <p aria-live="polite">
            <span className="font-semibold text-slate-900">{filteredModels.length}</span>
            {' '}of {models.length} models
          </p>
          {copyError ? (
            <p role="status" className="text-rose-700">
              Could not copy model ID. Check clipboard permissions and try again.
            </p>
          ) : copiedId ? (
            <p role="status" className="text-[var(--models-accent)]">Canonical ID copied</p>
          ) : null}
        </div>

        <div className="overflow-x-auto border-y border-slate-300/80">
          <table className="w-full min-w-[1120px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300/80 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <th scope="col" className="py-3 pr-5">Model</th>
                <th scope="col" className="px-4 py-3">Lab</th>
                <th scope="col" className="px-4 py-3 text-center">Providers</th>
                <th scope="col" className="px-4 py-3">Context / Output</th>
                <th scope="col" className="px-4 py-3">Input</th>
                <th scope="col" className="px-3 py-3 text-center">Reasoning</th>
                <th scope="col" className="px-3 py-3 text-center">Tool Call</th>
                <th scope="col" className="px-3 py-3 text-center">Structured Output</th>
                <th scope="col" className="py-3 pl-4 text-right">Pricing · $/1M</th>
              </tr>
            </thead>
            <tbody>
              {filteredModels.map((model) => {
                const directoryModel = model as DirectoryModel;
                const identity = canonicalModelId(model);
                const modalities = normalizeModelModalities(model.modalities, model.modality);
                const providerCount = model.hostingEndpoints.length;

                return (
                  <tr
                    key={model.slug}
                    className="group border-b border-slate-200/80 transition-colors hover:bg-white/65"
                  >
                    <th scope="row" className="py-4 pr-5 align-top font-normal">
                      <Link
                        href={`/models/${model.slug}`}
                        className="font-semibold tracking-tight text-slate-950 decoration-[var(--models-accent)] underline-offset-4 group-hover:underline"
                      >
                        {model.name}
                      </Link>
                      <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                        <span className="truncate">{identity}</span>
                        <button
                          type="button"
                          aria-label={`Copy canonical model ID ${identity}`}
                          title="Copy canonical model ID"
                          onClick={() => void copyModelId(identity)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--models-accent)]"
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
                      <Link
                        href={`/models/${model.slug}#hosting-endpoints`}
                        aria-label={`${providerCount} hosting providers for ${model.name}`}
                        className="font-mono font-semibold tabular-nums text-[var(--models-accent)] underline decoration-transparent underline-offset-4 transition hover:decoration-current"
                      >
                        {providerCount}
                      </Link>
                    </td>
                    <td className="px-4 py-4 align-top text-xs leading-5 text-slate-600">
                      <span className="block">{model.contextWindow || '—'} context</span>
                      <span className="block text-slate-400">
                        {model.maxOutputTokens ? `${model.maxOutputTokens} output` : '— output'}
                      </span>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="flex max-w-36 flex-wrap gap-1">
                        {modalities.map((modality) => (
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
                      <CapabilityMark enabled={supportsCapability(directoryModel, 'reasoning')} label="Reasoning" />
                    </td>
                    <td className="px-3 py-4 text-center">
                      <CapabilityMark enabled={supportsCapability(directoryModel, 'tool-call')} label="Tool Call" />
                    </td>
                    <td className="px-3 py-4 text-center">
                      <CapabilityMark enabled={supportsCapability(directoryModel, 'structured-output')} label="Structured Output" />
                    </td>
                    <td className="py-4 pl-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      <span>{price(model.inputPer1M, model)}</span>
                      <span className="px-1 text-slate-300">/</span>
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

        <p className="mt-3 text-right text-[11px] text-slate-500">
          Prices shown as input / output USD per 1M tokens where available.
        </p>
      </div>
    </section>
  );
}
