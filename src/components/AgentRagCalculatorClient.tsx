'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  Layers,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import type { ToolModelData } from '@/lib/toolModelData';
import {
  AGENT_RAG_PRESETS,
  MAX_TURNS_PER_SESSION,
  evaluateAgentRagModel,
  rankAgentRagModels,
  type AgentRagInputs,
  type HistoryRetentionMode,
  type RagInjectionMode,
} from '@/lib/agentRagCalculator';

interface Props {
  models: ToolModelData[];
}

function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value === 0) return '$0.00';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 100) return `$${value.toFixed(2)}`;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatInt(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('en-US');
}

function formatCompactTokens(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export default function AgentRagCalculatorClient({ models }: Props) {
  const [activePresetId, setActivePresetId] = useState<string>(AGENT_RAG_PRESETS[0].id);
  const [inputs, setInputs] = useState<AgentRagInputs>(AGENT_RAG_PRESETS[0].inputs);
  const [selectedModelId, setSelectedModelId] = useState<string>(() => models[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [onlyFitting, setOnlyFitting] = useState(false);

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m.provider) set.add(m.provider);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models]);

  const rankedEvaluations = useMemo(() => rankAgentRagModels(models, inputs), [models, inputs]);

  const selectedModel = useMemo(() => {
    return (
      models.find((m) => m.id === selectedModelId) ??
      rankedEvaluations[0]?.model ??
      models[0] ??
      null
    );
  }, [models, selectedModelId, rankedEvaluations]);

  const selectedEval = useMemo(() => {
    if (!selectedModel) return null;
    return evaluateAgentRagModel(selectedModel, inputs);
  }, [selectedModel, inputs]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedEvaluations.filter((row) => {
      if (providerFilter !== 'all' && row.model.provider !== providerFilter) return false;
      if (onlyFitting && row.exceedsContextWindow === true) return false;
      if (q) {
        const hay = `${row.model.name} ${row.model.provider}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rankedEvaluations, providerFilter, onlyFitting, searchQuery]);

  const applyPreset = (presetId: string) => {
    const preset = AGENT_RAG_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setInputs(preset.inputs);
  };

  const updateNum = (field: keyof AgentRagInputs, raw: string) => {
    const parsed = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(parsed)) return;
    setActivePresetId('custom');
    setInputs((prev) => ({ ...prev, [field]: Math.max(0, parsed) }));
  };

  const presetIcons: Record<string, React.ReactNode> = {
    'rag-qa': <Database className="size-4 shrink-0" aria-hidden="true" />,
    'support-chatbot': <MessageSquare className="size-4 shrink-0" aria-hidden="true" />,
    'coding-agent': <Bot className="size-4 shrink-0" aria-hidden="true" />,
  };

  return (
    <SiteShell currentPath="/tools/agent-rag-calculator" hidePageHeader>
      <div className="mx-auto max-w-6xl space-y-8 py-4">
        {/* Hero */}
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">
            PromptBill · Workflow Calculator
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Agent, Chatbot &amp; RAG Cost Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">
            Model multi-turn conversation growth, retrieved RAG chunks, tool-call observations,
            prefix cache hits, and peak context-window fit across verified API rates.
          </p>

          {/* Preset pills */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {AGENT_RAG_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-900 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-teal-500'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold">
                    {presetIcons[preset.id]}
                    <span>{preset.label}</span>
                  </div>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      active ? 'text-teal-100' : 'text-slate-600'
                    }`}
                  >
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </header>

        {/* Controls + Selected Model Summary */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Inputs Panel */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-950">Workflow assumptions</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                30-day billing window
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-slate-800">Sessions / tasks per day</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={inputs.sessionsPerDay}
                  onChange={(e) => updateNum('sessionsPerDay', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">
                  Turns / agent steps per session (1–{MAX_TURNS_PER_SESSION})
                </span>
                <input
                  type="number"
                  min={1}
                  max={MAX_TURNS_PER_SESSION}
                  step={1}
                  value={inputs.turnsPerSession}
                  onChange={(e) => updateNum('turnsPerSession', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">System prompt &amp; tool schemas (tokens)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={inputs.systemPromptTokens}
                  onChange={(e) => updateNum('systemPromptTokens', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">User message per turn (tokens)</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={inputs.userPromptTokensPerTurn}
                  onChange={(e) => updateNum('userPromptTokensPerTurn', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">RAG chunks retrieved (top-k)</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={inputs.ragChunksPerTurn}
                  onChange={(e) => updateNum('ragChunksPerTurn', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">Tokens per retrieved chunk</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={inputs.tokensPerChunk}
                  onChange={(e) => updateNum('tokensPerChunk', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">RAG injection schedule</span>
                <select
                  value={inputs.ragInjectionMode}
                  onChange={(e) => {
                    setActivePresetId('custom');
                    setInputs((prev) => ({
                      ...prev,
                      ragInjectionMode: e.target.value as RagInjectionMode,
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                >
                  <option value="every_turn">Fresh retrieval every turn</option>
                  <option value="first_turn_only">Turn 1 only (kept in history)</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">Tool observation per step (tokens)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={inputs.toolObservationTokensPerTurn}
                  onChange={(e) => updateNum('toolObservationTokensPerTurn', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">Assistant output per turn (tokens)</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={inputs.outputTokensPerTurn}
                  onChange={(e) => updateNum('outputTokensPerTurn', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">Reasoning tokens per turn</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={inputs.reasoningTokensPerTurn}
                  onChange={(e) => updateNum('reasoningTokensPerTurn', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">History retention</span>
                <select
                  value={inputs.historyRetentionMode}
                  onChange={(e) => {
                    setActivePresetId('custom');
                    setInputs((prev) => ({
                      ...prev,
                      historyRetentionMode: e.target.value as HistoryRetentionMode,
                    }));
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                >
                  <option value="full">Full conversation history</option>
                  <option value="sliding_window">Sliding window (last K turns)</option>
                </select>
              </label>

              {inputs.historyRetentionMode === 'sliding_window' && (
                <label className="block text-sm">
                  <span className="font-medium text-slate-800">Sliding window size (prior turns)</span>
                  <input
                    type="number"
                    min={0}
                    max={MAX_TURNS_PER_SESSION}
                    step={1}
                    value={inputs.historyWindowTurns}
                    onChange={(e) => updateNum('historyWindowTurns', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                  />
                </label>
              )}

              <label className="block text-sm">
                <span className="font-medium text-slate-800">Prefix cache hit rate (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={inputs.prefixCacheHitPercent}
                  onChange={(e) => updateNum('prefixCacheHitPercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">API / tool retry overhead (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={inputs.retriesPercent}
                  onChange={(e) => updateNum('retriesPercent', e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </label>
            </div>

            {/* Optional embedding pass-through */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Optional embedding pass-through (not auto-assumed)
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Embedding tokens per session</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={inputs.embeddingTokensPerSession}
                    onChange={(e) => updateNum('embeddingTokensPerSession', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Embedding rate ($ / 1M tokens)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={inputs.embeddingCostPer1MTokens}
                    onChange={(e) => updateNum('embeddingCostPer1MTokens', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Focused Model Summary */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Focused model
                <select
                  value={selectedModel?.id ?? ''}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950 focus:border-teal-600 focus:outline-none"
                >
                  {rankedEvaluations.map((row) => (
                    <option key={row.model.id} value={row.model.id}>
                      {row.model.name} ({row.model.provider}) — {formatUsd(row.monthlyTotalCost)}/mo
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {selectedEval && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                    <p className="text-xs font-medium text-teal-900">30-day total cost</p>
                    <p className="mt-1 text-2xl font-extrabold text-slate-950">
                      {formatUsd(selectedEval.monthlyTotalCost)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {formatInt(selectedEval.monthlyLlmCalls)} LLM calls / mo
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-medium text-slate-600">Cost per session</p>
                    <p className="mt-1 text-2xl font-extrabold text-slate-950">
                      {formatUsd(selectedEval.costPerSession)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {formatUsd(selectedEval.costPer1KSessions)} / 1K sessions
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-medium text-slate-600">Prefix cache savings</p>
                    <p className="mt-1 text-lg font-bold text-teal-800">
                      {formatUsd(selectedEval.monthlyCacheSavings)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      vs {formatUsd(selectedEval.monthlyLlmCostNoCache)} uncached
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-medium text-slate-600">Peak turn context</p>
                    <p className="mt-1 text-lg font-bold text-slate-950">
                      {formatCompactTokens(selectedEval.peakTurnTotalTokens)} tok
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {selectedEval.peakContextUtilizationPercent !== null
                        ? `${selectedEval.peakContextUtilizationPercent}% of ${selectedEval.model.contextWindow}`
                        : 'Context window unknown'}
                    </p>
                  </div>
                </div>

                {/* Fit & tier badges */}
                <div className="flex flex-wrap gap-2">
                  {selectedEval.exceedsContextWindow === true ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800">
                      <AlertTriangle className="size-3.5" aria-hidden="true" />
                      Peak turn exceeds context window
                    </span>
                  ) : selectedEval.exceedsContextWindow === false ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      Fits within context window
                    </span>
                  ) : null}

                  {selectedEval.triggersLongContext && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      Long-context tier triggered
                    </span>
                  )}
                </div>

                {/* Session token totals */}
                <div className="rounded-xl border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
                  <div className="flex justify-between">
                    <span>Total input tokens / session ({selectedEval.turnsPerSession} turns)</span>
                    <span className="font-semibold text-slate-950">
                      {formatInt(selectedEval.totalInputTokensPerSession)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total output tokens / session</span>
                    <span className="font-semibold text-slate-950">
                      {formatInt(selectedEval.totalOutputTokensPerSession)}
                    </span>
                  </div>
                  {selectedEval.totalReasoningTokensPerSession > 0 && (
                    <div className="flex justify-between">
                      <span>Total reasoning tokens / session</span>
                      <span className="font-semibold text-slate-950">
                        {formatInt(selectedEval.totalReasoningTokensPerSession)}
                      </span>
                    </div>
                  )}
                  {selectedEval.monthlyEmbeddingCost > 0 && (
                    <div className="flex justify-between">
                      <span>Monthly embedding pass-through</span>
                      <span className="font-semibold text-slate-950">
                        {formatUsd(selectedEval.monthlyEmbeddingCost)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Turn growth preview */}
                <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <summary className="cursor-pointer text-xs font-bold text-slate-800">
                    Inspect per-turn token growth ({selectedEval.turnProfiles.length} turns)
                  </summary>
                  <div className="mt-3 max-h-52 overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-1 pr-2">Turn</th>
                          <th className="py-1 pr-2">History</th>
                          <th className="py-1 pr-2">RAG</th>
                          <th className="py-1 pr-2">Total In</th>
                          <th className="py-1">Eff. Cache %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 text-slate-800">
                        {selectedEval.turnProfiles.map((tp) => (
                          <tr key={tp.turn}>
                            <td className="py-1 pr-2 font-medium">#{tp.turn}</td>
                            <td className="py-1 pr-2">{formatInt(tp.historyTokens)}</td>
                            <td className="py-1 pr-2">{formatInt(tp.ragTokens)}</td>
                            <td className="py-1 pr-2 font-semibold">{formatInt(tp.inputTokens)}</td>
                            <td className="py-1">{tp.effectiveCacheHitPercent.toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
          </section>
        </div>

        {/* Ranked Models Table */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                Ranked models for this workflow ({filteredRankings.length})
              </h2>
              <p className="text-xs text-slate-600">
                Models that fit the peak turn context window are ranked first by 30-day total cost.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter models..."
                  aria-label="Filter models"
                  className="w-44 rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                aria-label="Filter by provider"
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-950 focus:border-teal-600 focus:outline-none"
              >
                <option value="all">All providers</option>
                {providers.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyFitting}
                  onChange={(e) => setOnlyFitting(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Fits context only
              </label>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="py-2.5 pr-3">Model</th>
                  <th className="py-2.5 pr-3">30-Day Total</th>
                  <th className="py-2.5 pr-3">Per Session</th>
                  <th className="py-2.5 pr-3">Cache Savings</th>
                  <th className="py-2.5 pr-3">Peak Context</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRankings.slice(0, 40).map((row) => {
                  const isSelected = row.model.id === selectedModel?.id;
                  return (
                    <tr
                      key={row.model.id}
                      onClick={() => setSelectedModelId(row.model.id)}
                      className={`cursor-pointer transition-colors hover:bg-emerald-50/50 ${
                        isSelected ? 'bg-emerald-50/70' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-950">
                          {row.model.slug ? (
                            <Link
                              href={`/models/${row.model.slug}`}
                              prefetch={false}
                              onClick={(e) => e.stopPropagation()}
                              className="hover:text-teal-700 hover:underline"
                            >
                              {row.model.name}
                            </Link>
                          ) : (
                            row.model.name
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{row.model.provider}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-slate-950">
                        {formatUsd(row.monthlyTotalCost)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {formatUsd(row.costPerSession)}
                      </td>
                      <td className="py-2.5 pr-3 text-teal-800">
                        {formatUsd(row.monthlyCacheSavings)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {row.peakContextUtilizationPercent !== null
                          ? `${row.peakContextUtilizationPercent}%`
                          : '—'}
                        <span className="ml-1 text-xs text-slate-500">
                          ({row.model.contextWindow ?? 'n/a'})
                        </span>
                      </td>
                      <td className="py-2.5">
                        {row.exceedsContextWindow === true ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
                            Overflow
                          </span>
                        ) : row.triggersLongContext ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                            Long-ctx tier
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                            Fits
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Methodology & Disclosures */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-700 space-y-2">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Layers className="size-4 text-teal-800" aria-hidden="true" />
            <span>Formula transparency &amp; scope disclosures</span>
          </div>
          <p>
            <strong>Per-turn pricing:</strong> Each turn <code>t</code> (1..N) is evaluated through
            PromptBill&apos;s shared <code>pricingEngine</code> using official USD per 1M token
            rates, including prompt cache read rates, long-context tier multipliers, reasoning
            tokens (billed at output rates), and retry overhead.
          </p>
          <p>
            <strong>Prefix cache eligibility:</strong> On turn 1, only the static system prompt is
            eligible for prefix caching; on turns 2..N, the system prompt plus retained conversation
            history (and turn-1 RAG context when using &ldquo;Turn 1 only&rdquo;) are eligible.
            Actual cache hit rates depend on provider TTLs, minimum cacheable prefix thresholds, and
            prompt stability.
          </p>
          <p>
            <strong>Unsupported / excluded factors:</strong> Vector database hosting, reranker APIs,
            tool execution compute, message framing overhead, and provider-specific tokenizer
            differences are not auto-assumed. Embedding costs are included only when you explicitly
            enter an embedding token volume and rate.
          </p>
        </section>
      </div>
    </SiteShell>
  );
}
