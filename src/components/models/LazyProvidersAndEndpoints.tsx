import dynamic from 'next/dynamic';

/** Below-the-fold providers/endpoints section as its own chunk. */
const ProvidersAndEndpoints = dynamic(
  () => import('./ProvidersAndEndpoints').then((mod) => mod.ProvidersAndEndpoints),
  {
    ssr: true,
    loading: () => (
      <section aria-hidden="true" className="pb-card min-w-0 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <div className="pb-skeleton h-3 w-28" />
            <div className="pb-skeleton h-7 w-72 max-w-full" />
          </div>
          <div className="pb-skeleton h-10 w-80 max-w-full" />
        </div>
        <div className="pb-panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="pb-skeleton h-3 w-24" />
              <div className="pb-skeleton h-10 w-full" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="pb-skeleton h-14 w-full" />
          ))}
        </div>
        <p className="text-xs text-[var(--pb-ink-muted)]">Loading providers and endpoints...</p>
      </section>
    ),
  },
);

export const LazyProvidersAndEndpoints = ProvidersAndEndpoints;
export default ProvidersAndEndpoints;
