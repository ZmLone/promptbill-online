import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ModelChartsSuite,
  type BenchmarkModelPoint,
} from '@/components/models/ModelChartsSuite';
import {
  ModelDetailNavRail,
  type NavSectionItem,
} from '@/components/ModelDetailNavRail';

export interface ModelRecord {
  slug: string;
  name: string;
  provider: string;
  description: string;
  benchmarkScore: number;
  inputPricePer1M: number;
  outputPricePer1M: number;
  outputPer1M?: number;
  ttftMs: number;
  throughputTokSec: number;
  contextWindow?: number;
  updatedAt?: string;
}

function normalizeModelRecord(raw: any): ModelRecord {
  const inputPricePer1M = Number(
    raw?.inputPricePer1M ?? raw?.inputPer1M ?? raw?.promptPricePer1M ?? 0
  );
  const outputPricePer1M = Number(
    raw?.outputPricePer1M ?? raw?.outputPer1M ?? raw?.completionPricePer1M ?? 0
  );
  return {
    slug: String(raw?.slug ?? 'model'),
    name: String(raw?.name ?? 'AI Model'),
    provider: String(raw?.provider ?? 'Provider'),
    description: String(
      raw?.description ??
        'Verified API pricing, latency, and peer benchmarks on PromptBill.'
    ),
    benchmarkScore: Number(raw?.benchmarkScore ?? raw?.score ?? 85),
    inputPricePer1M,
    outputPricePer1M,
    outputPer1M: outputPricePer1M,
    ttftMs: Number(raw?.ttftMs ?? 600),
    throughputTokSec: Number(raw?.throughputTokSec ?? 80),
    contextWindow: raw?.contextWindow ? Number(raw.contextWindow) : undefined,
    updatedAt: raw?.updatedAt ? String(raw.updatedAt) : '2026-12-01',
  };
}

async function loadModelAndPeers(slug: string): Promise<{
  model: ModelRecord;
  peers: ModelRecord[];
} | null> {
  try {
    const mod = await import('@/lib/modelRegistry').catch(() => null);
    if (mod && typeof (mod as any).getModelBySlug === 'function') {
      const m = await (mod as any).getModelBySlug(slug);
      if (m) {
        const all =
          typeof (mod as any).getAllModels === 'function'
            ? await (mod as any).getAllModels()
            : [];
        const peers = Array.isArray(all)
          ? all
              .filter((item: any) => item?.slug && item.slug !== m.slug)
              .slice(0, 8)
              .map(normalizeModelRecord)
          : [];
        return { model: normalizeModelRecord(m), peers };
      }
    }
  } catch {
    // Fallback below if registry helper path differs
  }

  if (slug === 'gpt-6-2-astra-pro') {
    const current = normalizeModelRecord({
      slug: 'gpt-6-2-astra-pro',
      name: 'GPT-6.2 Astra Pro',
      provider: 'OpenAI',
      description:
        'Flagship reasoning and multi-step coding model with verified API pricing, latency, and throughput benchmarks.',
      benchmarkScore: 96.5,
      inputPricePer1M: 8.0,
      outputPricePer1M: 40.0,
      ttftMs: 9440,
      throughputTokSec: 73,
      contextWindow: 1000000,
      updatedAt: '2026-12-01',
    });

    const peers = [
      normalizeModelRecord({
        slug: 'gpt-6-2-astra',
        name: 'GPT-6.2 Astra',
        provider: 'OpenAI',
        description: 'Sibling standard tier model.',
        benchmarkScore: 96.2,
        inputPricePer1M: 8.0,
        outputPricePer1M: 40.0,
        ttftMs: 1420,
        throughputTokSec: 98,
      }),
      normalizeModelRecord({
        slug: 'claude-fable-5-2',
        name: 'Claude Fable 5.2',
        provider: 'Anthropic',
        description: 'Closest frontier rival.',
        benchmarkScore: 96.2,
        inputPricePer1M: 8.0,
        outputPricePer1M: 40.0,
        ttftMs: 1680,
        throughputTokSec: 84,
      }),
      normalizeModelRecord({
        slug: 'gemini-4-argon',
        name: 'Gemini 4 Argon',
        provider: 'Google',
        description: 'High-efficiency frontier competitor.',
        benchmarkScore: 94.1,
        inputPricePer1M: 2.2,
        outputPricePer1M: 11.0,
        ttftMs: 540,
        throughputTokSec: 126,
      }),
      normalizeModelRecord({
        slug: 'qwen-3-7-flash',
        name: 'Qwen 3.7 Flash',
        provider: 'Alibaba / Qwen',
        description: 'Low-cost speed alternative.',
        benchmarkScore: 78.5,
        inputPricePer1M: 0.03,
        outputPricePer1M: 0.13,
        ttftMs: 260,
        throughputTokSec: 165,
      }),
    ];

    return { model: current, peers };
  }

  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadModelAndPeers(slug);
  if (!data) {
    return { title: 'Model Not Found | PromptBill' };
  }
  const { model } = data;
  const outRate = model.outputPricePer1M;
  const blended = ((model.inputPricePer1M * 3 + outRate) / 4).toFixed(2);
  const title = `${model.name} API Pricing ($${model.inputPricePer1M}/$${outRate} per 1M), Speed & Benchmarks | PromptBill`;
  const description = `${model.name} by ${model.provider}: $${blended}/1M 3:1 blended price, ${model.benchmarkScore} benchmark score, ${model.ttftMs}ms TTFT, and ~${Math.round(
    model.throughputTokSec
  )} tok/s throughput. Compare workload costs and export benchmark charts.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://promptbill.online/models/${model.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://promptbill.online/models/${model.slug}`,
      siteName: 'PromptBill',
      type: 'website',
    },
  };
}

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await loadModelAndPeers(slug);
  if (!data) {
    notFound();
  }

  const { model, peers } = data;
  const canonicalUrl = `https://promptbill.online/models/${model.slug}`;
  const outRate = model.outputPricePer1M;
  const blended3To1 = Number(
    ((model.inputPricePer1M * 3 + outRate) / 4).toFixed(4)
  );

  const toChartPoint = (m: ModelRecord, isCurrent = false): BenchmarkModelPoint => ({
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    score: m.benchmarkScore,
    inputPer1M: m.inputPricePer1M,
    outputPer1M: m.outputPricePer1M,
    ttftMs: m.ttftMs,
    throughputTokSec: m.throughputTokSec,
    isCurrent,
  });

  const navSections: NavSectionItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'frontier-chart', label: 'Frontier Chart', badge: 'NEW' },
    { id: 'peer-comparison', label: 'Peer Comparison' },
    { id: 'provider-endpoints', label: 'Provider Endpoints' },
    { id: 'cost-simulator', label: 'Cost Simulator' },
    { id: 'faq-methodology', label: 'FAQ & Methodology' },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': `${canonicalUrl}#model`,
        name: model.name,
        applicationCategory: 'AI Model API',
        operatingSystem: 'Cloud API',
        provider: {
          '@type': 'Organization',
          name: model.provider,
        },
        url: canonicalUrl,
        description: model.description,
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'USD',
          lowPrice: Math.min(model.inputPricePer1M, outRate),
          highPrice: Math.max(model.inputPricePer1M, outRate),
          offerCount: 1 + peers.length,
        },
      },
      {
        '@type': 'Dataset',
        '@id': `${canonicalUrl}#benchmark-dataset`,
        name: `${model.name} Pricing, Latency & Benchmark Dataset`,
        description: `Comparative token pricing ($/1M input and output), time-to-first-token (TTFT), throughput (tokens/sec), and benchmark score for ${model.name} and peer models.`,
        url: canonicalUrl,
        dateModified: model.updatedAt ?? '2026-12-01',
        creator: {
          '@type': 'Organization',
          name: 'PromptBill',
          url: 'https://promptbill.online',
        },
        variableMeasured: [
          { '@type': 'PropertyValue', name: 'Input Price per 1M Tokens (USD)', value: model.inputPricePer1M },
          { '@type': 'PropertyValue', name: 'Output Price per 1M Tokens (USD)', value: outRate },
          { '@type': 'PropertyValue', name: '3:1 Blended Price per 1M Tokens (USD)', value: blended3To1 },
          { '@type': 'PropertyValue', name: 'Benchmark Score', value: model.benchmarkScore },
          { '@type': 'PropertyValue', name: 'Time to First Token (ms)', value: model.ttftMs },
          { '@type': 'PropertyValue', name: 'Output Throughput (tokens/sec)', value: model.throughputTokSec },
        ],
      },
    ],
  };

  return (
    <main className="min-h-screen bg-white text-slate-900 lg:pl-44 xl:pl-52">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ModelDetailNavRail sections={navSections} />

      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        <section id="overview" className="scroll-mt-24 space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50/80 px-3 py-1 text-xs font-semibold text-amber-900">
            <span>{model.provider}</span>
            <span>•</span>
            <span>Verified Model Benchmarks</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
            {model.name} — API Pricing, Latency &amp; Peer Benchmarks
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-3xl">
            {model.description}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Input / 1M</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-950 tabular-nums">
                ${model.inputPricePer1M.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Output / 1M</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-950 tabular-nums">
                ${outRate.toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">Benchmark Score</div>
              <div className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
                {model.benchmarkScore}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">TTFT / Speed</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-950 tabular-nums">
                {model.ttftMs}ms · {Math.round(model.throughputTokSec)} tok/s
              </div>
            </div>
          </div>
        </section>

        <section id="frontier-chart" className="scroll-mt-24">
          <ModelChartsSuite
            currentModel={toChartPoint(model, true)}
            peers={peers.map((p) => toChartPoint(p, false))}
            canonicalUrl={canonicalUrl}
          />
        </section>

        <section id="peer-comparison" className="scroll-mt-24 rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-lg font-bold text-slate-950">Peer Comparison Summary</h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Comparing {model.name} (${model.inputPricePer1M.toFixed(2)}/${outRate.toFixed(2)} per 1M, score {model.benchmarkScore}) against {peers.length} peer models.
          </p>
        </section>

        <section id="provider-endpoints" className="scroll-mt-24 rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-lg font-bold text-slate-950">Provider Endpoints &amp; Throughput</h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Measured first-token latency of {model.ttftMs}ms and sustained stream speed around {Math.round(model.throughputTokSec)} tokens/sec.
          </p>
        </section>

        <section id="cost-simulator" className="scroll-mt-24 rounded-2xl border border-slate-200/80 p-5">
          <h2 className="text-lg font-bold text-slate-950">30-Day Workload Cost Simulator</h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            3:1 blended baseline rate is ${blended3To1.toFixed(2)} per 1M tokens; see the workload ratio chart above for 20:1 RAG through 1:3 code generation.
          </p>
        </section>

        <section id="faq-methodology" className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-5 space-y-3">
          <h2 className="text-lg font-bold text-slate-950">Methodology &amp; Frequently Asked Questions</h2>
          <div className="space-y-2 text-xs sm:text-sm text-slate-700">
            <p>
              <strong>How is blended token cost calculated?</strong> PromptBill computes 3:1 blended pricing as <code>(3 × Input + 1 × Output) / 4</code> per 1M tokens, and also models explicit workload ratios (20:1 RAG, 4:1 Standard API, 1:1 Agent, and 1:3 Code/Reasoning).
            </p>
            <p>
              <strong>How is total response time estimated?</strong> End-to-end 500-token response time combines Time-to-First-Token (TTFT) with <code>500 / throughput (tok/s)</code>.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
