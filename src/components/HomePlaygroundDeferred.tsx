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
      <section className="border-t border-slate-200 px-1 py-10 text-center text-sm text-slate-600">
        Loading the LLM playground…
      </section>
    ),
  },
);

export function HomePlaygroundDeferred({
  initialEntries,
  headingId = 'home-playground-heading',
  turnstileSiteKey = '',
}: {
  initialEntries: CatalogIndexEntry[];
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
    <div ref={ref}>
      {shouldLoad ? (
        <LLMPlayground
          initialEntries={initialEntries}
          initialVotes={{}}
          headingId={headingId}
          turnstileSiteKey={turnstileSiteKey}
        />
      ) : (
        <section
          aria-labelledby={headingId}
          className="border-t border-slate-200 px-1 py-10 text-center"
        >
          <h2
            id={headingId}
            className="text-balance text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
          >
            LLM Playground
          </h2>
          <p className="mx-auto mt-1 max-w-2xl text-balance text-xs leading-relaxed text-slate-600 sm:text-sm">
            Test and compare up to 4 models side-by-side in one thread
          </p>
          <p className="mt-3 text-sm text-slate-500">Loading the playground as you scroll…</p>
        </section>
      )}
    </div>
  );
}
