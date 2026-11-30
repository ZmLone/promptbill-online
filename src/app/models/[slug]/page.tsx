import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/SiteShell';
import {
  ALL_MODELS,
  getModelBySlug,
  type CatalogModel,
} from '@/lib/catalog';

interface ModelSlugPageProps {
  params: Promise<{ slug: string }>;
}

const BASE_URL = 'https://promptbill.online';

function num(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function fmtRate(val?: number | null): string {
  const n = num(val);
  if (n === null) return 'N/A';
  return `$${n.toFixed(2)} / 1M`;
}

function fmtCurrencyExact(amount: number): string {
  if (!Number.isFinite(amount)) return 'N/A';
  if (amount > 0 && amount < 0.01) return `$${amount.toFixed(4)}`;
  return `$${amount.toFixed(2)}`;
}

function fmtScore(val?: number | null): string {
  const n = num(val);
  if (n === null) return 'N/A';
  return n.toFixed(1);
}

function fmtThroughput(val?: number | null): string {
  const n = num(val);
  if (n === null) return 'N/A';
  return `${Math.round(n)} tok/s`;
}

function fmtLatency(val?: number | null): string {
  const n = num(val);
  if (n === null) return 'N/A';
  return `<${Math.round(n)}ms`;
}

function fmtContext(val?: number | string | null): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return 'N/A';
    const numericMatch = trimmed.match(/^([0-9]+(?:\.[0-9]+)?)\s*([kKmM])?$/);
    if (numericMatch) {
      const base = Number(numericMatch[1]);
      const unit = numericMatch[2]?.toLowerCase();
      if (Number.isFinite(base) && base > 0) {
        if (unit === 'm') return `${base}M`;
        if (unit === 'k') return `${Math.round(base)}K`;
        if (base >= 1_000_000) return `${(base / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
        if (base >= 1_000) return `${Math.round(base / 1_000)}K`;
      }
    }
    return trimmed;
  }
  const n = num(val);
  if (n === null || n <= 0) return 'N/A';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function fmtValuePerDollar(score?: number | null, outputPer1M?: number | null): string {
  const s = num(score);
  const out = num(outputPer1M);
  if (s === null || out === null || out <= 0) return 'N/A';
  return `${(s / out).toFixed(1)} pts/$`;
}

function fmtCaching(m: CatalogModel): string {
  const readVal = num(m.cachedReadPer1M) ?? num(m.cachedInputPer1M);
  const writeVal = num(m.cacheWritePer1M);
  if (readVal !== null || writeVal !== null) {
    return [
      readVal !== null ? `$${readVal.toFixed(2)}/1M read` : null,
      writeVal !== null ? `$${writeVal.toFixed(2)}/1M write` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return 'N/A';
}

function fmtBatch(m: CatalogModel): string {
  const rawPct = num(m.batchDiscountPct) ?? num(m.batchDiscount);
  if (rawPct !== null && rawPct > 0) {
    const pct = rawPct > 0 && rawPct <= 1 ? Math.round(rawPct * 100) : Math.round(rawPct);
    return `-${pct}% batch discount`;
  }
  return 'N/A';
}

function fmtBestFor(bestFor?: string[] | string | null, notes?: string | null): string {
  if (Array.isArray(bestFor)) {
    const clean = bestFor.map((x) => String(x).trim()).filter(Boolean);
    if (clean.length > 0) return clean.join(', ');
  } else if (typeof bestFor === 'string' && bestFor.trim()) {
    return bestFor.trim();
  }
  if (typeof notes === 'string' && notes.trim()) return notes.trim();
  return 'General-purpose reasoning, text generation, and API workloads.';
}

function estimateMonthlyCost(
  m: CatalogModel,
  inTok: number,
  outTok: number,
  reqs: number
): number | null {
  const i = num(m.inputPer1M);
  const o = num(m.outputPer1M);
  if (i === null && o === null) return null;
  return (inTok * reqs / 1_000_000) * (i ?? 0) + (outTok * reqs / 1_000_000) * (o ?? 0);
}

function getSubBenchmarks(m: CatalogModel): Array<{ label: string; value: string }> {
  const items: Array<{ label: string; key: keyof NonNullable<CatalogModel['subBenchmarks']> }> = [
    { label: 'Agentic & Tool Use (AG)', key: 'AG' },
    { label: 'Coding & SWE (CO)', key: 'CO' },
    { label: 'Reasoning & Logic (RE)', key: 'RE' },
    { label: 'Multimodal & Vision (MM)', key: 'MM' },
    { label: 'Domain Knowledge (KN)', key: 'KN' },
    { label: 'Multilingual (ML)', key: 'ML' },
    { label: 'Instruction Following (IF)', key: 'IF' },
    { label: 'Math & Quantitative (MA)', key: 'MA' },
  ];

  return items
    .map((item) => {
      const val = num(m.subBenchmarks?.[item.key]);
      return val !== null ? { label: item.label, value: val.toFixed(1) } : null;
    })
    .filter((x): x is { label: string; value: string } => x !== null);
}

function fitLength(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.65) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-–—·/]+$/, '').trim()}…`;
}

export function generateStaticParams() {
  return ALL_MODELS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: ModelSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const model = getModelBySlug ? getModelBySlug(slug) : ALL_MODELS.find((m) => m.slug === slug);
  if (!model) {
    return {
      title: 'Model Details',
      description: 'API token pricing, throughput, context window, and benchmark scores.',
      robots: { index: false, follow: true },
    };
  }

  const title = fitLength(`${model.name} API Pricing, Speed & Benchmarks`, 60);
  const description = fitLength(
    `${model.name} by ${model.provider}: ${fmtRate(model.inputPer1M)} in, ${fmtRate(
      model.outputPer1M
    )} out, score ${fmtScore(model.score)}, ${fmtThroughput(model.tokPerSec)}, ${fmtContext(model.contextWindow)} ctx.`,
    158
  );
  const pageUrl = `${BASE_URL}/models/${model.slug}`;
  const ogImageUrl = `${BASE_URL}/opengraph-image`;

  return {
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: pageUrl,
      siteName: 'PromptBill',
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${model.name} (${model.provider}) — API Pricing & Benchmarks on PromptBill`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [{ url: ogImageUrl, alt: `${model.name} on PromptBill` }],
    },
  };
}

export default async function ModelSlugPage({ params }: ModelSlugPageProps) {
  const { slug } = await params;
  const resolvedModel: CatalogModel | undefined =
    (getModelBySlug ? getModelBySlug(slug) : undefined) ??
    ALL_MODELS.find((m) => m.slug === slug);

  if (!resolvedModel) {
    notFound();
  }

  const pageUrl = `${BASE_URL}/models/${resolvedModel.slug}`;
  const subBenchmarks = getSubBenchmarks(resolvedModel);
  const bestForText = fmtBestFor(resolvedModel.bestFor, resolvedModel.notes);

  const presets = [
    { label: 'Light Chat (1k in / 300 out × 10k req/mo)', inTok: 1_000, outTok: 300, reqs: 10_000 },
    { label: 'RAG / Coding (8k in / 1.5k out × 25k req/mo)', inTok: 8_000, outTok: 1_500, reqs: 25_000 },
    { label: 'High-Volume Agent (20k in / 4k out × 100k req/mo)', inTok: 20_000, outTok: 4_000, reqs: 100_000 },
  ];

  const peerComparisons = ALL_MODELS.filter((m) => m.slug !== resolvedModel.slug && !m.archived).slice(0, 6);

  const pricingAnswer = `${resolvedModel.name} (${resolvedModel.provider}) lists ${fmtRate(
    resolvedModel.inputPer1M
  )} for input tokens and ${fmtRate(resolvedModel.outputPer1M)} for output tokens.`;
  const performanceAnswer = `${resolvedModel.name} has a benchmark score of ${fmtScore(
    resolvedModel.score
  )}, generation throughput of ${fmtThroughput(resolvedModel.tokPerSec)}, latency of ${fmtLatency(
    resolvedModel.latencyMs
  )}, and a ${fmtContext(resolvedModel.contextWindow)} context window.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': `${pageUrl}#software`,
        name: resolvedModel.name,
        applicationCategory: 'AI Model',
        operatingSystem: 'API / Cloud',
        url: pageUrl,
        provider: {
          '@type': 'Organization',
          name: resolvedModel.provider,
        },
        offers: {
          '@type': 'Offer',
          price: typeof resolvedModel.outputPer1M === 'number' ? String(resolvedModel.outputPer1M) : '0',
          priceCurrency: 'USD',
          description: `Input ${fmtRate(resolvedModel.inputPer1M)}, Output ${fmtRate(resolvedModel.outputPer1M)}`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
          { '@type': 'ListItem', position: 2, name: 'Models', item: `${BASE_URL}/models` },
          { '@type': 'ListItem', position: 3, name: resolvedModel.name, item: pageUrl },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `What is the API pricing for ${resolvedModel.name}?`,
            acceptedAnswer: { '@type': 'Answer', text: pricingAnswer },
          },
          {
            '@type': 'Question',
            name: `What are the benchmark score, speed, and context window of ${resolvedModel.name}?`,
            acceptedAnswer: { '@type': 'Answer', text: performanceAnswer },
          },
        ],
      },
    ],
  };

  return (
    <SiteShell
      title={resolvedModel.name}
      subtitle={`promptbill.online/models/${resolvedModel.slug} · ${resolvedModel.provider}`}
    >
      <article className="mx-auto max-w-5xl pb-16">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-900">Home</Link>
          <span className="mx-1.5">/</span>
          <Link href="/models" className="hover:text-slate-900">Models</Link>
          <span className="mx-1.5">/</span>
          <span className="text-slate-800 font-medium">{resolvedModel.name}</span>
        </nav>

        <header className="border-b border-slate-200 pb-6 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {resolvedModel.provider}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
            {resolvedModel.name}
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            {bestForText}
          </p>
        </header>

        {/* Key Metrics Strip (Borderless / Hairline Separated, Not Heavy Boxes) */}
        <section aria-label="Key Model Metrics" className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-b border-slate-200 py-6">
          <div>
            <div className="text-xs font-medium text-slate-500">Input / Output per 1M</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-950">
              {fmtRate(resolvedModel.inputPer1M)} · {fmtRate(resolvedModel.outputPer1M)}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Benchmark Score</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-950">
              {fmtScore(resolvedModel.score)}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Speed &amp; Latency</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-950">
              {fmtThroughput(resolvedModel.tokPerSec)} · {fmtLatency(resolvedModel.latencyMs)}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Context &amp; Value</div>
            <div className="mt-1 font-mono text-sm font-bold text-slate-950">
              {fmtContext(resolvedModel.contextWindow)} · {fmtValuePerDollar(resolvedModel.score, resolvedModel.outputPer1M)}
            </div>
          </div>
        </section>

        {/* Detailed Specifications Table */}
        <section aria-labelledby="model-specs-heading" className="border-b border-slate-200 py-8">
          <h2 id="model-specs-heading" className="text-lg font-bold text-slate-950 mb-4">
            Pricing &amp; Technical Specifications
          </h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <tbody className="divide-y divide-slate-200/80">
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600 w-48">Provider</td>
                  <td className="py-3 px-3 font-semibold text-slate-950">{resolvedModel.provider}</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Input / Output Rate</td>
                  <td className="py-3 px-3 font-mono text-slate-950">
                    {fmtRate(resolvedModel.inputPer1M)} / {fmtRate(resolvedModel.outputPer1M)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Prompt Caching</td>
                  <td className="py-3 px-3 font-mono text-slate-950">{fmtCaching(resolvedModel)}</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Batch API</td>
                  <td className="py-3 px-3 font-mono text-slate-950">{fmtBatch(resolvedModel)}</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Context Window</td>
                  <td className="py-3 px-3 font-mono text-slate-950">{fmtContext(resolvedModel.contextWindow)}</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">Throughput / Latency</td>
                  <td className="py-3 px-3 font-mono text-slate-950">
                    {fmtThroughput(resolvedModel.tokPerSec)} · TTFT {fmtLatency(resolvedModel.latencyMs)}
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium text-slate-600">License / Lifecycle</td>
                  <td className="py-3 px-3 text-slate-800">
                    {resolvedModel.license || 'Commercial API'} · {resolvedModel.lifecycleStatus || 'Active'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Sub-Benchmarks if present */}
        {subBenchmarks.length > 0 ? (
          <section aria-labelledby="model-subbenchmarks-heading" className="border-b border-slate-200 py-8 space-y-4">
            <h2 id="model-subbenchmarks-heading" className="text-lg font-bold text-slate-950">
              Capability &amp; Benchmark Breakdown
            </h2>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <tbody className="divide-y divide-slate-200/80">
                  {subBenchmarks.map((sb) => (
                    <tr key={sb.label}>
                      <td className="py-3 pr-4 font-medium text-slate-600">{sb.label}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-950">{sb.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* Workload Cost Estimates */}
        <section aria-labelledby="model-workload-heading" className="border-b border-slate-200 py-8 space-y-4">
          <h2 id="model-workload-heading" className="text-lg font-bold text-slate-950">
            Estimated Monthly API Cost
          </h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="py-2.5 pr-4">Workload Profile</th>
                  <th className="py-2.5 px-3">Estimated Monthly Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {presets.map((p) => {
                  const est = estimateMonthlyCost(resolvedModel, p.inTok, p.outTok, p.reqs);
                  return (
                    <tr key={p.label}>
                      <td className="py-3 pr-4 font-medium text-slate-700">{p.label}</td>
                      <td className="py-3 px-3 font-mono text-slate-950">
                        {est !== null ? `${fmtCurrencyExact(est)}/mo` : 'N/A'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Visible FAQ */}
        <section aria-labelledby="model-faq-heading" className="border-b border-slate-200 py-8 space-y-4">
          <h2 id="model-faq-heading" className="text-lg font-bold text-slate-950">
            Quick Answers for {resolvedModel.name}
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-semibold text-slate-950">
                What is the API pricing for {resolvedModel.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{pricingAnswer}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-950">
                What are the benchmark score, speed, and context window of {resolvedModel.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{performanceAnswer}</dd>
            </div>
          </dl>
        </section>

        {/* Direct Head-to-Head Comparisons */}
        {peerComparisons.length > 0 ? (
          <section aria-labelledby="model-compare-links-heading" className="border-b border-slate-200 py-8 space-y-3">
            <h2 id="model-compare-links-heading" className="text-lg font-bold text-slate-950">
              Compare {resolvedModel.name} Head-to-Head
            </h2>
            <div className="flex flex-wrap gap-2 text-xs">
              {peerComparisons.map((other) => (
                <Link
                  key={other.slug}
                  href={`/compare/${resolvedModel.slug}-vs-${other.slug}`}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-medium text-slate-800 hover:bg-slate-50"
                >
                  {resolvedModel.name} vs {other.name}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <div className="pt-8 flex flex-wrap gap-3 text-sm">
          <Link
            href="/models"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-950 hover:bg-slate-50"
          >
            ← All Models
          </Link>
          <Link
            href={`/compare?a=${resolvedModel.slug}`}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-950 hover:bg-slate-50"
          >
            Open Comparator
          </Link>
          <Link
            href="/leaderboard"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-950 hover:bg-slate-50"
          >
            View Leaderboard
          </Link>
        </div>
      </article>
    </SiteShell>
  );
}
