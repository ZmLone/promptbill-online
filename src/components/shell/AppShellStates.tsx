'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import '@/design-system/tokens.css';
import '@/design-system/primitives.css';
import { ProductionAppShellClient } from './ProductionAppShellClient';

/**
 * Delayed, reduced-motion-safe loading skeleton for migrated application routes.
 * Waits 180ms before painting so fast static transitions show zero skeleton flash.
 */
export function AppShellLoading({
  currentPath,
  label = 'Loading view',
}: {
  currentPath: string;
  label?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <ProductionAppShellClient currentPath={currentPath}>
      <div aria-busy="true" aria-label={label} className="space-y-6">
        <div className="space-y-2 border-b pb-5" style={{ borderColor: 'var(--pb-border)' }}>
          <div className="pb-skeleton h-7 w-56 max-w-full" />
          <div className="pb-skeleton h-4 w-96 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="pb-card space-y-2 p-4">
              <div className="pb-skeleton h-3 w-24" />
              <div className="pb-skeleton h-7 w-28" />
              <div className="pb-skeleton h-3 w-36" />
            </div>
          ))}
        </div>
        <div className="pb-card overflow-hidden p-4 space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="pb-skeleton h-4 w-44 max-w-[45%]" />
              <div className="pb-skeleton ml-auto h-4 w-20" />
              <div className="pb-skeleton hidden h-4 w-16 sm:block" />
            </div>
          ))}
        </div>
      </div>
    </ProductionAppShellClient>
  );
}

/**
 * Accessible error state framed inside the production application shell.
 */
export function AppShellError({
  currentPath,
  title = 'Unable to render this view',
  description = 'Something went wrong while loading this workspace view. Your local browser data has been preserved.',
  onReset,
}: {
  currentPath: string;
  title?: string;
  description?: string;
  onReset?: () => void;
}) {
  return (
    <ProductionAppShellClient currentPath={currentPath}>
      <div
        role="alert"
        className="pb-card mx-auto my-8 max-w-xl p-6 sm:p-8 text-center space-y-4"
      >
        <div
          className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl"
          style={{
            backgroundColor: 'var(--pb-danger-soft)',
            color: 'var(--pb-danger)',
            border: '1px solid var(--pb-danger-border)',
          }}
        >
          <AlertTriangle size={22} aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="pb-h2 text-xl sm:text-2xl">{title}</h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--pb-ink-muted)' }}>
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {onReset && (
            <button type="button" onClick={onReset} className="pb-btn-primary pb-btn-sm">
              <RotateCcw size={14} aria-hidden="true" />
              Try again
            </button>
          )}
          <Link prefetch={false} href="/dashboard" className="pb-btn-secondary pb-btn-sm">
            Go to Dashboard
          </Link>
          <Link prefetch={false} href="/" className="pb-btn-ghost pb-btn-sm">
            Public Home
          </Link>
        </div>
      </div>
    </ProductionAppShellClient>
  );
}
