import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteShell } from '@/components/SiteShell';
import {
  ALL_MODELS,
  getAutoComparisonPairs,
  parseComparisonSlug,
  type CatalogModel,
} from '@/lib/catalog';

interface CompareSlugPageProps {
  params: Promise<{ slug: string }>;
}

const BASE_URL = 'https://promptbill.online';

function num(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function fmtRate(val?: number | null): string {
  const n = num(val);
  if (n === null) return 'N/A';
  return `$${n.toFixed(2)}/1M`;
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

function fmtBlendedRate(inputPer1M?: number | null, outputPer1M?: number | null): string {
  const i = num(inputPer1M);
  const o = num(outputPer1M);
  if (i === null && o === null) return 'N/A';
  const blended = i !== null && o !== null ? (i + o) / 2 : (o ?? i)!;
  return `${fmtCurrencyExact(blended)}/1M avg`;
}

function fmtExtraList(val?: string[] | string | null): string {
  if (Array.isArray(val)) {
    const clean = val.map((x) => String(x).trim()).filter(Boolean);
    return clean.length > 0 ? clean.join(', ') : 'N/A';
  }
  if (typeof val === 'string' && val.trim()) return val.trim();
  return 'N/A';
}

function fmtCachingRate(m: CatalogModel): string {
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

function fmtBatchRate(m: CatalogModel): string {
  const rawPct = num(m.batchDiscountPct) ?? num(m.batchDiscount);
  if (rawPct !== null && rawPct > 0) {
    const pct = rawPct > 0 && rawPct <= 1 ? Math.round(rawPct * 100) : Math.round(rawPct);
    const i = num(m.inputPer1M);
    const o = num(m.outputPer1M);
    if (i !== null && o !== null) {
      const factor = Math.max(0, 1 - pct / 100);
      return `-${pct}% ($${(i * factor).toFixed(2)}/$${(o * factor).toFixed(2)})`;
    }
    return `-${pct}% batch discount`;
  }
  return 'N/A';
}

function estimateMonthlyCost(
  m: CatalogModel,
  inputTokensPerReq: number,
  outputTokensPerReq: number,
  requestsPerMonth: number
): number | null {
  const i = num(m.inputPer1M);
  const o = num(m.outputPer1M);
  if (i === null && o === null) return null;
  const totalInputM = (inputTokensPerReq * requestsPerMonth) / 1_000_000;
  const totalOutputM = (outputTokensPerReq * requestsPerMonth) / 1_000_000;
  return totalInputM * (i ?? 0) + totalOutputM * (o ?? 0);
}

function getSubBenchmarkPairs(modelA: CatalogModel, modelB: CatalogModel): Array<{
  label: string;
  key: keyof NonNullable<CatalogModel['subBenchmarks']>;
  valA: string;
  valB: string;
}> {
  const defs: Array<{
    label: string;
    key: keyof NonNullable<CatalogModel['subBenchmarks']>;
  }> = [
    { label: 'Agentic & Tool Use (AG)', key: 'AG' },
    { label: 'Coding & SWE (CO)', key: 'CO' },
    { label: 'Reasoning & Logic (RE)', key: 'RE' },
    { label: 'Multimodal & Vision (MM)', key: 'MM' },
    { label: 'Domain Knowledge (KN)', key: 'KN' },
    { label: 'Multilingual (ML)', key: 'ML' },
    { label: 'Instruction Following (IF)', key: 'IF' },
    { label: 'Math & Quantitative (MA)', key: 'MA' },
  ];

  return defs
    .map((d) => {
      const a = num(modelA.subBenchmarks?.[d.key]);
      const b = num(modelB.subBenchmarks?.[d.key]);
      if (a === null && b === null) return null;
      return {
        label: d.label,
        key: d.key,
        valA: a !== null ? a.toFixed(1) : 'N/A',
        valB: b !== null ? b.toFixed(1) : 'N/A',
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export function generateStaticParams() {
  return getAutoComparisonPairs(48).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: CompareSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const pair = parseComparisonSlug(slug);
  if (!pair || pair.modelA.slug === pair.modelB.slug) {
    return {
      title: 'Model Comparison Not Found',
      description: 'Requested model comparison could not be found.',
      robots: {
        index: false,
        follow: true,
      },
      alternates: {
        canonical: `${BASE_URL}/compare`,
      },
    };
  }

  const { modelA, modelB } = pair;
  const title = `${modelA.name} vs ${modelB.name}: API Pricing, Benchmarks & Speed`;
  const description = `Compare ${modelA.name} (${modelA.provider}, ${fmtRate(modelA.inputPer1M)} in / ${fmtRate(
    modelA.outputPer1M
  )} out, score ${fmtScore(modelA.score)}, ${fmtThroughput(modelA.tokPerSec)}) vs ${modelB.name} (${modelB.provider}, ${fmtRate(
    modelB.inputPer1M
  )} in / ${fmtRate(modelB.outputPer1M)} out, score ${fmtScore(modelB.score)}, ${fmtThroughput(modelB.tokPerSec)}).`;

  return {
    title,
    description,
    keywords: [
      `${modelA.name} vs ${modelB.name}`,
      `${modelA.name} vs ${modelB.name} pricing`,
      `${modelA.name} vs ${modelB.name} benchmark`,
      `${modelA.name} API pricing`,
      `${modelB.name} API pricing`,
      'LLM API comparison',
    ],
    alternates: {
      canonical: `${BASE_URL}/compare/${pair.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `${BASE_URL}/compare/${pair.slug}`,
      siteName: 'PromptBill',
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

function renderRow(
  label: string,
  valA: string,
  valB: string,
  slugA: string,
  slugB: string
) {
  return (
    <tr className="border-t border-slate-200/70">
      <td className="px-3 py-3 font-medium text-slate-700">{label}</td>
      <td className="px-3 py-3 font-mono text-slate-950" data-model={slugA}>
        {valA}
      </td>
      <td className="px-3 py-3 font-mono text-slate-950" data-model={slugB}>
        {valB}
      </td>
    </tr>
  );
}

function buildComparisonAnalysis(modelA: CatalogModel, modelB: CatalogModel) {
  const aIn = num(modelA.inputPer1M);
  const aOut = num(modelA.outputPer1M);
  const bIn = num(modelB.inputPer1M);
  const bOut = num(modelB.outputPer1M);

  const aAvg = aIn !== null && aOut !== null ? (aIn + aOut) / 2 : (aOut ?? aIn);
  const bAvg = bIn !== null && bOut !== null ? (bIn + bOut) / 2 : (bOut ?? bIn);

  let cheaperText = `Pricing details are partially unavailable to determine whether ${modelA.name} or ${modelB.name} is cheaper.`;
  let cheaperWinner: CatalogModel | null = null;
  if (aAvg !== null && bAvg !== null) {
    if (aAvg < bAvg) {
      cheaperWinner = modelA;
      cheaperText = `${modelA.name} is cheaper overall (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens; ${fmtBlendedRate(aIn, aOut)}) than ${modelB.name} (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens; ${fmtBlendedRate(bIn, bOut)}).`;
    } else if (bAvg < aAvg) {
      cheaperWinner = modelB;
      cheaperText = `${modelB.name} is cheaper overall (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens; ${fmtBlendedRate(bIn, bOut)}) than ${modelA.name} (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens; ${fmtBlendedRate(aIn, aOut)}).`;
    } else {
      cheaperText = `${modelA.name} and ${modelB.name} have equal blended API rates (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens).`;
    }
  }

  const aSpeed = num(modelA.tokPerSec);
  const bSpeed = num(modelB.tokPerSec);

  let fasterText = `Throughput data is currently unavailable to compare speed between ${modelA.name} and ${modelB.name}.`;
  let fasterWinner: CatalogModel | null = null;
  if (aSpeed !== null && bSpeed !== null) {
    if (aSpeed > bSpeed) {
      fasterWinner = modelA;
      fasterText = `${modelA.name} is faster in generation speed (${fmtThroughput(aSpeed)}) compared to ${modelB.name} (${fmtThroughput(bSpeed)}).`;
    } else if (bSpeed > aSpeed) {
      fasterWinner = modelB;
      fasterText = `${modelB.name} is faster in generation speed (${fmtThroughput(bSpeed)}) compared to ${modelA.name} (${fmtThroughput(aSpeed)}).`;
    } else {
      fasterText = `${modelA.name} and ${modelB.name} have the same listed generation speed (${fmtThroughput(aSpeed)}).`;
    }
  }

  const aScore = num(modelA.score);
  const bScore = num(modelB.score);
  const scoreWinner =
    aScore !== null && bScore !== null
      ? aScore > bScore
        ? modelA
        : bScore > aScore
        ? modelB
        : null
      : null;

  const qualityText =
    aScore !== null && bScore !== null
      ? scoreWinner
        ? `${scoreWinner.name} leads on aggregate benchmark score at ${fmtScore(scoreWinner.score)} versus ${(scoreWinner.slug === modelA.slug ? modelB : modelA).name} at ${fmtScore(scoreWinner.slug === modelA.slug ? bScore : aScore)}.`
        : `${modelA.name} and ${modelB.name} are tied on aggregate benchmark score at ${fmtScore(aScore)}.`
      : `Aggregate benchmark scores are partially unavailable for ${modelA.name} and ${modelB.name}.`;

  const aVal = aScore !== null && aOut !== null && aOut > 0 ? aScore / aOut : null;
  const bVal = bScore !== null && bOut !== null && bOut > 0 ? bScore / bOut : null;

  let valueText = `Score-per-dollar efficiency requires both benchmark score and positive output token pricing for ${modelA.name} and ${modelB.name}.`;
  let valueWinner: CatalogModel | null = null;
  if (aVal !== null && bVal !== null) {
    if (aVal > bVal) {
      valueWinner = modelA;
      valueText = `${modelA.name} delivers higher benchmark value at ${aVal.toFixed(1)} pts/$ (score ${fmtScore(aScore)} at ${fmtRate(aOut)} output) versus ${modelB.name} at ${bVal.toFixed(1)} pts/$ (score ${fmtScore(bScore)} at ${fmtRate(bOut)} output).`;
    } else if (bVal > aVal) {
      valueWinner = modelB;
      valueText = `${modelB.name} delivers higher benchmark value at ${bVal.toFixed(1)} pts/$ (score ${fmtScore(bScore)} at ${fmtRate(bOut)} output) versus ${modelA.name} at ${aVal.toFixed(1)} pts/$ (score ${fmtScore(aScore)} at ${fmtRate(aOut)} output).`;
    } else {
      valueText = `${modelA.name} and ${modelB.name} tie on benchmark value at ${aVal.toFixed(1)} pts/$.`;
    }
  }

  // Actionable decision-focused verdict tailored to actual trade-offs
  const tradeOffs: string[] = [];
  if (scoreWinner && cheaperWinner && scoreWinner.slug !== cheaperWinner.slug) {
    tradeOffs.push(
      `Pick ${scoreWinner.name} (${fmtScore(scoreWinner.score)} score) when higher benchmark accuracy matters more than token cost, or pick ${cheaperWinner.name} (${fmtRate(cheaperWinner.inputPer1M)} in / ${fmtRate(cheaperWinner.outputPer1M)} out) to keep API spend lower.`
    );
  } else if (scoreWinner) {
    tradeOffs.push(
      `${scoreWinner.name} leads on benchmark score (${fmtScore(scoreWinner.score)}).`
    );
  } else if (cheaperWinner) {
    tradeOffs.push(
      `${cheaperWinner.name} is the lower-cost option (${fmtRate(cheaperWinner.inputPer1M)} in / ${fmtRate(cheaperWinner.outputPer1M)} out).`
    );
  }

  if (fasterWinner) {
    tradeOffs.push(
      `For low-wait streaming or real-time responses, ${fasterWinner.name} is faster at ${fmtThroughput(fasterWinner.tokPerSec)}.`
    );
  }

  if (valueWinner && (!scoreWinner || valueWinner.slug !== scoreWinner.slug)) {
    tradeOffs.push(
      `${valueWinner.name} stretches budget further on a score-per-dollar basis (${(valueWinner.slug === modelA.slug ? aVal! : bVal!).toFixed(1)} pts/$).`
    );
  }

  const verdict =
    tradeOffs.length > 0
      ? tradeOffs.join(' ')
      : `Compare ${modelA.name} (${modelA.provider}) and ${modelB.name} (${modelB.provider}) across per-1M token pricing, benchmark score, context length, and speed.`;

  const recA = `${modelA.name} (${modelA.provider}) fits workloads prioritizing ${
    scoreWinner?.slug === modelA.slug
      ? 'top benchmark accuracy'
      : cheaperWinner?.slug === modelA.slug
      ? 'lower per-token API cost'
      : fasterWinner?.slug === modelA.slug
      ? 'higher token generation throughput'
      : fmtExtraList(modelA.bestFor) !== 'N/A'
      ? fmtExtraList(modelA.bestFor).toLowerCase()
      : 'its target API profile'
  } (${fmtRate(aIn)} in / ${fmtRate(aOut)} out, score ${fmtScore(aScore)}).`;

  const recB = `${modelB.name} (${modelB.provider}) fits workloads prioritizing ${
    scoreWinner?.slug === modelB.slug
      ? 'top benchmark accuracy'
      : cheaperWinner?.slug === modelB.slug
      ? 'lower per-token API cost'
      : fasterWinner?.slug === modelB.slug
      ? 'higher token generation throughput'
      : fmtExtraList(modelB.bestFor) !== 'N/A'
      ? fmtExtraList(modelB.bestFor).toLowerCase()
      : 'its target API profile'
  } (${fmtRate(bIn)} in / ${fmtRate(bOut)} out, score ${fmtScore(bScore)}).`;

  return {
    verdict,
    cheaperText,
    fasterText,
    qualityText,
    valueText,
    recA,
    recB,
  };
}

function buildSlugComparisonJsonLd(
  modelA: CatalogModel,
  modelB: CatalogModel,
  pairSlug: string,
  analysis: ReturnType<typeof buildComparisonAnalysis>
) {
  const pageUrl = `${BASE_URL}/compare/${pairSlug}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: `${modelA.name} vs ${modelB.name}: API Pricing, Benchmarks & Speed`,
        description: analysis.verdict,
        isPartOf: {
          '@type': 'WebSite',
          name: 'PromptBill',
          url: BASE_URL,
        },
        about: [
          {
            '@type': 'SoftwareApplication',
            name: modelA.name,
            applicationCategory: 'AI Model',
            provider: { '@type': 'Organization', name: modelA.provider },
          },
          {
            '@type': 'SoftwareApplication',
            name: modelB.name,
            applicationCategory: 'AI Model',
            provider: { '@type': 'Organization', name: modelB.provider },
          },
        ],
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: BASE_URL,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Compare',
              item: `${BASE_URL}/compare`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: `${modelA.name} vs ${modelB.name}`,
              item: pageUrl,
            },
          ],
        },
      },
      {
        '@type': 'Table',
        about: `Head-to-head API token pricing, benchmark score, latency, throughput, and context window comparison between ${modelA.name} and ${modelB.name}`,
        mainEntityOfPage: pageUrl,
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Which is cheaper: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: analysis.cheaperText,
            },
          },
          {
            '@type': 'Question',
            name: `Which is faster: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: analysis.fasterText,
            },
          },
          {
            '@type': 'Question',
            name: `Which has a higher benchmark score: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: analysis.qualityText,
            },
          },
          {
            '@type': 'Question',
            name: `Which offers better benchmark value: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: analysis.valueText,
            },
          },
        ],
      },
    ],
  };
}

export default async function CompareSlugPage({ params }: CompareSlugPageProps) {
  const { slug } = await params;
  const pair = parseComparisonSlug(slug);
  if (!pair || pair.modelA.slug === pair.modelB.slug) {
    notFound();
  }

  const { modelA, modelB } = pair;
  const resolvedSlug = pair.slug;
  const analysis = buildComparisonAnalysis(modelA, modelB);
  const jsonLd = buildSlugComparisonJsonLd(modelA, modelB, resolvedSlug, analysis);

  const presets = [
    { label: 'Light Chat (1k in / 300 out × 10k req/mo)', inTok: 1_000, outTok: 300, reqs: 10_000 },
    { label: 'RAG / Coding (8k in / 1.5k out × 25k req/mo)', inTok: 8_000, outTok: 1_500, reqs: 25_000 },
    { label: 'High-Volume Agent (20k in / 4k out × 100k req/mo)', inTok: 20_000, outTok: 4_000, reqs: 100_000 },
  ];

  const subBenchmarks = getSubBenchmarkPairs(modelA, modelB);
  const reverseSlug = `${modelB.slug}-vs-${modelA.slug}`;
  const relatedOpponents = ALL_MODELS.filter(
    (m) => m.slug !== modelA.slug && m.slug !== modelB.slug
  ).slice(0, 6);

  return (
    <SiteShell
      title={`${modelA.name} vs ${modelB.name}`}
      subtitle={`promptbill.online/compare/${resolvedSlug} · API Pricing, Benchmarks & Speed`}
    >
      <article className="mx-auto max-w-5xl pb-16">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-900">Home</Link>
          <span className="mx-1.5">/</span>
          <Link href="/compare" className="hover:text-slate-900">Compare</Link>
          <span className="mx-1.5">/</span>
          <span className="text-slate-800 font-medium">{modelA.name} vs {modelB.name}</span>
        </nav>

        <header className="space-y-3 border-b border-slate-200 pb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Head-to-Head Model Comparison
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
            {modelA.name} vs {modelB.name}
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Side-by-side API token pricing, benchmark scores, context length, latency, and throughput.
          </p>
          <p className="pt-1 text-sm text-slate-800 leading-relaxed">
            <strong className="font-semibold text-slate-950">Bottom Line: </strong>
            {analysis.verdict}
          </p>
        </header>

        <section aria-labelledby="core-metrics-heading" className="py-8 border-b border-slate-200">
          <h2 id="core-metrics-heading" className="text-lg font-bold text-slate-950 mb-4">
            Core Pricing, Benchmarks &amp; Specs
          </h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3 py-3">Metric</th>
                  <th className="px-3 py-3">
                    <Link href={`/models/${modelA.slug}`} className="text-slate-950 hover:underline">
                      {modelA.name}
                    </Link>
                  </th>
                  <th className="px-3 py-3">
                    <Link href={`/models/${modelB.slug}`} className="text-slate-950 hover:underline">
                      {modelB.name}
                    </Link>
                  </th>
                </tr>
              </thead>
              <tbody>
                {renderRow('Provider', modelA.provider, modelB.provider, modelA.slug, modelB.slug)}
                {renderRow('Benchmark Score', fmtScore(modelA.score), fmtScore(modelB.score), modelA.slug, modelB.slug)}
                {renderRow(
                  'Value (Score/$)',
                  fmtValuePerDollar(modelA.score, modelA.outputPer1M),
                  fmtValuePerDollar(modelB.score, modelB.outputPer1M),
                  modelA.slug,
                  modelB.slug
                )}
                {renderRow('Input / 1M Tokens', fmtRate(modelA.inputPer1M), fmtRate(modelB.inputPer1M), modelA.slug, modelB.slug)}
                {renderRow('Output / 1M Tokens', fmtRate(modelA.outputPer1M), fmtRate(modelB.outputPer1M), modelA.slug, modelB.slug)}
                {renderRow(
                  'Blended Average / 1M',
                  fmtBlendedRate(modelA.inputPer1M, modelA.outputPer1M),
                  fmtBlendedRate(modelB.inputPer1M, modelB.outputPer1M),
                  modelA.slug,
                  modelB.slug
                )}
                {renderRow('Prompt Caching', fmtCachingRate(modelA), fmtCachingRate(modelB), modelA.slug, modelB.slug)}
                {renderRow('Batch API', fmtBatchRate(modelA), fmtBatchRate(modelB), modelA.slug, modelB.slug)}
                {renderRow('Context Window', fmtContext(modelA.contextWindow), fmtContext(modelB.contextWindow), modelA.slug, modelB.slug)}
                {renderRow('Output Speed', fmtThroughput(modelA.tokPerSec), fmtThroughput(modelB.tokPerSec), modelA.slug, modelB.slug)}
                {renderRow('TTFT Latency', fmtLatency(modelA.latencyMs), fmtLatency(modelB.latencyMs), modelA.slug, modelB.slug)}
                {renderRow('Best For', fmtExtraList(modelA.bestFor), fmtExtraList(modelB.bestFor), modelA.slug, modelB.slug)}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="workload-cost-heading" className="py-8 border-b border-slate-200 space-y-4">
          <div>
            <h2 id="workload-cost-heading" className="text-lg font-bold text-slate-950">
              Estimated Monthly API Cost by Workload
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Projected monthly spend from official per-1M input and output token rates before caching or batch discounts.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Workload Profile</th>
                  <th className="px-3 py-2.5">{modelA.name}</th>
                  <th className="px-3 py-2.5">{modelB.name}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {presets.map((p) => {
                  const costA = estimateMonthlyCost(modelA, p.inTok, p.outTok, p.reqs);
                  const costB = estimateMonthlyCost(modelB, p.inTok, p.outTok, p.reqs);
                  return (
                    <tr key={p.label}>
                      <td className="px-3 py-3 font-medium text-slate-700">{p.label}</td>
                      <td className="px-3 py-3 font-mono text-slate-950">
                        {costA !== null ? `${fmtCurrencyExact(costA)}/mo` : 'N/A'}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-950">
                        {costB !== null ? `${fmtCurrencyExact(costB)}/mo` : 'N/A'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {subBenchmarks.length > 0 ? (
          <section aria-labelledby="sub-benchmarks-heading" className="py-8 border-b border-slate-200 space-y-4">
            <div>
              <h2 id="sub-benchmarks-heading" className="text-lg font-bold text-slate-950">
                Capability &amp; Benchmark Breakdown
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Task-specific sub-scores where catalog benchmark metrics are available.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">{modelA.name}</th>
                    <th className="px-3 py-2.5">{modelB.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {subBenchmarks.map((sb) =>
                    renderRow(sb.label, sb.valA, sb.valB, modelA.slug, modelB.slug)
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="when-to-pick-heading" className="py-8 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-1.5">
            <h2 id="when-to-pick-heading" className="text-base font-bold text-slate-950">
              When to choose {modelA.name}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{analysis.recA}</p>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-950">
              When to choose {modelB.name}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{analysis.recB}</p>
          </div>
        </section>

        <section aria-labelledby="comparison-faq-heading" className="py-8 border-b border-slate-200 space-y-4">
          <h2 id="comparison-faq-heading" className="text-lg font-bold text-slate-950">
            Frequently Asked Questions: {modelA.name} vs {modelB.name}
          </h2>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-semibold text-slate-950">
                Which is cheaper: {modelA.name} or {modelB.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{analysis.cheaperText}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-950">
                Which is faster: {modelA.name} or {modelB.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{analysis.fasterText}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-950">
                Which has a higher benchmark score: {modelA.name} or {modelB.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{analysis.qualityText}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-950">
                Which offers better benchmark value: {modelA.name} or {modelB.name}?
              </dt>
              <dd className="mt-1 text-slate-600">{analysis.valueText}</dd>
            </div>
          </dl>
        </section>

        {relatedOpponents.length > 0 ? (
          <section aria-labelledby="related-matchups-heading" className="py-8 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="related-matchups-heading" className="text-base font-bold text-slate-950">
                More {modelA.name} Comparisons
              </h2>
              <Link
                href={`/compare/${reverseSlug}`}
                className="text-xs font-semibold text-slate-700 hover:underline"
              >
                Reverse order: {modelB.name} vs {modelA.name} →
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {relatedOpponents.map((opp) => (
                <Link
                  key={opp.slug}
                  href={`/compare/${modelA.slug}-vs-${opp.slug}`}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-medium text-slate-800 hover:bg-slate-50"
                >
                  {modelA.name} vs {opp.name}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <div className="pt-8 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/compare?a=${modelA.slug}&b=${modelB.slug}`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-950 hover:bg-slate-50"
            >
              Open Full Comparator
            </Link>
            <Link
              href="/leaderboard"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-950 hover:bg-slate-50"
            >
              View Leaderboard
            </Link>
          </div>
          <p className="text-xs text-slate-500">
            Catalog pricing &amp; benchmarks on PromptBill · Verify official provider rates before production billing.
          </p>
        </div>
      </article>
    </SiteShell>
  );
}
