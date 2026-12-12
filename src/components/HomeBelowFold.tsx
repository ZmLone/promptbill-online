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

// ParetoFrontierChart intentionally not rendered on the homepage:
// the slim Top-10 shortlist in the calculator above already covers
// price-vs-quality. The chart component remains available for other pages.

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
    // Slim index from catalogClient (models-index.json); module-cached, so
    // this resolves immediately once the calculator above the fold fetched it.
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
    <div ref={ref}>
      {shouldLoad && entries && entries.length > 0 ? (
        <ModelJobMatcher models={entries} />
      ) : (
        <div
          aria-hidden="true"
          className="min-h-32 rounded-xl border border-slate-200 bg-white/70 px-5 py-6 text-sm text-slate-500"
        >
          Task matcher loads as you scroll.
        </div>
      )}
    </div>
  );
}
