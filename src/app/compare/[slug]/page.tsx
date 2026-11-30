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

export function generateStaticParams() {
  return getAutoComparisonPairs(48).map((p) => ({ slug: p.slug }));
}

function fitLength(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.65) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\-–—·/]+$/, '').trim()}…`;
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
        canonical: 'https://promptbill.online/compare',
      },
      openGraph: {
        type: 'website',
        locale: 'en_US',
        url: 'https://promptbill.online/compare',
        siteName: 'PromptBill',
        title: 'Model Comparison Not Found | PromptBill',
        description: 'Requested model comparison could not be found.',
        images: [
          {
            url: 'https://promptbill.online/opengraph-image',
            width: 1200,
            height: 630,
            alt: 'PromptBill — LLM API Pricing & Benchmark Comparison',
          },
        ],
      },
    };
  }

  const { modelA, modelB } = pair;
  // Keep title well under 75 chars (including root layout's " | PromptBill" template suffix)
  const title = fitLength(`${modelA.name} vs ${modelB.name}: API Pricing & Speed`, 58);

  const fmtShortRate = (v?: number | null) =>
    typeof v === 'number' && Number.isFinite(v) ? `$${v.toFixed(2)}` : 'N/A';
  const fmtShortScore = (v?: number | null) =>
    typeof v === 'number' && Number.isFinite(v) ? v.toFixed(1) : 'N/A';
  const fmtShortSpeed = (v?: number | null) =>
    typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)} tok/s` : 'N/A';

  // Keep meta description <= 160 chars
  const description = fitLength(
    `Compare ${modelA.name} (${fmtShortRate(modelA.inputPer1M)}/${fmtShortRate(
      modelA.outputPer1M
    )}/1M, ${fmtShortScore(modelA.score)}, ${fmtShortSpeed(modelA.tokPerSec)}) vs ${modelB.name} (${fmtShortRate(
      modelB.inputPer1M
    )}/${fmtShortRate(modelB.outputPer1M)}/1M, ${fmtShortScore(modelB.score)}, ${fmtShortSpeed(modelB.tokPerSec)}).`,
    158
  );

  const ogImageUrl = 'https://promptbill.online/opengraph-image';
  const ogImageAlt = `${modelA.name} vs ${modelB.name} — API Pricing, Benchmarks & Speed on PromptBill`;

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
      canonical: `https://promptbill.online/compare/${pair.slug}`,
    },
    openGraph: {
      type: 'article',
      locale: 'en_US',
      url: `https://promptbill.online/compare/${pair.slug}`,
      siteName: 'PromptBill',
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: ogImageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [
        {
          url: ogImageUrl,
          alt: ogImageAlt,
        },
      ],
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

function buildSlugComparisonJsonLd(modelA: CatalogModel, modelB: CatalogModel, pairSlug: string) {
  const aIn = typeof modelA.inputPer1M === 'number' && Number.isFinite(modelA.inputPer1M) ? modelA.inputPer1M : null;
  const aOut = typeof modelA.outputPer1M === 'number' && Number.isFinite(modelA.outputPer1M) ? modelA.outputPer1M : null;
  const bIn = typeof modelB.inputPer1M === 'number' && Number.isFinite(modelB.inputPer1M) ? modelB.inputPer1M : null;
  const bOut = typeof modelB.outputPer1M === 'number' && Number.isFinite(modelB.outputPer1M) ? modelB.outputPer1M : null;

  const aAvg = aIn !== null && aOut !== null ? (aIn + aOut) / 2 : aOut ?? aIn;
  const bAvg = bIn !== null && bOut !== null ? (bIn + bOut) / 2 : bOut ?? bIn;

  let cheaperText = `Pricing details are partially unavailable to determine whether ${modelA.name} or ${modelB.name} is cheaper.`;
  if (aAvg !== null && bAvg !== null) {
    if (aAvg < bAvg) {
      cheaperText = `${modelA.name} is cheaper overall (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens) than ${modelB.name} (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens).`;
    } else if (bAvg < aAvg) {
      cheaperText = `${modelB.name} is cheaper overall (${fmtRate(bIn)} input / ${fmtRate(bOut)} output per 1M tokens) than ${modelA.name} (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens).`;
    } else {
      cheaperText = `${modelA.name} and ${modelB.name} have equal blended API rates (${fmtRate(aIn)} input / ${fmtRate(aOut)} output per 1M tokens).`;
    }
  }

  const aSpeed = typeof modelA.tokPerSec === 'number' && Number.isFinite(modelA.tokPerSec) ? modelA.tokPerSec : null;
  const bSpeed = typeof modelB.tokPerSec === 'number' && Number.isFinite(modelB.tokPerSec) ? modelB.tokPerSec : null;

  let fasterText = `Throughput data is currently unavailable to compare speed between ${modelA.name} and ${modelB.name}.`;
  if (aSpeed !== null && bSpeed !== null) {
    if (aSpeed > bSpeed) {
      fasterText = `${modelA.name} is faster in generation speed (${fmtThroughput(aSpeed)}) compared to ${modelB.name} (${fmtThroughput(bSpeed)}).`;
    } else if (bSpeed > aSpeed) {
      fasterText = `${modelB.name} is faster in generation speed (${fmtThroughput(bSpeed)}) compared to ${modelA.name} (${fmtThroughput(aSpeed)}).`;
    } else {
      fasterText = `${modelA.name} and ${modelB.name} have the same listed generation speed (${fmtThroughput(aSpeed)}).`;
    }
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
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
              text: cheaperText,
            },
          },
          {
            '@type': 'Question',
            name: `Which is faster: ${modelA.name} or ${modelB.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: fasterText,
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

  const jsonLd = buildSlugComparisonJsonLd(modelA, modelB, resolvedSlug);

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="space-y-2 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Head-to-Head Model Comparison
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          {modelA.name} vs {modelB.name}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Side-by-side API token pricing, benchmark scores, context length, and throughput.
        </p>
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
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex flex-wrap gap-3 text-sm">
        <Link
          href="/compare"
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
