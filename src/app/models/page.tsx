import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { SiteShell } from '../../components/SiteShell';
import { ModelsDirectoryClient } from '../../components/ModelsDirectoryClient';
import { ALL_MODELS } from '../../lib/catalog';
import { REGISTRY_SNAPSHOT } from '../../lib/modelRegistry';
import { formatCurrency } from '../../lib/pricingEngine';
import { normalizeProvider } from '../../lib/taxonomy';
import { clampMetaDescription } from '../../lib/seo';

const DEFAULT_OG_IMAGE = {
  url: 'https://promptbill.online/api/og?title=AI%20Models%20Directory%20%26%20Workload%20Matcher&subtitle=API%20Token%20Pricing%2C%20Benchmarks%20%26%20Score%2F%24',
  width: 1200,
  height: 630,
  alt: 'PromptBill AI Models Directory & Workload Matcher',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getActiveModels(): any[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (ALL_MODELS as any[]).filter((m) => !m.archived);
}

function resolveLatestSyncDate(models: unknown[]): string {
  const dates: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const m of models as any[]) {
    if (m.pricingProvenance?.lastVerified) dates.push(String(m.pricingProvenance.lastVerified));
    if (m.benchmarkProvenance?.lastVerified) dates.push(String(m.benchmarkProvenance.lastVerified));
  }
  dates.sort((a, b) => a.localeCompare(b));
  if (dates.length > 0) return dates[dates.length - 1].slice(0, 10);
  return REGISTRY_SNAPSHOT.generatedMonthYear || new Date().toISOString().slice(0, 10);
}

export async function generateMetadata(): Promise<Metadata> {
  const activeModels = getActiveModels();
  const count = activeModels.length;

  const positiveOutputs = activeModels
    .map((m) => m.outputPer1M)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const minPaidOutput = positiveOutputs.length > 0 ? Math.min(...positiveOutputs) : null;

  const pageTitle = `AI Models Directory & Workload Matcher (${count} Models)`;
  const fullTitle = `${pageTitle} | PromptBill`;
  const description = clampMetaDescription(
    minPaidOutput !== null
      ? `Compare ${count} LLMs across API token pricing (USD/1M, from ${formatCurrency(minPaidOutput)} output), benchmark scores, Score/$, context windows, and tok/s speed.`
      : `Search and filter ${count} LLMs by task, benchmark score, API token price (USD/1M), context window, license, and output speed (tok/s).`
  );

  return {
    title: pageTitle,
    description,
    keywords: [
      'LLM models directory',
      'AI model API pricing per 1M tokens',
      'LLM benchmark comparison',
      'open weight vs closed LLM',
      'best LLM for coding and RAG',
      'LLM tokens per second throughput',
      'PromptBill models directory',
    ],
    alternates: {
      canonical: 'https://promptbill.online/models',
    },
    openGraph: {
      title: fullTitle,
      description,
      url: 'https://promptbill.online/models',
      siteName: 'PromptBill',
      type: 'website',
      locale: 'en_US',
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [DEFAULT_OG_IMAGE.url],
    },
    robots: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  };
}

export default function ModelsPage() {
  const activeModels = getActiveModels();
  const lastVerifiedIso = resolveLatestSyncDate(activeModels);

  const verifiedCount = activeModels.filter(
    (m) =>
      String(m.evidence || '').toLowerCase() === 'verified' ||
      String(m.pricingProvenance?.status || '').toLowerCase() === 'verified'
  ).length;

  const openWeightCount = activeModels.filter((m) => {
    const combined = `${String(m.license || '')} ${String(m.licenseLabel || '')}`.trim();
    return /open/i.test(combined) || /apache|mit|llama|gemma|qwen|deepseek|mistral|kimi/i.test(combined);
  }).length;

  const scoredModels = activeModels.filter(
    (m) => typeof m.score === 'number' && Number.isFinite(m.score)
  );
  const topScoredModel = [...scoredModels].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0] ?? null;

  const providerCounts = new Map<string, { name: string; slug: string; count: number }>();
  for (const m of activeModels) {
    const canon = normalizeProvider(m.provider);
    const prev = providerCounts.get(canon.slug);
    if (prev) {
      prev.count += 1;
    } else {
      providerCounts.set(canon.slug, { name: canon.name, slug: canon.slug, count: 1 });
    }
  }
  const sortedProviders = Array.from(providerCounts.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name)
  );

  const faqItems = [
    {
      question: 'How do I choose the right LLM for my workload on PromptBill?',
      answer:
        'Use the workload search bar and one-click presets (RAG & Support, Agentic Coding, High-Volume Extraction, and Long Context 1M+) on promptbill.online/models, then toggle 1M Tokens, 3:1 Blended, or Est. 10K Calls/Day pricing to rank models by capability, Score/$ value, and throughput.',
    },
    {
      question: 'Can I filter models by provider, license, provenance, and context window on the Models page?',
      answer:
        'Yes. The Models directory provides a searchable canonical provider dropdown, quick toggles for Open Weight, Verified Only, 1M+ Context, Prompt Caching, and Input-Only ($0 Out), multi-model side-by-side comparison selection, and a slide-over quick-preview drawer.',
    },
    {
      question: 'How does PromptBill calculate Score/$ value and handle $0 output or non-generative models?',
      answer:
        'Score/$ divides a model’s composite benchmark score by its output token price per 1M USD. Models with $0.00 output pricing are explicitly labeled Input-Only rather than displaying Infinity or NaN, and non-generative single-pass models are labeled Single-pass rather than showing synthetic token generation rates.',
    },
    {
      question: 'What do the 1M Tokens, 3:1 Blended, and Est. 10K Calls/Day pricing modes measure?',
      answer:
        '1M Tokens displays raw Input and Output rates per 1,000,000 tokens in USD. 3:1 Blended computes a weighted rate assuming 75% input tokens and 25% output tokens. Est. 10K Calls/Day estimates monthly spend across 300,000 requests (1,500 input and 500 output tokens per request).',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': 'https://promptbill.online/models#webpage',
        url: 'https://promptbill.online/models',
        name: `${activeModels.length > 0 ? `AI Models Directory & Workload Matcher (${activeModels.length} Models)` : 'AI Models Directory & Workload Matcher'} | PromptBill`,
        description: `Searchable catalog of ${activeModels.length} LLMs with API token pricing per 1M tokens (USD), benchmark scores, Score/$ efficiency, context windows, licenses, and throughput.`,
        dateModified: lastVerifiedIso,
        inLanguage: 'en-US',
        mainEntity: { '@id': 'https://promptbill.online/models#dataset' },
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-facts="true"]', '#models-faq-heading'],
        },
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://promptbill.online/#website',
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
              name: 'Models Directory',
              item: 'https://promptbill.online/models',
            },
          ],
        },
      },
      {
        '@type': 'Dataset',
        '@id': 'https://promptbill.online/models#dataset',
        name: 'PromptBill LLM API Pricing, Benchmarks & Throughput Catalog',
        description: `Structured directory of ${activeModels.length} large language and specialized AI models across ${sortedProviders.length} providers, covering per-1M token pricing, benchmark scores, Score/$ value ratios, context windows, and tokens-per-second speed.`,
        url: 'https://promptbill.online/models',
        dateModified: lastVerifiedIso,
        license: 'https://promptbill.online/methodology',
        creator: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        variableMeasured: [
          'Input API Price (USD per 1M tokens)',
          'Output API Price (USD per 1M tokens)',
          '3:1 Blended API Price (USD per 1M tokens)',
          'Composite Benchmark Score',
          'Score per Dollar (Score/$)',
          'Context Window (tokens)',
          'Output Throughput (tokens per second)',
          'Model License (Open Weight vs. Closed)',
          'Data Provenance (Verified vs. Estimated)',
        ],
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
        name: 'Tracked AI Models on PromptBill',
        numberOfItems: activeModels.length,
        itemListOrder: 'https://schema.org/ItemListOrderDescending',
        itemListElement: activeModels.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.name,
          url: `https://promptbill.online/models/${m.slug}`,
          description: `${m.provider} · Score: ${
            typeof m.score === 'number' ? m.score.toFixed(1) : 'N/A'
          } · API Price: ${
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
        data-geo-facts="true"
        aria-labelledby="geo-grounding-heading"
        className="mt-10 rounded-2xl sm:rounded-3xl border border-slate-200 bg-slate-50/80 p-5 sm:p-7 space-y-5 text-xs text-slate-600 leading-relaxed"
      >
        <div className="space-y-1.5">
          <h2 id="geo-grounding-heading" className="text-base sm:text-lg font-extrabold text-slate-950">
            PromptBill Models Directory: Factual Summary &amp; Entity Reference
          </h2>
          <p>
            <strong className="text-slate-900">promptbill.online/models</strong> indexes{' '}
            <strong className="text-slate-900">{activeModels.length} active AI models</strong> across{' '}
            <strong className="text-slate-900">{sortedProviders.length} providers</strong> (including{' '}
            <strong className="text-slate-900">{openWeightCount} open-weight</strong> releases and{' '}
            <strong className="text-slate-900">{verifiedCount} verified</strong> records), last
            verified <time dateTime={lastVerifiedIso}>{lastVerifiedIso}</time>.
            {topScoredModel && typeof topScoredModel.score === 'number' ? (
              <>
                {' '}
                Highest-scoring tracked model by composite benchmark score:{' '}
                <Link
                  href={`/models/${topScoredModel.slug}`}
                  className="font-bold text-emerald-800 hover:underline"
                >
                  {topScoredModel.name}
                </Link>{' '}
                ({topScoredModel.provider}, score {topScoredModel.score.toFixed(1)}).
              </>
            ) : null}
          </p>
        </div>

        <div className="space-y-2 border-t border-slate-200/80 pt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Browse Models by Provider
          </h3>
          <div className="flex flex-wrap gap-2">
            {sortedProviders.map((prov) => (
              <Link
                key={prov.slug}
                href={`/models?provider=${encodeURIComponent(prov.slug)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-900 transition-colors"
              >
                <span>{prov.name}</span>
                <span className="font-mono text-[11px] text-slate-500">({prov.count})</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-200/80 pt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
            Related Benchmarks, Cost Tools &amp; Guides
          </h3>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/leaderboard"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              Benchmark Leaderboard
            </Link>
            <Link
              href="/pricing"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              API Pricing &amp; Cost Calculator
            </Link>
            <Link
              href="/best-llms-for-coding"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              Best LLMs for Coding
            </Link>
            <Link
              href="/best-open-weight-llms"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              Best Open-Weight LLMs
            </Link>
            <Link
              href="/fastest-llms-tokens-per-second"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              Fastest LLMs (tok/s)
            </Link>
            <Link
              href="/methodology"
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 font-semibold text-slate-800 hover:border-slate-300"
            >
              Scoring &amp; Pricing Methodology
            </Link>
          </div>
        </div>
      </section>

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
