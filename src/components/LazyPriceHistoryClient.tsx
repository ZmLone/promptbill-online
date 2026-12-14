import dynamic from 'next/dynamic';

/** Code-split price-history explorer: keeps its JS off the initial bundle. */
const PriceHistoryClient = dynamic(
  () => import('./PriceHistoryClient').then((mod) => mod.PriceHistoryClient),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-6">
        <div className="grid grid-cols-3 gap-4 py-7 text-center">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="mx-auto h-8 w-20 rounded bg-slate-200" />
              <div className="mx-auto h-3 w-28 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="h-11 border-b border-slate-200 bg-slate-50" />
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex h-12 items-center gap-3 border-b border-slate-100 px-4">
              <div className="h-4 w-40 max-w-[35%] rounded bg-slate-200" />
              <div className="ml-auto h-4 w-24 rounded bg-slate-100" />
              <div className="h-4 w-16 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-500">Loading price history...</p>
      </div>
    ),
  },
);

export const LazyPriceHistoryClient = PriceHistoryClient;
export default PriceHistoryClient;
