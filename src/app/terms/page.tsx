import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorialShell } from '@/components/editorial/EditorialShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { FileText, ArrowRight } from 'lucide-react';

export const metadata: Metadata = pageMetadata({
  title: 'Terms of Use & LLM Pricing Disclaimer',
  description:
    'Terms of Use for PromptBill (promptbill.online), including disclaimers for LLM token pricing estimates, playground usage, third-party trademarks, and advertising disclosures.',
  path: '/terms',
});

const EFFECTIVE_DATE = 'December 25, 2026';
const SUPPORT_EMAIL = 'contact@promptbill.online';

const sections = [
  { id: "pricing-disclaimer", title: "Informational Estimates & Pricing Disclaimer" },
  { id: "acceptable-use", title: "Acceptable Use & Playground Sessions" },
  { id: "intellectual-property", title: "Intellectual Property, Open-Source Licenses & Third-Party Marks" },
  { id: "advertising", title: "Advertising & Commercial Relationships" },
  { id: "warranties-and-liability", title: "No Warranties & Limitation of Liability" },
  { id: "terms-contact", title: "Contact" },
];

export default function TermsPage() {
  return (
    <EditorialShell
      sections={sections}
      title="Terms of Use"
      subtitle="promptbill.online · Service Terms, Disclaimers & Attribution"
      currentPath="/terms"
    >
      <div className="space-y-6">
        <BreadcrumbSchema items={[{ name: 'Terms of Use', href: '/terms' }]} />

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-6 text-sm sm:text-base text-slate-700 leading-relaxed">
          <div className="border-b border-slate-100 pb-4 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Terms of Use for PromptBill
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              By accessing or using <strong>https://promptbill.online</strong>, you agree to these Terms of Use.
            </p>
          </div>

          <section id="pricing-disclaimer" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">1. Informational Estimates &amp; Pricing Disclaimer</h3>
            <p className="text-slate-600">
              All LLM token pricing, prompt caching rates, batch discounts, multimodal unit rates, throughput/latency figures, benchmark scores, model comparisons, and cost calculator outputs on PromptBill are provided strictly for <strong>informational and planning purposes</strong>.
            </p>
            <p className="text-slate-600">
              API providers, inference hosts, and routers can change token rates, rate limits, free tiers, or billing rules at any time without notice. Estimated figures may not reflect your negotiated contracts, regional taxes, minimum commitments, hidden reasoning tokens, or real-time traffic variance. Always verify current pricing and terms directly with the respective provider before deploying production workloads or committing spend.
            </p>
          </section>

          <section id="acceptable-use" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">2. Acceptable Use &amp; Playground Sessions</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>Use PromptBill lawfully and do not attempt to disrupt, overload, scrape abusively, or bypass security controls, Turnstile checks, or rate limits.</li>
              <li>Do not submit spam, unlawful content, or malicious payloads through contact, enquiry, or playground forms.</li>
              <li>In the <code>/playground</code> tool, prompts are forwarded to third-party inference APIs (Google Gemini or OpenRouter) subject to their respective terms and acceptable-use policies. Do not enter sensitive personal data or confidential secrets into free-quota sessions. When using your own API key (BYOK), you remain responsible for usage billed to your account.</li>
            </ul>
          </section>

          <section id="intellectual-property" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">3. Intellectual Property, Open-Source Licenses &amp; Third-Party Marks</h3>
            <p className="text-slate-600">
              Original site interface, calculators, prose, and documentation belong to PromptBill. Open-source components and typography are used under their respective licenses, including <code>@lobehub/icons</code> (MIT), <code>lucide-react</code> (ISC), and Inter font (SIL Open Font License 1.1). Selected pricing/leaderboard dataset metadata references Creative Commons Attribution 4.0 (CC BY 4.0).
            </p>
            <p className="text-slate-600">
              All third-party model names, provider names, trademarks, and brand icons belong to their respective owners and are displayed solely for identification, factual comparison, and reference. PromptBill is independent and not affiliated with or endorsed by any listed model lab or API host.
            </p>
          </section>

          <section id="advertising" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">4. Advertising &amp; Commercial Relationships</h3>
            <p className="text-slate-600">
              Live programmatic advertising is not currently enabled on PromptBill. Any direct sponsorship or future advertising placement will be clearly labeled (&ldquo;Sponsored&rdquo; or &ldquo;Advertisements&rdquo;) and kept separate from pricing tables, benchmark scores, and rankings.
            </p>
          </section>

          <section id="warranties-and-liability" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">5. No Warranties &amp; Limitation of Liability</h3>
            <p className="text-slate-600">
              PromptBill is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind, express or implied, including accuracy, completeness, or fitness for a particular purpose. To the fullest extent permitted by law, PromptBill is not liable for indirect, incidental, special, or consequential damages, or any API billing overruns or business losses arising from reliance on site data or calculators.
            </p>
          </section>

          <section id="terms-contact" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">6. Contact</h3>
            <p className="text-slate-600">
              Questions about these terms, trademark attribution notices, or pricing corrections can be sent to{' '}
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
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </article>
      </div>
    </EditorialShell>
  );
}
