import dynamic from 'next/dynamic';

/** Code-split LLM playground (shared by /playground and the homepage embed). */
const LLMPlayground = dynamic(
  () => import('./LLMPlayground').then((mod) => mod.LLMPlayground),
  {
    ssr: true,
    loading: () => (
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-sm text-slate-700">
        Loading the LLM playground…
      </section>
    ),
  },
);

export const LazyLLMPlayground = LLMPlayground;
export default LLMPlayground;
