import dynamic from 'next/dynamic';

/** Code-split LLM selector tool: keeps its JS off the initial route bundle. */
const LlmSelectorClient = dynamic(
  () => import('./LlmSelectorClient').then((mod) => mod.LlmSelectorClient),
  {
    ssr: true,
    loading: () => (
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-500">
        Loading model selector...
      </div>
    ),
  },
);

export const LazyLlmSelectorClient = LlmSelectorClient;
export default LlmSelectorClient;
