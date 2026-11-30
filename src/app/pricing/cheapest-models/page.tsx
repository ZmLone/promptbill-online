import type { Metadata } from 'next';
import Link from 'next/link';
import { getActiveModels, type CatalogModel } from '@/lib/catalog';

const BASE_URL = 'https://promptbill.online';

export const metadata: Metadata = {
  title: 'Cheapest LLM APIs — Lowest Input & Output Cost Per 1M Tokens',
  description:
    'Compare the cheapest LLM APIs ranked by input and output pricing per 1M tokens, benchmark scores, context windows, and throughput.',
  alternates: {
    canonical: `${BASE_URL}/pricing/cheapest-models`,
  },
};

function fmtRate(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `$${val.toFixed(2)}/1M`;
}

function fmtScore(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(1);
}

function effectiveCost(m: CatalogModel): number {
  const inCost =
    typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) ? m.inputPer1M : null;
  const outCost =
    typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) ? m.outputPer1M : null;
  if (inCost !== null && outCost !== null) return inCost + outCost * 2;
  if (inCost !== null) return inCost;
  if (outCost !== null) return outCost * 2;
  return Number.POSITIVE_INFINITY;
}

export default function CheapestModelsPage() {
  const models = getActiveModels()
    .filter(
      (m) =>
        (typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M)) ||
        (typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M))
    )
    .sort((a, b) => effectiveCost(a) - effectiveCost(b));

  const itemListElements = models.slice(0, 50).map((m, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    url: `${BASE_URL}/models/${m.slug}`,
    name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)}`,
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Cheapest LLM APIs by Token Cost',
    numberOfItems: models.length,
    itemListElement: itemListElements,
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="max-w-3xl space-y-3 mb-10">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          Cheapest LLM Models
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Active LLM APIs sorted by lowest token cost per 1M input and output tokens alongside
          benchmark scores.
        </p>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Model</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Input / 1M</th>
              <th className="px-4 py-3">Output / 1M</th>
              <th className="px-4 py-3">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {models.map((m, index) => (
              <tr key={m.slug} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs text-slate-500">#{index + 1}</td>
                <td className="px-4 py-3 font-semibold text-slate-900">
                  <Link href={`/models/${m.slug}`} className="hover:underline">
                    {m.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{m.provider}</td>
                <td className="px-4 py-3 font-mono text-slate-900">{fmtRate(m.inputPer1M)}</td>
                <td className="px-4 py-3 font-mono text-slate-900">{fmtRate(m.outputPer1M)}</td>
                <td className="px-4 py-3 font-mono text-slate-900">{fmtScore(m.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
