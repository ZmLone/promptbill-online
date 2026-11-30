import type { Metadata } from 'next';
import Link from 'next/link';
import { getActiveModels, type CatalogModel } from '@/lib/catalog';
import { SiteShell } from '@/components/SiteShell';
import { PricingSectionNav } from '@/components/PricingSectionNav';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'LLM API Pricing — Input & Output Cost Per 1M Tokens | PromptBill';
const DESCRIPTION =
  'Compare LLM API pricing per 1 million input and output tokens across OpenAI, Anthropic, Google, DeepSeek, Mistral, and more on PromptBill.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${BASE_URL}/pricing` },
  openGraph: {
    type: 'website',
    url: `${BASE_URL}/pricing`,
    siteName: 'PromptBill',
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary',
    title: TITLE,
    description: DESCRIPTION,
  },
};

function fmtRate(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  if (val > 0 && val < 0.01) return `$${val.toFixed(4)}/1M`;
  return `$${val.toFixed(2)}/1M`;
}

function fmtScore(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(1);
}

function fmtThroughput(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `${Math.round(val)} tok/s`;
}

function fmtContext(val?: number | string | null): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return 'N/A';
    const numericMatch = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*([kKmM])?$/);
    if (numericMatch) {
      const base = Number(numericMatch[1]);
      const unit = numericMatch[2]?.toLowerCase();
      if (Number.isFinite(base) && base > 0) {
        if (unit === 'm') return `${base}M`;
        if (unit === 'k') return `${Math.round(base)}K`;
        if (base >= 1_000_000) return `${(base / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
        if (base >= 1_000) return `${Math.round(base / 1_000)}K`;
      }
    }
    return trimmed;
  }
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'N/A';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K`;
  return String(val);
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

export default function PricingPage() {
  const models = getActiveModels()
    .filter(
      (m) =>
        (typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M)) ||
        (typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M))
    )
    .sort((a, b) => effectiveCost(a) - effectiveCost(b));

  const itemListElements = models.slice(0, 100).map((m, idx) => ({
    '@type': 'ListItem',
    position: idx + 1,
    url: `${BASE_URL}/models/${m.slug}`,
    name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)}`,
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing`,
        name: TITLE,
        description: DESCRIPTION,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'LLM API Token Pricing Comparison',
        numberOfItems: models.length,
        itemListElement: itemListElements,
      },
    ],
  };

  return (
    <SiteShell hidePageHeader>
      <div className="max-w-6xl mx-auto space-y-8 pb-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <PricingSectionNav active="overview" />

        <header className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600">
            PromptBill · Per-1M Token API Rates
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950">
            LLM API Pricing
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Compare official and cataloged input and output token rates per 1M tokens alongside
            benchmark scores, context windows, and generation throughput.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-800 tabular-nums">
            <span>{models.length} Priced Models</span>
            <span>Per-1M Token Rates (USD)</span>
            <span>Updated Catalog Snapshot</span>
          </div>
        </header>

        <div className="overflow-x-auto border border-slate-300 bg-white">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-xs font-semibold text-slate-800">
                <th scope="col" className="py-3 px-4">Model</th>
                <th scope="col" className="py-3 px-4">Provider</th>
                <th scope="col" className="py-3 px-4 text-right">Input / 1M</th>
                <th scope="col" className="py-3 px-4 text-right">Output / 1M</th>
                <th scope="col" className="py-3 px-4 text-right">Context</th>
                <th scope="col" className="py-3 px-4 text-right">Speed</th>
                <th scope="col" className="py-3 px-4 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {models.map((m, idx) => (
                <tr
                  key={m.slug || m.id || String(idx)}
                  className={`h-14 align-middle ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                >
                  <th scope="row" className="py-3 px-4 font-sans font-semibold text-left text-slate-950">
                    <Link href={`/models/${m.slug}`} className="hover:underline underline-offset-2">
                      {m.name}
                    </Link>
                  </th>
                  <td className="py-3 px-4 font-sans text-xs text-slate-700">{m.provider}</td>
                  <td className="py-3 px-4 text-right text-slate-950 tabular-nums">
                    {fmtRate(m.inputPer1M)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-950 tabular-nums">
                    {fmtRate(m.outputPer1M)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-800 tabular-nums">
                    {fmtContext(m.contextWindow)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-800 tabular-nums">
                    {fmtThroughput(m.tokPerSec)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-950 tabular-nums">
                    {fmtScore(m.score)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </SiteShell>
  );
}
