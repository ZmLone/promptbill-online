import type { Metadata } from 'next';
import Link from 'next/link';
import { getActiveModels, type CatalogModel } from '@/lib/catalog';

export const metadata: Metadata = {
  title: 'Fastest LLMs (Tokens Per Second) — Speed, Pricing & Benchmarks',
  description:
    'Compare the fastest LLM APIs ranked by output generation speed (tokens per second), token pricing per 1M tokens, context windows, and benchmark scores.',
  alternates: {
    canonical: 'https://promptbill.online/fastest-llms-tokens-per-second',
  },
};

function compareNullableDesc(a?: number | null, b?: number | null): number {
  const hasA = typeof a === 'number' && Number.isFinite(a);
  const hasB = typeof b === 'number' && Number.isFinite(b);
  if (!hasA && !hasB) return 0;
  if (!hasA) return 1;
  if (!hasB) return -1;
  return b - a;
}

export default function FastestLlmsTokensPerSecondPage() {
  const list: CatalogModel[] = [...getActiveModels()].sort((a, b) =>
    compareNullableDesc(a.tokPerSec ?? null, b.tokPerSec ?? null)
  );

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <header className="max-w-3xl space-y-3 mb-10">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          Fastest LLMs (Tokens Per Second)
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Compare models ranked by output generation speed (tok/s), benchmark scores, and per-1M
          token pricing.
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Speed (tok/s)</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Input / 1M</th>
              <th className="px-4 py-3">Output / 1M</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {list.map((model, index) => (
              <tr key={model.slug} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">#{index + 1}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  <Link href={`/models/${model.slug}`} className="hover:underline">
                    {model.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{model.provider}</td>
                <td className="px-4 py-3 font-mono font-bold text-slate-900">
                  {typeof model.tokPerSec === 'number' && Number.isFinite(model.tokPerSec)
                    ? `${Math.round(model.tokPerSec)} tok/s`
                    : 'N/A'}
                </td>
                <td className="px-4 py-3 font-mono text-slate-900">
                  {typeof model.score === 'number' && Number.isFinite(model.score)
                    ? model.score.toFixed(1)
                    : 'N/A'}
                </td>
                <td className="px-4 py-3 font-mono text-slate-900">
                  {typeof model.inputPer1M === 'number' && Number.isFinite(model.inputPer1M)
                    ? `$${model.inputPer1M.toFixed(2)}`
                    : 'N/A'}
                </td>
                <td className="px-4 py-3 font-mono text-slate-900">
                  {typeof model.outputPer1M === 'number' && Number.isFinite(model.outputPer1M)
                    ? `$${model.outputPer1M.toFixed(2)}`
                    : 'N/A'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
