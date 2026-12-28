'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { useTheme } from '@/design-system/theme';

export function EditorialTheme({ children, suppressAds }: { children: ReactNode; suppressAds: boolean }) {
  const { theme } = useTheme();

  function closeNavigation(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return;
    const menu = event.currentTarget.querySelector<HTMLDetailsElement>('.pb-editorial-menu[open]');
    if (!menu) return;
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }

  return (
    <div data-pb-surface="editorial" data-pb-theme={theme} data-ads-suppressed={suppressAds} suppressHydrationWarning onKeyDown={closeNavigation}>
      {children}
    </div>
  );
}
