import dynamic from 'next/dynamic';

/** Below-the-fold providers/endpoints section as its own chunk. */
const ProvidersAndEndpoints = dynamic(
  () => import('./ProvidersAndEndpoints').then((mod) => mod.ProvidersAndEndpoints),
  {
    ssr: true,
    loading: () => (
      <section aria-hidden="true" className="min-w-0 border-y border-stone-300/80 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <div className="h-3 w-24 rounded bg-stone-200" />
            <div className="h-8 w-64 max-w-full rounded-lg bg-stone-200" />
          </div>
          <div className="h-10 w-96 max-w-full rounded bg-stone-100" />
        </div>
        <div className="my-6 grid gap-4 border-y border-stone-200 bg-white/55 px-4 py-4 sm:grid-cols-[minmax(160px,1fr)_minmax(160px,1fr)_minmax(200px,1.4fr)] sm:items-end">
          <div className="space-y-1.5">
            <div className="h-3 w-28 rounded bg-stone-200" />
            <div className="h-10 w-full rounded-lg bg-stone-100" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-28 rounded bg-stone-200" />
            <div className="h-10 w-full rounded-lg bg-stone-100" />
          </div>
          <div className="h-10 rounded bg-stone-100" />
        </div>
        <div className="overflow-hidden rounded-sm border border-stone-200">
          <div className="h-10 border-b border-stone-300 bg-stone-50" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex h-[68px] items-center gap-3 border-b border-stone-200/80 px-4">
              <div className="h-4 w-36 rounded bg-stone-200" />
              <div className="h-6 w-28 rounded-full bg-stone-100" />
              <div className="h-4 w-44 rounded bg-stone-100" />
              <div className="ml-auto h-4 w-24 rounded bg-stone-200" />
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm text-stone-500">Loading providers and endpoints...</p>
      </section>
    ),
  },
);

export const LazyProvidersAndEndpoints = ProvidersAndEndpoints;
export default ProvidersAndEndpoints;
