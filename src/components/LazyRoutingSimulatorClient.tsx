import dynamic from 'next/dynamic';

/** Code-split routing simulator: keeps its JS off the initial route bundle. */
const RoutingSimulatorClient = dynamic(
  () => import('./RoutingSimulatorClient').then((mod) => mod.default),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="h-4 w-2/3 max-w-md rounded bg-emerald-100" />
            <div className="h-3 w-1/2 rounded bg-emerald-50" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="h-6 w-32 rounded bg-slate-200" />
              </div>
            ))}
          </div>
          <div className="h-3 w-64 rounded bg-slate-100" />
        </div>
        <div className="min-h-[240px] rounded-xl border border-slate-200 bg-white p-4">
          <div className="h-5 w-56 rounded bg-slate-200" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-50" />
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-500">Loading routing simulator...</p>
      </div>
    ),
  },
);

export const LazyRoutingSimulatorClient = RoutingSimulatorClient;
export default RoutingSimulatorClient;
