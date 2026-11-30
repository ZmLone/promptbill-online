import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getActiveModels, getModelBySlug, type CatalogModel } from '@/lib/catalog';

interface ModelSlugPageProps {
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

function fmtContext(val?: number | null): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'N/A';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K`;
  return String(val);
}

export function generateStaticParams() {
  return getActiveModels().map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: ModelSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const model = getModelBySlug(slug);
  if (!model) {
    return {
      title: 'Model Not Found',
      description: 'Explore LLM API pricing, benchmarks, context limits, and speed on PromptBill.',
    };
  }

  const provenanceStatus =
    model.benchmarkProvenance?.status ||
    model.provenanceStatus ||
    (String(model.evidence || '').toLowerCase() === 'verified' ? 'verified' : 'tracked');

  const hasScore = typeof model.score === 'number' && Number.isFinite(model.score);
  const hasSpeed = typeof model.tokPerSec === 'number' && Number.isFinite(model.tokPerSec);

  const scoreSummary = hasScore
    ? `score ${(model.score as number).toFixed(1)} (${provenanceStatus})`
    : 'benchmark metrics tracked on PromptBill';
  const speedSummary = hasSpeed
    ? `, ~${Math.round(model.tokPerSec as number)} tok/s throughput`
    : '';

  const title = `${model.name} (${model.provider}) — API Pricing & Benchmarks`;
  const description = `${model.name} by ${model.provider}: ${fmtRate(
    model.inputPer1M ?? null
  )} input, ${fmtRate(model.outputPer1M ?? null)} output, ${scoreSummary}${speedSummary}.`;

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
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function ModelDetailPage({ params }: ModelSlugPageProps) {
  const { slug } = await params;
  const model: CatalogModel | undefined = getModelBySlug(slug);
  if (!model) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <header className="space-y-2 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {model.provider}
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
          {model.name}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">
          Token pricing, benchmark score, context capacity, and throughput details.
        </p>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Benchmark Score</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-950">
            {fmtScore(model.score ?? null)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Input / 1M</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-950">
            {fmtRate(model.inputPer1M ?? null)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Output / 1M</div>
          <div className="mt-1 font-mono text-xl font-bold text-slate-950">
            {fmtRate(model.outputPer1M ?? null)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Speed & Context</div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-950">
            {fmtThroughput(model.tokPerSec ?? null)} · {fmtContext(model.contextWindow ?? null)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href={`/compare?a=${model.slug}`}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
        >
          Compare {model.name}
        </Link>
        <Link
          href="/models"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50"
        >
          All Models
        </Link>
      </div>
    </main>
  );
}
