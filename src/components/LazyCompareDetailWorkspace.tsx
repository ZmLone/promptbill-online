import dynamic from 'next/dynamic';

/**
 * Code-split compare workspace for /compare/[slug]: the server page's hero
 * (h1 + verdict summary) renders instantly and the heavy interactive
 * workspace hydrates as its own chunk.
 */
const CompareDetailWorkspace = dynamic(
  () => import('./compare/CompareDetailWorkspace').then((mod) => mod.CompareDetailWorkspace),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="min-h-screen bg-[#fffbf5]">
        <div className="sticky top-[calc(4rem+var(--site-banner-offset))] z-30 border-b border-stone-200/80 bg-[#fffbf5]/95 lg:hidden">
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 px-3 py-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-11 w-24 shrink-0 rounded-full bg-stone-200" />
            ))}
          </div>
        </div>
        <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-8">
          <div className="space-y-4 rounded-3xl border border-stone-200/90 bg-white p-5 shadow-2xs sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-[7px] bg-stone-200" />
                <div className="h-5 w-44 rounded-full bg-stone-100" />
              </div>
              <div className="h-9 w-48 rounded-full bg-stone-100" />
            </div>
            <div className="h-10 w-2/3 max-w-md rounded-lg bg-stone-200" />
            <div className="space-y-2 rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-4 sm:p-6">
              <div className="h-4 w-11/12 rounded bg-stone-200" />
              <div className="h-4 w-3/4 rounded bg-stone-100" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-2 rounded-2xl border border-stone-200/90 bg-[#fffbf5] p-3.5">
                  <div className="h-3 w-16 rounded bg-stone-200" />
                  <div className="h-4 w-20 rounded bg-stone-200" />
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="min-h-[180px] rounded-2xl border border-stone-200 bg-[#fffbf5] p-5" />
            ))}
          </div>
          <p className="text-center text-sm text-stone-500">Loading comparison workspace...</p>
        </div>
      </div>
    ),
  },
);

export const LazyCompareDetailWorkspace = CompareDetailWorkspace;
export default CompareDetailWorkspace;
