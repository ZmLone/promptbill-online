'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookmarkCheck, Database, Info, Layers, Sparkles } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import MultimodalModelSelector from '@/components/MultimodalModelSelector';
import MultimodalEvidencePanel from '@/components/MultimodalEvidencePanel';
import {
  DEFAULT_EMBEDDINGS_INPUTS,
  EMBEDDINGS_PRESETS,
  MAX_EMBEDDING_DOCUMENTS,
  MAX_QUERIES_PER_DAY,
  MAX_REINDEXES_PER_MONTH,
  MAX_TOKENS_PER_DOCUMENT,
  MAX_TOKENS_PER_QUERY,
  calculateEmbeddingsCost,
  compareEmbeddingModels,
  getEmbeddingRateOptions,
  type EmbeddingsInputs,
} from '@/lib/embeddingsCalculator';
import {
  formatMultimodalUsd,
  type MultimodalToolModelData,
} from '@/lib/multimodalPricingEngine';
import {
  EMBEDDINGS_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';
import { readWorkspace } from '@/lib/workspaceStorage';

type SavedWorkload = ReturnType<typeof readWorkspace<'workloads'>>[number];

interface EmbeddingsCalculatorClientProps {
  models: MultimodalToolModelData[];
  guideSlot?: React.ReactNode;
}

function formatCompactCount(val: number): string {
  if (!Number.isFinite(val)) return 'N/A';
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export default function EmbeddingsCalculatorClient({ models, guideSlot }: EmbeddingsCalculatorClientProps) {
  const defaultModel = useMemo(
    () => models.find((m) => m.slug === 'text-embedding-3-small') ?? models[0],
    [models]
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultModel?.slug ?? '');
  const [inputs, setInputs] = useState<EmbeddingsInputs>(DEFAULT_EMBEDDINGS_INPUTS);
  const [savedWorkloads, setSavedWorkloads] = useState<SavedWorkload[]>([]);
  const [activeWorkloadId, setActiveWorkloadId] = useState<string>('');
  const [urlNotice, setUrlNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadWorkloads = () => {
      if (typeof window === 'undefined') return;
      try {
        const list = readWorkspace(window.localStorage, 'workloads');
        if (!cancelled && Array.isArray(list)) setSavedWorkloads(list);
      } catch {
        if (!cancelled) setSavedWorkloads([]);
      }
    };

    queueMicrotask(() => {
      if (cancelled) return;
      loadWorkloads();
      if (typeof window === 'undefined' || !window.location.search) return;

      const parsed = parseCalculatorParams(
        window.location.search,
        EMBEDDINGS_PARAM_SCHEMA,
        DEFAULT_EMBEDDINGS_INPUTS
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL query exceeded maximum length and was ignored.');
      } else {
        let resolvedModel = defaultModel ?? null;
        if (parsed.modelParamInvalid) {
          notices.push('Ignored invalid model parameter in URL.');
        } else if (parsed.modelSlug) {
          const matched = models.find((m) => m.slug === parsed.modelSlug);
          if (matched) {
            setSelectedSlug(matched.slug);
            resolvedModel = matched;
          } else {
            notices.push(
              `Model "${parsed.modelSlug}" is not in the verified embeddings catalog; using default model.`
            );
          }
        }
        if (parsed.hasInputParams) {
          const nextInputs = { ...parsed.inputs };
          if (resolvedModel) {
            const meta = getEmbeddingRateOptions(resolvedModel);
            if (
              nextInputs.rateOptionId &&
              !meta.standardOptions.some((o) => o.id === nextInputs.rateOptionId)
            ) {
              nextInputs.rateOptionId = '';
              notices.push('Requested rate tier is not available on this model; using default tier.');
            }
            if (nextInputs.applyRegionalEuSurcharge && meta.regionalEuSurcharge === null) {
              nextInputs.applyRegionalEuSurcharge = false;
            }
          }
          setInputs(nextInputs);
        }
        if (parsed.ignoredInvalidParams.length > 0) {
          notices.push(`Ignored invalid URL parameters: ${parsed.ignoredInvalidParams.join(', ')}.`);
        }
      }
      if (notices.length > 0) setUrlNotice(notices.join(' '));
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', loadWorkloads);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', loadWorkloads);
      }
    };
  }, [models, defaultModel]);

  const selectedModel = useMemo(
    () => models.find((m) => m.slug === selectedSlug) ?? defaultModel ?? null,
    [models, selectedSlug, defaultModel]
  );

  const rateMeta = useMemo(
    () => (selectedModel ? getEmbeddingRateOptions(selectedModel) : null),
    [selectedModel]
  );

  const result = useMemo(
    () => (selectedModel ? calculateEmbeddingsCost(selectedModel, inputs) : null),
    [selectedModel, inputs]
  );

  const comparisonRows = useMemo(() => compareEmbeddingModels(models, inputs), [models, inputs]);

  const handleModelChange = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      const nextModel = models.find((m) => m.slug === slug);
      const nextMeta = nextModel ? getEmbeddingRateOptions(nextModel) : null;
      const nextSupportsBatch = Boolean(
        nextMeta?.batchRate || (nextModel?.batchDiscount && nextModel.batchDiscount > 0)
      );
      setInputs((prev) => ({
        ...prev,
        rateOptionId: '',
        applyRegionalEuSurcharge: false,
        useBatchForIndexing: nextSupportsBatch ? prev.useBatchForIndexing : false,
      }));
    },
    [models]
  );

  const handleWorkloadImport = useCallback(
    (workloadId: string) => {
      setActiveWorkloadId(workloadId);
      const found = savedWorkloads.find((w) => w.id === workloadId);
      if (!found) return;
      setInputs((prev) => ({
        ...prev,
        queriesPerDay: Math.min(MAX_QUERIES_PER_DAY, Math.max(0, Math.round(found.calls))),
      }));
    },
    [savedWorkloads]
  );

  const getShareUrl = useCallback(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/embeddings-calculator',
      selectedModel?.slug ?? null,
      { ...inputs, rateOptionId: result?.metrics.selectedOptionId ?? '' },
      EMBEDDINGS_PARAM_SCHEMA,
      { schemaVersion: 1 }
    );
  }, [selectedModel, inputs, result]);

  const getExportPayload = useCallback((): CalculatorExportPayload => {
    const shareUrl = getShareUrl();
    const res = result;
    return {
      toolId: 'embeddings',
      toolTitle: 'Embeddings API Cost Calculator',
      exportedAt: new Date().toISOString(),
      shareUrl,
      model: selectedModel
        ? {
            name: selectedModel.name,
            slug: selectedModel.slug,
            provider: selectedModel.provider,
            inputPer1M: res?.metrics.standardRatePer1M ?? null,
            batchDiscount: selectedModel.batchDiscount,
            contextWindow: selectedModel.contextWindow,
          }
        : null,
      assumptions: [
        { label: 'Documents in corpus', value: inputs.documentCount, unit: 'documents' },
        { label: 'Average tokens per document', value: inputs.tokensPerDocument, unit: 'tokens' },
        { label: 'Re-indexing frequency', value: inputs.reindexesPerMonth, unit: 'full re-indexes / month' },
        { label: 'Queries per day', value: inputs.queriesPerDay, unit: 'queries / day' },
        { label: 'Average tokens per query', value: inputs.tokensPerQuery, unit: 'tokens' },
        { label: 'Batch API for indexing', value: Boolean(res?.metrics.batchApplied), unit: 'boolean' },
        { label: 'Selected embedding rate tier', value: res?.metrics.selectedOptionLabel ?? 'Standard' },
      ],
      results: [
        { label: 'Initial indexing tokens', value: res?.metrics.initialIndexingTokens ?? null, unit: 'tokens' },
        { label: 'Initial indexing cost (one-time)', value: res?.metrics.initialIndexingCostUsd ?? null, unit: 'USD' },
        { label: 'Monthly re-indexing cost', value: res?.metrics.monthlyReindexCostUsd ?? null, unit: 'USD / 30d' },
        { label: 'Daily query embedding cost', value: res?.metrics.dailyQueryCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly query embedding cost', value: res?.metrics.monthlyQueryCostUsd ?? null, unit: 'USD / 30d' },
        { label: 'Daily recurring embedding cost', value: res?.metrics.dailyRecurringCostUsd ?? null, unit: 'USD / day' },
        { label: 'Monthly recurring embedding cost', value: res?.metrics.monthlyRecurringCostUsd ?? null, unit: 'USD / 30d' },
        { label: 'First-month total (initial + recurring)', value: res?.metrics.firstMonthTotalCostUsd ?? null, unit: 'USD' },
      ],
      sourceNote:
        'Verified catalog embedding rates only. Excludes external vector database storage, RAM, egress, and retrieval compute costs. Output vector dimensions do not directly determine API token pricing unless documented.',
    };
  }, [getShareUrl, selectedModel, inputs, result]);

  const updateNum = (field: keyof EmbeddingsInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    setInputs((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  if (!selectedModel || !result || !rateMeta) {
    return (
      <SiteShell currentPath="/tools/embeddings-calculator">
        <div className="mx-auto max-w-4xl py-10 text-center text-sm text-slate-600">
          No verified embedding models are currently available in the catalog.
        </div>
      </SiteShell>
    );
  }

  const m = result.metrics;
  const hasMultipleTiers = rateMeta.standardOptions.length > 1;
  const hasBatch = m.batchSupported;
  const hasEuOption = m.regionalEuSurchargeRate !== null;

  return (
    <SiteShell currentPath="/tools/embeddings-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-6 py-4">
        <header className="rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-emerald-50/70 to-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-teal-800">
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>PromptBill · Embeddings Calculator</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Embeddings API Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">
            Estimate one-time corpus indexing, recurring re-indexing, real-time query embedding spend,
            and verified Batch API discounts across {models.length} verified embedding models — kept
            strictly separate from external vector database hosting costs.
          </p>
        </header>

        <CalculatorActionBar
          currentToolId="embeddings"
          modelSlug={selectedModel.slug}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            <MultimodalModelSelector
              models={models}
              selectedSlug={selectedModel.slug}
              onSelect={handleModelChange}
              label="Embedding model"
              getModelBadge={(mod) =>
                mod.batchDiscount ? `Batch ${Math.round(mod.batchDiscount * 100)}% off` : null
              }
            />

            {/* Presets & Saved Workload query import */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Workload presets</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                {EMBEDDINGS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setInputs((prev) => ({
                        ...prev,
                        ...preset.inputs,
                      }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-teal-500 hover:bg-teal-50/50"
                  >
                    <div className="text-xs font-bold text-slate-900">{preset.label}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-slate-600">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>

              {savedWorkloads.length > 0 && (
                <div className="border-t border-slate-100 pt-3">
                  <label
                    htmlFor="emb-saved-workload"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    <span>Import daily query volume from Saved Workload</span>
                  </label>
                  <select
                    id="emb-saved-workload"
                    value={activeWorkloadId}
                    onChange={(e) => handleWorkloadImport(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="">Choose a saved workload…</option>
                    {savedWorkloads.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.calls.toLocaleString('en-US')} calls/day)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Numeric inputs */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Layers className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span>Corpus indexing &amp; query volume</span>
              </div>

              {hasMultipleTiers && (
                <div>
                  <label htmlFor="emb-rate-tier" className="block text-xs font-semibold text-slate-700">
                    Input modality pricing tier
                  </label>
                  <select
                    id="emb-rate-tier"
                    value={m.selectedOptionId ?? ''}
                    onChange={(e) => setInputs((prev) => ({ ...prev, rateOptionId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {rateMeta.standardOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({formatMultimodalUsd(opt.rate.amountUsd)} / 1M tokens)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="emb-docs" className="block text-xs font-semibold text-slate-700">
                    Number of documents
                  </label>
                  <input
                    id="emb-docs"
                    type="number"
                    min={0}
                    max={MAX_EMBEDDING_DOCUMENTS}
                    step={1000}
                    value={inputs.documentCount}
                    onChange={(e) => updateNum('documentCount', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="emb-tdoc" className="block text-xs font-semibold text-slate-700">
                    Input tokens / document
                  </label>
                  <input
                    id="emb-tdoc"
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_DOCUMENT}
                    step={50}
                    value={inputs.tokensPerDocument}
                    onChange={(e) => updateNum('tokensPerDocument', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div>
                  <label htmlFor="emb-reidx" className="block text-xs font-semibold text-slate-700">
                    Re-indexes / month
                  </label>
                  <input
                    id="emb-reidx"
                    type="number"
                    min={0}
                    max={MAX_REINDEXES_PER_MONTH}
                    step={0.25}
                    value={inputs.reindexesPerMonth}
                    onChange={(e) => updateNum('reindexesPerMonth', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    0 = one-time · 0.25 = quarterly · 1 = monthly · 4 = weekly
                  </p>
                </div>

                <div>
                  <label htmlFor="emb-qpd" className="block text-xs font-semibold text-slate-700">
                    Queries / day
                  </label>
                  <input
                    id="emb-qpd"
                    type="number"
                    min={0}
                    max={MAX_QUERIES_PER_DAY}
                    step={500}
                    value={inputs.queriesPerDay}
                    onChange={(e) => updateNum('queriesPerDay', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="emb-tq" className="block text-xs font-semibold text-slate-700">
                    Average tokens / search query
                  </label>
                  <input
                    id="emb-tq"
                    type="number"
                    min={0}
                    max={MAX_TOKENS_PER_QUERY}
                    step={8}
                    value={inputs.tokensPerQuery}
                    onChange={(e) => updateNum('tokensPerQuery', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              {(hasBatch || hasEuOption) && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {hasBatch && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inputs.useBatchForIndexing}
                        onChange={(e) =>
                          setInputs((prev) => ({ ...prev, useBatchForIndexing: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                      />
                      <span>
                        <span className="font-semibold">Use verified Batch API for indexing &amp; re-indexing</span>
                        <span className="block text-[11px] text-slate-500">
                          Applies verified async Batch rate to bulk document indexing while keeping real-time queries on standard pricing.
                        </span>
                      </span>
                    </label>
                  )}

                  {hasEuOption && (
                    <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inputs.applyRegionalEuSurcharge}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            applyRegionalEuSurcharge: e.target.checked,
                          }))
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700"
                      />
                      <span>
                        <span className="font-semibold">
                          Regional EU endpoint (+{Math.round((m.regionalEuSurchargeRate ?? 0) * 100)}% documented surcharge)
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-5 lg:col-span-7">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Initial indexing
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.initialIndexingCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {formatCompactCount(m.initialIndexingTokens)} tokens (one-time)
                </div>
              </div>

              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                  Monthly recurring
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-teal-950">
                  {formatMultimodalUsd(m.monthlyRecurringCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-teal-800/80">
                  {formatCompactCount(m.totalMonthlyRecurringTokens)} tokens / 30d
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily recurring
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.dailyRecurringCostUsd)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Queries: {formatMultimodalUsd(m.dailyQueryCostUsd)} / day
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  First-month total
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
                  {formatMultimodalUsd(m.firstMonthTotalCostUsd, { compact: true })}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {formatCompactCount(m.firstMonthTotalTokens)} total tokens
                </div>
              </div>
            </div>

            {m.batchApplied && m.batchSavingsOnInitialUsd !== null && m.batchSavingsOnInitialUsd > 0 && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                <span className="font-bold">Verified Batch savings:</span> Save{' '}
                <span className="font-mono font-bold">
                  {formatMultimodalUsd(m.batchSavingsOnInitialUsd)}
                </span>{' '}
                on initial corpus indexing compared to standard real-time pricing.
              </div>
            )}

            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-xs text-sky-950 flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <div>
                <span className="font-bold">API token spend vs. vector database costs:</span> This
                estimate covers embedding API token fees only. Vector database hosting (Pinecone,
                Qdrant, pgvector, Weaviate), index RAM/SSD storage, and retrieval compute are billed
                separately. Output dimensions affect vector DB memory rather than API token billing
                unless explicitly documented.
              </div>
            </div>

            <MultimodalEvidencePanel
              model={selectedModel}
              lineItems={result.lineItems}
              evidence={result.evidence}
              warnings={result.warnings}
              disclosures={result.disclosures}
              errors={result.errors}
            />
          </div>
        </div>

        {/* Cross-model & provider comparison */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                Compare verified embedding models &amp; providers
              </h2>
              <p className="text-xs text-slate-600">
                All {comparisonRows.length} catalog-ready embedding models evaluated with your exact
                corpus, re-index cadence, and daily query volume (sorted by first-month total).
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 px-3">Provider</th>
                  <th className="py-2 px-3">Standard Rate</th>
                  <th className="py-2 px-3">Batch</th>
                  <th className="py-2 px-3">Context Limit</th>
                  <th className="py-2 px-3 text-right">Initial Index</th>
                  <th className="py-2 px-3 text-right">Monthly Recurring</th>
                  <th className="py-2 pl-3 text-right">Month 1 Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisonRows.map((row) => {
                  const isSelected = row.slug === selectedModel.slug;
                  return (
                    <tr
                      key={row.slug}
                      className={isSelected ? 'bg-teal-50/60 font-semibold' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => handleModelChange(row.slug)}
                          className="text-left font-semibold text-teal-900 hover:underline"
                        >
                          {row.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.provider}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-800">
                        {formatMultimodalUsd(row.standardRatePer1M)} / 1M
                      </td>
                      <td className="py-2.5 px-3">
                        {row.batchSupported ? (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Verified
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {row.maxContextTokens !== null ? (
                          <span
                            className={
                              row.documentExceedsContext ? 'font-bold text-amber-800' : 'text-slate-700'
                            }
                          >
                            {row.maxContextTokens.toLocaleString('en-US')}
                            {row.documentExceedsContext ? ' (chunk!)' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-400">Unknown</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.initialIndexingCostUsd, { compact: true })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-900">
                        {formatMultimodalUsd(row.monthlyRecurringCostUsd, { compact: true })}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-slate-950">
                        {formatMultimodalUsd(row.firstMonthTotalCostUsd, { compact: true })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
