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
      <section aria-hidden="true" className="scroll-mt-24 space-y-4">
        <div className="mx-auto max-w-3xl space-y-2 text-center">
          <div className="mx-auto h-3 w-44 rounded bg-slate-200" />
          <div className="mx-auto h-7 w-80 max-w-full rounded-lg bg-slate-200" />
          <div className="mx-auto h-4 w-[36rem] max-w-full rounded bg-slate-100" />
        </div>
        <div className="space-y-3 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="h-3 w-36 rounded bg-slate-200" />
              <div className="h-6 w-72 max-w-full rounded-lg bg-slate-200" />
            </div>
            <div className="h-7 w-28 rounded-full bg-slate-100" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-11 w-28 rounded-full bg-slate-100" />
            ))}
          </div>
          <div className="h-11 max-w-md rounded-xl bg-slate-100" />
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex min-h-[68px] flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3">
                <div className="h-4 w-9 shrink-0 rounded bg-slate-200" />
                <div className="h-10 w-10 shrink-0 rounded-full bg-white ring-1 ring-slate-200" />
                <div className="min-w-0 flex-1 basis-48 space-y-1.5">
                  <div className="h-4 w-40 max-w-full rounded bg-slate-200" />
                  <div className="h-3 w-56 max-w-full rounded bg-slate-100" />
                </div>
                <div className="h-4 w-14 rounded bg-slate-200" />
                <div className="h-11 w-20 rounded-full bg-slate-100" />
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-600">Loading community voting and playground…</p>
        </div>
      </section>
    ),
  },
);

export const LazyHomeCalculatorWorkbench = HomeCommunityPlayground;
export const LazyHomeCommunityPlayground = HomeCommunityPlayground;
export default HomeCommunityPlayground;
