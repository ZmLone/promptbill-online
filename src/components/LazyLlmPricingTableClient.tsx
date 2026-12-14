import dynamic from 'next/dynamic';

/**
 * Code-split pricing table for /pricing and /pricing/cheapest-models: the
 * hero (heading + summary) is server-rendered and paints instantly;
 * only the table's interactivity is deferred to its own chunk.
 */
const LlmPricingTableClient = dynamic(
  () => import('./LlmPricingTableClient').then((mod) => mod.LlmPricingTableClient),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-5">
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="h-10 w-full rounded-sm bg-slate-100 lg:col-span-2" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 w-full rounded-sm bg-slate-100" />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-8 w-20 rounded-sm bg-slate-100" />
            ))}
          </div>
          <div className="h-4 w-48 rounded bg-slate-200" />
        </div>
        {/* Row-for-row mirror of LlmPricingTableClient: same h-14 rows,
            two-line model cell, and px-4/py-3 padding, so the SSR
            skeleton and the hydrated table occupy identical height. */}
        <div className="overflow-hidden border border-slate-300 bg-white">
          <div className="border-b border-slate-300 bg-slate-100 py-3 px-4 text-xs font-semibold text-transparent">Model</div>
          {Array.from({ length: 25 }).map((_, i) => (
            <div key={i} className={`flex h-14 items-center gap-3 border-b border-slate-200 px-4 ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
              <div className="h-5 w-5 shrink-0 rounded-[5px] bg-slate-100" />
              <div className="space-y-1">
                <div className="h-4 w-44 max-w-[40%] rounded bg-slate-200" />
                <div className="h-3 w-32 rounded bg-slate-100" />
              </div>
              <div className="ml-auto h-4 w-16 rounded bg-slate-100" />
              <div className="hidden h-4 w-16 rounded bg-slate-100 sm:block" />
              <div className="h-4 w-16 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-500">Loading pricing table...</p>
      </div>
    ),
  },
);

export const LazyLlmPricingTableClient = LlmPricingTableClient;
export default LlmPricingTableClient;
