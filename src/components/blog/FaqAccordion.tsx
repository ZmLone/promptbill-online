"use client";

import { useState } from "react";
import { FaqItem } from "@/types/blog";

interface FaqAccordionProps {
  faqs: FaqItem[];
}

export function FaqAccordion({ faqs }: FaqAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  if (faqs.length === 0) return null;

  return (
    <section
      aria-labelledby="faq-section-heading"
      className="mt-12 border-t border-slate-200/80 pt-10 dark:border-slate-800"
    >
      <h2
        id="faq-section-heading"
        className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
      >
        Frequently Asked Questions
      </h2>

      <div className="mt-5 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/90 bg-white/90 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70">
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={faq.question} className="px-5 py-4 sm:px-6">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 text-left text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                <span>{faq.question}</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-lg font-normal text-slate-400"
                >
                  {isOpen ? "−" : "+"}
                </span>
              </button>

              {isOpen && (
                <p className="mt-3 max-w-[70ch] text-base leading-[1.7] text-slate-600 dark:text-slate-300">
                  {faq.answer}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
