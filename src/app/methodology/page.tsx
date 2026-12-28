import { pageMetadata } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorialShell } from '@/components/editorial/EditorialShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { getRegistryFreshnessSummary } from '../../lib/freshness';

export const metadata: Metadata = pageMetadata({
  title: 'PromptBill Methodology & Data Provenance',
  description:
    'How PromptBill handles official vs. router API pricing, automated validation, calculator formulas, evidence statuses, unresolved data gaps, benchmark limitations, and corrections.',
  path: '/methodology',
});

const sections = [
  { id: "evidence-provenance", title: "Evidence & Provenance Rules" },
  { id: "official-and-hosted-pricing", title: "Official API vs. Third-Party Hosting & Router Pricing" },
  { id: "collection-and-gaps", title: "Automated Collection, Validation & Known Gaps" },
  { id: "benchmarks-and-formulas", title: "Benchmark Scores, Speed & Calculator Formulas" },
  { id: "corrections-and-independence", title: "Corrections Policy & Commercial Independence" },
];

export default function MethodologyPage() {
  const freshness = getRegistryFreshnessSummary();

  return (
    <EditorialShell
      sections={sections}
      title="Methodology, Data Provenance & Limitations"
      subtitle="promptbill.online/methodology · Pricing Sources, Evidence Rules & Evaluation Caveats"
      currentPath="/methodology"
    >
      <div className="space-y-6 text-sm text-slate-700">
        <BreadcrumbSchema items={[{ name: 'Methodology', href: '/methodology' }]} />

        <section id="evidence-provenance" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">1. Evidence &amp; Provenance Rules</h2>
          <p className="leading-relaxed">
            PromptBill separates data by field and hosting source rather than assigning a single blanket label to an entire model. Every pricing, benchmark, and throughput value is categorized as:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-slate-900">Verified (Cited):</strong> Backed by a recorded HTTPS source URL and check timestamp. We further distinguish <strong>primary official provider documentation</strong> from <strong>secondary router/aggregator feeds</strong>.
            </li>
            <li>
              <strong className="text-slate-900">Estimated:</strong> Retained for reference where no direct external citation URL is recorded in the catalog (for example, legacy bulk-imported benchmark scores and throughput snapshots). Reclassifying an uncited entry as <em>Estimated</em> improves accuracy—it does <strong>not</strong> constitute external source verification.
            </li>
            <li>
              <strong className="text-slate-900">Unavailable / N/A:</strong> Used when no reliable supporting value exists. Missing values are never replaced with synthetic defaults or silent zeros.
            </li>
          </ul>
          <p className="text-xs text-slate-600 pt-1">
            Current catalog snapshot: {freshness.totalModels} models · Pricing cited:{' '}
            {freshness.verifiedPricingCount} ({freshness.primaryVerifiedPricingCount} primary
            official docs, {freshness.secondaryVerifiedPricingCount} secondary router/aggregator
            feeds) · {freshness.estimatedPricingCount} estimated · Benchmarks:{' '}
            {freshness.verifiedBenchmarkCount} with external citation URL,{' '}
            {freshness.estimatedBenchmarkCount} catalog-estimated · Speed:{' '}
            {freshness.verifiedSpeedCount} with external citation URL,{' '}
            {freshness.estimatedSpeedCount} catalog-estimated · Latest recorded check:{' '}
            {freshness.latestVerifiedDate ?? 'Not recorded'}.
          </p>
        </section>

        <section id="official-and-hosted-pricing" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">2. Official API vs. Third-Party Hosting &amp; Router Pricing</h2>
          <p className="leading-relaxed">
            A price listed on an API router or third-party inference host is not treated as the model creator&apos;s official direct API price. Official provider rates and third-party/router endpoints are stored separately with their own rates, batch discount terms, and verification status.
          </p>
          <p className="leading-relaxed">
            Always verify current rates, quota limits, and billing terms directly on the provider&apos;s official documentation before committing production spend.
          </p>
        </section>

        <section id="collection-and-gaps" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">3. Automated Collection, Validation &amp; Known Gaps</h2>
          <p className="leading-relaxed">
            Catalog updates combine automated catalog-schema checks, deduplication tests, public feed ingestion scripts (such as OpenRouter metadata), and curated updates. Before static builds publish, PromptBill runs automated catalog audits validating identity mappings, structured pricing units, source URL syntax, and metric consistency.
          </p>
          <p className="leading-relaxed">
            <strong>Known unresolved items tracked openly:</strong> Three Gemma model records carry ambiguous unitless daily limits (<code>tpdLimit: &ldquo;14400&rdquo;</code> — requests vs. tokens per day unverified), four records rely on endpoint-level pricing citations while their top-level <code>pricingProvenance.sourceUrl</code> remains null, and {freshness.estimatedBenchmarkCount} benchmark / {freshness.estimatedSpeedCount} speed values lack direct external citation URLs and are labeled <em>Estimated</em>.
          </p>
        </section>

        <section id="benchmarks-and-formulas" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">4. Benchmark Scores, Speed &amp; Calculator Formulas</h2>
          <p className="leading-relaxed">
            No single benchmark score or tokens-per-second (tok/s) number measures general intelligence or predicts how a model will perform on your specific prompts, schemas, languages, or latency budgets.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-slate-900">Missing or uncited metrics:</strong> Models without a recorded score or speed value display <code className="font-mono text-xs">N/A</code> and sort to the bottom. Values without an external citation URL are labeled <code className="font-mono text-xs">Estimated</code> rather than <code className="font-mono text-xs">Verified</code>.
            </li>
            <li>
              <strong className="text-slate-900">Throughput differences:</strong> Output speed (tok/s) depends on prompt length, concurrency, quantization, reasoning effort, and host hardware—raw numbers across providers are approximate.
            </li>
            <li>
              <strong className="text-slate-900">Score/$ (Canonical Value Efficiency):</strong> Calculated across all pages, charts, and rankings as{' '}
              <code className="font-mono text-xs">Composite Score ÷ Cost of 1,000 standard requests (3,500 input + 500 output tokens each)</code>{' '}
              using standard non-cached token rates. Free ($0 total) or incomplete records display <code className="font-mono text-xs">N/A</code> rather than dividing by zero.
            </li>
            <li>
              <strong className="text-slate-900">3:1 Blended Price ($/1M tokens):</strong> A separate normalized unit-price metric computed as{' '}
              <code className="font-mono text-xs">(3 × Input Rate + Output Rate) ÷ 4</code> (75% input / 25% output tokens) for quick apples-to-apples rate comparisons across token-billed models.
            </li>
            <li>
              <strong className="text-slate-900">Calculator methodology:</strong> Interactive tools apply the same shared pricing engine and structured multimodal schedules (per-image, per-megapixel, per-second, per-minute, per-character, and fine-tuning units), including documented long-context multipliers and minimum charges when present. Taxes, negotiated enterprise discounts, and hidden reasoning tokens are excluded.
            </li>
          </ul>
        </section>

        <section id="corrections-and-independence" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">5. Corrections Policy &amp; Commercial Independence</h2>
          <p className="leading-relaxed">
            Spot an incorrect rate, broken source link, or misleading lifecycle badge? Report it through{' '}
            <Link href="/contact" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              /contact
            </Link>{' '}
            or email{' '}
            <a
              href="mailto:contact@promptbill.online"
              className="font-semibold text-emerald-800 underline hover:text-emerald-950"
            >
              contact@promptbill.online
            </a>
            . Commercial sponsorships or future advertising never influence catalog inclusion, pricing values, benchmark scores, or leaderboard rankings.
          </p>
          <div className="pt-2 flex flex-wrap gap-4 text-xs font-semibold">
            <Link href="/leaderboard" className="text-emerald-800 underline">
              Go to Leaderboard →
            </Link>
            <Link href="/pricing" className="text-emerald-800 underline">
              Go to API Pricing →
            </Link>
            <Link href="/compare" className="text-emerald-800 underline">
              Go to Model Comparisons →
            </Link>
            <Link href="/about" className="text-emerald-800 underline">
              About PromptBill →
            </Link>
          </div>
        </section>
      </div>
    </EditorialShell>
  );
}
