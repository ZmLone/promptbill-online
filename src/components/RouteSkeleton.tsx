'use client';

import React, { useEffect, useState } from 'react';

/**
 * Delayed skeleton for dynamic routes (Next loading boundary).
 *
 * Two non-interference rules:
 *  1. DELAY-BEFORE-SHOW: nothing renders for the first 200ms. Fast
 *     navigations therefore show NO skeleton at all (no flash, no
 *     layout jump) — the real page simply arrives.
 *  2. SHELL GHOST: when it does appear, it draws ghost header + tray
 *     chrome around the content blocks, because SiteShell lives
 *     inside each page — without this, navigating made the header
 *     and bottom tray vanish and pop back (the jarring behaviour).
 * Reduced-motion users get a static (non-pulsing) ghost.
 */
export function RouteSkeleton({ variant = 'table' }: { variant?: 'table' | 'playground' | 'compare' }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setShow(true), 200);
    return () => window.clearTimeout(t);
  }, []);

  if (!show) return null;

  const pulse = 'animate-pulse motion-reduce:animate-none';

  return (
    <div aria-busy="true" aria-label="Loading" className="pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12">
      {/* Ghost site header (mirrors the real h-16 sticky header, pushed
          below the server-rendered banner when one is showing). */}
      <div aria-hidden="true" className="sticky top-[var(--site-banner-offset)] z-30 border-b border-slate-200 bg-white/92">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className={`h-9 w-36 rounded-lg bg-slate-200 ${pulse}`} />
          <div className={`hidden h-10 w-72 rounded-full bg-slate-100 md:block ${pulse}`} />
          <div className={`h-9 w-40 rounded-lg bg-slate-200 ${pulse}`} />
        </div>
      </div>

      {variant === 'playground' ? (
        <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6">
          <div className={`mx-auto h-9 w-56 rounded-lg bg-slate-200 ${pulse}`} />
          <div className={`mx-auto h-4 w-80 max-w-full rounded bg-slate-100 ${pulse}`} />
          <div className="flex flex-wrap items-center gap-2">
            <div className={`h-8 w-40 rounded-full bg-slate-200 ${pulse}`} />
            <div className={`h-8 w-36 rounded-full bg-slate-100 ${pulse}`} />
            <div className={`ml-auto h-8 w-44 rounded-full bg-slate-200 ${pulse}`} />
          </div>
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <div className={`h-16 bg-slate-50 ${pulse}`} />
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
              <div className={`h-9 w-56 rounded-full bg-slate-100 ${pulse}`} />
              <div className={`h-10 w-40 rounded-full bg-slate-200 ${pulse}`} />
            </div>
          </div>
          <div className={`my-3 flex min-h-[65px] items-center justify-center rounded-lg bg-slate-100 ${pulse}`}>
            <div className="h-[65px] w-[300px] max-w-full" />
          </div>
          <div className="grid min-h-[1050px] gap-3 lg:grid-cols-2">
            <div className={`min-h-[320px] rounded-3xl border border-slate-200 bg-white p-4 sm:min-h-[360px] sm:p-5 ${pulse}`} />
            <div className={`hidden min-h-[320px] rounded-3xl border border-slate-200 bg-white p-4 sm:min-h-[360px] sm:p-5 lg:block ${pulse}`} />
          </div>
        </div>
      ) : variant === 'compare' ? (
        <div className="w-full pt-[calc(64px+var(--site-banner-offset))]">
          <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-8">
            <div className={`space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-8 ${pulse}`}>
              <div className={`h-10 w-2/3 max-w-md rounded-lg bg-stone-200 ${pulse}`} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className={`h-16 rounded-2xl bg-stone-100 ${pulse}`} />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={`min-h-[180px] rounded-2xl bg-stone-100 ${pulse}`} />
              ))}
            </div>
            <div className={`h-48 rounded-2xl bg-stone-100 ${pulse}`} />
            <div className={`h-48 rounded-2xl bg-stone-100 ${pulse}`} />
            <div className={`h-48 rounded-2xl bg-stone-100 ${pulse}`} />
            <div className={`h-48 rounded-2xl bg-stone-100 ${pulse}`} />
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6">
          <div className={`h-9 w-64 rounded-lg bg-slate-200 ${pulse}`} />
          <div className={`h-4 w-96 max-w-full rounded bg-slate-200 ${pulse}`} />
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
                <div className={`h-4 w-40 rounded bg-slate-200 ${pulse}`} />
                <div className={`ml-auto h-4 w-24 rounded bg-slate-200 ${pulse}`} />
                <div className={`h-4 w-16 rounded bg-slate-200 ${pulse}`} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ghost mobile tray (mirrors the real floating tray). */}
      <div aria-hidden="true" className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        <div className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] rounded-[28px] border border-slate-200 bg-slate-100/80 px-3 py-3">
          <div className="flex items-center gap-3">
            <div className={`h-12 flex-1 rounded-2xl bg-slate-200 ${pulse}`} />
            <div className={`h-14 flex-1 rounded-full bg-slate-300 ${pulse}`} />
            <div className={`h-12 flex-1 rounded-2xl bg-slate-200 ${pulse}`} />
          </div>
        </div>
      </div>
    </div>
  );
}
