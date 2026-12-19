'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  MessageSquareText,
  Play,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { CatalogIndexEntry } from '../lib/catalogClient';
import { isActivelyTrackedModel, loadCatalogIndex } from '../lib/catalogClient';
import {
  blendedPer1M,
  parseMarkdown,
  resolveQuickModels,
  SAMPLE_PROMPTS,
  scaledCostUsd,
  toPlaygroundModel,
  SCALE_OPTIONS,
  type MdBlock,
  type MdInline,
  type PlaygroundModelView,
  type PlaygroundResult,
  type PlaygroundTurn,
  type ScaleFactor,
} from '../lib/playgroundEngine';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';
import { ModelVoteButton } from './ModelVoteButton';

const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800';
const MAX_MODELS = 4;
const DEFAULT_SYSTEM_PROMPT = 'You are a helpful assistant.';
// Response cards keep their designed surface; the controls around them
// sit on the open canvas with no outer container box.
const ARENA_CLS =
  'rounded-3xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_40px_-24px_rgba(15,23,42,0.18)]';
interface ModelRunState {
  slug: string;
  status: 'idle' | 'loading' | 'streaming' | 'done' | 'error';
  result: PlaygroundResult | null;
  shownChars: number;
  error?: string;
  attempts: number;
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
  truncated?: boolean;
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

interface TurnstileRenderOptions {
  sitekey: string;
  appearance?: 'always' | 'execute' | 'interaction-only';
  theme?: 'light' | 'dark' | 'auto';
  size?: 'normal' | 'compact' | 'flexible';
  callback?: (token: string) => void;
  'error-callback'?: (code: string) => void;
  'expired-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  execute: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    onloadTurnstileCallback?: () => void;
  }
}

function fmtCost(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  if (value === 0) return '$0';
  if (value < 0.01) return `$${value.toFixed(6)}`;
  if (value < 1) return `$${value.toFixed(4)}`;
  if (value < 100) return `$${value.toFixed(2)}`;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtPer1M(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'N/A';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(2)}`;
}

function priceLabel(model: PlaygroundModelView): string {
  const blended = blendedPer1M(model);
  return blended !== null ? `${fmtPer1M(blended)}/1M` : 'N/A';
}

type SpeedTierId = 'fast' | 'balanced' | 'deep' | 'economy';
type PriceTierId = 'under1' | 'mid' | 'premium';

function speedTier(model: PlaygroundModelView): SpeedTierId {
  if (model.tokPerSec && model.tokPerSec >= 150) return 'fast';
  if (model.score !== null && model.score >= 75) return 'deep';
  if ((model.outputPer1M ?? 99) <= 0.5) return 'economy';
  return 'balanced';
}

function priceTier(model: PlaygroundModelView): PriceTierId {
  const blended = blendedPer1M(model);
  if (blended === null) return 'mid';
  if (blended < 1) return 'under1';
  if (blended < 5) return 'mid';
  return 'premium';
}

const SPEED_LABELS: Record<SpeedTierId, string> = {
  fast: 'Fast',
  balanced: 'Balanced',
  deep: 'Deep reasoning',
  economy: 'Economy',
};

const PRICE_LABELS: Record<PriceTierId, string> = {
  under1: 'Under $1/1M',
  mid: '$1–5/1M',
  premium: '$5+/1M',
};

function revealResults(
  timers: React.MutableRefObject<number[]>,
  models: PlaygroundModelView[],
  results: Map<string, PlaygroundResult>,
  promptText: string,
  setRuns: React.Dispatch<React.SetStateAction<Record<string, ModelRunState>>>,
  setStreaming: React.Dispatch<React.SetStateAction<boolean>>,
  setThreads: React.Dispatch<React.SetStateAction<Record<string, PlaygroundTurn[]>>>,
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
            // Append to EACH model's own thread only — no shared history.
            setThreads((prevThreads) => {
              const next = { ...prevThreads };
              for (const m of models) {
                const r = results.get(m.slug);
                if (!r) continue;
                next[m.slug] = [
                  ...(next[m.slug] ?? []),
                  { role: 'user', text: promptText },
                  { role: 'assistant', text: r.text },
                ];
              }
              return next;
            });
          }
        }
        return {
          ...prev,
          [model.slug]: {
            ...current,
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

function InlineMd({ nodes }: { nodes: MdInline[] }) {
  return (
    <>
      {nodes.map((node, i) => {
        if (node.type === 'text') return <React.Fragment key={i}>{node.value}</React.Fragment>;
        if (node.type === 'code')
          return (
            <code key={i} className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] font-semibold text-slate-800 ring-1 ring-slate-200/70">
              {node.value}
            </code>
          );
        if (node.type === 'strong')
          return (
            <strong key={i} className="font-bold text-slate-950">
              <InlineMd nodes={node.children} />
            </strong>
          );
        if (node.type === 'em')
          return (
            <em key={i}>
              <InlineMd nodes={node.children} />
            </em>
          );
        return (
          <a key={i} href={node.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950">
            <InlineMd nodes={node.children} />
          </a>
        );
      })}
    </>
  );
}

function MarkdownBody({ text, compact = false }: { text: string; compact?: boolean }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className={`space-y-3 ${compact ? 'text-[13px]' : 'text-sm'} leading-relaxed text-slate-800`}>
      {blocks.map((block: MdBlock, i: number) => {
        if (block.type === 'heading') {
          const cls =
            block.level === 2
              ? 'text-base font-extrabold text-slate-950'
              : block.level === 3
                ? 'text-sm font-extrabold text-slate-950'
                : 'text-sm font-bold text-slate-900';
          return (
            <div key={i} className={`${cls} pt-1`}>
              <InlineMd nodes={block.inline} />
            </div>
          );
        }
        if (block.type === 'code')
          return (
            <pre key={i} className="overflow-x-auto table-scroll-x rounded-2xl bg-slate-950 p-3.5 font-mono text-[12px] leading-relaxed text-slate-100">
              {block.lang ? (
                <span className="mb-2 block text-[10px] font-bold uppercase tracking-wider text-emerald-300">{block.lang}</span>
              ) : null}
              {block.code}
            </pre>
          );
        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={i} className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-emerald-800`}>
              {block.items.map((item, j) => (
                <li key={j}>
                  <InlineMd nodes={item} />
                </li>
              ))}
            </ListTag>
          );
        }
        if (block.type === 'table')
          return (
            <div key={i} className="overflow-x-auto table-scroll-x rounded-2xl ring-1 ring-slate-200">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="bg-slate-50">
                    {block.head.map((cell, j) => (
                      <th key={j} className="border-b border-slate-200 px-3 py-2 font-bold text-slate-900">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, j) => (
                    <tr key={j} className="border-b border-slate-100 last:border-0">
                      {row.map((cell, k) => (
                        <td key={k} className="px-3 py-2 align-top text-slate-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        if (block.type === 'quote')
          return (
            <blockquote key={i} className="border-l-2 border-emerald-700/40 pl-3 italic text-slate-600">
              <InlineMd nodes={block.inline} />
            </blockquote>
          );
        return (
          <p key={i}>
            <InlineMd nodes={block.inline} />
          </p>
        );
      })}
    </div>
  );
}

const ARENA_PRESETS: Array<{ id: string; label: string; slugs: string[] }> = [
  { id: 'speed-intel', label: 'Speed vs. Intelligence', slugs: ['gemini-3-5-flash-lite', 'deepseek-v4-1-flash', 'claude-sonnet-5-5', 'gpt-5-4-mini'] },
  { id: 'budget-flash', label: 'Budget Flash', slugs: ['gemini-2-5-flash-lite', 'deepseek-v4-1-flash', 'qwen3-8-flash', 'llama-4-scout'] },
  { id: 'open-weight', label: 'Open-Weight', slugs: ['deepseek-v4-pro-0813', 'llama-4-maverick', 'qwen3-8-flash', 'deepseek-v4-1-flash'] },
];

export function LLMPlayground({
  initialEntries,
  initialVotes = {},
  headingId = 'llm-playground-heading',
  showHeader = true,
  turnstileSiteKey = '',
  initialSlugs,
}: {
  initialEntries: CatalogIndexEntry[];
  initialVotes?: Record<string, number>;
  headingId?: string;
  showHeader?: boolean;
  turnstileSiteKey?: string;
  /** Server-resolved deep-link selection (?models=a,b on /playground), so
      the arena paints with the right models instead of swapping after mount. */
  initialSlugs?: string[];
}) {
  const turnstileSiteKeyValue = turnstileSiteKey || '';
  const activeInitialEntries = useMemo(
    () => initialEntries.filter(isActivelyTrackedModel),
    [initialEntries],
  );
  const [entries, setEntries] = useState<CatalogIndexEntry[]>(activeInitialEntries);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() => {
    if (initialSlugs && initialSlugs.length > 0) {
      const valid = new Set(activeInitialEntries.map((e) => e.slug));
      const picked = initialSlugs.filter((s) => valid.has(s)).slice(0, MAX_MODELS);
      if (picked.length > 0) return picked;
    }
    const quick = resolveQuickModels(activeInitialEntries);
    const picked = quick
      .map((q) => q.slug)
      .filter((s): s is string => Boolean(s))
      .slice(0, 2);
    if (picked.length >= 2) return picked;
    const byScore = [...activeInitialEntries].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return [picked[0] ?? byScore[0]?.slug, picked[1] ?? byScore[1]?.slug].filter(
      (s): s is string => Boolean(s),
    );
  });
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_PROMPT);
  const [systemOpen, setSystemOpen] = useState(false);
  const [draft, setDraft] = useState('');
  // Per-model threads — each slug keeps ONLY its own conversation.
  const [threads, setThreads] = useState<Record<string, PlaygroundTurn[]>>({});
  const [runs, setRuns] = useState<Record<string, ModelRunState>>({});
  const [streaming, setStreaming] = useState(false);
  const [scale, setScale] = useState<ScaleFactor>(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [byokOpen, setByokOpen] = useState(false);
  // Lazy initializer reads sessionStorage on the client only; the server
  // snapshot is '' so SSR/hydration match, then the client value applies
  // on the first post-hydration render via useSyncExternalStore below.
  const [byokKey, setByokKey] = useState(() => readByokKey());
  const [rateNote, setRateNote] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ remaining: number; limit: number } | null>(null);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);
  const turnstileHostRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const turnstileTokenRef = useRef('');
  const [verificationError, setVerificationError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');

  // (BYOK key is loaded by the lazy useState initializer above; the
  // drawer writes via setByokKey + writeByokKey on save.)

  // Deep-link selection arrives as a server prop (initialSlugs) and is
  // applied in the useState initializer above, so first paint already
  // shows the right arena. No post-mount URL read — that used to swap
  // the selected models (and their cards) after hydration.

  useEffect(() => {
    const el = promptRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(240, Math.max(56, el.scrollHeight))}px`;
  }, [draft]);

  useEffect(() => {
    // Background catalog refresh only (no layout impact): preload the slim
    // index so the model drawer opens instantly. The arena renders from
    // server-provided entries; swapping them post-mount re-sorted chips
    // and re-priced cards visibly, so we never setEntries from the fetch.
    loadCatalogIndex().catch(() => {
      /* keep server-provided entries */
    });
    return () => {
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
  const hasAnyThread = Object.values(threads).some((t) => t.length > 0);
  const isFollowUp = hasAnyThread;
  const quotaLabel = byokKey
    ? null
    : `${quota?.remaining ?? 15}/${quota?.limit ?? 15} free runs remaining`;
  const runLabel =
    selectedSlugs.length === 0
      ? 'Select a model'
      : isFollowUp
        ? 'Send Follow-Up'
        : `Run ${selectedSlugs.length} Model${selectedSlugs.length === 1 ? '' : 's'} (Ctrl+Enter)`;

  const toggleModel = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= MAX_MODELS) return prev;
      return [...prev, slug];
    });
  };

  const applyPreset = (slugs: string[]) => {
    const picked = slugs.filter((s) => modelsBySlug.has(s)).slice(0, MAX_MODELS);
    if (picked.length > 0) setSelectedSlugs(picked);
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

  // Cloudflare Turnstile (visible widget): tokens are single-use, so
  // reset after every run to mint a fresh token for follow-up turns.
  const resetTurnstile = () => {
    turnstileTokenRef.current = '';
    setTurnstileToken('');
    const api = window.turnstile;
    if (api && turnstileWidgetIdRef.current !== null) {
      try {
        api.reset(turnstileWidgetIdRef.current);
      } catch {
        /* widget unavailable */
      }
    }
  };

  const getTurnstileToken = async (): Promise<string> => {
    if (turnstileTokenRef.current) return turnstileTokenRef.current;
    const api = window.turnstile;
    if (!api || turnstileWidgetIdRef.current === null) return '';
    try {
      api.execute(turnstileWidgetIdRef.current);
    } catch {
      return '';
    }
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      if (turnstileTokenRef.current) return turnstileTokenRef.current;
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    }
    return turnstileTokenRef.current;
  };

  useEffect(() => {
    if (!turnstileSiteKeyValue) return;
    let cancelled = false;
    const tryRender = () => {
      const host = turnstileHostRef.current;
      const api = window.turnstile;
      if (cancelled || !host || !api || turnstileWidgetIdRef.current !== null) return;
      try {
        turnstileWidgetIdRef.current = api.render(host, {
          sitekey: turnstileSiteKeyValue,
          appearance: 'always',
          theme: 'light',
          size: 'normal',
          callback: (token) => {
            setVerificationError('');
            turnstileTokenRef.current = token;
            setTurnstileToken(token);
          },
          'error-callback': (code) => {
            setVerificationError(String(code) === '110200'
              ? 'Verification unavailable. This hostname is not authorized in Cloudflare Turnstile.'
              : 'Verification failed. Check your connection and retry.');
            turnstileTokenRef.current = '';
            setTurnstileToken('');
          },
          'expired-callback': () => {
            turnstileTokenRef.current = '';
            setTurnstileToken('');
          },
        });
      } catch {
        setVerificationError('Verification could not start. Reload the page.');
      }
    };
    window.onloadTurnstileCallback = tryRender;
    if (window.turnstile) {
      tryRender();
    } else if (!document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]')) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = tryRender;
      script.onerror = () => { if (!cancelled) setVerificationError('Verification script blocked. Check your connection and reload.'); };
      document.head.appendChild(script);
    }
    const poll = window.setInterval(tryRender, 300);
    const stopPoll = window.setTimeout(() => window.clearInterval(poll), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearTimeout(stopPoll);
      if (window.onloadTurnstileCallback === tryRender) {
        delete window.onloadTurnstileCallback;
      }
      const api = window.turnstile;
      if (api && turnstileWidgetIdRef.current !== null) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          /* already gone */
        }
      }
      turnstileWidgetIdRef.current = null;
    };
  }, [turnstileSiteKeyValue]);

  const clearChat = () => {
    timersRef.current.forEach((t) => window.clearInterval(t));
    timersRef.current = [];
    setThreads({});
    setRuns({});
    setStreaming(false);
    setDraft('');
    setQuota(null);
    setVerifyNote(null);
    resetTurnstile();
  };

  const executeRun = async (targetSlugs: string[], promptText: string, isRetry: boolean) => {
    const models = targetSlugs
      .map((s) => modelsBySlug.get(s))
      .filter((m): m is PlaygroundModelView => Boolean(m));
    if (models.length === 0) return;

    setStreaming(true);
    setRateNote(null);
    setVerifyNote(null);
    setRuns((prev) => {
      const next = { ...prev };
      for (const model of models) {
        next[model.slug] = {
          slug: model.slug,
          status: 'loading',
          result: isRetry ? (prev[model.slug]?.result ?? null) : null,
          shownChars: 0,
          attempts: (prev[model.slug]?.attempts ?? 0) + 1,
        };
      }
      return next;
    });

    const threadPayload: Record<string, PlaygroundTurn[]> = {};
    for (const model of models) threadPayload[model.slug] = threads[model.slug] ?? [];

    let turnstileUsed = false;
    try {
      const storedKey = readByokKey();
      let turnstileVal = '';
      if (turnstileSiteKeyValue && !storedKey) {
        turnstileVal = await getTurnstileToken();
        turnstileUsed = Boolean(turnstileVal);
      }
      const res = await fetch('/api/playground', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(storedKey ? { 'x-openrouter-key': storedKey } : {}),
        },
        body: JSON.stringify({ slugs: models.map((m) => m.slug), systemPrompt, threads: threadPayload, prompt: promptText, ...(turnstileVal ? { turnstileToken: turnstileVal } : {}) }),
      });
      const payload = (await res.json().catch(() => null)) as {
        results?: Record<string, LiveModelResult>;
        rateLimit?: { remaining: number; limit: number };
        message?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.results) {
        if (res.status === 403) {
          setVerifyNote(payload?.message ?? 'Please complete the verification check and try again.');
          setRuns((prev) => {
            const next = { ...prev };
            for (const model of models) {
              next[model.slug] = {
                slug: model.slug,
                status: 'error',
                result: prev[model.slug]?.result ?? null,
                shownChars: 0,
                attempts: prev[model.slug]?.attempts ?? 1,
                error: payload?.message ?? 'Please complete the verification check and try again.',
              };
            }
            return next;
          });
          setStreaming(false);
          return;
        }
        if (res.status === 429) {
          setRateNote(
            payload?.message ??
              'Free playground runs are limited to 15 per hour per IP. Add your own OpenRouter key below to keep running.',
          );
          setRuns((prev) => {
            const next = { ...prev };
            for (const model of models) {
              next[model.slug] = {
                slug: model.slug,
                status: 'error',
                result: prev[model.slug]?.result ?? null,
                shownChars: 0,
                attempts: prev[model.slug]?.attempts ?? 1,
                error:
                  payload?.message ??
                  'Rate limit reached. Add your own OpenRouter key to keep running.',
              };
            }
            return next;
          });
          setStreaming(false);
          return;
        }
        throw new Error(payload?.error ?? `Playground request failed (${res.status})`);
      }

      if (payload.rateLimit) {
        setQuota(payload.rateLimit);
      }

      const results = new Map<string, PlaygroundResult>();
      const errorSlugs = new Set<string>();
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
            truncated: live.truncated === true,
          });
        } else {
          errorSlugs.add(model.slug);
          setRuns((prev) => ({
            ...prev,
            [model.slug]: {
              slug: model.slug,
              status: 'error',
              result: prev[model.slug]?.result ?? null,
              shownChars: 0,
              attempts: prev[model.slug]?.attempts ?? 1,
              error: live?.error ?? 'Live inference failed for this model.',
            },
          }));
        }
      }

      setRuns((prev) => {
        const next = { ...prev };
        for (const model of models) {
          if (errorSlugs.has(model.slug)) continue;
          next[model.slug] = {
            slug: model.slug,
            status: 'streaming',
            result: results.get(model.slug) ?? null,
            shownChars: 0,
            attempts: prev[model.slug]?.attempts ?? 1,
          };
        }
        return next;
      });

      if (results.size > 0) {
        revealResults(timersRef, models.filter((m) => results.has(m.slug)), results, promptText, setRuns, setStreaming, setThreads);
      } else {
        setStreaming(false);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Live inference request failed. Please retry.';
      setRuns((prev) => {
        const next = { ...prev };
        for (const model of models) {
          next[model.slug] = {
            slug: model.slug,
            status: 'error',
            result: prev[model.slug]?.result ?? null,
            shownChars: 0,
            attempts: prev[model.slug]?.attempts ?? 1,
            error: message,
          };
        }
        return next;
      });
      setStreaming(false);
    } finally {
      if (turnstileUsed) resetTurnstile();
    }
  };

  const runTurn = () => {
    const promptText = draft.trim();
    if (!promptText || selectedSlugs.length === 0 || streaming) return;
    if (turnstileSiteKeyValue && !byokKey && !turnstileToken) return;
    void executeRun(selectedSlugs, promptText, false);
  };

  const retryModel = (slug: string) => {
    if (streaming) return;
    const thread = threads[slug] ?? [];
    const lastUser = [...thread].reverse().find((t) => t.role === 'user');
    const promptText = lastUser?.text ?? draft.trim();
    if (!promptText) return;
    void executeRun([slug], promptText, true);
  };

  return (
    <section aria-labelledby={headingId} data-arena="true" className="mx-auto w-full max-w-5xl space-y-8">
      <div className="px-1 pt-1">
        {showHeader ? (
          <div className="mx-auto max-w-3xl text-center">
            <h2 id={headingId} className="text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
              LLM Playground
            </h2>
            <p className="mx-auto mt-1 max-w-2xl text-balance text-xs leading-relaxed text-slate-600 sm:text-sm">
              Test and compare up to 4 models side-by-side in one thread
            </p>
          </div>
        ) : (
          <h2 id={headingId} className="sr-only">
            LLM Playground
          </h2>
        )}

        <ArenaBar
          selectedModels={selectedModels}
          onRemove={toggleModel}
          onClearAll={() => setSelectedSlugs([])}
          onBrowse={() => setDrawerOpen(true)}
          scale={scale}
          onScale={setScale}
          quotaLabel={quotaLabel}
        />

        <PromptComposer
          headingId={headingId}
          systemOpen={systemOpen}
          onToggleSystem={() => setSystemOpen((v) => !v)}
          systemPrompt={systemPrompt}
          onSystemPrompt={setSystemPrompt}
          draft={draft}
          onDraft={setDraft}
          promptRef={promptRef}
          isFollowUp={isFollowUp}
          runLabel={runLabel}
          streaming={streaming}
          selectedCount={selectedSlugs.length}
          onRun={runTurn}
          onClear={clearChat}
          hasHistory={hasAnyThread}
          byokOpen={byokOpen}
          onToggleByok={() => setByokOpen((v) => !v)}
          byokHasKey={Boolean(byokKey)}
          turnstileSiteKey={turnstileSiteKeyValue}
          verificationError={verificationError}
          turnstileToken={turnstileToken}
        />

        {turnstileSiteKeyValue ? (
          <div className="my-3 flex h-[65px] justify-center">
            <div ref={turnstileHostRef} data-turnstile-widget className="h-[65px] w-[300px] max-w-full" />
          </div>
        ) : null}
        {/* Fixed-height slot (two lines on mobile, one on sm+): the note
            appears/disappears inside this reserved box, so completing the
            check never moves the responses below. */}
        {turnstileSiteKeyValue ? (
          <div className="mb-3 text-center">
            <p
              id="turnstile-verification-note"
              role="status"
              aria-hidden={Boolean(byokKey || turnstileToken)}
              className={`text-center text-xs font-semibold leading-4 text-slate-600 ${
                byokKey || turnstileToken ? 'invisible' : ''
              }`}
            >
              {verificationError || 'Complete the verification check above to enable running models.'}
              {verificationError && !byokKey && !turnstileToken && (
                <button type="button" className="ml-2 underline" onClick={() => {
                  if (turnstileWidgetIdRef.current === null) return window.location.reload();
                  setVerificationError('');
                  resetTurnstile();
                }}>Retry verification</button>
              )}
            </p>
          </div>
        ) : null}

        {byokOpen ? (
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
        ) : null}
        {/* Reserved note slots: rate/verify messages arrive >500ms after
            the Run click (post-fetch), so injecting them as new blocks
            pushed the responses below down (CLS). The box always exists
            at the same two-line height; text swaps inside it. */}
        <div className="mt-3 flex h-8 items-center justify-center sm:h-4" aria-live="polite">
          <p
            className={`text-center text-xs font-semibold leading-4 text-slate-600 ${rateNote || verifyNote ? '' : 'invisible'}`}
            role="status"
          >
            {rateNote || verifyNote || ' '}
          </p>
        </div>
      </div>

      <ModelDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        entries={entries}
        modelsBySlug={modelsBySlug}
        selectedSlugs={selectedSlugs}
        onToggle={toggleModel}
        totalCount={entries.length}
        query={drawerQuery}
        onQuery={setDrawerQuery}
        onApplyPreset={(slugs) => {
          applyPreset(slugs);
          setDrawerOpen(false);
        }}
      />

      <ResponseArena
        selectedModels={selectedModels}
        runs={runs}
        threads={threads}
        initialVotes={initialVotes}
        copiedSlug={copiedSlug}
        scale={scale}
        onCopy={copyResponse}
        onRetry={retryModel}
      />
    </section>
  );
}



function ArenaBar(props: {
  selectedModels: PlaygroundModelView[];
  onRemove: (slug: string) => void;
  onClearAll: () => void;
  onBrowse: () => void;
  scale: ScaleFactor;
  onScale: (v: ScaleFactor) => void;
  quotaLabel: string | null;
}) {
  const { selectedModels, onRemove, onClearAll, onBrowse, scale, onScale, quotaLabel } = props;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="mr-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
          Arena ({selectedModels.length} of 4)
        </span>
        {selectedModels.length === 0 ? (
          <span className="text-xs font-medium text-slate-500">No models yet</span>
        ) : null}
        {selectedModels.map((model) => (
          <span key={model.slug} className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 py-1 pl-2.5 pr-1 text-xs font-bold text-white shadow-sm">
            <ProviderLogo provider={model.provider} providerSlug={model.providerSlug ?? undefined} modelId={model.slug} modelName={model.name} modelSlug={model.slug} size="xs" />
            <span className="max-w-[170px] truncate">{model.name}</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-emerald-200">{priceLabel(model)}</span>
            <button type="button" onClick={() => onRemove(model.slug)} aria-label={`Remove ${model.name} from arena`} className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white ${FOCUS}`}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        <button type="button" onClick={onBrowse} className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 transition-colors hover:border-emerald-700 hover:text-emerald-900 ${FOCUS}`}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Model
        </button>
        {selectedModels.length > 0 ? (
          <button type="button" onClick={onClearAll} className={`text-xs font-bold text-slate-500 underline underline-offset-2 hover:text-slate-900 ${FOCUS}`}>
            Clear arena
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Scale:</span>
        <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Request scale">
          {SCALE_OPTIONS.map((option) => {
            const active = scale === option.value;
            return (
              <button key={option.value} type="button" aria-pressed={active} onClick={() => onScale(option.value)} className={`inline-flex min-h-[32px] items-center rounded-full px-2.5 text-[11px] font-bold tabular-nums transition-colors ${FOCUS} ${active ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:text-slate-950'}`}>
                {option.label}
              </button>
            );
          })}
        </div>
        {quotaLabel ? (
          <span className="text-[11px] font-medium text-slate-500" role="status">{quotaLabel}</span>
        ) : null}
      </div>
    </div>
  );
}

function PromptComposer(props: {
  headingId: string;
  systemOpen: boolean;
  onToggleSystem: () => void;
  systemPrompt: string;
  onSystemPrompt: (v: string) => void;
  draft: string;
  onDraft: (v: string) => void;
  promptRef: React.RefObject<HTMLTextAreaElement | null>;
  isFollowUp: boolean;
  runLabel: string;
  streaming: boolean;
  selectedCount: number;
  onRun: () => void;
  onClear: () => void;
  hasHistory: boolean;
  byokOpen: boolean;
  onToggleByok: () => void;
  byokHasKey: boolean;
  turnstileSiteKey: string;
  verificationError: string;
  turnstileToken: string;
}) {
  const {
    headingId, systemOpen, onToggleSystem, systemPrompt, onSystemPrompt,
    draft, onDraft, promptRef, isFollowUp, runLabel,
    streaming, selectedCount, onRun, onClear, hasHistory, byokOpen,
    onToggleByok, byokHasKey, turnstileSiteKey, turnstileToken, verificationError,
  } = props;
  const awaitingVerification = Boolean(turnstileSiteKey) && !byokHasKey && !turnstileToken && !streaming;
  const systemId = `${headingId}-system-instruction`;
  return (
    <div className="mt-3">
      <label htmlFor={`${headingId}-prompt-input`} className="sr-only">{isFollowUp ? 'Follow-up prompt' : 'Prompt'}</label>
      <div className="overflow-hidden rounded-3xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <textarea
            id={`${headingId}-prompt-input`}
            ref={promptRef}
            value={draft}
            rows={2}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onRun(); }}
            placeholder="Ask anything or Enter your prompt here"
            className="max-h-[240px] min-h-[64px] w-full resize-none overflow-y-auto border-0 bg-transparent px-4 py-3.5 text-sm leading-relaxed text-slate-950 outline-none placeholder:text-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-800"
          />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 px-3 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <button type="button" aria-expanded={systemOpen} aria-controls={systemId} onClick={onToggleSystem} title="System prompt" className={`inline-flex min-h-[36px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-900 ${FOCUS}`}>
              System Prompt
              {systemPrompt.trim() && systemPrompt.trim() !== DEFAULT_SYSTEM_PROMPT ? (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
              ) : null}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${systemOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <button type="button" aria-expanded={byokOpen} aria-controls={`${headingId}-byok-panel`} onClick={onToggleByok} title="Use my key" aria-label="Toggle use my key panel" className={`relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border border-slate-300 bg-white text-slate-800 transition-colors hover:border-emerald-800 hover:text-emerald-900 ${FOCUS}`}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {byokHasKey ? (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-700 ring-2 ring-white" aria-hidden="true" />
              ) : null}
            </button>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Prompt presets">
              {SAMPLE_PROMPTS.slice(0, 3).map((sample) => (
                <button key={sample.label} type="button" onClick={() => onDraft(sample.prompt)} className={`inline-flex min-h-[36px] items-center rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-900 ${FOCUS}`}>
                  {sample.label}
                </button>
              ))}
            </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {hasHistory ? (
                <button type="button" disabled={streaming} onClick={onClear} className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Clear
                </button>
              ) : null}
              <button
                type="button"
                disabled={streaming || selectedCount === 0 || !draft.trim() || awaitingVerification}
                onClick={onRun}
                aria-describedby={turnstileSiteKey ? 'turnstile-verification-note' : undefined}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`}
              >
                {isFollowUp ? <ArrowUp className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {streaming ? 'Running…' : awaitingVerification ? (verificationError ? 'Verification failed' : 'Verifying...') : runLabel}
              </button>
            </div>
          </div>
        </div>
        {systemOpen ? (
          <div id={systemId} className="mt-2">
            <label htmlFor={`${headingId}-system-input`} className="sr-only">System prompt</label>
            <input id={`${headingId}-system-input`} type="text" value={systemPrompt} onChange={(e) => onSystemPrompt(e.target.value)} placeholder={DEFAULT_SYSTEM_PROMPT} className={`min-h-[44px] w-full rounded-2xl border border-[#e2e8f0] bg-white px-3.5 text-sm text-slate-950 ${FOCUS}`} />
          </div>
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
  // Re-seed the draft when the drawer reopens (render-phase adjustment).
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const openKey = props.open ? props.value : null;
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (props.open) setDraftKey(props.value);
  }
  const inputId = `${props.headingId}-byok-input`;
  return (
    <div className="mt-3">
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

function TelemetryStrip(props: {
  run?: ModelRunState;
  result: PlaygroundResult | null;
  scale: ScaleFactor;
  fastest: boolean;
  cheapest: boolean;
}) {
  const { run, result, scale, fastest, cheapest } = props;
  const busy = run?.status === 'loading' || run?.status === 'streaming';
  const scaled = scaledCostUsd(result?.costUsd ?? null, scale);
  const line = !result
    ? busy
      ? '…'
      : '—'
    : [
        `${result.latencyMs.toLocaleString('en-US')}ms`,
        `${result.inputTokens.toLocaleString('en-US')} → ${result.outputTokens.toLocaleString('en-US')} tokens (${result.totalTokens.toLocaleString('en-US')} total)`,
        scale > 1 ? `${fmtCost(scaled)}/${scale.toLocaleString('en-US')}` : fmtCost(scaled),
      ].join(' · ');
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-medium tabular-nums text-slate-600">
      <span title="Measured latency · input → output tokens (total) · cost">{line}</span>
      {fastest ? (
        <span className="inline-flex items-center rounded-full bg-emerald-900 px-2 py-0.5 text-[10px] font-bold text-white">
          Fastest
        </span>
      ) : null}
      {cheapest ? (
        <span className="inline-flex items-center rounded-full bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-white">
          Lowest Cost
        </span>
      ) : null}
    </p>
  );
}

function TurnHistory({ turns }: { turns: PlaygroundTurn[] }) {
  const [open, setOpen] = useState(false);
  if (turns.length === 0) return null;
  const pairs: Array<{ user: string; assistant: string }> = [];
  for (let i = 0; i < turns.length; i += 2) {
    const user = turns[i];
    const assistant = turns[i + 1];
    if (user?.role === 'user' && assistant?.role === 'assistant') {
      pairs.push({ user: user.text, assistant: assistant.text });
    }
  }
  if (pairs.length === 0) return null;
  return (
    <div className="rounded-2xl bg-slate-50/80 px-3.5 py-3 ring-1 ring-slate-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-[40px] items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600 hover:text-slate-950 ${FOCUS}`}
      >
        <MessageSquareText className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
        Earlier turns ({pairs.length})
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? (
        <ol className="mt-2 space-y-3">
          {pairs.map((pair, i) => (
            <li key={i} className="space-y-1.5">
              <p className="text-[13px] leading-relaxed text-slate-700">
                <span className="mr-1.5 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-900">You</span>
                {pair.user}
              </p>
              <div className="opacity-80">
                <MarkdownBody text={pair.assistant} compact />
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}


function ResponseArena(props: {
  selectedModels: PlaygroundModelView[];
  runs: Record<string, ModelRunState>;
  threads: Record<string, PlaygroundTurn[]>;
  initialVotes: Record<string, number>;
  copiedSlug: string | null;
  scale: ScaleFactor;
  onCopy: (slug: string, text: string) => void;
  onRetry: (slug: string) => void;
}) {
  const { selectedModels, runs, threads, initialVotes, copiedSlug, scale, onCopy, onRetry } = props;
  const hasRuns = Object.keys(runs).length > 0;
  const finished = selectedModels
    .map((m) => ({ slug: m.slug, result: runs[m.slug]?.result ?? null }))
    .filter((x) => x.result !== null);
  const fastestSlug =
    finished.length > 1
      ? finished.reduce((best, cur) =>
          (cur.result?.latencyMs ?? Infinity) < (best.result?.latencyMs ?? Infinity) ? cur : best,
        ).slug
      : null;
  const cheapestSlug =
    finished.length > 1
      ? finished.reduce((best, cur) =>
          (cur.result?.costUsd ?? Infinity) < (best.result?.costUsd ?? Infinity) ? cur : best,
        ).slug
      : null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-extrabold text-slate-950">Responses</h3>
      {selectedModels.length === 0 ? (
        <p className="min-h-[320px] rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-600 sm:min-h-[360px]">
          Your arena is empty — browse the catalog above and add up to 4 models.
        </p>
      ) : null}
      <div
        className={
          selectedModels.length === 1
            ? 'grid gap-3'
            : selectedModels.length === 2
              ? 'grid gap-3 lg:grid-cols-2'
              : 'grid gap-3 md:grid-cols-2'
        }
      >
        {selectedModels.map((model) => {
          const run = runs[model.slug];
          const result = run?.result ?? null;
          const shownText = result
            ? run?.status === 'streaming'
              ? result.text.slice(0, Math.max(run.shownChars, 0))
              : result.text
            : '';
          const thread = threads[model.slug] ?? [];
          return (
            <article key={model.slug} aria-label={`${model.name} response`} className={`${ARENA_CLS} flex min-h-[320px] flex-col p-4 sm:min-h-[360px] sm:p-5`}>
              <ArenaCardHeader
                model={model}
                result={result}
                initialVote={initialVotes[model.slug] ?? 0}
                copied={copiedSlug === model.slug}
                onCopy={() => result && onCopy(model.slug, result.text)}
              />
              <div className="mt-3">
                <TelemetryStrip
                  run={run}
                  result={result}
                  scale={scale}
                  fastest={fastestSlug === model.slug}
                  cheapest={cheapestSlug === model.slug}
                />
              </div>
              <div className="mt-4 flex-1 space-y-4 border-t border-slate-100 pt-4">
                <ArenaCardBody run={run} result={result} shownText={shownText} modelName={model.name} onRetry={() => onRetry(model.slug)} />
                <TurnHistory turns={thread} />
                {result?.truncated ? (
                  <p className="border-t border-slate-100 pt-2.5 text-[11px] italic text-slate-500" role="status">
                    Response reached token limit — ask “continue” to read more.
                  </p>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      {!hasRuns ? (
        <p className="text-xs leading-relaxed text-slate-500">
          Answers are live provider calls; latency is measured per request and cost uses each
          model&apos;s catalog rates per 1M tokens.
        </p>
      ) : null}
    </div>
  );
}


function DrawerRow(props: { model: PlaygroundModelView; selected: boolean; disabled: boolean; onToggle: () => void }) {
  const { model, selected, disabled, onToggle } = props;
  return (
    <li>
      <button type="button" disabled={disabled} aria-pressed={selected} onClick={onToggle} className={`flex min-h-[52px] w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-emerald-50/50 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS}`}>
        <ProviderLogo provider={model.provider} providerSlug={model.providerSlug ?? undefined} modelId={model.slug} modelName={model.name} modelSlug={model.slug} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-950">{model.name}</span>
          <span className="block truncate text-[11px] font-medium text-slate-500">
            {SPEED_LABELS[speedTier(model)]}
            {model.tokPerSec ? ` · ~${model.tokPerSec} tok/s` : ''}
            {model.score !== null ? ` · score ${model.score.toFixed(1)}` : ''}
          </span>
        </span>
        <span className="font-mono text-xs font-bold tabular-nums text-slate-700">{priceLabel(model)}</span>
        {selected ? (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-900 text-white"><Check className="h-3.5 w-3.5" aria-hidden="true" /></span>
        ) : (
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 text-slate-500"><Plus className="h-3.5 w-3.5" aria-hidden="true" /></span>
        )}
      </button>
    </li>
  );
}

function FilterChips(props: {
  speed: SpeedTierId | 'all';
  price: PriceTierId | 'all';
  onSpeed: (v: SpeedTierId | 'all') => void;
  onPrice: (v: PriceTierId | 'all') => void;
}) {
  const chip = (active: boolean, tone: 'dark' | 'emerald') =>
    `inline-flex min-h-[40px] items-center rounded-full px-3 text-[11px] font-bold ${FOCUS} ${
      active ? (tone === 'dark' ? 'bg-slate-950 text-white' : 'bg-emerald-900 text-white') : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-400'
    }`;
  return (
    <div className="flex flex-wrap gap-1.5">
      {(['all', 'fast', 'balanced', 'deep', 'economy'] as const).map((tier) => (
        <button key={tier} type="button" aria-pressed={props.speed === tier} onClick={() => props.onSpeed(tier)} className={chip(props.speed === tier, 'dark')}>
          {tier === 'all' ? 'All speeds' : SPEED_LABELS[tier]}
        </button>
      ))}
      <span className="mx-1 hidden h-6 w-px self-center bg-slate-200 sm:block" aria-hidden="true" />
      {(['all', 'under1', 'mid', 'premium'] as const).map((tier) => (
        <button key={tier} type="button" aria-pressed={props.price === tier} onClick={() => props.onPrice(tier)} className={chip(props.price === tier, 'emerald')}>
          {tier === 'all' ? 'Any price' : PRICE_LABELS[tier]}
        </button>
      ))}
    </div>
  );
}

function ModelDrawer(props: {
  open: boolean;
  onClose: () => void;
  entries: CatalogIndexEntry[];
  modelsBySlug: Map<string, PlaygroundModelView>;
  selectedSlugs: string[];
  onToggle: (slug: string) => void;
  totalCount: number;
  query: string;
  onQuery: (q: string) => void;
  onApplyPreset: (slugs: string[]) => void;
}) {
  const { open, onClose, entries, modelsBySlug, selectedSlugs, onToggle, totalCount, query, onQuery, onApplyPreset } = props;
  const [speedFilter, setSpeedFilter] = useState<SpeedTierId | 'all'>('all');
  const [priceFilter, setPriceFilter] = useState<PriceTierId | 'all'>('all');
  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = entries.filter((e) => {
      const view = modelsBySlug.get(e.slug);
      if (!view) return false;
      if (q && !`${view.name} ${view.provider} ${view.slug}`.toLowerCase().includes(q)) return false;
      if (speedFilter !== 'all' && speedTier(view) !== speedFilter) return false;
      if (priceFilter !== 'all' && priceTier(view) !== priceFilter) return false;
      return true;
    });
    const byProvider = new Map<string, PlaygroundModelView[]>();
    for (const e of filtered) {
      const view = modelsBySlug.get(e.slug);
      if (!view) continue;
      const list = byProvider.get(view.provider) ?? [];
      list.push(view);
      byProvider.set(view.provider, list);
    }
    return [...byProvider.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([provider, models]) => ({ provider, models: models.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)) }));
  }, [entries, modelsBySlug, query, speedFilter, priceFilter]);

  if (!open) return null;
  const atCap = selectedSlugs.length >= MAX_MODELS;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Browse models">
      <button type="button" aria-label="Close model browser" onClick={onClose} className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" />
      <div className={`relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden ${ARENA_CLS}`}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950">Browse {totalCount} models</h3>
            <p className="text-[11px] font-medium text-slate-500">{selectedSlugs.length}/4 selected · grouped by provider</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={`inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 ${FOCUS}`}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-2.5 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="relative">
            <label htmlFor="arena-drawer-search" className="sr-only">Search models</label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              id="arena-drawer-search"
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search by name, provider, or slug…"
              className={`min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-950 ${FOCUS}`}
            />
          </div>
          <FilterChips speed={speedFilter} price={priceFilter} onSpeed={setSpeedFilter} onPrice={setPriceFilter} />
          <div className="flex flex-wrap items-center gap-1.5 pt-1" role="group" aria-label="Preset matchups">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Matchups</span>
            {ARENA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.slugs)}
                className={`inline-flex min-h-[36px] items-center rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-900 ${FOCUS}`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          {grouped.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-600">No models match those filters.</p>
          ) : (
            grouped.map(({ provider, models }) => (
              <section key={provider} className="mb-4 last:mb-1">
                <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {provider} <span className="font-semibold normal-case tracking-normal text-slate-400">· {models.length}</span>
                </h4>
                <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-100">
                  {models.map((model) => (
                    <DrawerRow key={model.slug} model={model} selected={selectedSlugs.includes(model.slug)} disabled={!selectedSlugs.includes(model.slug) && atCap} onToggle={() => onToggle(model.slug)} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5">
          <p className="text-[11px] font-medium text-slate-500">{atCap ? 'Arena full — remove a model to add another.' : 'Tap a model to add or remove it from the arena.'}</p>
          <button type="button" onClick={onClose} className={`inline-flex min-h-[40px] items-center rounded-full bg-slate-950 px-4 text-xs font-bold text-white hover:bg-slate-800 ${FOCUS}`}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ArenaCardHeader(props: {
  model: PlaygroundModelView;
  result: PlaygroundResult | null;
  initialVote: number;
  copied: boolean;
  onCopy: () => void;
}) {
  const { model, result, initialVote, copied, onCopy } = props;
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <ProviderLogo provider={model.provider} providerSlug={model.providerSlug ?? undefined} modelId={model.slug} modelName={model.name} modelSlug={model.slug} size="sm" />
        <div className="min-w-0">
          <h4 className="truncate text-sm font-extrabold text-slate-950">
            <Link href={`/models/${model.slug}`} className={`rounded hover:text-emerald-900 hover:underline ${FOCUS}`}>
              {model.name}
            </Link>
          </h4>
          <p className="truncate text-[11px] font-medium text-slate-500">
            {model.contextWindow ? `${model.contextWindow} context` : model.provider}
          </p>
          {result?.speedNote ? (
            <p className="mt-1">
              <span className="inline-flex max-w-full items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900 ring-1 ring-emerald-700/20">
                <span className="truncate">{result.speedNote}</span>
              </span>
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <ModelVoteButton slug={model.slug} modelName={model.name} initialCount={initialVote} size="sm" />
        <button
          type="button"
          disabled={!result}
          onClick={onCopy}
          aria-label={`Copy ${model.name} response`}
          className={`inline-flex min-h-[40px] items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS}`}
        >
          {copied ? <Check className="h-3 w-3 text-emerald-800" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

function ArenaCardBody(props: {
  run?: ModelRunState;
  result: PlaygroundResult | null;
  shownText: string;
  modelName: string;
  onRetry: () => void;
}) {
  const { run, result, shownText, modelName, onRetry } = props;
  if (run?.status === 'loading') {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-600" aria-live="polite">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-700" aria-hidden="true" />
        Calling {modelName}…
      </p>
    );
  }
  if (run?.status === 'streaming') {
    return (
      <div aria-live="polite">
        <MarkdownBody text={shownText || 'Preparing response…'} />
        <span className="mt-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-emerald-800 align-middle" aria-hidden="true" />
      </div>
    );
  }
  if (run?.status === 'error') {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl bg-red-50 px-3.5 py-3 text-sm font-semibold leading-relaxed text-red-900 ring-1 ring-red-100" role="alert">
          {run.error ?? 'Live inference failed for this model.'}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-slate-950 px-4 text-xs font-bold text-white transition-colors hover:bg-slate-800 ${FOCUS}`}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry {modelName}
        </button>
        {result ? (
          <div className="opacity-70">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Last successful reply</p>
            <MarkdownBody text={result.text} compact />
          </div>
        ) : null}
      </div>
    );
  }
  if (result) return <MarkdownBody text={result.text} />;
  return (
    <p className="text-sm leading-relaxed text-slate-500">
      Ready when you are — press run and compare latency, tokens, and cost against the others.
    </p>
  );
}


