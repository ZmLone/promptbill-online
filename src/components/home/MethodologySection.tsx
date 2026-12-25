'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronDown, Database, ShieldCheck, Split } from 'lucide-react';

interface MethodologySectionProps {
  totalModels: number;
  verifiedPricingCount: number;
  primaryVerifiedPricingCount?: number;
  secondaryVerifiedPricingCount?: number;
  estimatedPricingCount: number;
  unavailablePricingCount: number;
  verifiedEndpoints: number;
  syncDateIso: string;
}

const FAQS = [
  {
    q: 'What does PromptBill offer developers and AI teams?',
    a: 'PromptBill provides a multi-endpoint LLM API token pricing table, a Try Model playground, benchmark leaderboard, head-to-head model comparison matrix, prompt token counter, interactive model selector, hybrid routing simulator, and modality-specific calculators for embeddings, image, video, audio, and fine-tuning.',
  },
  {
    q: 'How are LLM API costs calculated on PromptBill?',
    a: 'Estimates evaluate monthly input and output token volume using each endpoint’s per-1M-token rates, applying documented prompt-cache read discounts, asynchronous batch discounts, and long-context multipliers where available. When a rate is unavailable, it displays N/A or Unavailable rather than zero.',
  },
  {
    q: 'How does PromptBill separate verified pricing from estimates?',
    a: 'Pricing records with an HTTPS source URL and check date are labeled Verified, with primary official provider docs distinguished from secondary router/aggregator feeds. Benchmarks and throughput values without an external citation URL are labeled Estimated rather than Verified. Missing records remain Unavailable / N/A.',
  },
  {
    q: 'Do I need an account to save workloads or compare models?',
    a: 'No. Core calculators, comparisons, watchlists, saved workloads, and JSON backup/restore operate entirely in browser-local storage with zero mandatory registration.',
  },
];

export function MethodologySection({
  totalModels,
  verifiedPricingCount,
  primaryVerifiedPricingCount,
  secondaryVerifiedPricingCount,
  estimatedPricingCount,
  unavailablePricingCount,
  verifiedEndpoints,
  syncDateIso,
}: MethodologySectionProps) {
  const denom = Math.max(1, verifiedPricingCount + estimatedPricingCount + unavailablePricingCount);
  const vPct = (verifiedPricingCount / denom) * 100;
  const ePct = (estimatedPricingCount / denom) * 100;
  const uPct = (unavailablePricingCount / denom) * 100;

  return (
    <section
      id="methodology"
      aria-labelledby="methodology-heading"
      className="py-16 sm:py-20"
      style={{ borderTop: '1px solid var(--pb-border)' }}
    >
      <div className="pb-container space-y-12">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="pb-eyebrow">Data Credibility &amp; Methodology</p>
            <h2 id="methodology-heading" className="pb-h2">
              Explicit Provenance. Zero Fabricated Numbers.
            </h2>
            <p className="text-[15px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
              Every number in the catalog distinguishes primary official sources from secondary
              router citations, catalog estimates, and missing records.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link prefetch={false} href="/methodology" className="pb-btn-secondary">
              Read methodology <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link prefetch={false} href="/about" className="pb-btn-ghost">
              About PromptBill
            </Link>
          </div>
        </div>

        {/* Honest Catalog Coverage Bar */}
        <div className="pb-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
              Pricing provenance across {totalModels} registry records
            </span>
            <span className="pb-mono text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
              {verifiedEndpoints} verified endpoints · Updated {syncDateIso}
            </span>
          </div>

          <div
            className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--pb-surface-subtle)' }}
            role="img"
            aria-label={`${verifiedPricingCount} cited pricing records (${primaryVerifiedPricingCount ?? 0} primary official docs, ${secondaryVerifiedPricingCount ?? 0} secondary router feeds), ${estimatedPricingCount} estimated, and ${unavailablePricingCount} unavailable`}
          >
            <div style={{ width: `${vPct.toFixed(1)}%`, backgroundColor: 'var(--pb-verified)' }} />
            <div style={{ width: `${ePct.toFixed(1)}%`, backgroundColor: 'var(--pb-estimated)' }} />
            <div style={{ width: `${uPct.toFixed(1)}%`, backgroundColor: 'var(--pb-border-strong)' }} />
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="pb-panel p-4">
              <dt className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: 'var(--pb-verified)' }}>
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--pb-verified)' }} />
                Cited Pricing
              </dt>
              <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none" style={{ color: 'var(--pb-ink)' }}>
                {verifiedPricingCount}
              </dd>
              <p className="mt-1.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                {typeof primaryVerifiedPricingCount === 'number' && typeof secondaryVerifiedPricingCount === 'number'
                  ? `${primaryVerifiedPricingCount} primary official docs · ${secondaryVerifiedPricingCount} secondary router/aggregator feeds.`
                  : 'Backed by HTTPS source citation & check date.'}
              </p>
            </div>
            <div className="pb-panel p-4">
              <dt className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: 'var(--pb-estimated)' }}>
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--pb-estimated)' }} />
                Estimated
              </dt>
              <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none" style={{ color: 'var(--pb-ink)' }}>
                {estimatedPricingCount}
              </dd>
              <p className="mt-1.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                Uncited or derived values flagged transparently until cited.
              </p>
            </div>
            <div className="pb-panel p-4">
              <dt className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: 'var(--pb-ink-secondary)' }}>
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--pb-border-strong)' }} />
                Unavailable / N/A
              </dt>
              <dd className="pb-mono mt-1.5 text-[1.625rem] font-semibold leading-none" style={{ color: 'var(--pb-ink)' }}>
                {unavailablePricingCount}
              </dd>
              <p className="mt-1.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                Missing fields stay explicitly unknown — never coerced to $0.
              </p>
            </div>
          </dl>
        </div>

        {/* 3 Methodology Pillars + FAQ */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            {[
              {
                Icon: ShieldCheck,
                title: 'Canonical Token Math',
                desc: 'Standard, cached read, cache write, batch, and long-context calculations share one pure pricing engine across UI, calculators, and comparisons.',
              },
              {
                Icon: Split,
                title: 'Multi-Host Separation',
                desc: 'Official first-party APIs are kept strictly separate from routers and inference clouds so third-party quotes never overwrite official rate cards.',
              },
              {
                Icon: Database,
                title: 'Immutable Revision History',
                desc: 'Catalog changes record source commit hashes alongside observation dates, distinct from provider announcement dates.',
              },
            ].map(({ Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3.5">
                <span
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: 'var(--pb-surface-subtle)',
                    border: '1px solid var(--pb-border)',
                    color: 'var(--pb-accent-text)',
                  }}
                >
                  <Icon size={17} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="pb-h3">{title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-muted)' }}>
                    {desc}
                  </p>
                </div>
              </div>
            ))}

            <div className="flex items-center gap-2 pt-2 text-[12px] font-medium" style={{ color: 'var(--pb-verified)' }}>
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>Zero sponsored rankings · Independent catalog methodology</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="pb-card divide-y divide-[var(--pb-border-hairline)] overflow-hidden">
              {FAQS.map((item, idx) => (
                <details key={item.q} open={idx === 0} className="group p-5">
                  <summary className="flex items-center justify-between gap-4 text-[14px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                    <span>{item.q}</span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 transition-transform duration-150 group-open:rotate-180"
                      style={{ color: 'var(--pb-ink-muted)' }}
                    />
                  </summary>
                  <p className="mt-3 text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
