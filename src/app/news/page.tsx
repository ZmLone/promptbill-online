import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/SiteShell';

export const metadata: Metadata = {
  title: 'Pricing & Catalog Updates',
  description: 'Explore verified LLM API token pricing, model benchmarks, and cost calculators on PromptBill.',
  alternates: {
    canonical: 'https://promptbill.online/pricing',
  },
  robots: {
    index: false,
    follow: true,
  },
};

export default function NewsIndexPage() {
  return (
    <SiteShell hidePageHeader>
      <div className="mx-auto max-w-3xl py-10">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            Updates &amp; Pricing Index
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Our dedicated news feed is temporarily paused while we focus on live per-1M token pricing tables,
            benchmark comparisons, and interactive cost calculators.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2 text-xs">
            <Link
              href="/pricing"
              className="rounded-xl bg-slate-950 px-4 py-2.5 font-semibold text-white hover:bg-slate-800"
            >
              Browse API Pricing →
            </Link>
            <Link
              href="/models"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Explore Models Directory
            </Link>
            <Link
              href="/compare"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-800 hover:bg-slate-50"
            >
              Compare Models
            </Link>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
