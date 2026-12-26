import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowDown } from 'lucide-react';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import '@/components/compare/intelligence.css';
import { JsonLd } from '@/components/JsonLd';
import {
  getPublishedComparisonPairs,
  getIncludedCatalogModels,
  getProviderMatchups,
} from '@/lib/catalog';
import { buildCompareModelProjection } from '@/lib/compareModelData';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { canonicalUrl, pageMetadata, SITE_URL } from '@/lib/seo';
import QuerySelection from './QuerySelection';
import Reports from './Reports';
import './compare.css';

const title = 'Compare AI Models by API Price, Speed & Score';
const description =
  'Compare up to six AI models by workload-evaluated endpoint cost, caching, batch pricing, benchmarks, tri-state capabilities, licensing, and speed.';
export const metadata = pageMetadata({ title, description, path: '/compare' });

const questions = [
  [
    'How much does one million tokens cost?',
    'Multiply the input price per million by 0.75 and the output price per million by 0.25, then add them. Prompt caching and batch discounts are applied dynamically when enabled for endpoints that support them.',
  ],
  [
    'Why do prices change between endpoints?',
    'A model can run on several serving providers. First-party pricing uses the developer’s official API when available. Cheapest-endpoint routing re-evaluates all listed deployments for your actual token volume, cache hit rate, and batch share.',
  ],
  [
    'How should I compare model speed?',
    'Latency measures how long you wait for a response to start. Throughput measures how many tokens arrive per second. Check both for interactive chat; for long outputs, throughput has more influence on total time.',
  ],
  [
    'Can I compare models with different modalities or billing units?',
    'PromptBill displays each model’s rates and specs side by side, but disables cross-modality benchmark winners and incompatible billing unit cost comparisons (such as per-image vs per-1M tokens) so misleading comparisons are never shown.',
  ],
];

export default function ComparePage() {
  const models = getIncludedCatalogModels();
  const projectedModels = models.map(buildCompareModelProjection);
  const date = getRegistryFreshnessSummary().latestVerifiedDate?.slice(0, 10);
  const reports = getPublishedComparisonPairs().map(({ slug, modelA, modelB }) => ({
    slug,
    a: modelA.name,
    b: modelB.name,
    labs: `${modelA.provider} ${modelB.provider}`,
  }));
  const url = canonicalUrl('/compare');
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        publisher: { '@id': `${SITE_URL}/#organization` },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: ['Home', 'Compare AI models'].map((name, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name,
            item: i ? url : `${SITE_URL}/`,
          })),
        },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: reports.slice(0, 9).map(({ slug, a, b }, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${url}/${slug}`,
            name: `${a} vs ${b}`,
          })),
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#guide`,
        mainEntity: questions.map(([name, text]) => ({
          '@type': 'Question',
          name,
          acceptedAnswer: { '@type': 'Answer', text },
        })),
      },
    ],
  };

  return (
    <ProductionAppShell currentPath="/compare">
      <div className="pb-intelligence">
      <JsonLd data={schema} />
      <div className="compare-page">
        <header className="pb-intelligence-header compare-intro">
          <div>
            <h1 data-hero-heading="true">Compare AI models</h1>
            <p data-page-summary="true">
              Compare up to six of {models.length} models with workload-specific endpoint pricing,
              benchmark evidence, and capability checks.
            </p>
          </div>
          <a href="#reports" className="pb-btn-secondary">
            Browse reports <ArrowDown size={15} />
          </a>
        </header>
        <Suspense
          fallback={
            <div className="bench-loading" role="status">
              Loading model controls…
            </div>
          }
        >
          <QuerySelection
            reportSlugs={reports.map((r) => r.slug)}
            models={projectedModels}
          />
        </Suspense>
        <p className="bench-source">
          {date && (
            <>
              Latest catalog verification <time dateTime={date}>{date}</time> ·{' '}
            </>
          )}
          <Link prefetch={false} href="/methodology">
            Methodology
          </Link>{' '}
          ·{' '}
          <Link prefetch={false} href="/models">
            Model directory
          </Link>{' '}
          ·{' '}
          <Link prefetch={false} href="/alternatives">
            Model alternatives
          </Link>{' '}
          ·{' '}
          <Link prefetch={false} href="/tools/llm-selector">
            Model finder
          </Link>
        </p>
        <Reports items={reports} />
        <section id="provider-matchups" className="reports">
          <div className="bench-title">
            <h2>Provider-vs-Provider Comparisons</h2>
          </div>
          <p className="mb-3 text-sm text-[var(--pb-ink-muted)]">
            Side-by-side API pricing, active model counts, and benchmark ranges across leading AI model developers.
          </p>
          <ul>
            {getProviderMatchups().map((m) => (
              <li key={m.slug}>
                <Link href={`/compare/providers/${m.slug}`} prefetch={false}>
                  <span>
                    {m.providerAName}
                    <small> vs </small>
                    {m.providerBName}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section id="guide">
          <h2>How to compare AI models</h2>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </div>
    </div>
    </ProductionAppShell>
  );
}
