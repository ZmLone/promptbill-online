'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CatalogModel } from '../lib/catalog';
import {
  loadCatalogIndex,
  isActivelyTrackedModel,
  type CatalogIndexEntry,
} from '../lib/catalogClient';
import {
  recommendModels,
  compareUrlForSlugs,
  playgroundUrlForSlugs,
  formatContextTokens,
  type ModelRecommendation,
  type WorkloadConstraints,
} from '../lib/llmSelectorData';

type LifecycleStatus = 'Active' | 'Preview' | 'Deprecated' | 'Legacy';
type EvidenceStatus = 'Verified' | 'Estimated' | 'Unavailable';
type LicenseStatus = 'Closed' | 'Open Weight';

const QUICK_CHIPS: { label: string; query: string }[] = [
  { label: 'Coding & Refactoring', query: 'Best model for multi-file coding and deep refactoring' },
  { label: 'Long-Context RAG', query: '1M context model for RAG over long documents' },
  { label: 'Low-Cost Fast API', query: 'Fast low-cost API under $1/1M for high-volume traffic' },
  { label: 'Open-Weight / Self-Host', query: 'Open-weight coding model I can self-host' },
];

interface RecommendResponse {
  analysis: string | null;
  source: 'ai' | 'catalog';
  constraints?: WorkloadConstraints;
  candidates?: unknown[];
  catalogSize?: number;
  rateLimit?: { remaining: number; limit: number; persistent: boolean };
}

function sanitizeBlurb(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/#1\s+benchmark\s+score\s*;?\s*/gi, 'Top-tier benchmark performance; ')
    .replace(/#1\s+Score\/\$\s+ratio\s*/gi, 'Leading Score/$ efficiency ')
    .replace(/#1\s+overall\s*/gi, 'Leading ')
    .replace(/;\s*$/g, '')
    .trim();
}

function normalizeLicense(raw: string | null | undefined): LicenseStatus {
  if (!raw) return 'Closed';
  const v = raw.trim();
  if (!v || /^n\/?a$/i.test(v) || /^unspecified$/i.test(v)) return 'Closed';
  if (/open/i.test(v) || /apache|mit|llama|gemma|qwen|deepseek|mistral/i.test(v)) {
    return 'Open Weight';
  }
  return 'Closed';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeLifecycle(m: any): LifecycleStatus {
  const candidates = [
    m?.lifecycleStatus,
    m?.lifecycle,
    m?.status,
    m?.modelStatus,
    m?.availability,
  ];
  for (const cand of candidates) {
    if (typeof cand !== 'string' || !cand.trim()) continue;
    const v = cand.trim().toLowerCase();
    if (v === 'deprecated' || v === 'deprecating' || v === 'retired') return 'Deprecated';
    if (v === 'legacy' || v === 'superseded') return 'Legacy';
    if (v === 'preview' || v === 'beta' || v === 'experimental') return 'Preview';
    if (v === 'active' || v === 'ga' || v === 'generally available' || v === 'live') return 'Active';
  }
  if (m?.deprecated === true) return 'Deprecated';
  return 'Active';
}

function normalizeEvidence(m: {
  evidence?: string | null;
  pricingProvenance?: { status?: string | null } | null;
  benchmarkProvenance?: { status?: string | null } | null;
}): EvidenceStatus {
  const ev = (m.evidence || '').trim().toLowerCase();
  const pr = (m.pricingProvenance?.status || '').trim().toLowerCase();
  const bm = (m.benchmarkProvenance?.status || '').trim().toLowerCase();
  if (ev === 'verified' || (pr === 'verified' && bm === 'verified')) return 'Verified';
  if (ev === 'unavailable') return 'Unavailable';
  return 'Estimated';
}

function formatPrice(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val > 0 && val < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

const PLAYGROUND_HANDOFF_KEY = 'promptbill:playground-models';

function specChips(c: WorkloadConstraints): string[] {
  const chips: string[] = [];
  if (c.maxPricePer1M !== null) chips.push(`≤ $${c.maxPricePer1M.toFixed(2)}/1M`);
  if (c.minContextTokens !== null) chips.push(`Context ≥ ${formatContextTokens(c.minContextTokens)}`);
  if (c.minTokPerSec !== null) chips.push(`Speed ≥ ${c.minTokPerSec} tok/s`);
  if (c.minScore !== null) chips.push(`Score ≥ ${c.minScore}`);
  if (c.licenseNeed === 'mit') chips.push('MIT license');
  else if (c.licenseNeed === 'apache') chips.push('Apache 2.0');
  else if (c.licenseNeed === 'open') chips.push('Open-weight');
  if (c.requireMultimodal) chips.push(`${c.requireMultimodal} input`);
  return chips;
}

interface ModelJobMatcherProps {
  /** Optional slim/server models. When omitted they are fetched on demand. */
  models?: readonly (CatalogModel | CatalogIndexEntry)[];
  /** Model detail page context: slug always scored into the candidates. */
  currentSlug?: string;
  /** Model detail page context: display name for the heading. */
  currentModelName?: string;
}

export function ModelJobMatcher({
  models: modelsProp,
  currentSlug,
  currentModelName,
}: ModelJobMatcherProps = {}) {
  const router = useRouter();
  const [jobPrompt, setJobPrompt] = useState<string>('');
  const [submittedJob, setSubmittedJob] = useState<string>('');
  const [showExamples, setShowExamples] = useState<boolean>(true);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [activeAnalysis, setActiveAnalysis] = useState<WorkloadConstraints | null>(null);
  const [matchedResults, setMatchedResults] = useState<ModelRecommendation[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<'ai' | 'catalog' | null>(null);
  const matchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (matchTimerRef.current) clearTimeout(matchTimerRef.current);
    };
  }, []);

  const [fetchedModels, setFetchedModels] = useState<CatalogIndexEntry[] | null>(null);

  useEffect(() => {
    if (modelsProp) return;
    let cancelled = false;
    loadCatalogIndex()
      .then((entries) => {
        if (!cancelled) setFetchedModels(entries);
      })
      .catch(() => {
        if (!cancelled) setFetchedModels([]);
      });
    return () => {
      cancelled = true;
    };
  }, [modelsProp]);

  const matchableModels = useMemo(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    () => ((modelsProp ?? fetchedModels ?? []) as any[]).filter((m) => isActivelyTrackedModel(m)),
    [modelsProp, fetchedModels],
  );

  function handleCompareClick(slug: string) {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      return prev.length >= 4 ? [...prev.slice(1), slug] : [...prev, slug];
    });
  }

  function resetMatcher() {
    requestIdRef.current += 1;
    if (matchTimerRef.current) clearTimeout(matchTimerRef.current);
    setSubmittedJob('');
    setMatchedResults([]);
    setActiveAnalysis(null);
    setAiAnalysis(null);
    setAiSource(null);
    setSelectedSlugs([]);
    setIsMatching(false);
    setShowExamples(true);
  }

  function runJobMatcher(rawText: string) {
    const clean = rawText.trim();
    if (!clean) {
      resetMatcher();
      return;
    }

    if (matchTimerRef.current) clearTimeout(matchTimerRef.current);
    const requestId = (requestIdRef.current += 1);

    setShowExamples(false);
    setJobPrompt(rawText);
    setSubmittedJob(clean);
    setMatchedResults([]);
    setAiAnalysis(null);
    setAiSource(null);
    setIsMatching(true);

    // Instant deterministic local result from the live catalog.
    const local = recommendModels(clean, matchableModels, 5);
    setActiveAnalysis(local.constraints);
    setMatchedResults(local.recommendations);
    setSelectedSlugs(local.recommendations.slice(0, 2).map((r) => r.model.slug));

    // Grounded AI analysis from the server (same catalog scoring, plus the
    // current model on model pages). Any failure keeps the local result.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: clean, currentSlug: currentSlug ?? null }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`recommend ${res.status}`);
        return (await res.json()) as RecommendResponse;
      })
      .then((data) => {
        if (requestIdRef.current !== requestId) return;
        if (data.analysis) {
          setAiAnalysis(data.analysis);
          setAiSource('ai');
        } else {
          setAiSource('catalog');
        }
        if (data.constraints) setActiveAnalysis(data.constraints);
      })
      .catch(() => {
        if (requestIdRef.current !== requestId) return;
        setAiSource('catalog');
      })
      .finally(() => {
        clearTimeout(timeoutId);
        if (requestIdRef.current === requestId) setIsMatching(false);
      });

    // Local results are already rendered above; keep the brief matching
    // state only while the server analysis is in flight.
    void matchTimerRef;
  }

  return (
    <section className="space-y-5 border-t border-slate-200 pt-8">
      <style>{`
        @keyframes pbAppleEnter {
          0% {
            opacity: 0;
            transform: translate3d(0, 16px, 0) scale(0.98);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
          }
        }
        @keyframes pbNeonPerimeterFlow {
          0% {
            background-position: 0% 50%;
          }
          50% {
            background-position: 100% 50%;
          }
          100% {
            background-position: 0% 50%;
          }
        }
        @keyframes pbSiriThinkingPulse {
          0% {
            transform: scale(0.96);
            opacity: 0.72;
          }
          50% {
            transform: scale(1.04);
            opacity: 1;
          }
          100% {
            transform: scale(0.96);
            opacity: 0.72;
          }
        }
        @keyframes pbColouredSweep {
          0% {
            transform: translateX(-110%);
          }
          100% {
            transform: translateX(220%);
          }
        }
        .pb-apple-card {
          animation: pbAppleEnter 0.52s cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
                      box-shadow 0.34s cubic-bezier(0.22, 1, 0.36, 1),
                      border-color 0.25s ease;
        }
        .pb-neon-perimeter {
          position: relative;
          border-radius: 1.15rem;
          padding: 2px;
          background: linear-gradient(
            90deg,
            #00f5d4,
            #00bbf9,
            #9b5de5,
            #f15bb5,
            #00f5d4
          );
          background-size: 280% 280%;
          animation: pbNeonPerimeterFlow 6s ease infinite;
          box-shadow: 0 0 18px -4px rgba(0, 187, 249, 0.32),
                      0 0 24px -6px rgba(155, 93, 229, 0.26);
        }
        .pb-neon-perimeter-thinking {
          animation: pbNeonPerimeterFlow 2.1s linear infinite;
          box-shadow: 0 0 24px -2px rgba(0, 245, 212, 0.5),
                      0 0 32px -2px rgba(241, 91, 181, 0.42);
        }
        .pb-siri-orb {
          background: radial-gradient(circle at 30% 30%, #22d3ee, #818cf8 52%, #ec4899 100%);
          animation: pbSiriThinkingPulse 1.5s ease-in-out infinite;
          box-shadow: 0 0 16px rgba(129, 140, 248, 0.65);
        }
        .pb-coloured-beam-card {
          position: relative;
          overflow: hidden;
        }
        .pb-coloured-beam-card::after {
          content: "";
          position: absolute;
          top: 0;
          bottom: 0;
          width: 48%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(34, 211, 238, 0.28),
            rgba(168, 85, 247, 0.28),
            rgba(244, 114, 182, 0.24),
            transparent
          );
          animation: pbColouredSweep 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .pb-apple-card,
          .pb-neon-perimeter,
          .pb-siri-orb,
          .pb-coloured-beam-card::after {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>

      <div className="mx-auto max-w-3xl space-y-1 text-center">
        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:justify-between">
          <label
            htmlFor="pb-job-matcher-input"
            className="block text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
          >
            {currentSlug
              ? 'Ask about this model or find the right model for your workload'
              : 'Which model is right for your job?'}
          </label>
        </div>
        <p className="text-balance text-xs text-slate-600 sm:text-sm">
          {currentSlug
            ? `Ask about ${currentModelName ?? 'this model'} or find the right model for your workload — compared against the full live catalog.`
            : 'Describe your workload — budget, context, speed, license, or task — for a ranked match with exact per-1M pricing.'}
        </p>
        {isMatching ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3.5 py-1.5 text-[11px] font-semibold text-white w-fit shrink-0">
            <span className="pb-siri-orb h-2.5 w-2.5 rounded-full" aria-hidden="true" />
            <span>Evaluating constraints &amp; trade-offs...</span>
          </span>
        ) : null}
      </div>

      <div className="mx-auto w-full max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runJobMatcher(jobPrompt);
          }}
          className="group flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-900/10">
            <svg
              className="h-5 w-5 shrink-0 text-slate-500 group-focus-within:text-indigo-600 transition-colors duration-300"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
              />
            </svg>
            <input
              id="pb-job-matcher-input"
              type="text"
              value={jobPrompt}
              onChange={(e) => setJobPrompt(e.target.value)}
              placeholder="Type the job, e.g. 500k context legal review under $5/1M or fast open-weight coding..."
              className="w-full min-w-0 bg-transparent text-sm text-slate-950 placeholder:text-slate-500 focus:outline-none sm:text-base"
            />
            {jobPrompt ? (
              <button
                type="button"
                onClick={() => {
                  setJobPrompt('');
                  resetMatcher();
                }}
                aria-label="Clear job description"
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-2 py-1 transition-colors"
              >
                Clear
              </button>
            ) : null}
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-900 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
          >
            <span>{isMatching ? 'Searching...' : 'Find my model'}</span>
            <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
              →
            </span>
          </button>
        </form>
      </div>

      {showExamples && !isMatching && matchedResults.length === 0 ? (
        <div className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => runJobMatcher(chip.query)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              {chip.label}
            </button>
          ))}
        </div>
      ) : null}

      {isMatching ? (
        <div className="space-y-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 px-1 py-3 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="pb-siri-orb h-3 w-3 shrink-0 rounded-full" aria-hidden="true" />
              <span className="truncate font-bold text-slate-950">
                Analyzing requirements for “{submittedJob}”
              </span>
            </div>
            {activeAnalysis ? (
              <div className="hidden flex-wrap items-center gap-1.5 text-[11px] font-semibold text-emerald-900 sm:flex">
                {activeAnalysis.intents.slice(0, 3).map((intent) => (
                  <span key={intent} className="rounded-full bg-emerald-50 px-2.5 py-0.5 ring-1 ring-emerald-700/20">
                    {intent}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                aria-hidden="true"
                className="flex h-40 flex-col justify-between rounded-2xl bg-white p-5 ring-1 ring-slate-200"
              >
                <div className="flex animate-pulse items-center justify-between">
                  <div className="h-4 w-24 rounded-full bg-slate-100" />
                  <div className="h-4 w-14 rounded-full bg-slate-100" />
                </div>
                <div className="space-y-2">
                  <div className="h-5 w-44 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      ) : matchedResults.length > 0 ? (
        <div className="space-y-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Best matches for <strong className="text-slate-950">“{submittedJob}”</strong>
              </span>
              {activeAnalysis
                ? specChips(activeAnalysis).map((spec) => (
                    <span
                      key={spec}
                      className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-900 ring-1 ring-emerald-700/20"
                    >
                      {spec}
                    </span>
                  ))
                : null}
            </div>
            <button
              type="button"
              onClick={resetMatcher}
              className="min-h-[40px] font-semibold text-slate-500 transition-colors hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              Show examples &amp; reset
            </button>
          </div>

          {aiSource === 'ai' && aiAnalysis ? (
            <div className="rounded-2xl border border-emerald-900/15 bg-emerald-50/60 p-4 sm:p-5">
              <h3 className="text-sm font-extrabold text-emerald-950">
                Workload Analysis &amp; Recommendation
              </h3>
              <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-800">
                {aiAnalysis
                  .split(/\n{2,}/)
                  .map((para) => para.trim())
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p key={`${idx}-${para.slice(0, 24)}`} className="whitespace-pre-line">
                      {para.replace(/^#{1,6}\s*/, '').replace(/^\*\*(.+)\*\*$/, '$1')}
                    </p>
                  ))}
              </div>
            </div>
          ) : aiSource === 'catalog' ? (
            <p className="text-xs text-slate-500">
              Analysis unavailable right now — the ranked catalog matches below use the same
              live pricing and scores.
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {matchedResults.map((item) => (
              <div
                key={item.model.slug}
                className="flex flex-col justify-between gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200 transition-shadow hover:shadow-sm"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-emerald-900 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      {item.badge}
                    </span>
                    <span className="font-mono text-xs font-extrabold tabular-nums text-emerald-900">
                      {item.fitScore}% fit
                    </span>
                  </div>

                  <div className="pt-0.5">
                    <Link
                      href={`/models/${item.model.slug}`}
                      className="text-base font-extrabold text-slate-950 transition-colors hover:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                    >
                      {item.model.name}
                    </Link>
                    <div className="mt-0.5 text-xs font-medium text-slate-500">
                      {item.model.provider} · {item.model.contextWindow || '—'} ctx ·{' '}
                      {formatPrice(item.model.inputPer1M)}/{formatPrice(item.model.outputPer1M)} ·{' '}
                      {item.model.tokPerSec ?? '—'} tok/s
                      {typeof item.model.score === 'number' ? ` · score ${item.model.score.toFixed(1)}` : ''}
                    </div>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {item.reasons.map((r) => (
                      <li key={r} className="flex items-start gap-2">
                        <span className="text-emerald-700 font-bold">✓</span>
                        <span>{r}</span>
                      </li>
                    ))}
                    {item.tradeoffs.map((t) => (
                      <li key={t} className="flex items-start gap-2 text-amber-800">
                        <span className="font-bold">!</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-200 pt-3 text-xs">
                  <button
                    type="button"
                    aria-pressed={selectedSlugs.includes(item.model.slug)}
                    onClick={() => handleCompareClick(item.model.slug)}
                    className="inline-flex min-h-[40px] items-center font-semibold text-slate-700 transition-colors hover:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                  >
                    {selectedSlugs.includes(item.model.slug) ? '✓ Selected' : '+ Compare'}
                  </button>
                  <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={`/models/${item.model.slug}`}
                      className="inline-flex min-h-[40px] items-center font-bold text-emerald-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                    >
                      Inspect →
                    </Link>
                    <Link
                      href={playgroundUrlForSlugs([item.model.slug])}
                      className="inline-flex min-h-[40px] items-center font-semibold text-slate-700 transition-colors hover:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                    >
                      Playground →
                    </Link>
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-slate-200 pt-4">
            <Link
              href={playgroundUrlForSlugs(matchedResults.map((r) => r.model.slug))}
              onClick={() => {
                try {
                  window.sessionStorage.setItem(
                    PLAYGROUND_HANDOFF_KEY,
                    JSON.stringify(matchedResults.map((r) => r.model.slug)),
                  );
                } catch {
                  /* storage unavailable */
                }
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-900 px-5 text-sm font-bold text-white transition-colors hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900"
            >
              Test Top Matches in Playground →
            </Link>
            <Link
              href={compareUrlForSlugs(
                selectedSlugs.length >= 2 ? selectedSlugs : matchedResults.map((r) => r.model.slug),
              )}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-900 transition-colors hover:border-emerald-700 hover:text-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
            >
              Compare Side-by-Side →
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
}
