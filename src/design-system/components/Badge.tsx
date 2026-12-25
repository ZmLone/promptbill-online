import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export type BadgeVariant = 'verified' | 'estimated' | 'danger' | 'info' | 'neutral' | 'accent';

export interface BadgeProps {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function Badge({ variant = 'neutral', icon, className, children }: BadgeProps) {
  const cls = [`pb-badge-${variant}`, className].filter(Boolean).join(' ');
  return (
    <span className={cls}>
      {icon}
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: 'Verified' | 'Estimated' | 'Unavailable' | 'Deprecated' | string;
  className?: string;
}) {
  const normalized = status.toLowerCase();
  if (normalized === 'verified') {
    return (
      <Badge variant="verified" icon={<CheckCircle2 size={12} aria-hidden="true" />} className={className}>
        Verified
      </Badge>
    );
  }
  if (normalized === 'estimated') {
    return (
      <Badge variant="estimated" icon={<Info size={12} aria-hidden="true" />} className={className}>
        Estimated
      </Badge>
    );
  }
  if (normalized === 'deprecated' || normalized === 'error') {
    return (
      <Badge variant="danger" icon={<AlertCircle size={12} aria-hidden="true" />} className={className}>
        {status}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" className={className}>
      {status}
    </Badge>
  );
}
