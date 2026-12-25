import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  lift?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PAD_CLASS: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({ interactive = false, lift = false, padding = 'md', className, ...props }: CardProps) {
  const cls = [
    'pb-card',
    interactive ? 'pb-card-interactive' : '',
    lift ? 'pb-card-lift' : '',
    PAD_CLASS[padding],
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <div className={cls} {...props} />;
}

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md';
}

export function Panel({ padding = 'sm', className, ...props }: PanelProps) {
  const cls = ['pb-panel', padding === 'none' ? '' : padding === 'md' ? 'p-5' : 'p-4', className]
    .filter(Boolean)
    .join(' ');
  return <div className={cls} {...props} />;
}

export function Container({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={['pb-container', className].filter(Boolean).join(' ')} {...props} />;
}

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  headingId?: string;
  as?: 'h1' | 'h2' | 'h3';
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  headingId,
  as: Heading = 'h2',
}: SectionHeaderProps) {
  const headingCls = Heading === 'h1' ? 'pb-display' : Heading === 'h3' ? 'pb-h3' : 'pb-h2';
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-2xl space-y-2">
        {eyebrow && <p className="pb-eyebrow">{eyebrow}</p>}
        <Heading id={headingId} className={headingCls}>
          {title}
        </Heading>
        {description && (
          <p className="text-[15px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
