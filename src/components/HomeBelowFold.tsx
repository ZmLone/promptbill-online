'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { loadCatalogIndex, type CatalogIndexEntry } from '../lib/catalogClient';

const ModelJobMatcher = dynamic(
  () => import('./ModelJobMatcher').then((mod) => mod.ModelJobMatcher),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-600">
        Loading task matcher…
      </div>
    ),
  },
);

const ParetoFrontierChart = dynamic(
  () => import('./ParetoFrontierChart').then((mod) => mod.ParetoFrontierChart),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-600">
        Loading price vs. quality frontier…
      </div>
    ),
  },
);

export function HomeBelowFold() {
  const ref = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [entries, setEntries] = useState<CatalogIndexEntry[] | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoad || entries) return;
    let cancelled = false;
    // Module-cached in catalogClient; the calculator above the fold already
    // triggered this fetch, so this resolves immediately in practice.
    loadCatalogIndex()
      .then((fresh) => {
        if (!cancelled) setEntries(fresh);
      })
      .catch(() => {
        if (!cancelled) setEntries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, entries]);

  return (
    <div ref={ref} className="space-y-10 sm:space-y-12">
      {shouldLoad && entries && entries.length > 0 ? (
        <>
          <ModelJobMatcher models={entries} />
          <ParetoFrontierChart models={entries} />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="min-h-40 rounded-xl border border-slate-200 bg-white/70 px-5 py-8 text-sm text-slate-500"
        >
          Task matcher and price–quality frontier load as you scroll.
        </div>
      )}
    </div>
  );
}
