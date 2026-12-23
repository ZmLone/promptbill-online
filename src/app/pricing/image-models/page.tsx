import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { SiteShell } from '../../../components/SiteShell';
import { PricingSectionNav } from '../../../components/PricingSectionNav';
import { PricingHighlights } from '../../../components/PricingHighlights';
import { ProviderLogo } from '../../../components/ProviderLogo';
import { modelSupportsModality, pricingUnitLabel } from '../../../lib/modelTypes';

const BASE_URL = 'https://promptbill.online';
const TITLE = 'Image & Vision Model API Pricing per 1M';
const DESCRIPTION =
  'Review vision-capable and multimodal catalog models with per-1M token rates, per-image pricing, context windows, and benchmark scores on PromptBill.';

export const metadata: Metadata = pageMetadata({ title: 'Image & Vision Model API Pricing per 1M', description: 'Review vision-capable and multimodal catalog models with per-1M token rates, per-image pricing, context windows, and benchmark scores on PromptBill.', path: '/pricing/image-models' });

function fmtRate(val: number | null): string {
  return typeof val === 'number' && Number.isFinite(val) ? `$${val.toFixed(2)}` : 'N/A';
}

export default function Page() {
  const visionModels = getIncludedCatalogModels().filter((m) => modelSupportsModality(m, 'image'));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url: `${BASE_URL}/pricing/image-models`,
        name: TITLE,
        description: DESCRIPTION,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'LLM Pricing', item: `${BASE_URL}/pricing` },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Image Models',
            item: `${BASE_URL}/pricing/image-models`,
          },
        ],
      },
      {
        '@type': 'ItemList',
        name: 'Vision & Image-Capable Models',
        numberOfItems: visionModels.length,
        itemListElement: visionModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${BASE_URL}/models/${m.slug}`,
          name: `${m.name} (${m.provider}) — In ${fmtRate(m.inputPer1M)} / Out ${fmtRate(m.outputPer1M)} per 1M`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How are image and multimodal models priced on PromptBill?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Multimodal models that bill by token show verified or estimated per-1M input and output token rates, while dedicated per-image generation rates display N/A when not tracked in the current catalog snapshot.',
            },
          },
        ],
      },
    ],
  };

  return (
    <SiteShell currentPath="/pricing" hidePageHeader>
      <div className="max-w-6xl mx-auto space-y-8 pb-12">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <PricingSectionNav active="image-models" />
        <header data-pricing-hero="true" className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-600">
            PromptBill · Vision &amp; Multimodal Catalog
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950">
            Image &amp; Multimodal Model Pricing
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Multimodal and vision-capable models with normalized token rates and per-image rate status.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-800 tabular-nums">
            <span>{visionModels.length} Image-Capable Models</span>
            <span>Prices use each model&apos;s catalog unit</span>
            <span>
              Estimate spend:{' '}
              <Link href="/tools/image-cost-calculator" className="font-semibold text-teal-800 underline">
                Image Generation Cost Calculator
              </Link>
            </span>
            <span>Video models: <Link href="/pricing/video-models" className="underline">Video Pricing</Link></span>
          </div>
        </header>

        <PricingHighlights models={visionModels} />

        <div className="overflow-x-auto table-scroll-x border border-slate-300 bg-white">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-xs font-semibold text-slate-800">
                <th scope="col" className="py-3 px-4">Model</th>
                <th scope="col" className="py-3 px-4">Provider</th>
                <th scope="col" className="py-3 px-4 text-right">Input Price</th>
                <th scope="col" className="py-3 px-4 text-right">Output Price</th>
                <th scope="col" className="py-3 px-4 text-right">Context</th>
                <th scope="col" className="py-3 px-4 text-right">Per-Image Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono">
              {visionModels.map((m, idx) => (
                <tr
                  key={m.id}
                  className={`h-14 align-middle ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                >
                  <th scope="row" className="py-3 px-4 font-sans font-semibold text-left text-slate-950">
                    <Link href={`/models/${m.slug}`} className="hover:underline underline-offset-2">
                      {m.name}
                    </Link>
                  </th>
                  <td className="py-3 px-4 font-sans text-xs text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <ProviderLogo
                        provider={m.provider}
                        providerSlug={m.providerSlug}
                        modelId={m.id}
                        modelName={m.name}
                        modelSlug={m.slug}
                        size="sm"
                      />
                      {m.provider}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-950 tabular-nums">
                    <div>{fmtRate(m.inputPer1M)}</div>
                    <div className="text-[10px] text-slate-500">{pricingUnitLabel(m.pricingUnit)}</div>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-950 tabular-nums">
                    <div>{fmtRate(m.outputPer1M)}</div>
                    <div className="text-[10px] text-slate-500">{pricingUnitLabel(m.pricingUnit)}</div>
                  </td>
                  <td className="py-3 px-4 text-right text-slate-800 tabular-nums">
                    {m.contextWindow ?? 'N/A'}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-600 tabular-nums">
                    {m.pricingUnit === 'per_image' ? fmtRate(m.outputPer1M ?? m.inputPer1M) : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="border-t border-slate-200 pt-6 text-center max-w-2xl mx-auto space-y-2 text-xs text-slate-600">
          <h2 className="text-sm font-semibold text-slate-950">
            Multimodal Token vs. Per-Image Billing
          </h2>
          <p className="leading-relaxed">
            Vision-language models convert image inputs into tokens billed at standard per-1M rates. Dedicated per-image generation endpoints display N/A when not present in the catalog.{' '}
            <Link href="/methodology" className="underline underline-offset-2 text-slate-900 font-medium">
              Methodology
            </Link>
            .
          </p>
        </footer>
      </div>
    </SiteShell>
  );
}
