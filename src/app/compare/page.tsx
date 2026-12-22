import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowDown, Scale } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import { getEffectiveModelRates } from '@/lib/endpointPricing';
import { getAutoComparisonPairs, getIncludedCatalogModels, type CatalogModel } from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { canonicalUrl, pageMetadata, SITE_URL } from '@/lib/seo';
import QuerySelection from './QuerySelection';
import Reports from './Reports';
import './compare.css';

const title = 'Compare AI Models by API Price, Speed & Score';
const description = 'Compare up to six AI models by input and output price, benchmark score, context window and speed. Estimate API costs for 1M, 10M or 100M tokens.';
export const metadata = pageMetadata({ title, description, path: '/compare' });

const questions = [
  ['How much does one million tokens cost?', 'Multiply the input price per million by 0.75 and the output price per million by 0.25, then add them. For example, $2 input and $8 output yield $3.50 per million tokens at this mix.'],
  ['Why do prices change between endpoints?', 'A model can run on several providers. First-party pricing uses the model maker’s API when available. The cheapest endpoint can use a different host with different rates and latency. Check the endpoint row before budgeting.'],
  ['How should I compare model speed?', 'Latency measures how long you wait for a response to start. Throughput measures how many tokens arrive per second. For chat, check both. For long outputs, throughput has more influence on total time.'],
  ['Can I compare any two benchmark scores?', 'Compare scores within the same modality. A text score and an image score measure different tasks. Test your own prompts before choosing a model.'],
];

// Only serialize the two rate choices the comparator can display.
function comparisonModel(model: CatalogModel) {
  const { id, slug, name, family, provider, modality, lifecycleStatus, archived, deprecated,
    active, score, contextWindow, pricingUnit, inputPer1M, outputPer1M, isNonGenerative } = model;
  function rates(mode: 'cheapest' | 'first-party') {
    const r = getEffectiveModelRates(model, mode);
    return {
      host: r.host, inputPer1M: r.inputPer1M, outputPer1M: r.outputPer1M,
      cachedInputPer1M: r.cachedInputPer1M ?? model.cachedInputPer1M,
      batchDiscount: r.batchDiscount ?? model.batchDiscount,
      tokPerSec: r.tokPerSec ?? model.tokPerSec, latencyMs: r.latencyMs,
      isNonGenerative: r.isNonGenerative,
    };
  }
  return { id, slug, name, family, provider, modality, lifecycleStatus, archived, deprecated,
    active, score, contextWindow, pricingUnit, inputPer1M, outputPer1M, isNonGenerative,
    cheapest: rates('cheapest'), official: rates('first-party') };
}

export default function ComparePage() {
  const models = getIncludedCatalogModels();
  const date = getRegistryFreshnessSummary().latestVerifiedDate?.slice(0, 10);
  const reports = getAutoComparisonPairs(300).map(({ slug, modelA, modelB }) => ({
    slug, a: modelA.name, b: modelB.name, labs: `${modelA.provider} ${modelB.provider}`,
  }));
  const url = canonicalUrl('/compare');
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'CollectionPage', '@id': url + '#webpage', url, name: title, description,
      isPartOf: { '@id': SITE_URL + '/#website' },
      publisher: { '@id': SITE_URL + '/#organization' },
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: ['Home', 'Compare AI models'].map((name, i) => ({
          '@type': 'ListItem', position: i + 1, name, item: i ? url : SITE_URL + '/',
        })),
      },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: reports.slice(0, 9).map(({ slug, a, b }, i) => ({
          '@type': 'ListItem', position: i + 1, url: url + '/' + slug, name: `${a} vs ${b}`,
        })),
      },
    }, {
      '@type': 'FAQPage', '@id': url + '#guide',
      mainEntity: questions.map(([name, text]) => ({
        '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
      })),
    }],
  };
  return (
    <SiteShell currentPath="/compare" hidePageHeader>
      <JsonLd data={schema} />
      <div className="compare-page">
        <header className="compare-intro">
          <Scale aria-hidden="true" />
          <div>
            <h1 data-hero-heading="true">Compare AI models</h1>
            <p data-geo-summary="true">Choose up to six of {models.length} models to compare API costs, speed and benchmark scores.</p>
          </div>
          <a href="#reports">Browse reports <ArrowDown size={15} /></a>
        </header>
        <Suspense fallback={<div className="bench-loading" role="status">Loading model controls…</div>}>
          <QuerySelection catalogVerifiedDate={date} reportSlugs={reports.map(r => r.slug)} models={models.map(comparisonModel)} />
        </Suspense>
        <p className="bench-source">
          {date && <>Latest catalog verification <time dateTime={date}>{date}</time> · </>}
          <Link prefetch={false} href="/methodology">Methodology</Link> · <Link prefetch={false} href="/models">Model directory</Link> · <Link prefetch={false} href="/pricing">API pricing</Link>
        </p>
        <Reports items={reports} />
        <section id="guide">
          <h2>How to compare AI models</h2>
          {questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
      </div>
    </SiteShell>
  );
}
