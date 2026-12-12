import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels, type CatalogModel } from '../../lib/catalog';
import { SiteShell } from '../../components/SiteShell';
import { JsonLd } from '../../components/JsonLd';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Lowest-Cost LLMs for Classification & High-Volume Tasks';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Compare models ordered by combined input and output API price per 1M tokens along with benchmark scores and throughput.'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: 'https://promptbill.online/cheapest-llms-for-classification',
  },
  openGraph: {
    title: FULL_TITLE,
    description: PAGE_DESC,
    url: 'https://promptbill.online/cheapest-llms-for-classification',
    siteName: 'PromptBill',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: PAGE_DESC,
  },
};

function combinedRate(m: CatalogModel): number | null {
  if (
    typeof m.inputPer1M !== 'number' ||
    !Number.isFinite(m.inputPer1M) ||
    typeof m.outputPer1M !== 'number' ||
    !Number.isFinite(m.outputPer1M)
  ) {
    return null;
  }
  return m.inputPer1M + m.outputPer1M;
}

export default function Page() {
  const list: CatalogModel[] = [...getIncludedCatalogModels()]
    .sort((a, b) => {
      const rateA = combinedRate(a);
      const rateB = combinedRate(b);
      if (rateA === null && rateB === null) return 0;
      if (rateA === null) return 1;
      if (rateB === null) return -1;
      return rateA - rateB;
    });

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        url: 'https://promptbill.online/cheapest-llms-for-classification',
        name: FULL_TITLE,
        description: PAGE_DESC,
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        publisher: { '@id': 'https://promptbill.online/#organization' },
        mainEntity: { '@id': 'https://promptbill.online/cheapest-llms-for-classification#itemlist' },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/cheapest-llms-for-classification#itemlist',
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
          { '@type': 'ListItem', position: 2, name: 'Cheapest LLMs for Classification', item: 'https://promptbill.online/cheapest-llms-for-classification' },
        ],
      },
    ],
  };

  return (
    <SiteShell
      title="Lowest-Cost LLMs for Classification & High-Volume Workloads"
      subtitle="promptbill.online/cheapest-llms-for-classification · Sorted by Official In + Out Rate"
    
      currentPath="/cheapest-llms-for-classification"
    >
      <JsonLd data={jsonLd} />
      <div className="space-y-4">
        <p data-geo-summary="true" className="text-xs sm:text-sm text-slate-700">
          Sorted from lowest to highest combined official API input + output rate per 1M tokens. Task suitability and accuracy depend on your specific classification prompts and labels.
        </p>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <caption className="sr-only">
              LLMs sorted by lowest combined input and output API price per 1M tokens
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
                    {m.tokPerSec !== null ? `${m.tokPerSec} tok/s` : 'N/A'}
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
