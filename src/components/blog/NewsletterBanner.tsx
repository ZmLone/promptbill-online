"use client";

import { FormEvent, useState } from "react";

export function NewsletterBanner() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitted" | "error">("idle");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setStatus("error");
      return;
    }
    setStatus("submitted");
    setEmail("");
  };

  return (
    <section
      aria-labelledby="newsletter-heading"
      className="my-12 rounded-2xl border border-slate-200/90 bg-white/90 p-6 shadow-xs backdrop-blur-md sm:p-8 lg:p-10 dark:border-slate-800 dark:bg-slate-900/75"
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-xl">
          <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
            Token Economics Digest
          </span>
          <h2
            id="newsletter-heading"
            className="mt-3 text-xl font-semibold tracking-tight text-[#0F172A] sm:text-2xl dark:text-[#F8FAFC]"
          >
            Get bi-weekly LLM pricing math &amp; routing benchmarks
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Practical cost breakdowns, cache efficiency notes, and model
            comparisons from PromptBill—no spam or noisy fluff.
          </p>
        </div>

        <div className="w-full max-w-md">
          {status === "submitted" ? (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              You are on the list. Watch for our next token economics note.
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2.5 sm:flex-row"
              noValidate
            >
              <label htmlFor="blog-newsletter-email" className="sr-only">
                Work or personal email address
              </label>
              <input
                id="blog-newsletter-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (status === "error") setStatus("idle");
                }}
                placeholder="you@domain.com"
                required
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-[#FAFAFA] px-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F19] dark:text-[#F8FAFC] dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="h-11 shrink-0 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                Subscribe
              </button>
            </form>
          )}
          {status === "error" && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
              Please enter a valid email address.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
