import dynamic from 'next/dynamic';

/** Lazy/code-split homepage Community Voting + Try Model Playground. */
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

export const LazyHomeCommunityPlayground = HomeCommunityPlayground;
export default HomeCommunityPlayground;
