'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowBigUp,
  ArrowUp,
  Check,
  Coins,
  Copy,
  Gauge,
  Hash,
  KeyRound,
  MessageSquareText,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CatalogIndexEntry } from '../lib/catalogClient';
import { loadCatalogIndex } from '../lib/catalogClient';
import {
  generatePlaygroundResponse,
  resolveQuickModels,
  SAMPLE_PROMPTS,
  toPlaygroundModel,
  type PlaygroundModelView,
  type PlaygroundResult,
  type PlaygroundTurn,
} from '../lib/playgroundEngine';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import { ModelVoteButton } from './ModelVoteButton';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800';
const MAX_MODELS = 4;
const DEFAULT_SYSTEM_PROMPT = 'You are a helpful assistant.';

interface ModelRunState {
  slug: string;
  status: 'idle' | 'streaming' | 'done' | 'error';
  result: PlaygroundResult | null;
  shownChars: number;
  error?: string;
}

interface LiveModelResult {
  slug: string;
  modelName: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  costUsd: number | null;
  providerNote: string | null;
  route: 'gemini' | 'openrouter-free' | 'openrouter-byok' | 'preview' | 'fallback';
  error?: string;
}

const BYOK_STORAGE_KEY = 'promptbill:openrouter-byok-key';

function readByokKey(): string {
  try {
    return window.sessionStorage.getItem(BYOK_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeByokKey(value: string) {
  try {
    if (value) window.sessionStorage.setItem(BYOK_STORAGE_KEY, value);
    else window.sessionStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

function revealResults(
  timers: React.MutableRefObject<number[]>,
  models: PlaygroundModelView[],
  results: Map<string, PlaygroundResult>,
  promptText: string,
  setRuns: React.Dispatch<React.SetStateAction<Record<string, ModelRunState>>>,
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>,
  setHistory: React.Dispatch<React.SetStateAction<PlaygroundTurn[]>>,
  setDraft: React.Dispatch<React.SetStateAction<string>>,
) {
  timers.current.forEach((t) => window.clearInterval(t));
  timers.current = [];
  let finished = 0;
  for (const model of models) {
    const result = results.get(model.slug);
    if (!result) continue;
    const total = result.text.length;
    const timer = window.setInterval(() => {
      setRuns((prev) => {
        const current = prev[model.slug];
        if (!current) return prev;
        const step = Math.max(6, Math.ceil(total / 46));
        const nextShown = Math.min(total, current.shownChars + step);
        const done = nextShown >= total;
        if (done) {
          finished += 1;
          window.clearInterval(timer);
          if (finished >= models.length) {
            setStreaming(false);
            setHistory((prevHistory) => [
              ...prevHistory,
              { role: 'user', text: promptText },
              ...models
                .map((m) => results.get(m.slug))
                .filter((r): r is PlaygroundResult => Boolean(r))
                .map((r) => ({ role: 'assistant' as const, text: r.text })),
            ]);
            setDraft('');
          }
        }
        return {
          ...prev,
          [model.slug]: {
            slug: model.slug,
            status: done ? 'done' : 'streaming',
            result: done ? result : current.result,
            shownChars: nextShown,
          },
        };
      });
    }, 24);
    timers.current.push(timer);
  }
}

function fmtCost(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  if (value === 0) return '$0.000000';
  return `$${value.toFixed(6)}`;
}

export function LLMPlayground({
  initialEntries,
  initialVotes = {},
  headingId = 'llm-playground-heading',
}: {
  initialEntries: CatalogIndexEntry[];
  initialVotes?: Record<string, number>;
  headingId?: string;
}) {
  const [entries, setEntries] = useState<CatalogIndexEntry[]>(initialEntries);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() => {
    const quick = resolveQuickModels(initialEntries);
    const picked = quick
      .map((q) => q.slug)
      .filter((s): s is string => Boolean(s))
      .slice(0, 2);
    if (picked.length >= 2) return picked;
    const byScore = [...initialEntries].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return [picked[0] ?? byScore[0]?.slug, picked[1] ?? byScore[1]?.slug].filter(
      (s): s is string => Boolean(s),
    );
  });
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [draft, setDraft] = useState(SAMPLE_PROMPTS[0].prompt);
  const [history, setHistory] = useState<PlaygroundTurn[]>([]);
  const [runs, setRuns] = useState<Record<string, ModelRunState>>({});
  const [streaming, setStreaming] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState('');
  const [rateNote, setRateNote] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setByokKey(readByokKey());
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadCatalogIndex()
      .then((fresh) => {
        if (!cancelled && Array.isArray(fresh) && fresh.length > 0) setEntries(fresh);
      })
      .catch(() => {
        /* keep server-provided entries */
      });
    return () => {
      cancelled = true;
      timersRef.current.forEach((t) => window.clearInterval(t));
      timersRef.current = [];
    };
  }, []);

  const modelsBySlug = useMemo(() => {
    const map = new Map<string, PlaygroundModelView>();
    for (const entry of entries) map.set(entry.slug, toPlaygroundModel(entry));
    return map;
  }, [entries]);

  const quickModels = useMemo(() => resolveQuickModels(entries), [entries]);
  const selectedModels = selectedSlugs
    .map((slug) => modelsBySlug.get(slug))
    .filter((m): m is PlaygroundModelView => Boolean(m));
  const isFollowUp = history.length > 0;
  const runLabel =
    selectedSlugs.length === 0
      ? 'Select a model'
      : isFollowUp
        ? `Send follow-up · ${selectedSlugs.length} model${selectedSlugs.length === 1 ? '' : 's'}`
        : `Run ${selectedSlugs.length} Model${selectedSlugs.length === 1 ? '' : 's'}`;

  const addCandidates = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    return entries
      .filter((e) => !selectedSlugs.includes(e.slug))
      .filter(
        (e) =>
          !q ||
          `${e.name ?? ''} ${e.provider ?? ''} ${e.slug}`.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [addQuery, entries, selectedSlugs]);

  const toggleModel = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= MAX_MODELS) return prev;
      return [...prev, slug];
    });
  };

  const copyResponse = async (slug: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSlug(slug);
      window.setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev));
      }, 1800);
    } catch {
      setCopiedSlug(null);
    }
  };

  const clearChat = () => {
    timersRef.current.forEach((t) => window.clearInterval(t));
    timersRef.current = [];
    setHistory([]);
    setRuns({});
    setStreaming(false);
    setDraft(SAMPLE_PROMPTS[0].prompt);
  };

  const runTurn = async () => {
    const promptText = draft.trim();
    if (!promptText || selectedSlugs.length === 0 || streaming) return;
    const models = selectedModels;
    if (models.length === 0) return;

    const messages: PlaygroundTurn[] = [...history, { role: 'user', text: promptText }];
    const pendingRuns: Record<string, ModelRunState> = {};
    for (const model of models) {
      pendingRuns[model.slug] = { slug: model.slug, status: 'streaming', result: null, shownChars: 0 };
    }
    setRuns(pendingRuns);
    setStreaming(true);
    setRateNote(null);

    const applyLocalFallback = () => {
      const results = new Map<string, PlaygroundResult>();
      for (const model of models) {
        results.set(
          model.slug,
          generatePlaygroundResponse({ model, systemPrompt, userPrompt: promptText, history }),
        );
      }
      const nextRuns: Record<string, ModelRunState> = {};
      for (const model of models) {
        nextRuns[model.slug] = {
          slug: model.slug,
          status: 'streaming',
          result: results.get(model.slug) ?? null,
          shownChars: 0,
        };
      }
      setRuns(nextRuns);
      revealResults(timersRef, models, results, promptText, setRuns, setStreaming, setHistory, setDraft);
    };

    try {
      const storedKey = readByokKey();
      const res = await fetch('/api/playground', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(storedKey ? { 'x-openrouter-key': storedKey } : {}),
        },
        body: JSON.stringify({ slugs: selectedSlugs, systemPrompt, messages }),
      });
      const payload = (await res.json().catch(() => null)) as {
        results?: Record<string, LiveModelResult>;
        rateLimit?: { remaining: number; limit: number };
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.results) {
        if (res.status === 429) {
          setRateNote(
            payload?.message ??
              'Free playground runs are limited to 15 per hour per IP. Add your own OpenRouter key below to keep running.',
          );
          setStreaming(false);
          setRuns({});
          return;
        }
        applyLocalFallback();
        return;
      }

      if (payload.rateLimit) {
        setRateNote(
          `${payload.rateLimit.remaining}/${payload.rateLimit.limit} free runs remaining this hour.`,
        );
      }

      const results = new Map<string, PlaygroundResult>();
      const errorRuns: Record<string, ModelRunState> = {};
      for (const model of models) {
        const live = payload.results[model.slug];
        if (live && live.text) {
          results.set(model.slug, {
            text: live.text,
            inputTokens: live.inputTokens,
            outputTokens: live.outputTokens,
            totalTokens: live.totalTokens,
            latencyMs: live.latencyMs,
            costUsd: live.costUsd,
            speedNote: live.providerNote ?? '',
          });
        } else {
          const local = generatePlaygroundResponse({
            model,
            systemPrompt,
            userPrompt: promptText,
            history,
          });
          results.set(model.slug, local);
          errorRuns[model.slug] = {
            slug: model.slug,
            status: 'error',
            result: local,
            shownChars: local.text.length,
            error: live?.error ?? 'Live inference unavailable — showing a local estimate.',
          };
        }
      }

      const nextRuns: Record<string, ModelRunState> = { ...errorRuns };
      for (const model of models) {
        if (!nextRuns[model.slug]) {
          nextRuns[model.slug] = {
            slug: model.slug,
            status: 'streaming',
            result: results.get(model.slug) ?? null,
            shownChars: 0,
          };
        }
      }
      setRuns(nextRuns);
      revealResults(timersRef, models, results, promptText, setRuns, setStreaming, setHistory, setDraft);
    } catch {
      applyLocalFallback();
    }
  };

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> LLM Playground
            </p>
            <h2 id={headingId} className="mt-1 text-lg font-extrabold text-slate-950">
              Test up to 4 models side by side — no API key
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-700 sm:text-sm">
              Send one prompt to several models at once and compare latency, tokens, and cost from
              real catalog rates. Live answers run on our inference keys — follow-ups continue the
              same thread with each model.
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-700/20">
            {selectedSlugs.length}/4 models selected
          </span>
        </div>
        <ModelPicker
          quickModels={quickModels}
          selectedSlugs={selectedSlugs}
          selectedModels={selectedModels}
          modelsBySlug={modelsBySlug}
          addOpen={addOpen}
          addQuery={addQuery}
          addCandidates={addCandidates}
          headingId={headingId}
          onToggle={toggleModel}
          onAddOpen={setAddOpen}
          onAddQuery={setAddQuery}
        />
        <PromptControls
          systemPrompt={systemPrompt}
          draft={draft}
          runLabel={runLabel}
          streaming={streaming}
          selectedCount={selectedSlugs.length}
          isFollowUp={isFollowUp}
          onSystemPrompt={setSystemPrompt}
          onDraft={setDraft}
          onRun={runTurn}
        />
        <ByokDrawer
          headingId={headingId}
          open={byokOpen}
          onOpenChange={setByokOpen}
          value={byokKey}
          onSave={(value) => {
            const trimmed = value.trim();
            setByokKey(trimmed);
            writeByokKey(trimmed);
          }}
        />
        {rateNote ? (
          <p className="mt-2 text-xs font-semibold text-slate-600" role="status">
            {rateNote}
          </p>
        ) : null}
      </div>
      <ConversationLog history={history} />
      <OutputCards
        selectedModels={selectedModels}
        runs={runs}
        initialVotes={initialVotes}
        copiedSlug={copiedSlug}
        onCopy={copyResponse}
        onClear={clearChat}
        hasHistory={history.length > 0}
      />
    </section>
  );
}

function finishTurn(
  timers: React.MutableRefObject<number[]>,
  models: PlaygroundModelView[],
  results: Map<string, PlaygroundResult>,
  promptText: string,
  setRuns: React.Dispatch<React.SetStateAction<Record<string, ModelRunState>>>,
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>,
  setHistory: React.Dispatch<React.SetStateAction<PlaygroundTurn[]>>,
  setDraft: React.Dispatch<React.SetStateAction<string>>,
) {
  let finished = 0;
  for (const model of models) {
    const result = results.get(model.slug);
    if (!result) continue;
    const total = result.text.length;
    const timer = window.setInterval(() => {
      setRuns((prev) => {
        const current = prev[model.slug];
        if (!current) return prev;
        const step = Math.max(6, Math.ceil(total / 46));
        const nextShown = Math.min(total, current.shownChars + step);
        const done = nextShown >= total;
        if (done) {
          finished += 1;
          window.clearInterval(timer);
          if (finished >= models.length) {
            setStreaming(false);
            setHistory((prevHistory) => [
              ...prevHistory,
              { role: 'user', text: promptText },
              ...models
                .map((m) => results.get(m.slug))
                .filter((r): r is PlaygroundResult => Boolean(r))
                .map((r) => ({ role: 'assistant' as const, text: r.text })),
            ]);
            setDraft('');
          }
        }
        return {
          ...prev,
          [model.slug]: {
            slug: model.slug,
            status: done ? 'done' : 'streaming',
            result: done ? result : current.result,
            shownChars: nextShown,
          },
        };
      });
    }, 24);
    timers.current.push(timer);
  }
}

function ModelPicker(props: {
  quickModels: Array<{ label: string; slug: string | null }>;
  selectedSlugs: string[];
  selectedModels: PlaygroundModelView[];
  modelsBySlug: Map<string, PlaygroundModelView>;
  addOpen: boolean;
  addQuery: string;
  addCandidates: CatalogIndexEntry[];
  headingId: string;
  onToggle: (slug: string) => void;
  onAddOpen: (open: boolean) => void;
  onAddQuery: (q: string) => void;
}) {
  const {
    quickModels, selectedSlugs, selectedModels, modelsBySlug, addOpen,
    addQuery, addCandidates, headingId, onToggle, onAddOpen, onAddQuery,
  } = props;
  return (
    <div className="mt-4">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
        Select Models (up to 4)
      </span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick model selection">
        {quickModels.map((q) => {
          const active = q.slug ? selectedSlugs.includes(q.slug) : false;
          const disabled = !q.slug || (!active && selectedSlugs.length >= MAX_MODELS);
          const meta = q.slug ? modelsBySlug.get(q.slug) : undefined;
          return (
            <button
              key={q.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => q.slug && onToggle(q.slug)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS} ${active ? 'bg-emerald-900 text-white' : 'border border-slate-300 bg-white text-slate-800 hover:border-emerald-800 hover:text-emerald-900'}`}
            >
              {meta ? <ProviderLogo provider={meta.provider} providerSlug={meta.providerSlug ?? undefined} modelId={meta.slug} modelName={meta.name} modelSlug={meta.slug} size="xs" /> : null}
              {q.label}
              {active ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            </button>
          );
        })}
        <div className="relative">
          <button type="button" aria-expanded={addOpen} onClick={() => onAddOpen(!addOpen)} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-dashed border-slate-400 px-3.5 text-xs font-bold text-slate-800 hover:border-emerald-800 hover:text-emerald-900 ${FOCUS}`}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Model
          </button>
          {addOpen ? (
            <div className="absolute left-0 z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
              <label htmlFor={`${headingId}-add-search`} className="sr-only">Search catalog models</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input id={`${headingId}-add-search`} type="search" value={addQuery} onChange={(e) => onAddQuery(e.target.value)} placeholder="Search all models…" className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-950 placeholder:text-slate-500 focus:border-emerald-800 focus:outline-none" />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">{selectedSlugs.length}/4 selected · {addCandidates.length} shown</p>
              <ul className="mt-1 max-h-56 space-y-1 overflow-y-auto">
                {addCandidates.map((entry) => (
                  <li key={entry.slug}>
                    <button type="button" disabled={selectedSlugs.length >= MAX_MODELS} onClick={() => { onToggle(entry.slug); onAddOpen(false); onAddQuery(''); }} className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-bold text-slate-900 hover:bg-emerald-50 disabled:opacity-45 ${FOCUS}`}>
                      <span className="min-w-0">
                        <span className="block truncate">{entry.name ?? entry.slug}</span>
                        <span className="block truncate font-medium text-slate-500">{entry.provider ?? 'N/A'}</span>
                      </span>
                      <Plus className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {addCandidates.length === 0 ? <li className="px-2.5 py-3 text-xs text-slate-600">No further models match.</li> : null}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
      {selectedSlugs.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Selected models">
          {selectedModels.map((model) => (
            <span key={model.slug} className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 py-1 pl-2 pr-1 text-[11px] font-bold text-white">
              <ProviderLogo provider={model.provider} providerSlug={model.providerSlug ?? undefined} modelId={model.slug} modelName={model.name} modelSlug={model.slug} size="xs" />
              {model.name}
              <button type="button" onClick={() => onToggle(model.slug)} aria-label={`Remove ${model.name}`} className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white ${FOCUS}`}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PromptControls(props: {
  systemPrompt: string;
  draft: string;
  runLabel: string;
  streaming: boolean;
  selectedCount: number;
  isFollowUp: boolean;
  onSystemPrompt: (v: string) => void;
  onDraft: (v: string) => void;
  onRun: () => void;
}) {
  const inputCls = `min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-950 ${FOCUS}`;
  return (
    <div className="mt-4 space-y-3">
      <div>
        <label htmlFor="playground-system-prompt" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">
          System Prompt
        </label>
        <input
          id="playground-system-prompt"
          type="text"
          value={props.systemPrompt}
          onChange={(e) => props.onSystemPrompt(e.target.value)}
          placeholder="You are a helpful assistant."
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="playground-user-prompt" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">
          {props.isFollowUp ? 'Follow-up message' : 'User Prompt'}
        </label>
        <textarea
          id="playground-user-prompt"
          value={props.draft}
          rows={4}
          onChange={(e) => props.onDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) props.onRun();
          }}
          placeholder={
            props.isFollowUp
              ? 'Reply in context — e.g. “Now optimize that for latency”, “Give me a shorter version”, “Compare cost at 1M requests”…'
              : 'Ask anything…'
          }
          className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-950 ${FOCUS}`}
        />
        <p className="mt-1 text-[11px] text-slate-500">
          {props.isFollowUp
            ? 'Each selected model replies in context of this thread. Ctrl/Cmd + Enter sends.'
            : 'Ctrl/Cmd + Enter runs the selected models.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample prompts">
        {SAMPLE_PROMPTS.map((sample) => (
          <button
            key={sample.label}
            type="button"
            onClick={() => props.onDraft(sample.prompt)}
            className={`inline-flex min-h-[36px] items-center rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:border-emerald-800 hover:text-emerald-900 ${FOCUS}`}
          >
            {sample.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={props.streaming || props.selectedCount === 0 || !props.draft.trim()}
          onClick={props.onRun}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full bg-emerald-900 px-5 text-sm font-bold text-white hover:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`}
        >
          {props.isFollowUp ? (
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
          {props.streaming ? 'Running…' : props.runLabel}
        </button>
        <span className="text-xs text-slate-600">
          {props.selectedCount}/4 models · no API key required
        </span>
      </div>
    </div>
  );
}

function ConversationLog({ history }: { history: PlaygroundTurn[] }) {
  if (history.length === 0) return null;
  const userTurns = history.filter((t) => t.role === 'user');
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5" aria-label="Conversation so far">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
        <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" /> Conversation
      </p>
      <ol className="mt-2 space-y-2">
        {userTurns.map((turn, i) => (
          <li key={i} className="rounded-xl bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 ring-1 ring-slate-200">
            <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-900">You</span>
            {turn.text}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[11px] text-slate-500">
        Follow-ups below continue this thread — each model sees the earlier exchange.
      </p>
    </div>
  );
}


function OutputCards(props: {
  selectedModels: PlaygroundModelView[];
  runs: Record<string, ModelRunState>;
  initialVotes: Record<string, number>;
  copiedSlug: string | null;
  onCopy: (slug: string, text: string) => void;
  onClear: () => void;
  hasHistory: boolean;
}) {
  const { selectedModels, runs, initialVotes, copiedSlug, onCopy, onClear, hasHistory } = props;
  const hasRuns = Object.keys(runs).length > 0;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-slate-950">Responses</h3>
        {hasHistory || hasRuns ? (
          <button type="button" onClick={onClear} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:border-slate-900 hover:text-slate-950 ${FOCUS}`}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Clear / New Chat
          </button>
        ) : null}
      </div>
      {selectedModels.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-700">
          Select at least one model above to run the playground.
        </p>
      ) : null}
      <div className={selectedModels.length > 1 ? 'grid gap-3 xl:grid-cols-2' : 'grid gap-3'}>
        {selectedModels.map((model) => {
          const run = runs[model.slug];
          const result = run?.result ?? null;
          const bodyText = result ? result.text.slice(0, Math.max(run?.shownChars ?? result.text.length, 0)) : '';
          return (
            <article key={model.slug} aria-label={`${model.name} response`} className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ProviderLogo provider={model.provider} providerSlug={model.providerSlug ?? undefined} modelId={model.slug} modelName={model.name} modelSlug={model.slug} size="sm" />
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-extrabold text-slate-950">
                      <Link href={`/models/${model.slug}`} className={`rounded hover:text-emerald-900 hover:underline ${FOCUS}`}>{model.name}</Link>
                    </h4>
                    <p className="truncate text-[11px] font-medium text-slate-600">
                      {model.provider}{model.contextWindow ? ` · ${model.contextWindow} context` : ''}{model.tokPerSec ? ` · ~${model.tokPerSec} tok/s` : ''}
                    </p>
                    {result?.speedNote ? (
                      <p>
                        <span className="inline-flex max-w-full items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900 ring-1 ring-emerald-700/20">
                          <span className="truncate">{result.speedNote}</span>
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <ModelVoteButton slug={model.slug} modelName={model.name} initialCount={initialVotes[model.slug] ?? 0} size="sm" />
                  <button type="button" disabled={!result} onClick={() => result && onCopy(model.slug, result.text)} aria-label={`Copy ${model.name} response`} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 hover:border-emerald-800 hover:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS}`}>
                    {copiedSlug === model.slug ? <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copiedSlug === model.slug ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <OutputMetrics run={run} result={result} />
              <div className="mt-3 border-t border-slate-200 pt-3">
                {run?.status === 'streaming' ? (
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900" aria-live="polite">
                    {bodyText || 'Waiting for live response…'}
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-emerald-800 align-middle" aria-hidden="true" />
                  </p>
                ) : run?.status === 'error' && run.error ? (
                  <>
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
                      {run.error}
                    </p>
                    {result ? (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">{result.text}</p>
                    ) : null}
                  </>
                ) : result ? (
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">{result.text}</p>
                ) : (
                  <p className="text-sm leading-relaxed text-slate-600">Ready when you are — press run and compare this model’s latency, tokens, and cost against the others.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!hasRuns ? (
        <p className="text-xs leading-relaxed text-slate-600">
          Live answers run server-side on PromptBill inference keys — no key needed from you.
          Latency is measured per request; cost uses each model’s catalog input/output rates per
          1M tokens.
        </p>
      ) : null}
    </div>
  );
}


function ByokDrawer(props: {
  headingId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onSave: (value: string) => void;
}) {
  const [draftKey, setDraftKey] = useState(props.value);
  useEffect(() => {
    setDraftKey(props.value);
  }, [props.value, props.open]);
  const inputId = `${props.headingId}-byok-input`;
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={props.open}
        aria-controls={`${props.headingId}-byok-panel`}
        onClick={() => props.onOpenChange(!props.open)}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:border-emerald-800 hover:text-emerald-900 ${FOCUS}`}
      >
        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
        Use My Key
        {props.value ? (
          <span className="rounded-full bg-emerald-900 px-2 py-0.5 text-[10px] font-bold text-white">
            Active
          </span>
        ) : null}
      </button>
      {props.open ? (
        <div
          id={`${props.headingId}-byok-panel`}
          className="mt-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
        >
          <label htmlFor={inputId} className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-700">
            Your OpenRouter API key
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="sk-or-…"
              className={`min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm text-slate-950 ${FOCUS}`}
            />
            <button
              type="button"
              onClick={() => props.onSave(draftKey)}
              className={`inline-flex min-h-[44px] items-center rounded-full bg-emerald-900 px-4 text-sm font-bold text-white hover:bg-emerald-950 ${FOCUS}`}
            >
              Save for this session
            </button>
            {props.value ? (
              <button
                type="button"
                onClick={() => {
                  setDraftKey('');
                  props.onSave('');
                }}
                className={`inline-flex min-h-[44px] items-center rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:border-slate-900 ${FOCUS}`}
              >
                Remove key
              </button>
            ) : null}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
            Stored only in this browser tab&apos;s session storage and sent with playground requests
            so paid models run on your own OpenRouter quota. It is never saved on our servers.
            Clear it any time with “Remove key” or by closing the tab.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function OutputMetrics({ run, result }: { run?: ModelRunState; result: PlaygroundResult | null }) {
  const busy = run?.status === 'streaming' && !result;
  return (
    <dl className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-xs">
      <div className="flex items-center justify-between gap-3">
        <dt className="inline-flex items-center gap-1.5 font-bold text-slate-600"><Gauge className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" /> Latency</dt>
        <dd className="font-mono font-bold tabular-nums text-slate-950">{result ? `${result.latencyMs.toLocaleString('en-US')}ms` : busy ? '…' : '—'}</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt className="inline-flex items-center gap-1.5 font-bold text-slate-600"><Hash className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" /> Tokens</dt>
        <dd className="font-mono font-bold tabular-nums text-slate-950">{result ? `${result.inputTokens.toLocaleString('en-US')} → ${result.outputTokens.toLocaleString('en-US')} (Σ ${result.totalTokens.toLocaleString('en-US')})` : busy ? '…' : '—'}</dd>
      </div>
      <div className="flex items-center justify-between gap-3">
        <dt className="inline-flex items-center gap-1.5 font-bold text-slate-600"><Coins className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" /> Cost</dt>
        <dd className="font-mono font-bold tabular-nums text-slate-950">{result ? fmtCost(result.costUsd) : busy ? '…' : '—'}</dd>
      </div>
    </dl>
  );
}
