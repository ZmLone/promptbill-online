import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getActivelyTrackedCatalogModels,
  getModelEvidenceProfile,
  getModelUseCaseProfile,
  type CatalogModel,
} from '../../lib/catalog';
import {
  compareNullableMetric,
  isVerifiedFreeTokenOffer,
} from '../../lib/discoveryFoundation';
import { formatTokenPrice } from '../../lib/formatPrice';
import { EditorialShell, EditorialTable } from '@/components/editorial/EditorialShell';
import { JsonLd } from '../../components/JsonLd';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Lowest-Cost LLMs for Classification Tasks';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Active text models ordered by estimated cost per 1,000 short classification calls (500 input / 100 output tokens), distinguishing verified free offers from paid and unknown pricing.',
);

export const metadata: Metadata = pageMetadata({
  title: 'Lowest-Cost LLMs for Classification Tasks',
  description: PAGE_DESC,
  path: '/cheapest-llms-for-classification',
});

// Shared short classification reference workload: 500 input / 100 output tokens per call
function costPer1kClassificationCalls(m: CatalogModel): number | null {
  if (
    m.pricingUnit !== 'per_1m_tokens' ||
    typeof m.inputPer1M !== 'number' ||
    !Number.isFinite(m.inputPer1M) ||
    typeof m.outputPer1M !== 'number' ||
    !Number.isFinite(m.outputPer1M)
  ) {
    return null;
  }
  return (500 * m.inputPer1M + 100 * m.outputPer1M) / 1000;
}

export default function Page() {
  const list: CatalogModel[] = getActivelyTrackedCatalogModels()
    .filter((m) => m.modality === 'text' && m.pricingUnit === 'per_1m_tokens')
    .sort(
      (a, b) =>
        compareNullableMetric(
          costPer1kClassificationCalls(a),
          costPer1kClassificationCalls(b),
          'asc',
        ) ||
        compareNullableMetric(a.score, b.score, 'desc') ||
        a.slug.localeCompare(b.slug),
    );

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
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Cheapest LLMs for Classification',
            item: 'https://promptbill.online/cheapest-llms-for-classification',
          },
        ],
      },
    ],
  };

  return (
    <EditorialShell
      title="Lowest-Cost LLMs for Classification & High-Volume Workloads"
      subtitle="promptbill.online/cheapest-llms-for-classification · Reference 500 in / 100 out Workload"
      currentPath="/cheapest-llms-for-classification"
    >
      <JsonLd data={jsonLd} />
      <div className="space-y-4">
        <div
          data-page-summary="true"
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm text-slate-700 space-y-1"
        >
          <p>
            Ordered by estimated USD cost per <strong>1,000 classification calls</strong> at a
            documented <strong>500 input / 100 output token</strong> mix using listed per-1M-token
            rates. Models with missing prices sort to the bottom as <strong>Unknown</strong> (never
            $0), while verified $0 free offers are labeled explicitly with rate-limit caveats.
          </p>
          <p className="text-xs text-slate-600">
            Low API cost does not guarantee classification accuracy—evaluate finalists on your own
            labeled dataset or filter by required structured output in the{' '}
            <Link
              href="/tools/llm-selector?task=classification&mix=short"
              className="font-semibold text-emerald-800 underline"
            >
              Intelligent Model Finder
            </Link>
            .
          </p>
        </div>

        <EditorialTable label="Classification workload estimates">
          <table className="w-full min-w-[740px] text-left border-collapse text-xs sm:text-sm">
            <caption className="sr-only">
              Active text LLMs sorted by estimated cost per 1,000 short classification calls
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/90 text-xs font-semibold text-slate-700">
                <th scope="col" className="py-3 px-3.5">Model</th>
                <th scope="col" className="py-3 px-3">Est. / 1,000 calls</th>
                <th scope="col" className="py-3 px-3">Rates (In / Out · $/1M)</th>
                <th scope="col" className="py-3 px-3">Score</th>
                <th scope="col" className="py-3 px-3.5 text-right">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {list.map((m, idx) => {
                const per1k = costPer1kClassificationCalls(m);
                const ev = getModelEvidenceProfile(m);
                const useCases = getModelUseCaseProfile(m);
                const isFree = isVerifiedFreeTokenOffer({
                  pricingUnit: m.pricingUnit,
                  inputPer1M: m.inputPer1M,
                  outputPer1M: m.outputPer1M,
                  pricingStatus: ev.fields.pricing.verificationStatus,
                });
                return (
                  <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                    <th scope="row" className="py-3 px-3.5 font-normal text-left">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                        >
                          {m.name}
                        </Link>
                        {useCases.verifiedUseCases.includes('classification') ? (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Classification
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-600">
                        <Link prefetch={false} href={`/providers/${m.providerSlug}`} className="hover:underline">
                          {m.provider}
                        </Link>{' '}
                        · Pricing: {ev.fields.pricing.verificationStatus}
                      </div>
                    </th>
                    <td className="py-3 px-3 font-mono font-bold text-slate-900">
                      {per1k === null
                        ? 'Unknown'
                        : per1k === 0 && isFree
                          ? '$0.00 (Free)'
                          : formatTokenPrice(per1k)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-800">
                      {m.inputPer1M !== null && m.outputPer1M !== null
                        ? `${formatTokenPrice(m.inputPer1M)} / ${formatTokenPrice(m.outputPer1M)}`
                        : 'Unknown'}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-800">
                      {m.score !== null ? m.score.toFixed(1) : 'N/A'}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono text-slate-800">
                      {m.isNonGenerative
                        ? 'Single-pass'
                        : m.tokPerSec !== null
                          ? `${m.tokPerSec} tok/s`
                          : 'N/A'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </EditorialTable>
      </div>
    </EditorialShell>
  );
}
