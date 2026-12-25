import type React from 'react';
import type { BreadcrumbItem } from '../components/NavigationPrimitives';
import type { CatalogIndexEntry } from '@/lib/catalogClient';

export type AppShellWidthMode = 'standard' | 'wide';

export type AppCommandCatalogEntry = Pick<
  CatalogIndexEntry,
  | 'id'
  | 'slug'
  | 'name'
  | 'provider'
  | 'providerSlug'
  | 'modality'
  | 'pricingUnit'
  | 'evidence'
  | 'lifecycleStatus'
  | 'successorSlug'
  | 'inputPer1M'
  | 'outputPer1M'
  | 'inputPrice'
  | 'outputPrice'
  | 'openWeight'
  | 'aliases'
>;

export interface AppNavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean; className?: string }>;
  badge?: string;
  description?: string;
  keywords?: string[];
}

export interface AppNavGroup {
  id: string;
  heading: string;
  items: AppNavItem[];
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

export type AppShellNavigateHandler = (href: string, event?: React.MouseEvent<HTMLElement>) => void;

export interface AppShellProps {
  currentPath: string;
  navGroups?: AppNavGroup[];
  breadcrumbs?: BreadcrumbItem[];
  pageTitle?: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
  headerActions?: React.ReactNode;
  onOpenSearch?: () => void;
  brandSlot?: React.ReactNode;
  footerNote?: string;
  onNavigate?: AppShellNavigateHandler;
  /** Optional navigation handler specifically for ⌘K command search selections (e.g. Next.js router.push). */
  onCommandNavigate?: AppShellNavigateHandler;
  /** Optional className applied to the main content wrapper inside `<main>`. */
  contentClassName?: string;
  /** Optional preloaded catalog entries for command search (avoids fetch in offline/dev previews). */
  catalogSearchEntries?: AppCommandCatalogEntry[];
  /** Enable the built-in ⌘K Command Search dialog. Defaults to true. */
  enableCommandSearch?: boolean;
  /** Override initial analytical canvas width mode when no user preference is saved. */
  defaultWidthMode?: AppShellWidthMode;
  /** Override mobile bottom quick bar visibility when no user preference is saved. */
  showMobileBottomNav?: boolean;
  /** Custom handler for opening the workspace preferences dialog (defaults to built-in dialog). */
  onOpenPreferences?: () => void;
  children: React.ReactNode;
}
