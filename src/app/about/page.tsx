import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorialShell } from '@/components/editorial/EditorialShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import {
  Calculator,
  Database,
  ShieldCheck,
  ArrowRight,
  Compass,
  Scale,
  AlertCircle,
} from 'lucide-react';

export const metadata: Metadata = pageMetadata({
  title: 'About PromptBill — Token Pricing & Benchmarks',
  description:
    'What PromptBill does, how LLM API pricing and benchmark data are collected and validated, independence from model providers, corrections policy, and advertising disclosures.',
  path: '/about',
});

export default function AboutPage() {
  return (
    <EditorialShell
      title="About PromptBill"
      subtitle="promptbill.online · LLM API Pricing & Token Cost Transparency"
      currentPath="/about"
    >
      <div className="space-y-6">
        <BreadcrumbSchema items={[{ name: 'About', href: '/about' }]} />

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-900">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Independent LLM API Cost Reference</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
            Clear LLM API pricing, caching math, and benchmark trade-offs in one place.
          </h2>
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
            PromptBill (<strong>promptbill.online</strong>) is an independent web reference and calculator suite built for software engineers, AI product builders, and technical teams evaluating API costs across model providers and inference hosts.
          </p>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Headline input and output sticker rates rarely reflect a real production bill. Actual costs depend on prompt cache hits, asynchronous batch discounts, input/output token ratios, long-context tier multipliers, and multimodal billing units. PromptBill models those variables transparently using shared pricing engines so teams can compare trade-offs before committing production traffic.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
              <Calculator className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-slate-900">Shared Calculation Engines</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Calculators, model cost pages, and comparisons compute estimates from the same underlying pricing logic and live catalog data—never hardcoded example figures.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
              <Database className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-slate-900">Primary vs. Secondary Provenance</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Official provider documentation (primary sources) and router/aggregator feeds (secondary sources) are labeled separately. Uncited benchmark and speed entries are explicitly labeled <strong>Estimated</strong>.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-semibold text-slate-900">Independent &amp; Non-Affiliated</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              PromptBill is not affiliated with, endorsed by, or owned by OpenAI, Anthropic, Google, Meta, Mistral AI, DeepSeek, or any listed inference provider or router.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-4 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            How Data Is Collected, Validated &amp; Maintained
          </h2>
          <p>
            Catalog maintenance combines automated metadata/feed checks (such as public OpenRouter model feeds and schema validation scripts), curated updates based on provider documentation, and reproducible catalog audits before builds publish. Automated checks verify schema shape, canonical identity, duplicate slugs, missing source URLs, and calculation consistency.
          </p>
          <p>
            We distinguish clearly between <strong>Verified</strong> (backed by a recorded HTTPS source URL and check timestamp), <strong>Estimated</strong> (retained for reference where no direct external citation URL is recorded, including legacy benchmark and speed imports), and <strong>Unavailable / N/A</strong> (never replaced with fabricated zeros). Full rules and snapshot counts are published on our{' '}
            <Link href="/methodology" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              Methodology &amp; Provenance page
            </Link>
            .
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-700 leading-relaxed">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <h3>Corrections Policy</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              If you spot an outdated token rate, deprecated model status, broken link, calculation discrepancy, or missing primary source URL, report it via our{' '}
              <Link href="/contact" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Contact Form
              </Link>{' '}
              or email{' '}
              <a
                href="mailto:contact@promptbill.online"
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                contact@promptbill.online
              </a>
              . Include the affected page URL and an official provider documentation link when possible.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Scale className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <h3>Advertising, Sponsorships &amp; Commercial Independence</h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Live programmatic advertising (including Google AdSense) is <strong>not currently enabled</strong> on PromptBill. Direct sponsorship inquiries accepted on{' '}
              <Link href="/advertise" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                /advertise
              </Link>{' '}
              would be clearly labeled as &ldquo;Sponsored&rdquo; and never alter pricing tables, benchmark scores, rankings, or calculator outputs. PromptBill does not embed undisclosed affiliate links in model listings.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Explore &amp; Connect
            </p>
            <p className="text-sm text-slate-700">
              PromptBill is maintained as an independent project. Source repository:{' '}
              <a
                href="https://github.com/ZmLone/promptbill-online"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                github.com/ZmLone/promptbill-online
              </a>
              .
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/pricing"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800"
            >
              <span>View API Pricing</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/methodology"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>Methodology</span>
            </Link>
            <Link
              href="/privacy-policy"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>Privacy Policy</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs sm:text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <span>Contact Us</span>
            </Link>
          </div>
        </section>
      </div>
    </EditorialShell>
  );
}
