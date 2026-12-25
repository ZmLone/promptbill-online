import dynamic from 'next/dynamic';

/**
 * Below-the-fold model charts, split out of the /models/[slug] initial JS.
 * Memoizable (React.memo) and no longer awaited before first paint; the
 * surrounding static HTML (hero, pricing facts, FAQ) paints immediately.
 */
const ModelChartsSuite = dynamic(
  () => import('./ModelChartsSuite').then((mod) => mod.ModelChartsSuite),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-5">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <figure key={i} className="pb-card p-5 sm:p-6">
              <div className="space-y-2">
                <div className="pb-skeleton h-3 w-32" />
                <div className="pb-skeleton h-6 w-64 max-w-full" />
                <div className="pb-skeleton h-3 w-48 max-w-full" />
              </div>
              <div className="pb-skeleton mt-4 h-64 w-full" />
            </figure>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <figure key={i} className="pb-card p-5 sm:p-6">
              <div className="space-y-2">
                <div className="pb-skeleton h-3 w-32" />
                <div className="pb-skeleton h-6 w-64 max-w-full" />
              </div>
              <div className="mt-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, j) => (
                  <div key={j} className="flex items-center gap-3">
                    <div className="pb-skeleton h-4 w-32" />
                    <div className="pb-skeleton h-2.5 flex-1" />
                  </div>
                ))}
              </div>
            </figure>
          ))}
        </div>
        <p className="text-xs text-[var(--pb-ink-muted)]">Loading charts and cost model...</p>
      </div>
    ),
  },
);

export const LazyModelChartsSuite = ModelChartsSuite;
export default ModelChartsSuite;
