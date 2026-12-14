'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { CatalogIndexEntry } from '../lib/catalogClient';

/**
 * Homepage-only deferred mount for the LLM playground.
 *
 * The playground (and the Cloudflare Turnstile script it injects on
 * mount) is heavy client JS. Keeping it out of the initial homepage
 * payload means the hero <h1>, subtitle, CTAs and catalog snapshot
 * paint as pure server HTML; the playground chunk is fetched only
 * when its placeholder approaches the viewport (or the browser goes
 * idle), so it never blocks first paint or LCP.
 *
 * `/playground` mounts the playground directly via LazyLLMPlayground
 * and is unaffected.
 */
const LLMPlayground = dynamic(
  () => import('./LLMPlayground').then((mod) => mod.LLMPlayground),
  {
    ssr: false,
    loading: () => (
      <section aria-hidden="true" className="mx-auto w-full max-w-5xl space-y-8">
        <div className="space-y-4 px-1 pt-1">
          <div className="mx-auto max-w-3xl space-y-2 text-center">
            <div className="mx-auto h-7 w-52 rounded-lg bg-slate-200" />
            <div className="mx-auto h-4 w-80 max-w-full rounded bg-slate-100" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="h-8 w-40 rounded-full bg-slate-200" />
            <div className="h-8 w-36 rounded-full bg-slate-100" />
            <div className="ml-auto h-8 w-44 rounded-full bg-slate-200" />
          </div>
          <div className="mt-3 overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <div className="h-16 bg-slate-50" />
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
              <div className="h-9 w-56 rounded-full bg-slate-100" />
              <div className="h-10 w-40 rounded-full bg-slate-200" />
            </div>
          </div>
          <div className="my-3 flex min-h-[65px] justify-center">
            <div className="h-[65px] w-[300px] max-w-full rounded-lg bg-slate-100" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="h-5 w-24 rounded bg-slate-200" />
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                <div className="h-4 w-32 rounded bg-slate-200" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
            <div className="hidden min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 lg:block">
              <div className="flex items-center gap-2.5">
                <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                <div className="h-4 w-32 rounded bg-slate-200" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
      </section>
    ),
  },
);

export function HomePlaygroundDeferred({
  initialEntries,
  initialVotes = {},
  headingId = 'home-playground-heading',
  turnstileSiteKey = '',
}: {
  initialEntries: CatalogIndexEntry[];
  initialVotes?: Record<string, number>;
  headingId?: string;
  turnstileSiteKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) return;
    let cancelled = false;
    const load = () => {
      if (!cancelled) setShouldLoad(true);
    };

    const node = ref.current;
    let observer: IntersectionObserver | null = null;
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            load();
            observer?.disconnect();
          }
        },
        { rootMargin: '900px 0px' },
      );
      observer.observe(node);
    } else {
      load();
    }

    // Idle fallback so anchor jumps to #llm-playground land on a live
    // playground even if the observer never fires. Safari < 26 has no
    // requestIdleCallback — fall back to a timer (mirrors DeferredGtag).
    let idleHandle: number | null = null;
    let isIdleCallback = false;
    if (typeof window.requestIdleCallback === 'function') {
      isIdleCallback = true;
      idleHandle = window.requestIdleCallback(load, { timeout: 8000 });
    } else {
      idleHandle = window.setTimeout(load, 4000);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (idleHandle !== null) {
        if (isIdleCallback) window.cancelIdleCallback(idleHandle);
        else window.clearTimeout(idleHandle);
      }
    };
  }, [shouldLoad]);

  return (
    <div ref={ref} className="min-h-[980px] md:min-h-[920px] xl:min-h-[880px]">
      {shouldLoad ? (
        <LLMPlayground
          initialEntries={initialEntries}
          initialVotes={initialVotes}
          headingId={headingId}
          turnstileSiteKey={turnstileSiteKey}
        />
      ) : (
        <section aria-labelledby={headingId} className="mx-auto w-full max-w-5xl space-y-8">
          <div className="space-y-4 px-1 pt-1">
            <div className="mx-auto max-w-3xl text-center">
              <h2
                id={headingId}
                className="text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
              >
                LLM Playground
              </h2>
              <p className="mx-auto mt-1 max-w-2xl text-balance text-xs leading-relaxed text-slate-600 sm:text-sm">
                Test and compare up to 4 models side-by-side in one thread
              </p>
            </div>
            <div aria-hidden="true" className="mt-4 flex flex-wrap items-center gap-2">
              <div className="h-8 w-40 rounded-full bg-slate-200" />
              <div className="h-8 w-36 rounded-full bg-slate-100" />
              <div className="ml-auto h-8 w-44 rounded-full bg-slate-200" />
            </div>
            <div aria-hidden="true" className="mt-3 overflow-hidden rounded-3xl border border-slate-200 bg-white">
              <div className="h-16 bg-slate-50" />
              <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
                <div className="h-9 w-56 rounded-full bg-slate-100" />
                <div className="h-10 w-40 rounded-full bg-slate-200" />
              </div>
            </div>
            <div aria-hidden="true" className="my-3 flex min-h-[65px] justify-center">
              <div className="h-[65px] w-[300px] max-w-full rounded-lg bg-slate-100" />
            </div>
          </div>
          <div aria-hidden="true" className="space-y-3">
            <div className="h-5 w-24 rounded bg-slate-200" />
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex items-center gap-2.5">
                  <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                  <div className="h-4 w-32 rounded bg-slate-200" />
                </div>
                <div className="mt-4 space-y-2">
                  <div className="h-3 w-3/4 rounded bg-slate-100" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                </div>
              </div>
              <div className="hidden min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 lg:block">
                <div className="flex items-center gap-2.5">
                  <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                  <div className="h-4 w-32 rounded bg-slate-200" />
                </div>
                <div className="mt-4 space-y-2">
                  <div className="h-3 w-3/4 rounded bg-slate-100" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                </div>
              </div>
            </div>
          </div>
          <p className="text-center text-sm text-slate-500">Loading the playground as you scroll…</p>
        </section>
      )}
    </div>
  );
}
