'use client';

import React from 'react';
import { Maximize2, Menu, Minimize2, Search } from 'lucide-react';
import { Breadcrumbs, type BreadcrumbItem } from '../components/NavigationPrimitives';
import { IconButton } from '../components/Button';
import { ThemeToggle } from '../components/ThemeToggle';
import type { AppShellWidthMode } from './AppShellTypes';

export interface AppHeaderProps {
  breadcrumbs?: BreadcrumbItem[];
  onOpenMobileMenu: () => void;
  mobileMenuTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  onOpenSearch?: () => void;
  searchTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  widthMode?: AppShellWidthMode;
  onToggleWidthMode?: () => void;
  mobileBrandSlot?: React.ReactNode;
  onNavigate?: (href: string, event: React.MouseEvent<HTMLAnchorElement>) => void;
  actions?: React.ReactNode;
}

export function AppHeader({
  breadcrumbs,
  onOpenMobileMenu,
  mobileMenuTriggerRef,
  onOpenSearch,
  searchTriggerRef,
  widthMode = 'standard',
  onToggleWidthMode,
  mobileBrandSlot,
  onNavigate,
  actions,
}: AppHeaderProps) {
  return (
    <header className="pb-app-header">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="lg:hidden shrink-0">
          <IconButton
            ref={mobileMenuTriggerRef}
            label="Open workspace navigation"
            onClick={onOpenMobileMenu}
          >
            <Menu size={18} aria-hidden="true" />
          </IconButton>
        </span>

        {mobileBrandSlot && (
          <span className="lg:hidden shrink-0">{mobileBrandSlot}</span>
        )}

        {breadcrumbs && breadcrumbs.length > 0 && (
          <Breadcrumbs
            items={breadcrumbs}
            onNavigate={onNavigate}
            className={mobileBrandSlot ? 'hidden min-w-0 sm:block' : 'min-w-0'}
          />
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onOpenSearch && (
          <button
            ref={searchTriggerRef}
            type="button"
            onClick={onOpenSearch}
            aria-label="Search workspace and models (Ctrl+K)"
            className="flex min-h-[38px] items-center gap-2 rounded-lg px-2.5 text-[13px] transition-colors sm:px-3"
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

        {onToggleWidthMode && (
          <span className="hidden xl:inline-flex">
            <IconButton
              label={widthMode === 'wide' ? 'Switch to standard width' : 'Expand to full analytical width'}
              aria-pressed={widthMode === 'wide'}
              onClick={onToggleWidthMode}
            >
              {widthMode === 'wide' ? (
                <Minimize2 size={16} aria-hidden="true" />
              ) : (
                <Maximize2 size={16} aria-hidden="true" />
              )}
            </IconButton>
          </span>
        )}

        <ThemeToggle />
        {actions}
      </div>
    </header>
  );
}
