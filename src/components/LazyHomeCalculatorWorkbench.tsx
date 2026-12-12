import dynamic from 'next/dynamic';

/**
 * Below-the-fold home calculator, split out of the homepage's initial JS.
 * The hero (h1 + data-geo-summary) is static server HTML and paints
 * immediately; this chunk loads after first paint.
 */
const HomeCalculatorWorkbench = dynamic(
  () => import('./HomeCalculatorWorkbench').then((mod) => mod.HomeCalculatorWorkbench),
  {
    ssr: true,
    loading: () => (
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading cost calculator...
      </section>
    ),
  },
);

export const LazyHomeCalculatorWorkbench = HomeCalculatorWorkbench;
export default HomeCalculatorWorkbench;
