import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ALL_MODELS,
  getAutoComparisonPairs,
  getModelBySlug,
  type CatalogModel,
} from '@/lib/catalog';

interface ModelSlugPageProps {
  params: Promise<{ slug: string }>;
}

function fmtRate(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'N/A';
  return `$${val.toFixed(2)} / 1M`;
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
  return ALL_MODELS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: ModelSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const model = getModelBySlug ? getModelBySlug(slug) : ALL_MODELS.find((m) => m.slug === slug);
  if (!model) {
    return {
      title: 'Model Details',
      description: 'API token pricing, throughput, context window, and benchmark scores.',
    };
  }

  const title = `${model.name} — API Pricing, Speed & Benchmarks`;
  const description = `${model.name} by ${model.provider}: ${fmtRate(model.inputPer1M)} input, ${fmtRate(
    model.outputPer1M
  )} output, ${fmtThroughput(model.tokPerSec)}, ${fmtContext(model.contextWindow)} context.`;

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
      type: 'website',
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

  const relatedComparisons = getAutoComparisonPairs(48).filter(
    (p) =>
      p.modelA?.slug === resolvedModel.slug ||
      p.modelB?.slug === resolvedModel.slug
  );

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <header className="space-y-2 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {resolvedModel.provider}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          {resolvedModel.name}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          API pricing, benchmark performance, context window, and output speed.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Input / Output</div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-950">
            {fmtRate(resolvedModel.inputPer1M)} · {fmtRate(resolvedModel.outputPer1M)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Benchmark Score</div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-950">
            {fmtScore(resolvedModel.score)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Speed &amp; Context</div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-950">
            {fmtThroughput(resolvedModel.tokPerSec)} · {fmtContext(resolvedModel.contextWindow)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Provider</div>
          <div className="mt-1 text-sm font-bold text-slate-950">{resolvedModel.provider}</div>
        </div>
      </div>

      {relatedComparisons.length > 0 && (
        <section className="space-y-3 mb-8">
          <h2 className="text-lg font-semibold text-slate-900">Head-to-Head Comparisons</h2>
          <div className="flex flex-wrap gap-2">
            {relatedComparisons.map((pair) => (
              <Link
                key={pair.slug}
                href={`/compare/${pair.slug}`}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                {pair.modelA.name} vs {pair.modelB.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href="/compare"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
        >
          Open Comparator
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
