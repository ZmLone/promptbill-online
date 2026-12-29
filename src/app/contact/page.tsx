import { pageMetadata } from '@/lib/seo';
import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorialShell } from '@/components/editorial/EditorialShell';
import { BreadcrumbSchema } from '../../components/BreadcrumbSchema';
import { ContactForm } from '../../components/ContactForm';
import { Mail, ArrowRight } from 'lucide-react';

export const metadata: Metadata = pageMetadata({ title: 'Contact PromptBill — Support & Corrections', description: 'Send feedback, report a broken link or outdated token rate, suggest a missing model, or ask PromptBill a question at promptbill.online.', path: '/contact' });

export default function ContactPage() {
  return (
    <EditorialShell
      title="Contact PromptBill"
      subtitle="promptbill.online · Feedback, Corrections & Direct Support"
    
      currentPath="/contact"
    >
      <div className="space-y-5 sm:space-y-6">
        <BreadcrumbSchema items={[{ name: 'Contact', href: '/contact' }]} />

        <ContactForm />

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600">
            <Mail className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">Direct Email Support</p>
              <p>
                General &amp; pricing inquiries:{' '}
                <a
                  href="mailto:contact@promptbill.online"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  contact@promptbill.online
                </a>{' '}
                · Privacy &amp; data requests:{' '}
                <a
                  href="mailto:privacy@promptbill.online"
                  className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  privacy@promptbill.online
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-xs sm:text-sm text-slate-600 space-y-1.5">
          <p className="font-semibold text-slate-900">Corrections Policy</p>
          <p>
            To report an outdated API rate, incorrect lifecycle badge, or missing source citation, include the affected page URL and a link to official provider documentation. Learn how we classify verified vs. estimated values in our{' '}
            <Link href="/methodology" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              Methodology &amp; Provenance guide
            </Link>
            , or review how submitted details are handled in our{' '}
            <Link href="/privacy-policy" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-600">
            Looking to sponsor a placement or inquire about editorial/data partnerships?
          </p>
          <Link
            href="/advertise"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <span>View Sponsorship &amp; Advertise Info</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </EditorialShell>
  );
}
