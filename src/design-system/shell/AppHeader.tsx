'use client';

import React from 'react';
import { Menu, Search } from 'lucide-react';
import { Breadcrumbs, type BreadcrumbItem } from '../components/NavigationPrimitives';
import { IconButton } from '../components/Button';
import { ThemeToggle } from '../components/ThemeToggle';

export interface AppHeaderProps {
  breadcrumbs?: BreadcrumbItem[];
  onOpenMobileMenu: () => void;
  mobileMenuTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  onOpenSearch?: () => void;
  actions?: React.ReactNode;
}

export function AppHeader({
  breadcrumbs,
  onOpenMobileMenu,
  mobileMenuTriggerRef,
  onOpenSearch,
  actions,
}: AppHeaderProps) {
  return (
    <header className="pb-app-header">
      <div className="flex min-w-0 items-center gap-3">
        <span className="lg:hidden">
          <IconButton
            ref={mobileMenuTriggerRef}
            label="Open workspace navigation"
            onClick={onOpenMobileMenu}
          >
            <Menu size={18} aria-hidden="true" />
          </IconButton>
        </span>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <Breadcrumbs items={breadcrumbs} className="min-w-0 truncate" />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search workspace and models (Ctrl+K)"
            className="flex min-h-[38px] items-center gap-2 rounded-lg px-2.5 text-[13px] sm:px-3"
            style={{
              backgroundColor: 'var(--pb-surface-subtle)',
              border: '1px solid var(--pb-border)',
              color: 'var(--pb-ink-secondary)',
            }}
          >
            <Search size={15} aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
            <kbd
              className="pb-mono hidden rounded px-1.5 py-0.5 text-[10px] font-medium xl:inline"
              style={{
                backgroundColor: 'var(--pb-surface)',
                border: '1px solid var(--pb-border)',
                color: 'var(--pb-ink-muted)',
              }}
            >
              ⌘K
            </kbd>
          </button>
        )}
        <ThemeToggle />
        {actions}
      </div>
    </header>
  );
}
