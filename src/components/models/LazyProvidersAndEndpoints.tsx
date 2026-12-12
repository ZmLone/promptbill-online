import dynamic from 'next/dynamic';

/** Below-the-fold providers/endpoints section as its own chunk. */
const ProvidersAndEndpoints = dynamic(
  () => import('./ProvidersAndEndpoints').then((mod) => mod.ProvidersAndEndpoints),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-stone-200 bg-white px-5 py-10 text-sm text-stone-500">
        Loading providers and endpoints...
      </div>
    ),
  },
);

export const LazyProvidersAndEndpoints = ProvidersAndEndpoints;
export default ProvidersAndEndpoints;
