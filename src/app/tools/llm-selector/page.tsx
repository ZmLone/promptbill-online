import { CalculatorGuideSection } from '@/components/CalculatorGuideSection';
import { getCalculatorGuide } from '@/lib/calculatorGuidesServer';
import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import { getIncludedCatalogModels } from '../../../lib/catalog';
import { buildLlmSelectorData } from '../../../lib/llmSelectorData';
import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { LazyLlmSelectorClient } from '../../../components/LazyLlmSelectorClient';
import { JsonLd } from '../../../components/JsonLd';
import { clampMetaDescription } from '../../../lib/seo';

const models = buildLlmSelectorData(getIncludedCatalogModels());
const PAGE_DESC = clampMetaDescription(
  'Match AI models to your workload using hard capability, modality, context, license, and budget constraints with transparent exclusions and trade-offs.'
);

export const metadata: Metadata = pageMetadata({ title: 'LLM Model Selector by Task, Price & Speed', description: PAGE_DESC, path: '/tools/llm-selector' });

export default function LlmSelectorPage() {
  const faqItems = [
    {
      q: 'How do I find an open-weight coding model?',
      a: 'Choose Coding and enable the open-weight filter. The coding shortlist requires a listed coding score of at least 76. Check the original license and weight release before deploying commercially.',
    },
    {
      q: 'Why does the cheapest model change when I switch workloads?',
      a: 'A model with inexpensive output can have costly input. Choose Documents to emphasize prompt costs or Writing to emphasize generation. Sort by lowest workload cost to compare both rates together.',
    },
    {
      q: 'What does the value score mean?',
      a: 'For a model scoring 80 with a cost of $4 per thousand calls, the value score is 20. This ratio measures benchmark points per dollar for the selected workload. It does not predict task success.',
    },
    {
      q: 'Why is a model missing from the results?',
      a: 'Positive minimum scores require a published score. Coding and reasoning filters require their own metrics, and models with a known context window smaller than the selected request are excluded. Set the minimum score to zero to include unscored models.',
    },
  ];

  const jsonLdGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: 'https://promptbill.online/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Tools',
            item: 'https://promptbill.online/tools',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'LLM Selector',
            item: 'https://promptbill.online/tools/llm-selector',
          },
        ],
      },
      {
        '@type': 'WebApplication',
        name: 'PromptBill Interactive LLM Selector',
        url: 'https://promptbill.online/tools/llm-selector',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        description: PAGE_DESC,
        publisher: { '@id': 'https://promptbill.online/#organization' },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <ToolWorkspace path="/tools/llm-selector"
      title="Interactive LLM Selector: Find the Best AI Model by Task, Price & Speed"
      description="Filter the catalog by workload, budget, benchmark and deployment requirements."
    >
      <JsonLd data={jsonLdGraph} />

      <div className="space-y-6">

        <LazyLlmSelectorClient models={models} />

        <article className="border-t border-slate-200 pt-6 text-sm text-slate-700">
          <h2 id="llm-cheat-sheet-heading" className="text-lg font-bold text-slate-900">How to read the shortlist</h2>
          <p className="mt-2 leading-relaxed">
            The coding tab requires 76 points on the coding benchmark. Reasoning requires 78 on its own benchmark.
            The speed filter starts at 150 tokens per second. Generation speed alone cannot predict the wait for the first token.
          </p>
          <p className="my-4 leading-relaxed">
            Start with the closest token mix and select a monthly volume. Check the finalists on a representative prompt
            before switching. Monthly estimates assume standard rates without cache or batch discounts.
          </p>
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Frequently Asked Questions About Choosing an LLM
            </h2>
            <div className="space-y-2">
              {faqItems.map((item) => (
                <details
                  key={item.q}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs sm:text-sm"
                >
                  <summary className="cursor-pointer font-semibold text-slate-900 min-h-[28px] flex items-center">
                    {item.q}
                  </summary>
                  <p className="mt-2 text-slate-700 leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </article>
      </div>
      <CalculatorGuideSection guide={getCalculatorGuide('llm-selector')} />
    </ToolWorkspace>
  );
}
