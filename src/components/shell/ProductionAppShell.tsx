import React from 'react';
import '@/design-system/tokens.css';
import '@/design-system/primitives.css';
import '@/design-system/shell/app-compat.css';
import { getPrePaintThemeScript } from '@/design-system/themeScript';
import type { AppShellWidthMode } from '@/design-system/shell/AppShellTypes';
import type { BreadcrumbItem } from '@/design-system/components/NavigationPrimitives';
import { NavigationProgress } from '@/components/NavigationProgress';
import { ProductionAppShellClient } from './ProductionAppShellClient';

const PRE_PAINT_APP_THEME_SCRIPT = getPrePaintThemeScript('[data-pb-surface="app"]');

export interface ProductionAppShellProps {
  /** Canonical path for SSR active-route highlighting and fallback breadcrumbs. */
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

/**
 * Stage 8A Reusable Production Application Shell (Server Component entry).
 *
 * - Loads scoped Stage 7A/7B stylesheets + targeted legacy-content compatibility
 *   CSS strictly under `[data-pb-surface="app"]` (zero leakage to legacy SiteShell).
 * - Injects the pre-paint theme script inside `[data-pb-surface="app"]` so dark/light
 *   preferences from `promptbill-theme-v1` apply before first paint with zero flash.
 * - Supports incremental per-route migration and trivial rollback to `SiteShell`.
 */
export function ProductionAppShell({
  currentPath,
  breadcrumbs,
  pageTitle,
  pageSubtitle,
  pageActions,
  headerActions,
  defaultWidthMode = 'standard',
  footerNote,
  children,
}: ProductionAppShellProps) {
  return (
    <>
      <NavigationProgress />
      <ProductionAppShellClient
        currentPath={currentPath}
        breadcrumbs={breadcrumbs}
        pageTitle={pageTitle}
        pageSubtitle={pageSubtitle}
        pageActions={pageActions}
        headerActions={headerActions}
        defaultWidthMode={defaultWidthMode}
        footerNote={footerNote}
      >
        {/* Synchronizes stored/system theme onto [data-pb-surface="app"] and <html> before first paint */}
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_APP_THEME_SCRIPT }} />
        {children}
      </ProductionAppShellClient>
    </>
  );
}
