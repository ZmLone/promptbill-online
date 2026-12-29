import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  getActivelyTrackedCatalogModels,
  getModelEvidenceProfile,
  type CatalogModel,
} from '../../lib/catalog';
import {
  compareNullableMetric,
  formatLicenseCategoryLabel,
  formatSelfHostabilityLabel,
} from '../../lib/discoveryFoundation';
import { formatTokenPrice } from '../../lib/formatPrice';
import { EditorialShell, EditorialTable } from '@/components/editorial/EditorialShell';
import { JsonLd } from '../../components/JsonLd';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'Best Open-Weight LLMs — Scores, Licenses & API Price';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Active open-weight text models verified under permissive or restricted open licenses, ranked by measured composite score with API pricing and self-hosting eligibility.',
);

export const metadata: Metadata = pageMetadata({
  title: 'Best Open-Weight LLMs — Scores & API Price',
  description: PAGE_DESC,
  path: '/best-open-weight-llms',
});

export default function Page() {
  const openModels: CatalogModel[] = getActivelyTrackedCatalogModels()
    .filter(
      (m) =>
        m.licenseInfo.isOpenWeightFilterEligible &&
        m.modality === 'text' &&
        m.pricingUnit === 'per_1m_tokens' &&
        !m.isNonGenerative,
    )
    .sort(
      (a, b) =>
        compareNullableMetric(a.score, b.score, 'desc') || a.slug.localeCompare(b.slug),
    );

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
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Best Open-Weight LLMs',
            item: 'https://promptbill.online/best-open-weight-llms',
          },
        ],
      },
    ],
  };

  return (
    <EditorialShell
      title="Best Open-Weight LLMs"
      subtitle="promptbill.online/best-open-weight-llms · Canonical Open-Weight & License Filter"
      currentPath="/best-open-weight-llms"
    >
      <JsonLd data={jsonLd} />
      <div className="space-y-4">
        <div
          data-page-summary="true"
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm text-slate-700 space-y-1"
        >
          <p>
            Lists active generative text models whose canonical license metadata confirms
            downloadable open weights, strictly distinguishing{' '}
            <strong>Open-Source (Permissive)</strong> licenses from{' '}
            <strong>Open-Weight (Restricted)</strong> terms. Models with missing or unknown licenses
            are excluded rather than guessed.
          </p>
          <p className="text-xs text-slate-600">
            Unmeasured benchmark scores appear at the bottom as <strong>N/A</strong> (never zero).
            Compare self-hosted GPU economics in the{' '}
            <Link
              href="/tools/self-hosting-calculator"
              className="font-semibold text-emerald-800 underline"
            >
              Self-Hosting Calculator
            </Link>
            .
          </p>
        </div>

        {openModels.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700 space-y-2">
            <p className="font-semibold text-slate-900">
              No models currently have a verified Open-Weight license classification in the catalog
              snapshot.
            </p>
          </div>
        ) : (
          <EditorialTable label="Open-weight model rankings">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs sm:text-sm">
              <caption className="sr-only">
                Open-weight LLMs ranked by measured composite score with canonical license category,
                self-hosting eligibility, API price per 1M tokens, and speed
              </caption>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/90 text-xs font-semibold text-slate-700">
                  <th scope="col" className="py-3 px-3.5">Model</th>
                  <th scope="col" className="py-3 px-3">License &amp; Self-Hosting</th>
                  <th scope="col" className="py-3 px-3">Score</th>
                  <th scope="col" className="py-3 px-3">Coding (CO)</th>
                  <th scope="col" className="py-3 px-3">API Price (In / Out)</th>
                  <th scope="col" className="py-3 px-3.5 text-right">Speed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {openModels.map((m, idx) => {
                  const ev = getModelEvidenceProfile(m);
                  return (
                    <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                      <th scope="row" className="py-3 px-3.5 font-normal text-left">
                        <Link prefetch={false}
                          href={`/models/${m.slug}`}
                          className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                        >
                          {m.name}
                        </Link>
                        <div className="text-xs text-slate-600">
                          <Link prefetch={false} href={`/providers/${m.providerSlug}`} className="hover:underline">
                            {m.provider}
                          </Link>{' '}
                          · Evidence: {ev.overallStatus} ({ev.overallConfidence})
                        </div>
                      </th>
                      <td className="py-3 px-3 text-xs text-slate-700">
                        <span className="block font-semibold text-slate-900">
                          {formatLicenseCategoryLabel(m.licenseInfo.category)}
                        </span>
                        <span className="block text-[11px] text-slate-600">
                          {m.licenseInfo.rawLicense ?? formatSelfHostabilityLabel(m.licenseInfo.selfHostable)}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        {m.score !== null ? m.score.toFixed(1) : 'N/A'}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800">
                        {m.co !== null ? m.co : 'N/A'}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-800">
                        {m.inputPer1M !== null && m.outputPer1M !== null
                          ? `${formatTokenPrice(m.inputPer1M)} / ${formatTokenPrice(m.outputPer1M)}`
                          : 'Unknown'}
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono text-slate-800">
                        {m.tokPerSec !== null ? `${m.tokPerSec} tok/s` : 'N/A'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </EditorialTable>
        )}
      </div>
    </EditorialShell>
  );
}
