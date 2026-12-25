'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  HelpCircle,
  Layers,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import CalculatorActionBar from '@/components/CalculatorActionBar';
import type { ToolModelData } from '@/lib/toolModelData';
import {
  AGENT_RAG_PRESETS,
  MAX_EMBEDDING_RATE_PER_1M,
  MAX_RAG_CHUNKS,
  MAX_SESSIONS_PER_DAY,
  MAX_TOKENS_PER_FIELD,
  MAX_TURNS_PER_SESSION,
  rankAgentRagModels,
  type AgentRagInputs,
  type HistoryRetentionMode,
  type RagInjectionMode,
} from '@/lib/agentRagCalculator';
import {
  AGENT_RAG_PARAM_SCHEMA,
  buildCalculatorShareUrl,
  parseCalculatorParams,
  type CalculatorExportPayload,
} from '@/lib/calculatorShare';

interface Props {
  models: ToolModelData[];
  guideSlot?: React.ReactNode;
}

function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value === 0) return '$0.00';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs < 0.0001) return `${sign}<$0.0001`;
  if (abs < 0.01) return `${sign}$${abs.toFixed(4)}`;
  if (abs < 100) return `${sign}$${abs.toFixed(2)}`;
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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

const FIELD_BOUNDS: Partial<Record<keyof AgentRagInputs, { min: number; max: number }>> = {
  sessionsPerDay: { min: 0, max: MAX_SESSIONS_PER_DAY },
  turnsPerSession: { min: 1, max: MAX_TURNS_PER_SESSION },
  systemPromptTokens: { min: 0, max: MAX_TOKENS_PER_FIELD },
  ragChunksPerTurn: { min: 0, max: MAX_RAG_CHUNKS },
  tokensPerChunk: { min: 0, max: MAX_TOKENS_PER_FIELD },
  userPromptTokensPerTurn: { min: 0, max: MAX_TOKENS_PER_FIELD },
  toolObservationTokensPerTurn: { min: 0, max: MAX_TOKENS_PER_FIELD },
  outputTokensPerTurn: { min: 0, max: MAX_TOKENS_PER_FIELD },
  reasoningTokensPerTurn: { min: 0, max: MAX_TOKENS_PER_FIELD },
  historyWindowTurns: { min: 0, max: MAX_TURNS_PER_SESSION },
  prefixCacheHitPercent: { min: 0, max: 100 },
  cacheWriteSharePercent: { min: 0, max: 100 },
  retriesPercent: { min: 0, max: 100 },
  embeddingTokensPerSession: { min: 0, max: MAX_TOKENS_PER_FIELD },
  embeddingCostPer1MTokens: { min: 0, max: MAX_EMBEDDING_RATE_PER_1M },
};

export default function AgentRagCalculatorClient({ models, guideSlot }: Props) {
  const [activePresetId, setActivePresetId] = useState<string>(AGENT_RAG_PRESETS[0].id);
  const [inputs, setInputs] = useState<AgentRagInputs>(AGENT_RAG_PRESETS[0].inputs);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [onlyFitting, setOnlyFitting] = useState(false);

  const rankedEvaluations = useMemo(() => rankAgentRagModels(models, inputs), [models, inputs]);
  const excludedUnpricedCount = Math.max(0, models.length - rankedEvaluations.length);

  const providers = useMemo(() => {
    const set = new Set<string>();
    for (const row of rankedEvaluations) {
      if (row.model.provider) set.add(row.model.provider);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rankedEvaluations]);

  const selectedEval = useMemo(() => {
    if (rankedEvaluations.length === 0) return null;
    if (selectedModelId) {
      const match = rankedEvaluations.find((row) => row.model.id === selectedModelId);
      if (match) return match;
    }
    const evalById = new Map(rankedEvaluations.map((row) => [row.model.id, row]));
    for (const model of models) {
      const candidate = evalById.get(model.id);
      if (
        candidate &&
        typeof model.inputPer1M === 'number' &&
        model.inputPer1M > 0 &&
        typeof model.outputPer1M === 'number' &&
        model.outputPer1M > 0
      ) {
        return candidate;
      }
    }
    return rankedEvaluations[0];
  }, [models, rankedEvaluations, selectedModelId]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedEvaluations.filter((row) => {
      if (providerFilter !== 'all' && row.model.provider !== providerFilter) return false;
      // Only include verified-fitting models when "Fits context only" is enabled
      if (onlyFitting && row.exceedsContextWindow !== false) return false;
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
    const bounds = FIELD_BOUNDS[field];
    const parsed = raw === '' ? (bounds?.min ?? 0) : Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = bounds ? Math.min(bounds.max, Math.max(bounds.min, parsed)) : Math.max(0, parsed);
    setActivePresetId('custom');
    setInputs((prev) => ({ ...prev, [field]: clamped }));
  };

  const [urlNotice, setUrlNotice] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (hydratedRef.current || typeof window === 'undefined' || !window.location.search) return;
    hydratedRef.current = true;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const parsed = parseCalculatorParams(
        window.location.search,
        AGENT_RAG_PARAM_SCHEMA,
        AGENT_RAG_PRESETS[0].inputs
      );
      const notices: string[] = [];
      if (parsed.queryTooLong) {
        notices.push('Shared URL parameters exceeded the maximum length and were ignored.');
      } else {
        if (parsed.modelParamPresent) {
          if (parsed.modelParamInvalid || !parsed.modelSlug) {
            notices.push('The model parameter in the URL was invalid and was ignored.');
          } else {
            const match = models.find(
              (m) => m.slug === parsed.modelSlug && m.inputPer1M != null && m.outputPer1M != null
            );
            if (match) {
              setSelectedModelId(match.id);
            } else {
              notices.push(
                `Requested model "${parsed.modelSlug}" is unavailable, unpriced, or deprecated in the active catalog. Showing the default model instead.`
              );
            }
          }
        }
        if (parsed.hasInputParams) {
          setActivePresetId('custom');
          setInputs(parsed.inputs);
        }
        const nonModelInvalid = parsed.ignoredInvalidParams.filter((p) => p !== 'model');
        if (nonModelInvalid.length > 0) {
          notices.push('Some malformed or duplicate URL parameters were ignored.');
        }
      }
      if (notices.length > 0) {
        setUrlNotice(notices.join(' '));
      }
    });
    return () => {
      active = false;
    };
  }, [models]);

  const getShareUrl = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://promptbill.online';
    return buildCalculatorShareUrl(
      origin,
      '/tools/agent-rag-calculator',
      selectedEval?.model.slug ?? null,
      inputs,
      AGENT_RAG_PARAM_SCHEMA
    );
  };

  const getExportPayload = (): CalculatorExportPayload => ({
    toolId: 'agent-rag',
    toolTitle: 'Agent, Chatbot & RAG Workflow Cost Calculator',
    exportedAt: new Date().toISOString(),
    shareUrl: getShareUrl(),
    sourceNote:
      'Uses PromptBill shared 30-day pricing engine with multi-turn history growth, RAG chunk injection, tool observations, and prefix caching. Positive cache delta = savings; negative = net surcharge.',
    model: selectedEval
      ? {
          name: selectedEval.model.name,
          slug: selectedEval.model.slug,
          provider: selectedEval.model.provider,
          inputPer1M: selectedEval.model.inputPer1M,
          outputPer1M: selectedEval.model.outputPer1M,
          cachedInputPer1M: selectedEval.model.cachedInputPer1M,
          cacheWritePer1M: selectedEval.model.cacheWritePer1M,
          contextWindow: selectedEval.model.contextWindow,
        }
      : null,
    assumptions: [
      { label: 'Workflow mode', value: inputs.workflowMode, unit: '' },
      { label: 'Sessions / day', value: inputs.sessionsPerDay, unit: 'sessions/day' },
      { label: 'Turns / session', value: inputs.turnsPerSession, unit: 'turns' },
      { label: 'System prompt tokens', value: inputs.systemPromptTokens, unit: 'tokens' },
      { label: 'User message tokens / turn', value: inputs.userPromptTokensPerTurn, unit: 'tokens' },
      { label: 'Assistant output tokens / turn', value: inputs.outputTokensPerTurn, unit: 'tokens' },
      { label: 'Reasoning tokens / turn', value: inputs.reasoningTokensPerTurn, unit: 'tokens' },
      { label: 'Tool observation tokens / turn', value: inputs.toolObservationTokensPerTurn, unit: 'tokens' },
      { label: 'RAG chunks / turn', value: inputs.ragChunksPerTurn, unit: 'chunks' },
      { label: 'Tokens / RAG chunk', value: inputs.tokensPerChunk, unit: 'tokens' },
      { label: 'RAG injection mode', value: inputs.ragInjectionMode, unit: '' },
      { label: 'History retention mode', value: inputs.historyRetentionMode, unit: '' },
      { label: 'History window turns', value: inputs.historyWindowTurns, unit: 'turns' },
      { label: 'Prefix cache hit rate', value: inputs.prefixCacheHitPercent, unit: '%' },
      { label: 'Cache write share', value: inputs.cacheWriteSharePercent ?? 0, unit: '%' },
      { label: 'Retries overhead', value: inputs.retriesPercent, unit: '%' },
      { label: 'Embedding tokens / session', value: inputs.embeddingTokensPerSession, unit: 'tokens' },
      { label: 'Embedding rate', value: inputs.embeddingCostPer1MTokens, unit: 'USD / 1M tokens' },
    ],
    results: selectedEval
      ? [
          { label: 'Total 30-day workflow cost', value: selectedEval.monthlyTotalCost, unit: 'USD / 30 days' },
          { label: 'LLM 30-day cost', value: selectedEval.monthlyLlmCost, unit: 'USD / 30 days' },
          { label: 'LLM 30-day cost (no cache)', value: selectedEval.monthlyLlmCostNoCache, unit: 'USD / 30 days' },
          {
            label: '30-day cache delta',
            value: selectedEval.monthlyCacheSavings,
            unit: 'USD / 30 days',
            note: selectedEval.hasCacheReadRate
              ? 'Positive = savings vs uncached; negative = net surcharge'
              : 'No documented cache read rate',
          },
          { label: '30-day retry overhead cost', value: selectedEval.monthlyRetryOverheadCost, unit: 'USD / 30 days' },
          { label: 'Embedding 30-day cost', value: selectedEval.monthlyEmbeddingCost, unit: 'USD / 30 days' },
          { label: 'Peak turn input tokens', value: selectedEval.peakTurnInputTokens, unit: 'tokens' },
          { label: 'Peak turn total tokens', value: selectedEval.peakTurnTotalTokens, unit: 'tokens' },
          { label: 'Peak context utilization', value: selectedEval.peakContextUtilizationPercent, unit: '%' },
          {
            label: 'Fits context window',
            value: selectedEval.exceedsContextWindow === null ? null : !selectedEval.exceedsContextWindow,
            unit: '',
            note: selectedEval.contextWindowTokens === null ? 'Context window unknown' : '',
          },
          { label: 'Cache read rate documented', value: selectedEval.hasCacheReadRate, unit: '' },
          { label: 'Cache write rate documented', value: selectedEval.hasCacheWriteRate, unit: '' },
          { label: 'Triggers long-context pricing', value: selectedEval.triggersLongContext, unit: '' },
        ]
      : [],
  });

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
            prefix cache hits &amp; writes, and peak context-window fit across verified API rates.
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

        <CalculatorActionBar
          currentToolId="agent-rag"
          modelSlug={selectedEval?.model.slug ?? null}
          getShareUrl={getShareUrl}
          getExportPayload={getExportPayload}
          urlNotice={urlNotice}
        />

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
                  max={MAX_SESSIONS_PER_DAY}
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
                  max={MAX_TOKENS_PER_FIELD}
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
                  max={MAX_TOKENS_PER_FIELD}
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
                  max={MAX_RAG_CHUNKS}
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
                  max={MAX_TOKENS_PER_FIELD}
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
                  <option value="every_turn">Fresh retrieval every turn (ephemeral)</option>
                  <option value="first_turn_only">Turn 1 only (retained in history)</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="font-medium text-slate-800">
                  Tool observation per prior step (tokens)
                </span>
                <input
                  type="number"
                  min={0}
                  max={MAX_TOKENS_PER_FIELD}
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
                  max={MAX_TOKENS_PER_FIELD}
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
                  max={MAX_TOKENS_PER_FIELD}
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
                <span className="font-medium text-slate-800">
                  Cache write share (% of uncached input)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={inputs.cacheWriteSharePercent ?? 0}
                  onChange={(e) => updateNum('cacheWriteSharePercent', e.target.value)}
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
                    max={MAX_TOKENS_PER_FIELD}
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
                    max={MAX_EMBEDDING_RATE_PER_1M}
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
                  value={selectedEval?.model.id ?? ''}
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
                      {formatInt(selectedEval.effectiveMonthlyLlmCalls)} billed calls / mo
                      {inputs.retriesPercent > 0
                        ? ` (incl. ${inputs.retriesPercent}% retries)`
                        : ''}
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
                    <p className="text-xs font-medium text-slate-600">
                      {selectedEval.monthlyCacheSavings !== null &&
                      selectedEval.monthlyCacheSavings < 0
                        ? 'Net cache overhead'
                        : 'Prefix cache savings'}
                    </p>
                    <p
                      className={`mt-1 text-lg font-bold ${
                        selectedEval.monthlyCacheSavings !== null &&
                        selectedEval.monthlyCacheSavings < 0
                          ? 'text-rose-700'
                          : 'text-teal-800'
                      }`}
                    >
                      {!selectedEval.hasCacheReadRate && !selectedEval.hasCacheWriteRate
                        ? '—'
                        : selectedEval.monthlyCacheSavings !== null &&
                            selectedEval.monthlyCacheSavings < 0
                          ? `+${formatUsd(Math.abs(selectedEval.monthlyCacheSavings))}`
                          : formatUsd(selectedEval.monthlyCacheSavings)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {!selectedEval.hasCacheReadRate && !selectedEval.hasCacheWriteRate
                        ? 'No verified cache rate'
                        : `vs ${formatUsd(selectedEval.monthlyLlmCostNoCache)} uncached`}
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
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                      <HelpCircle className="size-3.5" aria-hidden="true" />
                      Context window unknown
                    </span>
                  )}

                  {selectedEval.triggersLongContext && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      Long-context tier ({selectedEval.longContextTurnsCount}/
                      {selectedEval.turnsPerSession} turns)
                    </span>
                  )}
                </div>

                {/* Session token & overhead totals */}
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
                  {selectedEval.monthlyRetryOverheadCost !== null &&
                    selectedEval.monthlyRetryOverheadCost > 0 && (
                      <div className="flex justify-between">
                        <span>Monthly retry overhead ({inputs.retriesPercent}%)</span>
                        <span className="font-semibold text-slate-950">
                          {formatUsd(selectedEval.monthlyRetryOverheadCost)}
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
                  {!selectedEval.hasCacheReadRate && (
                    <p className="mt-2 text-xs text-amber-800">
                      This model has no verified prompt cache read rate in the catalog, so effective
                      cache discount is 0.0% on every turn.
                    </p>
                  )}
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
                            <td className="py-1">
                              {selectedEval.hasCacheReadRate
                                ? `${tp.effectiveCacheHitPercent.toFixed(1)}%`
                                : '0.0% (n/a)'}
                            </td>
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
                {filteredRankings.length > 40
                  ? `Showing top 40 of ${filteredRankings.length} models. `
                  : ''}
                Verified-fitting models rank first by 30-day total cost, followed by unknown-context
                models and overflowing models.
                {excludedUnpricedCount > 0
                  ? ` (${excludedUnpricedCount} catalog models without verified token rates excluded.)`
                  : ''}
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
                Verified fits only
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
                  <th className="py-2.5 pr-3">Cache Delta</th>
                  <th className="py-2.5 pr-3">Peak Context</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRankings.slice(0, 40).map((row) => {
                  const isSelected = row.model.id === selectedEval?.model.id;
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
                      <td
                        className={`py-2.5 pr-3 ${
                          !row.hasCacheReadRate && !row.hasCacheWriteRate
                            ? 'text-slate-500'
                            : row.monthlyCacheSavings !== null && row.monthlyCacheSavings < 0
                              ? 'text-rose-700'
                              : row.monthlyCacheSavings !== null && row.monthlyCacheSavings > 0
                                ? 'text-teal-800'
                                : 'text-slate-600'
                        }`}
                      >
                        {!row.hasCacheReadRate && !row.hasCacheWriteRate
                          ? '—'
                          : row.monthlyCacheSavings !== null && row.monthlyCacheSavings > 0
                            ? `-${formatUsd(row.monthlyCacheSavings)}`
                            : row.monthlyCacheSavings !== null && row.monthlyCacheSavings < 0
                              ? `+${formatUsd(Math.abs(row.monthlyCacheSavings))}`
                              : '$0.00'}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {row.peakContextUtilizationPercent !== null
                          ? `${row.peakContextUtilizationPercent}%`
                          : '—'}
                        <span className="ml-1 text-xs text-slate-500">
                          ({row.model.contextWindow ?? 'unknown'})
                        </span>
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {row.exceedsContextWindow === true ? (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
                              Overflow
                            </span>
                          ) : row.exceedsContextWindow === null ? (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              Unknown ctx
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                              Fits
                            </span>
                          )}
                          {row.triggersLongContext && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                              Long-ctx ({row.longContextTurnsCount}/{row.turnsPerSession})
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredRankings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-sm text-slate-500">
                      No models match the active search or context-fit filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Methodology & Disclosures */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-700 space-y-2">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Layers className="size-4 text-teal-800" aria-hidden="true" />
            <span>Formula transparency &amp; provider vs. estimation disclosures</span>
          </div>
          <p>
            <strong>Per-turn pricing &amp; long-context thresholds:</strong> Turns are evaluated
            through PromptBill&apos;s shared <code>pricingEngine</code> using official USD per 1M
            token rates. Long-context tier multipliers apply only to individual turns whose input
            tokens strictly exceed a model&apos;s verified <code>longContextThresholdTokens</code>.
            Reasoning tokens are billed at output rates and counted alongside input and output
            tokens in peak context-window fit checks.
          </p>
          <p>
            <strong>History, RAG &amp; tool-observation assumptions:</strong> Prior turns accumulate
            user + assistant output + tool observation tokens; tool observations generated in step{' '}
            <code>t-1</code> enter input context on step <code>t</code> (a 1-turn session includes 0
            prior observations). &ldquo;Fresh retrieval every turn&rdquo; models ephemeral chunks
            appended at the end of each turn (not accumulated into history), whereas &ldquo;Turn 1
            only&rdquo; retains initial chunks until evicted by a sliding window.
          </p>
          <p>
            <strong>Prefix cache eligibility vs. provider behavior:</strong> On Turn 1 (or any turn
            where a sliding window evicts earlier history), only the static system prompt is
            eligible for prefix caching. On Turns 2..N without eviction, only the stable prefix
            already sent on Turn <code>t-1</code> is eligible—brand-new assistant outputs, tool
            observations, user messages, and fresh RAG chunks are never credited as cache hits on
            their first turn. Optional cache-write surcharges apply only when a model has a verified{' '}
            <code>cacheWritePer1M</code> rate and you enter a non-zero Cache Write Share. Provider
            minimum cacheable prefix thresholds (e.g., 1K–4K tokens) and cache TTL expirations are
            not automatically enforced.
          </p>
          <p>
            <strong>Retries, excluded factors &amp; privacy:</strong> Retry overhead scales LLM API
            calls per <code>pricingEngine</code> and does not scale optional embedding pass-through
            costs. Vector database hosting, reranker APIs, tool execution compute, per-message
            framing tokens, max-output-token caps, and provider-specific tokenizer differences are
            excluded. All calculator inputs stay local in your browser.
          </p>
        </section>
      </div>
      {guideSlot}
    </SiteShell>
  );
}
