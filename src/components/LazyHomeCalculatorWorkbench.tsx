import dynamic from 'next/dynamic';

/**
 * @deprecated Homepage Top-10 calculator removed. Kept as a compatibility
 * shim that lazy-loads the Community Voting + Try Model Playground so any
 * stale import still resolves without reintroducing the curated Top-10.
 */
const HomeCommunityPlayground = dynamic(
  () => import('./HomeCommunityPlayground').then((mod) => mod.HomeCommunityPlayground),
  {
    ssr: true,
    loading: () => (
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-700">
        Loading community voting and playground…
      </section>
    ),
  },
);

export const LazyHomeCalculatorWorkbench = HomeCommunityPlayground;
export const LazyHomeCommunityPlayground = HomeCommunityPlayground;
export default HomeCommunityPlayground;
