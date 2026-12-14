import dynamic from 'next/dynamic';

/**
 * Below-the-fold model charts, split out of the /models/[slug] initial JS.
 * Memoizable (React.memo) and no longer awaited before first paint; the
 * surrounding static HTML (hero, pricing facts, FAQ) paints immediately.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModelChartsSuite = dynamic(
  () => import('./ModelChartsSuite').then((mod) => mod.ModelChartsSuite),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <figure key={i} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
              <div className="space-y-2">
                <div className="h-3 w-32 rounded bg-stone-200" />
                <div className="h-6 w-72 max-w-full rounded-lg bg-stone-200" />
                <div className="h-3 w-56 max-w-full rounded bg-stone-100" />
              </div>
              <div className="mt-4 h-64 w-full rounded-xl border border-stone-200/90 bg-stone-50/70" />
              <div className="mt-3 flex items-center justify-between">
                <div className="h-3 w-36 rounded bg-stone-100" />
                <div className="h-3 w-24 rounded bg-stone-100" />
              </div>
            </figure>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <figure key={i} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
              <div className="space-y-2">
                <div className="h-3 w-32 rounded bg-stone-200" />
                <div className="h-6 w-72 max-w-full rounded-lg bg-stone-200" />
                <div className="h-3 w-56 max-w-full rounded bg-stone-100" />
              </div>
              <div className="mt-4 space-y-2.5">
                {Array.from({ length: 5 }).map((_, j) => (
                  <div key={j} className="flex items-center gap-3">
                    <div className="h-4 w-32 rounded bg-stone-200" />
                    <div className="h-2.5 flex-1 rounded-full bg-stone-100" />
                  </div>
                ))}
              </div>
            </figure>
          ))}
        </div>
        <p className="text-sm text-stone-500">Loading charts and cost model...</p>
      </div>
    ),
  },
);

export const LazyModelChartsSuite = ModelChartsSuite;
export default ModelChartsSuite;
