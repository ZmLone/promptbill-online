import React from 'react';

export interface ChartLegendItem {
  label: string;
  color: string;
  shape?: 'dot' | 'line';
}

export function ChartLegend({ items }: { items: ChartLegendItem[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          {item.shape === 'line' ? (
            <span className="inline-block h-0.5 w-3 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
          ) : (
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export interface ChartContainerProps {
  title: string;
  subtitle?: string;
  legend?: ChartLegendItem[];
  footnote?: string;
  className?: string;
  children: React.ReactNode;
}

export function ChartContainer({
  title,
  subtitle,
  legend,
  footnote,
  className,
  children,
}: ChartContainerProps) {
  return (
    <figure className={['pb-card p-4 sm:p-5', className].filter(Boolean).join(' ')}>
      <figcaption className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {legend && legend.length > 0 && <ChartLegend items={legend} />}
      </figcaption>
      <div className="w-full overflow-x-auto">{children}</div>
      {footnote && (
        <p className="mt-3 text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
          {footnote}
        </p>
      )}
    </figure>
  );
}

export interface ChartTooltipCardProps {
  title: string;
  rows: { label: string; value: string }[];
}

export function ChartTooltipCard({ title, rows }: ChartTooltipCardProps) {
  return (
    <div
      className="min-w-[180px] rounded-lg p-3 text-[12px]"
      style={{
        backgroundColor: 'var(--pb-surface)',
        border: '1px solid var(--pb-border-strong)',
        boxShadow: 'var(--pb-shadow-md)',
      }}
    >
      <p className="font-semibold" style={{ color: 'var(--pb-ink)' }}>
        {title}
      </p>
      <dl className="mt-2 space-y-1">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <dt style={{ color: 'var(--pb-ink-muted)' }}>{row.label}</dt>
            <dd className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
