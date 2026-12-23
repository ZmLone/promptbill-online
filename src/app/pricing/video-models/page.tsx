import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { modelSupportsModality, pricingUnitLabel } from '../../../lib/modelTypes';
import { PricingSectionNav } from '../../../components/PricingSectionNav';
import { PricingHighlights } from '../../../components/PricingHighlights';
import { SiteShell } from '../../../components/SiteShell';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { JsonLd } from '../../../components/JsonLd';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'Video Model API Pricing — Billing Units';
const DESCRIPTION =
  'Compare catalog pricing and billing units for models with video understanding or generation capabilities, with live per-unit rates on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'Video Model API Pricing — Billing Units', description: 'Compare catalog pricing and billing units for models with video understanding or generation capabilities, with live per-unit rates on PromptBill.', path: '/pricing/video-models' });

function fmtRate(value: number | null): string {
  return typeof value === 'number' && Number.isFinite(value) ? `$${value.toFixed(4)}` : 'N/A';
}

export default function Page() {
  const videoModels = getIncludedCatalogModels().filter((model) =>
    modelSupportsModality(model, 'video'),
  );

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${BASE_URL}/pricing/video-models#webpage`,
        url: `${BASE_URL}/pricing/video-models`,
        name: `${TITLE} | PromptBill`,
        description: DESCRIPTION,
        isPartOf: { '@id': `${BASE_URL}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          { '@type': 'ListItem', position: 3, name: 'Video Models', item: `${BASE_URL}/pricing/video-models` },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'Video Model API Pricing',
        numberOfItems: videoModels.length,
        itemListElement: videoModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider})`,
        })),
      },
    ],
  };

  return (
    <SiteShell currentPath="/pricing" hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="mx-auto max-w-6xl space-y-8 pb-12">
        <PricingSectionNav active="video-models" />
        <header data-pricing-hero="true" className="mx-auto max-w-3xl space-y-3 text-center">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600">
            PromptBill · Video Model Catalog
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Video Model Pricing
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Video-capable models with catalog input and output rates shown in each model&apos;s
            native pricing unit. Missing rates remain N/A rather than being inferred.
          </p>
          <p className="text-xs text-slate-700">
            {videoModels.length} Active Video-Capable Models ·{' '}
            <Link href="/tools/video-cost-calculator" className="font-semibold text-teal-800 underline">
              Open Video Generation Cost Calculator
            </Link>
          </p>
        </header>

        <PricingHighlights models={videoModels} />

        <div className="overflow-x-auto table-scroll-x border border-slate-300 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-xs font-semibold text-slate-800">
                <th scope="col" className="px-4 py-3">Model</th>
                <th scope="col" className="px-4 py-3">Provider</th>
                <th scope="col" className="px-4 py-3 text-right">Input Rate</th>
                <th scope="col" className="px-4 py-3 text-right">Output Rate</th>
                <th scope="col" className="px-4 py-3 text-right">Pricing Unit</th>
                <th scope="col" className="px-4 py-3 text-right">Benchmark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {videoModels.map((model, index) => (
                <tr
                  key={model.id}
                  className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                >
                  <th scope="row" className="px-4 py-3 text-left font-sans font-semibold text-slate-950">
                    <Link href={`/models/${model.slug}`} className="underline-offset-2 hover:underline">
                      {model.name}
                    </Link>
                  </th>
                  <td className="px-4 py-3 font-sans text-xs text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <ProviderLogo
                        provider={model.provider}
                        providerSlug={model.providerSlug}
                        modelId={model.id}
                        modelName={model.name}
                        modelSlug={model.slug}
                        size="sm"
                      />
                      {model.provider}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtRate(model.inputPer1M)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmtRate(model.outputPer1M)}</td>
                  <td className="px-4 py-3 text-right font-sans text-xs text-slate-700">
                    {pricingUnitLabel(model.pricingUnit)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-700">
                    {model.score === null ? 'Unbenchmarked' : model.score.toFixed(1)}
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
