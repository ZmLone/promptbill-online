import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteShell } from '../../components/SiteShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { ALL_MODELS } from '../../lib/catalog';
import { REGISTRY_SNAPSHOT } from '../../lib/modelRegistry';
import { formatCurrency } from '../../lib/pricingEngine';
import { clampMetaDescription } from '../../lib/seo';

const PAGE_TITLE = 'AI Models Directory & Workload Matcher';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Search and filter LLMs by task, benchmark score, API token price (USD/1M), context window, license, and output speed (tok/s).'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  keywords: [
    'LLM models directory',
    'which LLM is right for my job',
    'LLM API pricing per 1M tokens',
    'compare AI models',
    'open weight vs closed LLM',
    'PromptBill models',
  ],
  alternates: {
    canonical: 'https://promptbill.online/models',
  },
  openGraph: {
    title: FULL_TITLE,
    description: PAGE_DESC,
    url: 'https://promptbill.online/models',
    siteName: 'PromptBill',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: PAGE_DESC,
  },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
    'max-video-preview': -1,
  },
};

function resolveLatestSyncDate(): string {
  const dates: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const m of ALL_MODELS as any[]) {
    if (m.pricingProvenance?.lastVerified) dates.push(String(m.pricingProvenance.lastVerified));
    if (m.benchmarkProvenance?.lastVerified) dates.push(String(m.benchmarkProvenance.lastVerified));
  }
  dates.sort();
  if (dates.length > 0) return dates[dates.length - 1].slice(0, 10);
  return REGISTRY_SNAPSHOT.generatedMonthYear || new Date().toISOString().slice(0, 10);
}

export default function ModelsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeModels = (ALL_MODELS as any[]).filter((m) => !m.archived);
  const lastVerifiedIso = resolveLatestSyncDate();

  const faqItems = [
    {
      question: 'How do I choose the right LLM for my workload on PromptBill?',
      answer:
        'Enter your task, required context length (such as 256K or 1M tokens), output budget per 1M tokens, or hosting preference in the workload command bar on promptbill.online/models to rank top-fitting models with live pricing and speed comparisons.',
    },
    {
      question: 'Can I filter models by provider, license, pricing mode, and context window on the Models page?',
      answer:
        'Yes. The Models directory supports instant keyword search, one-click workload presets, a searchable provider multi-select dropdown, Open Weight, Verified Only, 1M+ Context, Prompt Caching, and Input-Only quick toggles, plus dynamic 1M Token, 3:1 Blended, and 10K Calls/Day pricing modes.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': 'https://promptbill.online/models#webpage',
        url: 'https://promptbill.online/models',
        name: FULL_TITLE,
        description: PAGE_DESC,
        dateModified: lastVerifiedIso,
        inLanguage: 'en-US',
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-facts="true"]'],
        },
        isPartOf: {
          '@type': 'WebSite',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: 'https://promptbill.online',
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Models',
              item: 'https://promptbill.online/models',
            },
          ],
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': 'https://promptbill.online/models#task-matcher',
        name: 'PromptBill LLM Workload Matcher & Models Directory',
        url: 'https://promptbill.online/models',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://promptbill.online/models#itemlist',
        name: 'Tracked Large Language Models on PromptBill',
        numberOfItems: activeModels.length,
        itemListElement: activeModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
          description: `${m.provider} · Score: ${m.score ?? 'N/A'} · API Price: ${
            typeof m.inputPer1M === 'number' ? formatCurrency(m.inputPer1M) : 'N/A'
          }/${
            typeof m.outputPer1M === 'number'
              ? m.outputPer1M === 0
                ? 'Free ($0)'
                : formatCurrency(m.outputPer1M)
              : 'N/A'
          } per 1M tokens · Context: ${m.contextWindow ?? 'N/A'} · Speed: ${
            m.isNonGenerative ? 'Single-pass' : m.tokPerSec ? `${m.tokPerSec} tok/s` : 'N/A'
          }`,
        })),
      },
      {
        '@type': 'FAQPage',
        '@id': 'https://promptbill.online/models#faq',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };

  return (
    <SiteShell hidePageHeader={true}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Suspense fallback={null}>
        <ModelsDirectoryClient models={activeModels} lastVerifiedDate={lastVerifiedIso} />
      </Suspense>

      <section
        aria-labelledby="models-faq-heading"
        className="mt-10 border-t border-slate-200 pt-8 space-y-4"
      >
        <h2 id="models-faq-heading" className="text-lg sm:text-xl font-extrabold text-slate-950">
          Directory &amp; Workload Matcher FAQ
        </h2>
        <dl className="divide-y divide-slate-200 border-y border-slate-200">
          {faqItems.map((item) => (
            <div key={item.question} className="py-4 space-y-1.5">
              <dt className="text-sm font-bold text-slate-950">{item.question}</dt>
              <dd className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </SiteShell>
  );
}
