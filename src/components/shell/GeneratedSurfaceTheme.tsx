'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { useTheme } from '@/design-system/theme';

/**
 * Lightweight client theme boundary for server-rendered Precision generated pages
 * (/cost/[slug], /tiers/[tier]). Shares the exact `useTheme()` store and
 * `promptbill-theme-v1` key with the homepage, editorial, and app shells.
 */
export function GeneratedSurfaceTheme({ children }: { children: ReactNode }) {
  const { theme } = useTheme();

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return;
    const menu = event.currentTarget.querySelector<HTMLDetailsElement>('.pb-gen-menu[open]');
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }

  return (
    <div
      data-pb-surface="app"
      data-pb-theme={theme}
      suppressHydrationWarning
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  );
}
