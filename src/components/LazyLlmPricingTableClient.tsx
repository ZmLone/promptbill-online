import dynamic from 'next/dynamic';

/**
 * Code-split pricing table for /pricing and /pricing/cheapest-models: the
 * hero (h1 + data-geo-summary) is server-rendered and paints instantly;
 * only the table's interactivity is deferred to its own chunk.
 */
const LlmPricingTableClient = dynamic(
  () => import('./LlmPricingTableClient').then((mod) => mod.LlmPricingTableClient),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading pricing table...
      </div>
    ),
  },
);

export const LazyLlmPricingTableClient = LlmPricingTableClient;
export default LlmPricingTableClient;
