import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '../../components/SiteShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { FileLock2, ArrowRight } from 'lucide-react';

export const metadata: Metadata = pageMetadata({ title: 'Privacy Policy — PromptBill Data Practices', description: 'Privacy Policy for PromptBill (promptbill.online), covering advertising disclosures, cookies, GDPR and CCPA rights, and privacy contact handling.', path: '/privacy-policy' });

const EFFECTIVE_DATE = 'December 4, 2026';
const PRIVACY_EMAIL = 'privacy@promptbill.online';

export default function PrivacyPolicyPage() {
  return (
    <SiteShell
      title="Privacy Policy"
      subtitle="promptbill.online · Data & Privacy Disclosures"
    
      currentPath="/privacy-policy"
    >
      <div className="space-y-6" data-ad-exclusion="privacy-policy">
        <BreadcrumbSchema items={[{ name: 'Privacy Policy — PromptBill Data Practices', href: '/privacy-policy' }]} />

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-6 text-sm sm:text-base text-slate-700 leading-relaxed">
          <div className="border-b border-slate-100 pb-4 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
              <FileLock2 className="w-3.5 h-3.5" />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Privacy Policy for PromptBill
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Applies to <strong>https://promptbill.online</strong> and related pages operated under PromptBill.
            </p>
          </div>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">1. Information We Collect</h3>
            <p>
              You can browse PromptBill&apos;s pricing tables, calculators, leaderboards, and comparison pages without creating an account. Depending on how you interact with the site, information may include:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Contact form messages:</strong> When you submit the contact form on <code>/contact</code>, we collect your name, email address, topic, and message content so we can reply or address your inquiry.
              </li>
              <li>
                <strong>Usage &amp; diagnostic telemetry:</strong> Standard server logs, performance metrics, and Google Analytics (GA4) help measure page speed, route reliability, and aggregate traffic patterns.
              </li>
              <li>
                <strong>Calculator &amp; session inputs:</strong> Token counts, model selections, or routing assumptions entered into interactive calculators are used to compute estimates in your session.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">2. Analytics, Cookies &amp; Advertising</h3>
            <p className="text-slate-600">
              Third-party vendors, including Google, use cookies (including DoubleClick and DART cookies) to serve and personalize ads based on a user&apos;s prior visits to this website or other websites on the Internet. Google&apos;s use of advertising cookies, including the DoubleClick / DART cookie, enables Google and its partners to serve ads to users based on their visit to PromptBill and/or other sites on the Internet. PromptBill also uses Google Analytics (GA4) and hosting telemetry to understand aggregate site performance and traffic patterns.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                Learn more about{' '}
                <a
                  href="https://policies.google.com/technologies/partner-sites"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  How Google uses information from sites or apps that use our services
                </a>
                .
              </li>
              <li>
                Users may opt out of personalized advertising and DoubleClick / DART cookie use via{' '}
                <a
                  href="https://adssettings.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  Google Ads Settings
                </a>
                .
              </li>
              <li>
                Opt out of participating third-party ad network cookies through the{' '}
                <a
                  href="https://optout.aboutads.info/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  Digital Advertising Alliance opt-out
                </a>
                .
              </li>
            </ul>
            <p className="text-xs sm:text-sm text-slate-500">
              Ad placements and popups are suppressed on this Privacy Policy page so you can read these disclosures without interruption.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">3. How We Use Information</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>Respond to messages, bug reports, broken link reports, and pricing feedback sent through the contact form or email.</li>
              <li>Maintain site security, prevent abuse or spam, and diagnose rendering or routing issues.</li>
              <li>Improve pricing tables, calculators, and documentation across <code>promptbill.online</code>.</li>
            </ul>
            <p className="text-slate-600">
              We do not sell personal contact form submissions to third-party data brokers.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">4. Regional Privacy Rights (GDPR &amp; CCPA/CPRA)</h3>
            <div className="space-y-3 text-slate-600">
              <div>
                <h4 className="font-semibold text-slate-900">GDPR / UK / EEA Users</h4>
                <p className="mt-1">
                  If you are in the European Economic Area (EEA), the United Kingdom, or Switzerland, we process personal data only when we have a valid legal basis: <strong>consent</strong> for advertising and non-essential cookies, <strong>legitimate interest</strong> for site security, abuse prevention, and aggregate performance telemetry, and steps necessary to respond to your direct inquiry. You have the right to access, rectify, erase, or restrict processing of your personal data, and the right to withdraw cookie consent at any time via your browser settings or the ad opt-out links above.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900">CCPA / CPRA (California Residents)</h4>
                <p className="mt-1">
                  Under the California Consumer Privacy Act as amended by the California Privacy Rights Act (CCPA/CPRA), PromptBill never sells contact form submissions. However, allowing third-party advertising cookies or analytics tags to operate may constitute &ldquo;sharing&rdquo; for cross-context behavioral advertising under California law. California residents have the right to know what personal information is collected, request deletion or correction, not be discriminated against for exercising privacy rights, and opt out of cross-context behavioral advertising or &ldquo;sharing&rdquo; using the{' '}
                  <a
                    href="https://adssettings.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                  >
                    Google Ads Settings
                  </a>{' '}
                  and{' '}
                  <a
                    href="https://optout.aboutads.info/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                  >
                    Digital Advertising Alliance opt-out
                  </a>{' '}
                  links above, or by enabling browser privacy signals such as Global Privacy Control (GPC).
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">5. Data Retention &amp; Security</h3>
            <p className="text-slate-600">
              We take reasonable technical measures—such as HTTPS transport, security headers, and access controls—to protect transmitted data. Contact inquiries are retained only as long as reasonably needed to handle your request, resolve follow-ups, or maintain operational records. No internet transmission or storage system can be guaranteed 100% immune to risk.
            </p>
          </section>

          <section id="email-alert-privacy" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Email alerts</h3>
            <p className="text-slate-600">
              Email alerts require your consent and an email confirmation. PromptBill stores your email address,
              selected model, alert type, delivery schedule, price threshold if selected, and consent record for that
              subscription. Resend processes your address and the message to deliver the confirmation and alerts.
              If you opt in to budget alerts, PromptBill also stores numeric usage, retry rate,
              monthly budget and conversion rate for the selected workload. Budget emails include estimated costs. Workload names,
              IDs, saved history and your full watchlist stay in your browser.
            </p>
            <p className="text-slate-600">
              The link in each message lets you pause or withdraw consent. Unsubscribing removes the subscription
              and email address, including any budget snapshot, from our alert database. Unconfirmed requests expire after 24 hours. We retain
              keyed identifiers for up to 24 hours for abuse prevention and within the 30-day alert window for
              duplicate prevention. You can contact us below for help with an alert data request.
            </p>
          </section>

          <section id="privacy-contact" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">6. Contact for Privacy Questions</h3>
            <p className="text-slate-600">
              For privacy questions, inquiries about this policy, exercising GDPR or CCPA/CPRA rights, requesting removal of a submitted contact message, or reporting a privacy or security concern, contact us directly at{' '}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                {PRIVACY_EMAIL}
              </a>{' '}
              or through our{' '}
              <Link href="/contact" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Privacy &amp; Support Contact Form (/contact)
              </Link>
              .
            </p>
          </section>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Last updated: {EFFECTIVE_DATE}</span>
            <div className="flex items-center gap-4">
              <Link
                href="/terms"
                className="font-semibold text-slate-700 hover:underline"
              >
                Terms of Use
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
              >
                <span>Go to Contact Form</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </article>
      </div>
    </SiteShell>
  );
}
