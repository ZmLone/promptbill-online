import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getActivelyTrackedCatalogModels, type CatalogModel } from '../../lib/catalog';
import { SiteShell } from '../../components/SiteShell';
import { JsonLd } from '../../components/JsonLd';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Best Open-Weight LLMs — Scores & API Price';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription('Open-weight models tracked on PromptBill with benchmark scores, API pricing per 1M tokens, context windows, and throughput where recorded.');

export const metadata: Metadata = pageMetadata({ title: 'Best Open-Weight LLMs — Scores & API Price', description: 'Open-weight models tracked on PromptBill with benchmark scores, API pricing per 1M tokens, context windows, and throughput where recorded.', path: '/best-open-weight-llms' });

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

export default function Page() {
  const openModels: CatalogModel[] = getActivelyTrackedCatalogModels()
    .filter((m) => m.license === 'Open' && m.modality === 'text' && m.pricingUnit === 'per_1m_tokens')
    .sort((a, b) => compareNullableDesc(a.score, b.score));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        url: 'https://promptbill.online/best-open-weight-llms',
        name: FULL_TITLE,
        description: PAGE_DESC,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        mainEntity: { '@id': 'https://promptbill.online/best-open-weight-llms#itemlist' },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/best-open-weight-llms#itemlist',
        numberOfItems: openModels.length,
        itemListElement: openModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online/' },
          { '@type': 'ListItem', position: 2, name: 'Best Open-Weight LLMs', item: 'https://promptbill.online/best-open-weight-llms' },
        ],
      },
    ],
  };

  return (
    <SiteShell
      title="Best Open-Weight LLMs"
      subtitle="promptbill.online/best-open-weight-llms · Verified Open-Weight License Filter"
    
      currentPath="/best-open-weight-llms"
    >
      <JsonLd data={jsonLd} />
      {openModels.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700 space-y-2">
          <p className="font-semibold text-slate-900">
            No models currently have a verified Open license flag in the catalog snapshot.
          </p>
          <p className="text-xs text-slate-600">
            License metadata is set to <code className="font-mono">N/A</code> until verified rather than guessed. View all tracked models on{' '}
            <Link href="/models" className="font-semibold text-emerald-800 underline">
              /models
            </Link>{' '}
            or check{' '}
            <Link href="/leaderboard" className="font-semibold text-emerald-800 underline">
              /leaderboard
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto table-scroll-x rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <caption className="sr-only">
              Open-weight LLMs ranked by benchmark score, coding score, API price per 1M tokens, and speed
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/90 text-xs font-semibold text-slate-700">
                <th scope="col" className="py-3 px-3.5">Model</th>
                <th scope="col" className="py-3 px-3">Score</th>
                <th scope="col" className="py-3 px-3">Coding (CO)</th>
                <th scope="col" className="py-3 px-3">Official Price (In / Out)</th>
                <th scope="col" className="py-3 px-3.5 text-right">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {openModels.map((m, idx) => (
                <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                  <th scope="row" className="py-3 px-3.5 font-normal text-left">
                    <Link
                      href={`/models/${m.slug}`}
                      className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                    >
                      {m.name}
                    </Link>
                    <div className="text-xs text-slate-600">{m.provider}</div>
                  </th>
                  <td className="py-3 px-3 font-mono font-bold text-slate-900">
                    {m.score !== null ? m.score.toFixed(1) : 'N/A'}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-800">
                    {m.co !== null ? m.co : 'N/A'}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-800">
                    {m.inputPer1M !== null && m.outputPer1M !== null
                      ? `$${m.inputPer1M.toFixed(2)} / $${m.outputPer1M.toFixed(2)}`
                      : 'N/A'}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono font-semibold text-slate-800">
                    {m.tokPerSec !== null ? `${m.tokPerSec.toLocaleString('en-US')} tok/s` : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SiteShell>
  );
}
