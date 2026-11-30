import type { Metadata } from 'next';
import Link from 'next/link';
import { getActiveModels } from '@/lib/catalog';

export const metadata: Metadata = {
  title: 'Best LLMs for Coding — API Pricing, Benchmarks & Speed',
  description:
    'Compare top coding LLMs ranked by benchmark scores, token pricing per 1M tokens, context windows, and inference speed.',
  alternates: {
    canonical: 'https://promptbill.online/best-llms-for-coding',
  },
};

function compareNullable(a?: number | null, b?: number | null): number {
  const hasA = typeof a === 'number' && Number.isFinite(a);
  const hasB = typeof b === 'number' && Number.isFinite(b);
  if (!hasA && !hasB) return 0;
  if (!hasA) return 1;
  if (!hasB) return -1;
  return b - a;
}

export default function BestLlmsForCodingPage() {
  const models = getActiveModels()
    .filter((m) => {
      const tags = Array.isArray(m.bestFor) ? m.bestFor.join(' ').toLowerCase() : '';
      const notes = typeof m.notes === 'string' ? m.notes.toLowerCase() : '';
      const hasCodingSub =
        typeof m.subScores?.CO === 'number' || typeof m.subScores?.AG === 'number';
      return (
        hasCodingSub ||
        tags.includes('code') ||
        tags.includes('coding') ||
        tags.includes('agent') ||
        notes.includes('code') ||
        notes.includes('coding') ||
        typeof m.score === 'number'
      );
    })
    .sort((a, b) => {
      const byCo = compareNullable(a.subScores?.CO, b.subScores?.CO);
      if (byCo !== 0) return byCo;
      return compareNullable(a.score, b.score);
    });

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <header className="max-w-3xl space-y-3 mb-10">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          Best LLMs for Coding
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Compare coding benchmarks, overall model scores, per-1M token pricing, context windows,
          and generation throughput across active models.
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
            {models.map((model, index) => (
              <tr key={model.slug} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">#{index + 1}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  <Link href={`/models/${model.slug}`} className="hover:underline">
                    {model.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{model.provider}</td>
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
