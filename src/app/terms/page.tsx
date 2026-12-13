import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '../../components/SiteShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { FileText, ArrowUpRight } from 'lucide-react';

export const metadata: Metadata = pageMetadata({ title: 'Terms of Use & LLM Pricing Disclaimer', description: 'Terms of Use for PromptBill (promptbill.online), including disclaimers for LLM token pricing estimates, latency benchmarks, and cost calculators.', path: '/terms' });

const EFFECTIVE_DATE = 'December 4, 2026';
const SUPPORT_EMAIL = 'contact@promptbill.online';

export default function TermsPage() {
  return (
    <SiteShell
      title="Terms of Use"
      subtitle="promptbill.online · Service Terms & Pricing Disclaimer"
    
      currentPath="/terms"
    >
      <div className="space-y-6">
        <BreadcrumbSchema items={[{ name: 'Terms of Use', href: '/terms' }]} />

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-6 text-sm sm:text-base text-slate-700 leading-relaxed">
          <div className="border-b border-slate-100 pb-4 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
              <FileText className="w-3.5 h-3.5" />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Terms of Use for PromptBill
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              By accessing or using <strong>https://promptbill.online</strong>, you agree to these Terms of Use.
            </p>
          </div>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">1. Informational Estimates &amp; Pricing Disclaimer</h3>
            <p className="text-slate-600">
              All LLM token pricing, prompt caching rates, batch discounts, throughput/latency figures, benchmark scores, model comparisons, and cost calculator outputs on PromptBill are provided strictly for <strong>informational and planning purposes</strong>.
            </p>
            <p className="text-slate-600">
              API providers, inference hosts, and routers can change token rates, rate limits, tiers, or billing rules at any time without notice. Estimated figures may not reflect your negotiated contracts, regional taxes, minimum commitments, or real-time traffic variance. Always verify current pricing and terms directly with the respective provider before deploying production workloads or committing spend.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">2. Acceptable Use</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>Use PromptBill lawfully and do not attempt to disrupt, overload, scrape abusively, or bypass security controls on the site.</li>
              <li>Do not submit spam, unlawful material, or malicious payloads through contact or enquiry forms.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">3. Intellectual Property &amp; Third-Party Marks</h3>
            <p className="text-slate-600">
              PromptBill&apos;s interface, calculators, editorial text, and original compilations belong to PromptBill or its licensors. Model names, provider trademarks, and logos belong to their respective owners and are used for identification and comparison only.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">4. No Warranties &amp; Limitation of Liability</h3>
            <p className="text-slate-600">
              PromptBill is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, express or implied, including accuracy, completeness, or fitness for a particular purpose. To the fullest extent permitted by law, PromptBill is not liable for indirect, incidental, special, or consequential damages, or any API billing overruns or business losses arising from reliance on site data or calculators.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">5. Contact</h3>
            <p className="text-slate-600">
              Questions about these terms or pricing corrections can be sent to{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                {SUPPORT_EMAIL}
              </a>{' '}
              or via the{' '}
              <Link href="/contact" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Contact page
              </Link>
              .
            </p>
          </section>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Last updated: {EFFECTIVE_DATE}</span>
            <Link
              href="/privacy-policy"
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
            >
              <span>Read Privacy Policy</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </article>
      </div>
    </SiteShell>
  );
}
