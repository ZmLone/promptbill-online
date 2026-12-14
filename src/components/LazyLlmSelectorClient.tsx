import dynamic from 'next/dynamic';

/** Code-split LLM selector tool: keeps its JS off the initial route bundle. */
const LlmSelectorClient = dynamic(
  () => import('./LlmSelectorClient').then((mod) => mod.LlmSelectorClient),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="min-h-[180px] rounded-xl border border-slate-200 bg-white p-4">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-3 h-10 w-full rounded-lg bg-slate-100" />
              <div className="mt-4 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
        <div className="min-h-[320px] rounded-xl border border-slate-200 bg-white p-4">
          <div className="h-5 w-56 rounded bg-slate-200" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 rounded-lg bg-slate-50" />
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-500">Loading model selector...</p>
      </div>
    ),
  },
);

export const LazyLlmSelectorClient = LlmSelectorClient;
export default LlmSelectorClient;
