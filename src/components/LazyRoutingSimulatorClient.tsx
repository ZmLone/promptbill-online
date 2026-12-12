import dynamic from 'next/dynamic';

/** Code-split routing simulator: keeps its JS off the initial route bundle. */
const RoutingSimulatorClient = dynamic(
  () => import('./RoutingSimulatorClient').then((mod) => mod.default),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading routing simulator...
      </div>
    ),
  },
);

export const LazyRoutingSimulatorClient = RoutingSimulatorClient;
export default RoutingSimulatorClient;
