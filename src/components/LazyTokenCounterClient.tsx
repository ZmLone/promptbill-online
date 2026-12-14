import dynamic from 'next/dynamic';

/** Code-split tokenizer tool: keeps its JS off the initial route bundle. */
const TokenCounterClient = dynamic(
  () => import('./TokenCounterClient').then((mod) => mod.default),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="h-4 w-2/3 max-w-md rounded bg-emerald-100" />
            <div className="h-3 w-1/2 rounded bg-emerald-50" />
          </div>
          <div className="min-h-[180px] rounded-xl border border-slate-300 bg-slate-50" />
          <div className="flex flex-wrap gap-2">
            <div className="h-9 w-24 rounded-full bg-slate-100" />
            <div className="h-9 w-28 rounded-full bg-slate-100" />
          </div>
        </div>
        <div className="min-h-[240px] overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="h-10 border-b border-slate-200 bg-slate-50" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-11 items-center gap-3 border-b border-slate-100 px-4">
              <div className="h-4 w-40 rounded bg-slate-200" />
              <div className="ml-auto h-4 w-16 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-500">Loading token counter...</p>
      </div>
    ),
  },
);

export const LazyTokenCounterClient = TokenCounterClient;
export default TokenCounterClient;
