'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { CatalogModel } from '../lib/catalog';

const HomeInteractiveHub = dynamic(
  () => import('./HomeInteractiveHub').then((mod) => mod.HomeInteractiveHub),
  {
    ssr: false,
    loading: () => (
      <div className="border-y border-slate-200 bg-white/70 px-4 py-8 text-xs text-slate-600 sm:text-sm">
        Loading interactive cost simulator…
      </div>
    ),
  }
);

export function DeferredHomeInteractiveHub({ models }: { models: CatalogModel[] }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '700px 0px' }
    );
    observer.observe(section);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sectionRef} className="scroll-mt-24">
      {shouldLoad ? (
        <HomeInteractiveHub models={models} />
      ) : (
        <div
          aria-label="Interactive cost simulator"
          className="min-h-48 border-y border-slate-200 bg-white/70 px-4 py-8 text-sm text-slate-600"
        >
          The interactive cost simulator loads as you scroll to it.
        </div>
      )}
    </div>
  );
}
