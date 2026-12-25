"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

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
      className="pb-card scroll-mt-subnav p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="pb-eyebrow">Quick Answers &amp; Citations</p>
          <h2 className="pb-h3 mt-1 text-lg">
            Frequently Asked Questions — {modelName}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => copyText(fullSummarySnippet, "all-summary")}
          className="pb-btn-secondary pb-btn-sm"
        >
          {copiedKey === "all-summary" ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--pb-verified)]" aria-hidden="true" />
              Copied Summary
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Summary
            </>
          )}
        </button>
      </div>

      {/* Concise model fact summary */}
      <div className="pb-panel mt-4 p-4 text-xs leading-relaxed text-[var(--pb-ink-secondary)]">
        <span className="font-semibold text-[var(--pb-ink)]">Model Fact Summary: </span>
        <span>{summaryText}</span>
      </div>

      <div className="mt-5 divide-y divide-[var(--pb-border-hairline)]">
        {faqs.map((item, idx) => {
          const key = `faq-${idx}`;
          const isCopied = copiedKey === key;
          const formattedAnswer = `${item.question}\n${item.answer} (Source: https://promptbill.online/models/${modelSlug})`;

          return (
            <div key={item.question} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-[var(--pb-ink)]">{item.question}</h3>
                <button
                  type="button"
                  onClick={() => copyText(formattedAnswer, key)}
                  className="pb-btn-ghost pb-btn-sm shrink-0 !text-[11px]"
                  aria-label={`Copy answer for: ${item.question}`}
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3 w-3 text-[var(--pb-verified)]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--pb-ink-secondary)]">
                {item.answer}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
