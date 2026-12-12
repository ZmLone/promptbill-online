import dynamic from 'next/dynamic';

/** Code-split price-history explorer: keeps its JS off the initial bundle. */
const PriceHistoryClient = dynamic(
  () => import('./PriceHistoryClient').then((mod) => mod.PriceHistoryClient),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading price history...
      </div>
    ),
  },
);

export const LazyPriceHistoryClient = PriceHistoryClient;
export default PriceHistoryClient;
