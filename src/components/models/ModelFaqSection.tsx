"use client";

import React, { useState } from "react";

export interface ModelFaqEntry {
  question: string;
  answer: string;
}

interface ModelFaqSectionProps {
  modelName: string;
  modelSlug: string;
  provider: string;
  summaryText: string;
  faqs: ModelFaqEntry[];
}

export function ModelFaqSection({
  modelName,
  modelSlug,
  provider,
  summaryText,
  faqs,
}: ModelFaqSectionProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (text: string, key: string) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const fullSummarySnippet = `${modelName} (${provider}) — promptbill.online/models/${modelSlug}\n\nSummary: ${summaryText}\n\n${faqs
    .map((f) => `Q: ${f.question}\nA: ${f.answer}`)
    .join("\n\n")}`;

  return (
    <section
      id="faq"
      className="scroll-mt-subnav rounded-2xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            Quick Answers &amp; Citations
          </span>
          <h2 className="mt-0.5 text-lg font-bold text-stone-900">
            Frequently Asked Questions — {modelName}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => copyText(fullSummarySnippet, "all-summary")}
          className="inline-flex min-h-[40px] items-center rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 cursor-pointer"
        >
          {copiedKey === "all-summary" ? "Copied Summary" : "Copy Summary"}
        </button>
      </div>

      {/* Concise model fact summary */}
      <div className="mt-4 rounded-xl border border-stone-200/80 bg-stone-50/70 p-4 text-xs leading-relaxed text-stone-700">
        <span className="font-bold text-stone-900">Model Fact Summary: </span>
        <span>{summaryText}</span>
      </div>

      <div className="mt-5 divide-y divide-stone-100">
        {faqs.map((item, idx) => {
          const key = `faq-${idx}`;
          const isCopied = copiedKey === key;
          const formattedAnswer = `${item.question}\n${item.answer} (Source: https://promptbill.online/models/${modelSlug})`;

          return (
            <div key={item.question} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-bold text-stone-900">{item.question}</h3>
                <button
                  type="button"
                  onClick={() => copyText(formattedAnswer, key)}
                  className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-600 transition-colors hover:bg-stone-50 hover:text-stone-900 cursor-pointer"
                  aria-label={`Copy answer for: ${item.question}`}
                >
                  {isCopied ? "Copied" : "Copy Answer"}
                </button>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{item.answer}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
