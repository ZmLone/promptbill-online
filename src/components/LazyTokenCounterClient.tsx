import dynamic from 'next/dynamic';

/** Code-split tokenizer tool: keeps its JS off the initial route bundle. */
const TokenCounterClient = dynamic(
  () => import('./TokenCounterClient').then((mod) => mod.default),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading token counter...
      </div>
    ),
  },
);

export const LazyTokenCounterClient = TokenCounterClient;
export default TokenCounterClient;
