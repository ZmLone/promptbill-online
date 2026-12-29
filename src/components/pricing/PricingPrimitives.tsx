import type { ReactNode } from 'react';
import {
  extractHostname,
  formatPricingRate,
  formatPricingUnitLabel,
  formatVerificationDate,
} from '@/lib/pricingDisplay';

export type PricingEvidenceTone = 'verified' | 'estimated' | 'free' | 'unavailable' | 'danger';

export function PricingEvidenceBadge({
  status,
  date,
  sourceUrl,
  sourceLabel,
  compact = false,
}: {
  status: string | null | undefined;
  date?: string | null;
  sourceUrl?: string | null;
  sourceLabel?: string;
  compact?: boolean;
}) {
  const normalized = (status ?? '').trim().toLowerCase();
  let tone: PricingEvidenceTone = 'unavailable';
  let label = 'Unavailable';

  if (normalized === 'verified' || normalized === 'primary') {
    tone = 'verified';
    label = 'Verified';
  } else if (normalized === 'estimated' || normalized === 'unverified') {
    tone = 'estimated';
    label = 'Estimated';
  } else if (normalized === 'free' || normalized === 'verified_free') {
    tone = 'free';
    label = 'Verified $0';
  } else if (normalized === 'deprecated' || normalized === 'retired') {
    tone = 'danger';
    label = status!;
  } else if (normalized === 'missing_date' || normalized === 'reference') {
    tone = 'unavailable';
    label = 'Unverified date';
  }

  const formattedDate = formatVerificationDate(date);
  const host = extractHostname(sourceUrl);
  const safeUrl = sourceUrl && /^https?:\/\//i.test(sourceUrl.trim()) ? sourceUrl.trim() : null;

  return (
    <div className={compact ? 'inline-flex flex-wrap items-center gap-1.5' : 'flex flex-col items-start gap-1'}>
      <span className={`pb-ev-badge pb-ev-${tone}`}>{label}</span>
      {formattedDate ? (
        <span className="whitespace-nowrap text-[11px] text-[var(--pb-ink-muted)] tabular-nums">
          {formattedDate}
        </span>
      ) : null}
      {safeUrl ? (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="whitespace-nowrap text-[11px] font-medium text-[var(--pb-accent-text)] underline underline-offset-2 hover:text-[var(--pb-ink)]"
        >
          {sourceLabel ?? host ?? 'Source'}
        </a>
      ) : null}
    </div>
  );
}

export function PricingRateCell({
  value,
  unit,
  missingLabel = 'Unavailable',
  align = 'right',
}: {
  value: number | null | undefined;
  unit?: string | null;
  missingLabel?: string;
  align?: 'left' | 'right';
}) {
  const isMissing = value === null || value === undefined || !Number.isFinite(value);
  const isZero = value === 0;
  const formatted = formatPricingRate(value, { missingLabel });
  const unitText = unit ? formatPricingUnitLabel(unit) : null;

  return (
    <div className={align === 'right' ? 'text-right' : 'text-left'}>
      <div
        className={`font-mono tabular-nums whitespace-nowrap ${
          isMissing ? 'text-[var(--pb-ink-muted)] font-normal' : 'font-semibold text-[var(--pb-ink)]'
        }`}
      >
        {formatted}
        {isZero ? (
          <span className="ml-1.5 font-sans text-[11px] font-medium text-[var(--pb-accent-text)]">
            Free
          </span>
        ) : null}
      </div>
      {unitText && !isMissing ? (
        <div className="text-[10px] leading-tight text-[var(--pb-ink-muted)] whitespace-nowrap">
          {unitText}
        </div>
      ) : null}
    </div>
  );
}

export function PricingTableRegion({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="pb-pricing-scroll">
      {children}
    </div>
  );
}

export function PricingMethodologySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="pb-pricing-methodology space-y-2.5 max-w-4xl">
      <h2 className="text-sm font-semibold text-[var(--pb-ink)]">{title}</h2>
      {children}
    </section>
  );
}
