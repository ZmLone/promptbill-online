import React from 'react';

/**
 * Shared skeleton shown INSTANTLY while a dynamic route's server
 * payload is in flight (Next <Suspense> loading boundary). This is
 * the other half of "accept the click, fake load": instead of the
 * previous page sitting dead until the server responds, the click
 * immediately swaps to this shell-shaped placeholder, then the real
 * content replaces it. Pure CSS pulse, no JS, respects reduced
 * motion via motion-reduce:animate-none.
 */
export function RouteSkeleton({ variant = 'table' }: { variant?: 'table' | 'playground' | 'compare' }) {
  if (variant === 'playground') {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading playground">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
            ))}
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="h-40 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
            <div className="h-24 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'compare') {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading comparison">
        <div className="h-9 w-72 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
          ))}
        </div>
        <div className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
            <div className="h-4 w-40 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="ml-auto h-4 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="h-4 w-16 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}
