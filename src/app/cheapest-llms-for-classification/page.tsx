import type { Metadata } from 'next';
import Link from 'next/link';
import { getActiveModels, type CatalogModel } from '@/lib/catalog';

export const metadata: Metadata = {
  title: 'Cheapest LLMs for Classification — API Pricing, Benchmarks & Speed',
  description:
    'Compare low-cost LLMs for classification, structured tagging, and high-volume routing ranked by per-1M token pricing and benchmark scores.',
  alternates: {
    canonical: 'https://promptbill.online/cheapest-llms-for-classification',
  },
};

function effectiveInputCost(m: CatalogModel): number {
  const raw =
    typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M)
      ? m.inputPer1M
      : typeof m.cachedReadPer1M === 'number' && Number.isFinite(m.cachedReadPer1M)
      ? m.cachedReadPer1M
      : null;
  return raw ?? Number.POSITIVE_INFINITY;
}

export default function CheapestLlmsForClassificationPage() {
  const models = getActiveModels()
    .filter((m) => {
      const tags = Array.isArray(m.bestFor) ? m.bestFor.join(' ').toLowerCase() : '';
      const notes = typeof m.notes === 'string' ? m.notes.toLowerCase() : '';
      const hasPricing =
        typeof m.inputPer1M === 'number' || typeof m.outputPer1M === 'number';
      return (
        hasPricing &&
        (tags.includes('classif') ||
          tags.includes('extract') ||
          tags.includes('rout') ||
          tags.includes('tag') ||
          tags.includes('fast') ||
          tags.includes('cheap') ||
          notes.includes('classif') ||
          notes.includes('extract') ||
          notes.includes('rout') ||
          typeof m.score === 'number')
      );
    })
    .sort((a, b) => effectiveInputCost(a) - effectiveInputCost(b));

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <header className="max-w-3xl space-y-3 mb-10">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          Cheapest LLMs for Classification
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Compare low-cost models for classification, extraction, and high-throughput routing by
          input/output cost per 1M tokens and benchmark score.
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Input / 1M</th>
              <th className="px-4 py-3">Output / 1M</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {models.map((model, index) => {
              const scoreVal =
                typeof model.score === 'number' && Number.isFinite(model.score)
                  ? model.score.toFixed(1)
                  : 'N/A';
              const coVal =
                typeof model.subScores?.CO === 'number' && Number.isFinite(model.subScores.CO)
                  ? model.subScores.CO.toFixed(1)
                  : 'N/A';

              return (
                <tr key={model.slug} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">#{index + 1}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <Link href={`/models/${model.slug}`} className="hover:underline">
                      {model.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{model.provider}</td>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900" title={`CO: ${coVal}`}>
                    {scoreVal}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-900">
                    {typeof model.inputPer1M === 'number'
                      ? `$${model.inputPer1M.toFixed(2)}`
                      : 'N/A'}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-900">
                    {typeof model.outputPer1M === 'number'
                      ? `$${model.outputPer1M.toFixed(2)}`
                      : 'N/A'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
