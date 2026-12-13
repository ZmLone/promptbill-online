import dynamic from 'next/dynamic';

/** Code-split LLM playground (shared by /playground and the homepage embed). */
const LLMPlayground = dynamic(
  () => import('./LLMPlayground').then((mod) => mod.LLMPlayground),
  {
    ssr: true,
    loading: () => (
      <section className="border-t border-slate-200 px-1 py-10 text-center text-sm text-slate-600">
        Loading the LLM playground…
      </section>
    ),
  },
);

export const LazyLLMPlayground = LLMPlayground;
export default LLMPlayground;
