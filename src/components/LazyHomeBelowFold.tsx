import dynamic from 'next/dynamic';

/** Below-the-fold home sections (task matcher) as their own chunk. */
const HomeBelowFold = dynamic(
  () => import('./HomeBelowFold').then((mod) => mod.HomeBelowFold),
  {
    ssr: true,
    loading: () => (
      <div className="min-h-32 rounded-xl border border-slate-200 bg-white/70 px-5 py-6 text-sm text-slate-500">
        Task matcher loads as you scroll.
      </div>
    ),
  },
);

export const LazyHomeBelowFold = HomeBelowFold;
export default HomeBelowFold;
