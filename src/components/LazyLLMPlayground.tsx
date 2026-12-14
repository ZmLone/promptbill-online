import dynamic from 'next/dynamic';

/** Code-split LLM playground (shared by /playground and the homepage embed). */
const LLMPlayground = dynamic(
  () => import('./LLMPlayground').then((mod) => mod.LLMPlayground),
  {
    ssr: true,
    loading: () => (
      <section aria-hidden="true" className="mx-auto w-full max-w-5xl space-y-8">
        <div className="space-y-4 px-1 pt-1">
          <div className="mx-auto h-9 w-56 max-w-full rounded-lg bg-slate-200" />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="h-8 w-40 rounded-full bg-slate-200" />
            <div className="h-8 w-36 rounded-full bg-slate-100" />
            <div className="ml-auto h-8 w-44 rounded-full bg-slate-200" />
          </div>
          <div className="mt-3 overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <div className="h-16 bg-slate-50" />
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
              <div className="h-9 w-56 rounded-full bg-slate-100" />
              <div className="h-10 w-40 rounded-full bg-slate-200" />
            </div>
          </div>
          <div className="my-3 flex min-h-[65px] justify-center">
            <div className="h-[65px] w-[300px] max-w-full rounded-lg bg-slate-100" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="h-5 w-24 rounded bg-slate-200" />
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                <div className="h-4 w-32 rounded bg-slate-200" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
            <div className="hidden min-h-[240px] rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 lg:block">
              <div className="flex items-center gap-2.5">
                <div className="h-5 w-5 rounded-[5px] bg-slate-200" />
                <div className="h-4 w-32 rounded bg-slate-200" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-3/4 rounded bg-slate-100" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
        <p className="text-center text-sm text-slate-500">Loading the LLM playground…</p>
      </section>
    ),
  },
);

export const LazyLLMPlayground = LLMPlayground;
export default LLMPlayground;
