import React from 'react';
import { Badge, type BadgeVariant } from './Badge';

export interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  badge?: { label: string; variant?: BadgeVariant };
  mono?: boolean;
  className?: string;
}

export function MetricCard({ label, value, hint, badge, mono = true, className }: MetricCardProps) {
  return (
    <div className={['pb-panel p-4', className].filter(Boolean).join(' ')}>
      <div className="flex items-start justify-between gap-2">
        <dt className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: 'var(--pb-ink-muted)' }}>
          {label}
        </dt>
        {badge && <Badge variant={badge.variant ?? 'neutral'}>{badge.label}</Badge>}
      </div>
      <dd
        className={[mono ? 'pb-mono' : '', 'mt-1.5 text-[1.5rem] font-semibold leading-none tracking-[-0.03em]']
          .filter(Boolean)
          .join(' ')}
        style={{ color: 'var(--pb-ink)' }}
      >
        {value}
      </dd>
      {hint && (
        <p className="mt-1.5 text-[12px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function StatGrid({
  columns = 4,
  className,
  children,
}: {
  columns?: 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}) {
  const colsClass =
    columns === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';
  return <dl className={['grid gap-4', colsClass, className].filter(Boolean).join(' ')}>{children}</dl>;
}
