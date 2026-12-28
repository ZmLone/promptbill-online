import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorialShell, EditorialTable } from '@/components/editorial/EditorialShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { ConsentPreferencesButton } from '../../components/ConsentPreferencesButton';
import { FileLock2, ArrowRight } from 'lucide-react';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy Policy — PromptBill Data Practices',
  description:
    'Complete Privacy Policy for PromptBill (promptbill.online), detailing cookies, browser storage, third-party processors, Consent Mode v2 controls, regional privacy rights, and planned advertising disclosures.',
  path: '/privacy-policy',
});

const EFFECTIVE_DATE = 'December 25, 2026';
const PRIVACY_EMAIL = 'privacy@promptbill.online';

const STATUS_BADGE: Record<'Active' | 'Optional' | 'Disabled' | 'Planned', string> = {
  Active: 'bg-emerald-100 text-emerald-900',
  Optional: 'bg-sky-100 text-sky-900',
  Disabled: 'bg-slate-200 text-slate-800',
  Planned: 'bg-amber-100 text-amber-900',
};

function StatusTag({ status }: { status: 'Active' | 'Optional' | 'Disabled' | 'Planned' }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[status]}`}>
      {status}
    </span>
  );
}

const sections = [
  { id: "information-we-process", title: "Browsing Without an Account & Information We Process" },
  { id: "browser-storage", title: "Cookies & Browser Storage Inventory" },
  { id: "third-party-processors", title: "Third-Party Services & Processors" },
  { id: "consent-and-ads", title: "Consent Mode v2, Analytics Choices & Planned Advertising" },
  { id: "regional-rights", title: "Regional Privacy Rights" },
  { id: "retention-and-security", title: "Retention & Security" },
  { id: "email-alert-privacy", title: "Email Alerts (Currently Disabled in Production)" },
  { id: "privacy-contact", title: "Privacy Contact & Operator Notice" },
];

export default function PrivacyPolicyPage() {
  return (
    <EditorialShell
      sections={sections}
      title="Privacy Policy"
      subtitle="promptbill.online · Data, Cookies, Storage & Third-Party Disclosures"
      currentPath="/privacy-policy"
    >
      <div className="space-y-6" data-ad-exclusion="privacy-policy">
        <BreadcrumbSchema items={[{ name: 'Privacy Policy — PromptBill Data Practices', href: '/privacy-policy' }]} />

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-xs space-y-7 text-sm sm:text-base text-slate-700 leading-relaxed">
          <div className="border-b border-slate-100 pb-4 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800">
              <FileLock2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Effective Date: {EFFECTIVE_DATE}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Privacy Policy for PromptBill
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Applies to <strong>https://promptbill.online</strong> and its API endpoints. This policy describes the actual technologies implemented in the site codebase and clearly separates <strong>Active</strong>, <strong>Optional</strong>, <strong>Disabled</strong>, and <strong>Planned</strong> integrations.
            </p>
          </div>

          <section id="information-we-process" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">1. Browsing Without an Account &amp; Information We Process</h3>
            <p>
              You can browse PromptBill&apos;s pricing tables, calculators, comparisons, and leaderboards without creating an account. Depending on the features you choose to use, data processed may include:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
              <li>
                <strong>Contact &amp; advertising enquiry forms (<code>/contact</code>, <code>/advertise</code>):</strong> Name, email address, optional company/brand, topic, budget tier, placement interest, and message content, transmitted to reply to your inquiry. Server logs record only non-personal operational metadata (submission reference ID, form type, topic, delivery status, and message length)—not names, email addresses, message bodies, or raw IP addresses. A salted/hashed IP bucket is held for up to 10 minutes in Upstash Redis (when configured, with an in-memory fallback per Worker instance) solely for rate limiting (5 submissions per 10 minutes).
              </li>
              <li>
                <strong>Community voting (<code>POST /api/votes</code>):</strong> Upvote counts are stored in Upstash Redis. To prevent duplicate votes from refreshing while allowing vote toggling, PromptBill computes a <strong>pseudonymous SHA-256 hash</strong> combining a server secret, client IP address, user-agent string, and the <code>promptbill_voter</code> cookie. Because hashed values derived from network/browser attributes can still constitute pseudonymous personal data under privacy laws, we do not describe them as fully anonymous. Passive page loads (<code>GET /api/votes</code>) do <strong>not</strong> issue the <code>promptbill_voter</code> cookie.
              </li>
              <li>
                <strong>Live LLM Playground (<code>/playground</code>, <code>POST /api/playground</code>):</strong> When you submit a prompt, your system prompt, conversation turns for the selected model, and prompt text are sent to Google Gemini or OpenRouter to generate a response. Free-quota runs use Cloudflare Turnstile bot verification and a hashed-IP hourly rate limit (15 runs/hour, expiring after 1 hour) in Upstash Redis. Prompt outputs stay private to your browser session and are not published or indexed. If you supply your own OpenRouter API key (&ldquo;Use My Key&rdquo;), it is stored only in your browser&apos;s <code>sessionStorage</code> and forwarded per request—never persisted on PromptBill servers.
              </li>
              <li>
                <strong>Standard hosting &amp; edge telemetry:</strong> Cloudflare Workers and edge hosting automatically process IP addresses, request headers, and TLS metadata to serve pages, route API calls, and protect against abuse.
              </li>
              <li>
                <strong>Optional analytics (GA4):</strong> Loaded only after you opt in via Privacy &amp; Analytics Preferences (see Section 4).
              </li>
            </ul>
          </section>

          <section id="browser-storage" className="space-y-3">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">2. Cookies &amp; Browser Storage Inventory</h3>
            <p className="text-slate-600 text-xs sm:text-sm">
              Most workspace features are local-first and stay inside your own browser until you clear site data.
            </p>
            <EditorialTable label="Browser storage inventory">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">Name / Key</th>
                    <th scope="col" className="px-3.5 py-2.5">Type &amp; Status</th>
                    <th scope="col" className="px-3.5 py-2.5">Purpose</th>
                    <th scope="col" className="px-3.5 py-2.5">Retention</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill_voter</td>
                    <td className="px-3.5 py-2.5">Cookie (HttpOnly, SameSite=Lax, Secure on HTTPS) · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Deduplicates community upvotes and lets you toggle your vote. Issued only on first <code>POST /api/votes</code>.</td>
                    <td className="px-3.5 py-2.5">90 days</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">pb_admin_session</td>
                    <td className="px-3.5 py-2.5">Cookie (HttpOnly, SameSite=Lax) · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Admin-only authentication session for catalog management (<code>/admin</code>). Never set for public visitors.</td>
                    <td className="px-3.5 py-2.5">Session / configured maxAge</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill-consent-v1</td>
                    <td className="px-3.5 py-2.5">localStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Stores your optional analytics consent choice (<code>true</code>/<code>false</code>) and timestamp.</td>
                    <td className="px-3.5 py-2.5">Until cleared or changed</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill-theme-v1<br />promptbill-shell-prefs-v1<br />promptbill_site_updates_dismissed_v1</td>
                    <td className="px-3.5 py-2.5">localStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Saves light/dark theme, sidebar layout preferences, and dismissed update banners.</td>
                    <td className="px-3.5 py-2.5">Until cleared</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill-workspace-v2<br />promptbill-watchlist-v1<br />promptbill-workloads-v1<br />promptbill-alerts-v1<br />promptbill-updates-visit-v1</td>
                    <td className="px-3.5 py-2.5">localStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Local-first workspace data: watchlisted models, saved workloads, alert thresholds, and last-visited updates marker.</td>
                    <td className="px-3.5 py-2.5">Until cleared</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill-saved-comparisons-v1<br />promptbill-recent-comparisons-v1<br />promptbill_compare_slugs<br />promptbill-playground-sessions-v1<br />promptbill-community-votes-v1</td>
                    <td className="px-3.5 py-2.5">localStorage / sessionStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Stores saved/recent comparisons, selected compare slugs, local playground session history, and local vote state cache.</td>
                    <td className="px-3.5 py-2.5">Until cleared (sessionStorage ends with tab)</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill:openrouter-byok-key</td>
                    <td className="px-3.5 py-2.5">sessionStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Holds a user-supplied OpenRouter API key only inside the active browser tab for BYOK playground runs.</td>
                    <td className="px-3.5 py-2.5">Current browser tab session</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">promptbill_admin_staged_draft_v1</td>
                    <td className="px-3.5 py-2.5">localStorage · <StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Admin-only staged catalog draft on <code>/admin</code>. Never written for public visitors.</td>
                    <td className="px-3.5 py-2.5">Until cleared/published</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-mono">_ga, _ga_*, _gid</td>
                    <td className="px-3.5 py-2.5">Cookies (Google Analytics) · <StatusTag status="Optional" /></td>
                    <td className="px-3.5 py-2.5">Set only after you opt in to optional analytics. Expired immediately when consent is withdrawn.</td>
                    <td className="px-3.5 py-2.5">Per GA4 configuration unless withdrawn earlier</td>
                  </tr>
                </tbody>
              </table>
            </EditorialTable>
          </section>

          <section id="third-party-processors" className="space-y-3">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">3. Third-Party Services &amp; Processors</h3>
            <EditorialTable label="Third-party processors">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5">Service / Provider</th>
                    <th scope="col" className="px-3.5 py-2.5">Status</th>
                    <th scope="col" className="px-3.5 py-2.5">Role &amp; Data Processed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Cloudflare Workers &amp; Edge</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Hosts static assets and serverless API routes; processes IP addresses and standard request metadata for delivery and security.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Cloudflare Turnstile</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Bot verification for free-quota runs in <code>/playground</code>; evaluates browser challenge signals and verification tokens.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Upstash Redis</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Stores community vote counts, hashed voter fingerprints (dedup), 1-hour hashed IP playground rate limits, and OpenRouter price-history cache.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Google Gemini API &amp; OpenRouter</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Processes prompts you actively submit inside <code>/playground</code> (and public model catalog metadata fetches for price sync).</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Resend</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Active" /></td>
                    <td className="px-3.5 py-2.5">Delivers <code>/contact</code> and <code>/advertise</code> form submissions to our inbox when configured.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Google Analytics 4 (<code>G-6RGR9C2389</code>)</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Optional" /></td>
                    <td className="px-3.5 py-2.5">Aggregate traffic and performance telemetry. Default-denied via Consent Mode v2; loads only after affirmative opt-in.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Custom Contact Webhook</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Optional" /></td>
                    <td className="px-3.5 py-2.5">Receives contact/enquiry payloads only if <code>CONTACT_WEBHOOK_URL</code> is configured in server environment settings.</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Opt-in Email Alerts &amp; Managed Alert Webhooks</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Disabled" /></td>
                    <td className="px-3.5 py-2.5">Implemented in repository code but currently disabled in production configuration (no live D1 bindings or Cron Triggers enabled).</td>
                  </tr>
                  <tr>
                    <td className="px-3.5 py-2.5 font-semibold">Google AdSense Programmatic Ads</td>
                    <td className="px-3.5 py-2.5"><StatusTag status="Planned" /></td>
                    <td className="px-3.5 py-2.5">Site ownership verification metadata is present, but live ad serving is <strong>not currently active</strong>.</td>
                  </tr>
                </tbody>
              </table>
            </EditorialTable>
          </section>

          <section id="consent-and-ads" className="space-y-2.5">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">4. Consent Mode v2, Analytics Choices &amp; Planned Advertising</h3>
            <p className="text-slate-700">
              PromptBill initializes <strong>Google Consent Mode v2</strong> synchronously before any Google tag executes, setting <code>ad_storage</code>, <code>ad_user_data</code>, <code>ad_personalization</code>, and <code>analytics_storage</code> to <code>denied</code> by default. Non-essential analytics do not load until you click <strong>Accept Analytics</strong>, and you may withdraw consent at any time:
            </p>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="text-slate-800">
                Review or withdraw your analytics consent choice on this browser:
              </span>
              <ConsentPreferencesButton
                label="Open Privacy & Analytics Preferences"
                className="inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              />
            </div>
            <p className="text-slate-700 text-xs sm:text-sm">
              <strong>Planned advertising disclosure:</strong> Live programmatic ads are not currently displayed. If Google AdSense is enabled in the future, third-party vendors, including Google, will use <strong>cookies, web beacons, and IP addresses</strong> (and similar device identifiers) to serve, measure, and—where permitted by consent—personalize ads based on visits to this website and other websites on the Internet. Before serving personalized ads to visitors in the EEA, the United Kingdom, or Switzerland, PromptBill will enable a <strong>Google-certified CMP integrated with the IAB Transparency and Consent Framework (TCF)</strong>. Our built-in analytics preferences panel is not a Google-certified CMP.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 text-xs sm:text-sm">
              <li>
                Learn how Google processes data:{' '}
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
                Manage ad personalization:{' '}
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
                </a>
                .
              </li>
            </ul>
          </section>

          <section id="regional-rights" className="space-y-3">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">5. Regional Privacy Rights</h3>
            <div className="space-y-3 text-slate-700 text-xs sm:text-sm">
              <div>
                <h4 className="font-semibold text-slate-900">EEA, United Kingdom &amp; Switzerland (GDPR / UK GDPR / FADP)</h4>
                <p className="mt-1">
                  Where applicable, optional analytics run only with your prior affirmative consent. Security controls (such as Turnstile verification, rate limiting, and pseudonymous vote deduplication) operate to protect service integrity. You may request access, rectification, erasure, or restriction of personal data held by PromptBill, or withdraw analytics consent at any time using the button above.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900">California (CCPA/CPRA) &amp; Other US State Privacy Laws</h4>
                <p className="mt-1">
                  PromptBill does not sell personal contact form submissions. Because live third-party advertising is currently disabled, PromptBill does not currently &ldquo;share&rdquo; personal information for cross-context behavioral advertising. Optional analytics stay off by default unless you opt in—including for browsers sending Global Privacy Control (GPC) signals. Residents of California and other US states with applicable privacy laws may submit access, correction, or deletion requests using the contact details below.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900">Brazil (LGPD)</h4>
                <p className="mt-1">
                  Users in Brazil have rights under the Lei Geral de Proteção de Dados (LGPD) to confirm processing, access, correct, anonymize, block, or delete personal data, and revoke consent via Privacy &amp; Analytics Preferences or by contacting us below.
                </p>
              </div>
            </div>
          </section>

          <section id="retention-and-security" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">6. Retention &amp; Security</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs sm:text-sm">
              <li><strong>Voter cookie (<code>promptbill_voter</code>):</strong> 90-day expiry on browser; hashed voter sets in Upstash Redis persist while vote deduplication records are retained.</li>
              <li><strong>Playground rate-limit counters:</strong> Expire automatically in Upstash Redis after 1 hour.</li>
              <li><strong>Contact &amp; enquiry emails:</strong> Delivered to the operator&apos;s email inbox and retained only as long as needed to respond and maintain records; server logs do not retain raw contact messages or emails.</li>
              <li><strong>Browser-local storage:</strong> Retained strictly inside your browser until you clear site data or delete items inside the workspace UI.</li>
            </ul>
            <p className="text-xs sm:text-sm text-slate-600">
              Data is transmitted over HTTPS where supported. No internet transmission or storage system can be guaranteed 100% secure.
            </p>
          </section>

          <section id="email-alert-privacy" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">7. Email Alerts (Currently Disabled in Production)</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              PromptBill includes code for double-opt-in email alerts and managed alert webhooks, but <strong>both features are currently disabled in production configuration</strong> (no live alert D1 database bindings or Cron Triggers are active). If enabled in a future release after review, subscriptions will require explicit consent and email confirmation, use Resend for delivery, allow pause/unsubscribe via a link in each message, expire unconfirmed requests after 24 hours, and retain keyed abuse/dedupe identifiers only within the documented 24-hour / 30-day windows.
            </p>
          </section>

          <section id="privacy-contact" className="space-y-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">8. Privacy Contact &amp; Operator Notice</h3>
            <p className="text-xs sm:text-sm text-slate-700">
              For privacy inquiries, data-subject requests, or removal of a submitted contact message, email{' '}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                {PRIVACY_EMAIL}
              </a>{' '}
              or use our{' '}
              <Link href="/contact" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
                Contact Form (/contact)
              </Link>
              . Formal legal-entity registration details and mailing address, if required for a specific jurisdiction, are maintained by the site owner outside this repository and should be requested via <code>{PRIVACY_EMAIL}</code>.
            </p>
          </section>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Last updated: {EFFECTIVE_DATE}</span>
            <div className="flex items-center gap-4">
              <Link href="/terms" className="font-semibold text-slate-700 hover:underline">
                Terms of Use
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
              >
                <span>Go to Contact Form</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </article>
      </div>
    </EditorialShell>
  );
}
