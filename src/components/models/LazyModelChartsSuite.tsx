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
      <div className="rounded-xl border border-stone-200 bg-white px-5 py-10 text-sm text-stone-500">
        Loading charts and cost model...
      </div>
    ),
  },
);

export const LazyModelChartsSuite = ModelChartsSuite;
export default ModelChartsSuite;
