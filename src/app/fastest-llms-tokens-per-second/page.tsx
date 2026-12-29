import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getActivelyTrackedCatalogModels, type CatalogModel } from '../../lib/catalog';
import { EditorialShell, EditorialTable } from '@/components/editorial/EditorialShell';
import { JsonLd } from '../../components/JsonLd';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Fastest LLMs by Tokens Per Second (Tok/s)';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription('Compare models ordered by recorded tokens per second (tok/s), alongside benchmark scores, context windows, and official API pricing per 1M tokens.');

export const metadata: Metadata = pageMetadata({ title: 'Fastest LLMs by Tokens Per Second (Tok/s)', description: 'Compare models ordered by recorded tokens per second (tok/s), alongside benchmark scores, context windows, and official API pricing per 1M tokens.', path: '/fastest-llms-tokens-per-second' });

import { compareNullableMetric } from '../../lib/discoveryFoundation';

export default function Page() {
  const list: CatalogModel[] = getActivelyTrackedCatalogModels()
    .filter((m) => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens' && !m.isNonGenerative)
    .sort(
      (a, b) =>
        compareNullableMetric(a.tokPerSec, b.tokPerSec, 'desc') ||
        compareNullableMetric(a.score, b.score, 'desc') ||
        a.slug.localeCompare(b.slug),
    );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        url: 'https://promptbill.online/fastest-llms-tokens-per-second',
        name: FULL_TITLE,
        description: PAGE_DESC,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        mainEntity: { '@id': 'https://promptbill.online/fastest-llms-tokens-per-second#itemlist' },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/fastest-llms-tokens-per-second#itemlist',
        numberOfItems: list.length,
        itemListElement: list.slice(0, 50).map((m, idx) => ({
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
          { '@type': 'ListItem', position: 2, name: 'Fastest LLMs (Tok/s)', item: 'https://promptbill.online/fastest-llms-tokens-per-second' },
        ],
      },
    ],
  };

  return (
    <EditorialShell
      title="Fastest LLMs by Tokens Per Second"
      subtitle="promptbill.online/fastest-llms-tokens-per-second · Throughput & Provenance Notes"
    
      currentPath="/fastest-llms-tokens-per-second"
    >
      <JsonLd data={jsonLd} />
      <div className="space-y-4">
        <p data-page-summary="true" className="text-xs sm:text-sm text-slate-700">
          Ordered by recorded tokens per second (tok/s), with unmeasured models showing{' '}
          <strong className="font-semibold">N/A</strong> at the bottom. Speed varies by prompt length, concurrency, and endpoint hardware.
        </p>

        <EditorialTable label="Recorded throughput rankings">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <caption className="sr-only">
              LLMs ordered by output tokens per second with benchmark score, coding score, and official API price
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
              {list.map((m, idx) => (
                <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                  <th scope="row" className="py-3 px-3.5 font-normal text-left">
                    <Link prefetch={false}
                      href={`/models/${m.slug}`}
                      className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                    >
                      {m.name}
                    </Link>
                    <div className="text-xs text-slate-600">
                      {m.provider} · Speed: {m.speedProvenance.status}
                    </div>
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
        </EditorialTable>
      </div>
    </EditorialShell>
  );
}
