'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Inbox, Info, X } from 'lucide-react';

export type AlertVariant = 'info' | 'verified' | 'estimated' | 'danger';

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  onDismiss?: () => void;
  className?: string;
  children: React.ReactNode;
}

const ALERT_STYLES: Record<AlertVariant, { bg: string; border: string; fg: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }> = {
  info: { bg: 'var(--pb-info-soft)', border: 'var(--pb-info-border)', fg: 'var(--pb-info)', Icon: Info },
  verified: { bg: 'var(--pb-verified-soft)', border: 'var(--pb-verified-border)', fg: 'var(--pb-verified)', Icon: CheckCircle2 },
  estimated: { bg: 'var(--pb-estimated-soft)', border: 'var(--pb-estimated-border)', fg: 'var(--pb-estimated)', Icon: AlertTriangle },
  danger: { bg: 'var(--pb-danger-soft)', border: 'var(--pb-danger-border)', fg: 'var(--pb-danger)', Icon: AlertCircle },
};

export function Alert({ variant = 'info', title, onDismiss, className, children }: AlertProps) {
  const cfg = ALERT_STYLES[variant];
  const Icon = cfg.Icon;
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={['flex items-start gap-3 rounded-xl p-4 text-[13px]', className].filter(Boolean).join(' ')}
      style={{
        backgroundColor: cfg.bg,
        border: `1px solid ${cfg.border}`,
      }}
    >
      <span className="mt-0.5 shrink-0" style={{ color: cfg.fg }}>
        <Icon size={16} aria-hidden={true} />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && (
          <p className="font-semibold" style={{ color: 'var(--pb-ink)' }}>
            {title}
          </p>
        )}
        <div style={{ color: 'var(--pb-ink-secondary)' }}>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="pb-icon-btn pb-icon-btn-ghost h-7 w-7"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div aria-hidden="true" className={['pb-skeleton', className].join(' ')} />;
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="pb-panel flex flex-col items-center justify-center px-6 py-10 text-center">
      <span
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg"
        style={{
          backgroundColor: 'var(--pb-surface)',
          border: '1px solid var(--pb-border)',
          color: 'var(--pb-ink-muted)',
        }}
      >
        {icon ?? <Inbox size={18} aria-hidden="true" />}
      </span>
      <h3 className="pb-h3">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-muted)' }}>
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Unable to load data',
  description,
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl px-6 py-10 text-center"
      style={{
        backgroundColor: 'var(--pb-danger-soft)',
        border: '1px solid var(--pb-danger-border)',
      }}
    >
      <span
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg"
        style={{
          backgroundColor: 'var(--pb-surface)',
          border: '1px solid var(--pb-danger-border)',
          color: 'var(--pb-danger)',
        }}
      >
        <AlertCircle size={18} aria-hidden="true" />
      </span>
      <h3 className="pb-h3">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed" style={{ color: 'var(--pb-ink-secondary)' }}>
        {description}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="pb-btn-secondary pb-btn-sm mt-4">
          {retryLabel}
        </button>
      )}
    </div>
  );
}
