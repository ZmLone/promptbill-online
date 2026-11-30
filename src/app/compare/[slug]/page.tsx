import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ALL_MODELS,
  getAutoComparisonPairs,
  parseComparisonSlug,
  type CatalogModel,
} from '@/lib/catalog';

interface CompareSlugPageProps {
  params: Promise<{ slug: string }>;
}

function fmtRate(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `$${val.toFixed(2)}/1M`;
}

function fmtScore(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return val.toFixed(1);
}

function fmtThroughput(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `${Math.round(val)} tok/s`;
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
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'N/A';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K`;
  return String(val);
}

function fmtValuePerDollar(score?: number | null, outputPer1M?: number | null): string {
  if (
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    typeof outputPer1M !== 'number' ||
    !Number.isFinite(outputPer1M) ||
    outputPer1M <= 0
  ) {
    return 'N/A';
  }
  return `${(score / outputPer1M).toFixed(1)} pts/$`;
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
  const readVal =
    typeof m.cachedReadPer1M === 'number' && Number.isFinite(m.cachedReadPer1M)
      ? m.cachedReadPer1M
      : typeof m.cachedInputPer1M === 'number' && Number.isFinite(m.cachedInputPer1M)
      ? m.cachedInputPer1M
      : null;
  const writeVal =
    typeof m.cacheWritePer1M === 'number' && Number.isFinite(m.cacheWritePer1M)
      ? m.cacheWritePer1M
      : null;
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
  const rawPct =
    typeof m.batchDiscountPct === 'number' && Number.isFinite(m.batchDiscountPct)
      ? m.batchDiscountPct
      : typeof m.batchDiscount === 'number' && Number.isFinite(m.batchDiscount)
      ? m.batchDiscount
      : null;
  if (rawPct !== null && rawPct > 0) {
    const pct = rawPct > 0 && rawPct <= 1 ? Math.round(rawPct * 100) : Math.round(rawPct);
    return `-${pct}% batch discount`;
  }
  return 'N/A';
}

function buildComparisonSummary(modelA: CatalogModel, modelB: CatalogModel): {
  verdict: string;
  cheaperText: string;
  fasterText: string;
  valueText: string;
} {
  const aIn = typeof modelA.inputPer1M === 'number' && Number.isFinite(modelA.inputPer1M) ? modelA.inputPer1M : null;
  const aOut = typeof modelA.outputPer1M === 'number' && Number.isFinite(modelA.outputPer1M) ? modelA.outputPer1M : null;
  const bIn = typeof modelB.inputPer1M === 'number' && Number.isFinite(modelB.inputPer1M) ? modelB.inputPer1M : null;
  const bOut = typeof modelB.outputPer1M === 'number' && Number.isFinite(modelB.outputPer1M) ? modelB.outputPer1M : null;

  const aAvg = aIn !== null && aOut !== null ? (aIn + aOut) / 2 : aOut ?? aIn;
  const bAvg = bIn !== null && bOut !== null ? (bIn + bOut) / 2 : bOut ?? bIn;

  let cheaperText = `Pricing details are partially unavailable to determine whether ${modelA.name} or ${modelB.name} is cheaper.`;
  let cheaperWinner: CatalogModel | null = null;
  if (aAvg !== null && bAvg !== null) {
    if (aAvg < bAvg) {
      cheaperWinner = modelA;
      cheaperText = `${modelA.name} is cheaper overall (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens) than ${modelB.name} (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens).`;
    } else if (bAvg < aAvg) {
      cheaperWinner = modelB;
      cheaperText = `${modelB.name} is cheaper overall (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens) than ${modelA.name} (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens).`;
    } else {
      cheaperText = `${modelA.name} and ${modelB.name} have equal blended API rates (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens).`;
    }
  }

  const aSpeed = typeof modelA.tokPerSec === 'number' && Number.isFinite(modelA.tokPerSec) ? modelA.tokPerSec : null;
  const bSpeed = typeof modelB.tokPerSec === 'number' && Number.isFinite(modelB.tokPerSec) ? modelB.tokPerSec : null;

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

  const aVal =
    typeof modelA.score === 'number' && Number.isFinite(modelA.score) && aOut !== null && aOut > 0
      ? modelA.score / aOut
      : null;
  const bVal =
    typeof modelB.score === 'number' && Number.isFinite(modelB.score) && bOut !== null && bOut > 0
      ? modelB.score / bOut
      : null;

  let valueText = `Score-per-dollar efficiency requires both benchmark score and positive output token pricing for ${modelA.name} and ${modelB.name}.`;
  let valueWinner: CatalogModel | null = null;
  if (aVal !== null && bVal !== null) {
    if (aVal > bVal) {
      valueWinner = modelA;
      valueText = `${modelA.name} delivers higher benchmark value at ${aVal.toFixed(1)} pts/$ (score ${fmtScore(modelA.score)} at ${fmtRate(aOut)} output) versus ${modelB.name} at ${bVal.toFixed(1)} pts/$ (score ${fmtScore(modelB.score)} at ${fmtRate(bOut)} output).`;
    } else if (bVal > aVal) {
      valueWinner = modelB;
      valueText = `${modelB.name} delivers higher benchmark value at ${bVal.toFixed(1)} pts/$ (score ${fmtScore(modelB.score)} at ${fmtRate(bOut)} output) versus ${modelA.name} at ${aVal.toFixed(1)} pts/$ (score ${fmtScore(modelA.score)} at ${fmtRate(aOut)} output).`;
    } else {
      valueText = `${modelA.name} and ${modelB.name} tie on benchmark value at ${aVal.toFixed(1)} pts/$.`;
    }
  }

  const aScore = typeof modelA.score === 'number' && Number.isFinite(modelA.score) ? modelA.score : null;
  const bScore = typeof modelB.score === 'number' && Number.isFinite(modelB.score) ? modelB.score : null;
  const scoreWinner =
    aScore !== null && bScore !== null
      ? aScore > bScore
        ? modelA
        : bScore > aScore
        ? modelB
        : null
      : null;

  const parts: string[] = [];
  if (scoreWinner) {
    parts.push(`${scoreWinner.name} leads on benchmark score (${fmtScore(scoreWinner.score)}).`);
  }
  if (cheaperWinner && (!scoreWinner || cheaperWinner.slug !== scoreWinner.slug)) {
    parts.push(`${cheaperWinner.name} offers lower API token pricing.`);
  }
  if (fasterWinner) {
    parts.push(`${fasterWinner.name} leads output throughput at ${fmtThroughput(fasterWinner.tokPerSec)}.`);
  }
  if (parts.length === 0) {
    parts.push(`Compare ${modelA.name} and ${modelB.name} across API token costs, throughput, context window, and benchmark performance.`);
  }

  return {
    verdict: parts.join(' '),
    cheaperText,
    fasterText,
    valueText,
  };
}

export function generateStaticParams() {
  return getAutoComparisonPairs(48).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: CompareSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const pair = parseComparisonSlug(slug);
  if (!pair) {
    return {
      title: 'Model Comparison Not Found',
      description: 'Requested model comparison could not be found.',
      robots: {
        index: false,
        follow: true,
      },
      alternates: {
        canonical: 'https://promptbill.online/compare',
      },
    };
  }

  const { modelA, modelB } = pair;
  const title = `${modelA.name} vs ${modelB.name} — Pricing, Speed & Benchmarks`;
  const description = `Compare ${modelA.name} (${fmtRate(modelA.inputPer1M)}/${fmtRate(
    modelA.outputPer1M
  )}, score ${fmtScore(modelA.score)}) vs ${modelB.name} (${fmtRate(
    modelB.inputPer1M
  )}/${fmtRate(modelB.outputPer1M)}, score ${fmtScore(modelB.score)}).`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://promptbill.online/compare/${pair.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://promptbill.online/compare/${pair.slug}`,
      type: 'website',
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
      <td className="px-4 py-3 font-medium text-slate-600">{label}</td>
      <td className="px-4 py-3 font-mono text-slate-900" data-model={slugA}>
        {valA}
      </td>
      <td className="px-4 py-3 font-mono text-slate-900" data-model={slugB}>
        {valB}
      </td>
    </tr>
  );
}

function buildSlugComparisonJsonLd(
  modelA: CatalogModel,
  modelB: CatalogModel,
  pairSlug: string,
  summary: { cheaperText: string; fasterText: string; valueText: string }
) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `https://promptbill.online/compare/${pairSlug}#webpage`,
        url: `https://promptbill.online/compare/${pairSlug}`,
        name: `${modelA.name} vs ${modelB.name} — Pricing, Speed & Benchmarks`,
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
              name: 'Compare',
              item: 'https://promptbill.online/compare',
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: `${modelA.name} vs ${modelB.name}`,
              item: `https://promptbill.online/compare/${pairSlug}`,
            },
          ],
        },
      },
      {
        '@type': 'Table',
        about: `Head-to-head comparison between ${modelA.name} and ${modelB.name}`,
        mainEntityOfPage: `https://promptbill.online/compare/${pairSlug}`,
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Which is cheaper: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: summary.cheaperText,
            },
          },
          {
            '@type': 'Question',
            name: `Which is faster: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: summary.fasterText,
            },
          },
          {
            '@type': 'Question',
            name: `Which offers better benchmark value: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: summary.valueText,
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
  const summary = buildComparisonSummary(modelA, modelB);
  const jsonLd = buildSlugComparisonJsonLd(modelA, modelB, resolvedSlug, summary);

  const reverseSlug = `${modelB.slug}-vs-${modelA.slug}`;
  const relatedOpponents = ALL_MODELS.filter(
    (m) => m.slug !== modelA.slug && m.slug !== modelB.slug
  ).slice(0, 4);

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="space-y-3 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Head-to-Head Model Comparison
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          {modelA.name} vs {modelB.name}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Side-by-side API token pricing, benchmark scores, context length, and throughput.
        </p>
        <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 px-4 py-3 text-sm text-slate-800">
          <span className="font-semibold text-slate-950">Key Takeaway: </span>
          {summary.verdict}
        </div>
      </header>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Metric</th>
              <th className="px-4 py-3">
                <Link href={`/models/${modelA.slug}`} className="text-slate-950 hover:underline">
                  {modelA.name}
                </Link>
              </th>
              <th className="px-4 py-3">
                <Link href={`/models/${modelB.slug}`} className="text-slate-950 hover:underline">
                  {modelB.name}
                </Link>
              </th>
            </tr>
          </thead>
          <tbody>
            {renderRow('Provider', modelA.provider, modelB.provider, modelA.slug, modelB.slug)}
            {renderRow(
              'Benchmark Score',
              fmtScore(modelA.score),
              fmtScore(modelB.score),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Value (Score/$)',
              fmtValuePerDollar(modelA.score, modelA.outputPer1M),
              fmtValuePerDollar(modelB.score, modelB.outputPer1M),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Input / 1M Tokens',
              fmtRate(modelA.inputPer1M),
              fmtRate(modelB.inputPer1M),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Output / 1M Tokens',
              fmtRate(modelA.outputPer1M),
              fmtRate(modelB.outputPer1M),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Prompt Caching',
              fmtCachingRate(modelA),
              fmtCachingRate(modelB),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Batch API',
              fmtBatchRate(modelA),
              fmtBatchRate(modelB),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Context Window',
              fmtContext(modelA.contextWindow),
              fmtContext(modelB.contextWindow),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Output Speed',
              fmtThroughput(modelA.tokPerSec),
              fmtThroughput(modelB.tokPerSec),
              modelA.slug,
              modelB.slug
            )}
            {renderRow(
              'Best For',
              fmtExtraList(modelA.bestFor),
              fmtExtraList(modelB.bestFor),
              modelA.slug,
              modelB.slug
            )}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="comparison-faq-heading" className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 id="comparison-faq-heading" className="text-lg font-bold text-slate-950">
          Quick Answers: {modelA.name} vs {modelB.name}
        </h2>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold text-slate-900">
              Which is cheaper: {modelA.name} or {modelB.name}?
            </dt>
            <dd className="mt-1 text-slate-600">{summary.cheaperText}</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">
              Which is faster: {modelA.name} or {modelB.name}?
            </dt>
            <dd className="mt-1 text-slate-600">{summary.fasterText}</dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">
              Which offers better benchmark value: {modelA.name} or {modelB.name}?
            </dt>
            <dd className="mt-1 text-slate-600">{summary.valueText}</dd>
          </div>
        </dl>
      </section>

      {relatedOpponents.length > 0 ? (
        <section aria-labelledby="related-matchups-heading" className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="related-matchups-heading" className="text-base font-bold text-slate-950">
              Related Matchups for {modelA.name}
            </h2>
            <Link
              href={`/compare/${reverseSlug}`}
              className="text-xs font-semibold text-slate-700 hover:underline"
            >
              Reverse view: {modelB.name} vs {modelA.name} →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {relatedOpponents.map((opp) => (
              <Link
                key={opp.slug}
                href={`/compare/${modelA.slug}-vs-${opp.slug}`}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800 hover:bg-slate-100"
              >
                {modelA.name} vs {opp.name}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-8 flex flex-wrap gap-3 text-sm">
        <Link
          href={`/compare?a=${modelA.slug}&b=${modelB.slug}`}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
        >
          Open Full Comparator
        </Link>
        <Link
          href="/leaderboard"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
        >
          View Leaderboard
        </Link>
      </div>
    </main>
  );
}
