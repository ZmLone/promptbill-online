import type React from 'react';
import type { BreadcrumbItem } from '../components/NavigationPrimitives';

export interface AppNavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  badge?: string;
}

export interface AppNavGroup {
  id: string;
  heading: string;
  items: AppNavItem[];
}

export interface AppShellProps {
  currentPath: string;
  navGroups: AppNavGroup[];
  breadcrumbs?: BreadcrumbItem[];
  pageTitle?: string;
  pageSubtitle?: string;
  pageActions?: React.ReactNode;
  onOpenSearch?: () => void;
  brandSlot?: React.ReactNode;
  footerNote?: string;
  children: React.ReactNode;
}
