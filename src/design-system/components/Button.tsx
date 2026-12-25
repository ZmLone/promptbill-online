'use client';

import React, { forwardRef } from 'react';
import Link from 'next/link';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

function buttonClassName(variant: ButtonVariant, size: ButtonSize, extra?: string): string {
  const variantClass = `pb-btn-${variant}`;
  const sizeClass = size === 'sm' ? 'pb-btn-sm' : size === 'lg' ? 'pb-btn-lg' : '';
  return [variantClass, sizeClass, extra].filter(Boolean).join(' ');
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, leftIcon, rightIcon, disabled, className, type = 'button', children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClassName(variant, size, className)}
      {...props}
    >
      {loading ? <span className="pb-spinner" aria-hidden="true" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'outline' | 'ghost';
  size?: 'md' | 'lg';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'outline', size = 'md', className, type = 'button', children, ...props },
  ref,
) {
  const cls = [
    'pb-icon-btn',
    variant === 'ghost' ? 'pb-icon-btn-ghost' : '',
    size === 'lg' ? 'pb-icon-btn-lg' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={type} aria-label={label} title={props.title ?? label} className={cls} {...props}>
      {children}
    </button>
  );
});

export interface ButtonLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  prefetch?: boolean;
  external?: boolean;
}

export function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  prefetch = false,
  external = false,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  const cls = buttonClassName(variant, size, className);
  if (external || href.startsWith('http') || href.startsWith('mailto:')) {
    return (
      <a href={href} className={cls} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} prefetch={prefetch} className={cls} {...props}>
      {children}
    </Link>
  );
}
