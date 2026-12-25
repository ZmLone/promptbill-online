'use client';

import React, { useCallback, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AppShellLayout } from '@/design-system/shell/AppShellLayout';
import { APP_NAV_GROUPS } from '@/design-system/shell/appNavigation';
import type { AppShellWidthMode } from '@/design-system/shell/AppShellTypes';
import type { BreadcrumbItem } from '@/design-system/components/NavigationPrimitives';
import { PrecisionMark } from '@/components/home/PrecisionMark';

export interface ProductionAppShellClientProps {
  /** Server-known canonical pathname used during SSR before client hydration. */
  currentPath: string;
  breadcrumbs?: BreadcrumbItem[];
  pageTitle?: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultWidthMode?: AppShellWidthMode;
  footerNote?: string;
  children: React.ReactNode;
}

function ProductionBrandSlot() {
  return (
    <Link
      prefetch={false}
      href="/"
      aria-label="PromptBill Home"
      className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.025em] no-underline"
      style={{ color: 'var(--pb-ink)' }}
    >
      <PrecisionMark size={26} />
      <span>PromptBill</span>
    </Link>
  );
}

/**
 * Production Client Shell Bridge (Stage 8A).
 * Imports ONLY the Stage 7B shell primitives directly (never the full barrel)
 * so production route chunks stay lean. Keeps native Next.js <Link> behavior
 * in sidebar/drawer/breadcrumbs and routes ⌘K command selections via router.push.
 */
export function ProductionAppShellClient({
  currentPath,
  breadcrumbs,
  pageTitle,
  pageSubtitle,
  pageActions,
  headerActions,
  defaultWidthMode = 'standard',
  footerNote = 'Local-first · No sign-in required',
  children,
}: ProductionAppShellClientProps) {
  const livePathname = usePathname();
  const router = useRouter();
  const activePath = livePathname || currentPath;

  const brandSlot = useMemo(() => <ProductionBrandSlot />, []);

  const handleCommandNavigate = useCallback(
    (href: string) => {
      router.push(href);
    },
    [router],
  );

  return (
    <AppShellLayout
      currentPath={activePath}
      navGroups={APP_NAV_GROUPS}
      breadcrumbs={breadcrumbs}
      pageTitle={pageTitle}
      pageSubtitle={pageSubtitle}
      pageActions={pageActions}
      headerActions={headerActions}
      brandSlot={brandSlot}
      footerNote={footerNote}
      defaultWidthMode={defaultWidthMode}
      onCommandNavigate={handleCommandNavigate}
    >
      <div className="pb-app-content min-w-0">{children}</div>
    </AppShellLayout>
  );
}
