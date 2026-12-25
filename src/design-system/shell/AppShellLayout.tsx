'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, ChevronDown, Home, Search, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import type { AppNavGroup, AppShellProps } from './AppShellTypes';
import {
  APP_MOBILE_BOTTOM_NAV_ITEMS,
  APP_NAV_GROUPS,
  isNavItemActive,
  resolveAppBreadcrumbs,
} from './appNavigation';
import { useShellPreferences } from './useShellPreferences';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { AppCommandSearch } from './AppCommandSearch';
import { Dialog, Drawer } from '../components/Dialog';
import { IconButton } from '../components/Button';
import { SegmentedControl } from '../components/Tabs';
import { Switch } from '../components/FormControls';
import { useTheme } from '../theme';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
      style={{ borderColor: 'var(--pb-border)' }}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="pb-h2 text-[1.4rem] sm:text-[1.75rem]">{title}</h1>
        {subtitle && (
          <p className="text-[14px]" style={{ color: 'var(--pb-ink-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function DashboardGrid({
  columns = 3,
  className,
  children,
}: {
  columns?: 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}) {
  const cols =
    columns === 2
      ? 'grid-cols-1 lg:grid-cols-2'
      : columns === 4
        ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
        : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';
  return <div className={['grid min-w-0 gap-4', cols, className].filter(Boolean).join(' ')}>{children}</div>;
}

export function WorkspaceSection({
  title,
  description,
  action,
  children,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-4">
      {(title || action) && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            {title && <h2 className="pb-h3">{title}</h2>}
            {description && (
              <p className="mt-0.5 text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
                {description}
              </p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Reusable Stage 7B/8A Professional Application Shell.
 * Features skip-to-content navigation, collapsible sidebar, expandable nav groups,
 * persistent preferences, ⌘K command search, wide analytical canvas, accessible
 * focus-trapped mobile drawer, workspace preferences dialog, and opt-in mobile quick bar.
 */
export function AppShellLayout({
  currentPath,
  navGroups = APP_NAV_GROUPS,
  breadcrumbs,
  pageTitle,
  pageSubtitle,
  pageActions,
  headerActions,
  onOpenSearch,
  brandSlot,
  footerNote,
  onNavigate,
  onCommandNavigate,
  contentClassName,
  catalogSearchEntries,
  enableCommandSearch = true,
  defaultWidthMode = 'standard',
  showMobileBottomNav,
  onOpenPreferences,
  children,
}: AppShellProps) {
  const { theme, setTheme } = useTheme();
  const defaultExpandedGroups = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const g of navGroups as readonly AppNavGroup[]) {
      map[g.id] = g.defaultExpanded ?? true;
    }
    return map;
  }, [navGroups]);

  const resolvedBreadcrumbs = useMemo(
    () => (breadcrumbs && breadcrumbs.length > 0 ? breadcrumbs : resolveAppBreadcrumbs(currentPath, navGroups)),
    [breadcrumbs, currentPath, navGroups],
  );

  const {
    prefs,
    toggleCollapsed,
    setCollapsed,
    toggleWidthMode,
    setWidthMode,
    toggleGroup,
    setShowMobileBottomNav,
  } = useShellPreferences({
    widthMode: defaultWidthMode,
    showMobileBottomNav: showMobileBottomNav ?? false,
    defaultExpandedGroups,
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);

  const effectiveBottomNav = prefs.showMobileBottomNav;

  const openSearch = useCallback(() => {
    if (onOpenSearch) {
      onOpenSearch();
    } else if (enableCommandSearch) {
      setSearchOpen(true);
    }
  }, [onOpenSearch, enableCommandSearch]);

  const openPreferences = useCallback(() => {
    if (onOpenPreferences) {
      onOpenPreferences();
    } else {
      setPrefsOpen(true);
    }
  }, [onOpenPreferences]);

  // Global ⌘K / Ctrl+K shortcut for command search
  useEffect(() => {
    if (!enableCommandSearch && !onOpenSearch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableCommandSearch, onOpenSearch, openSearch]);

  const handleLinkClick = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileOpen(false);
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href, e);
  };

  return (
    <div
      data-pb-surface="app"
      data-pb-theme={theme}
      suppressHydrationWarning
      className="pb-app-shell"
    >
      <a href="#pb-main-content" className="pb-skip-link">
        Skip to main content
      </a>

      <div data-pb-inert-target="true" className="flex min-w-0 flex-1">
        <AppSidebar
          currentPath={currentPath}
          navGroups={navGroups}
          collapsed={prefs.collapsed}
          onToggleCollapse={toggleCollapsed}
          expandedGroups={prefs.expandedGroups}
          onToggleGroup={toggleGroup}
          onNavigate={onNavigate}
          onOpenPreferences={openPreferences}
          brandSlot={brandSlot}
          footerNote={footerNote}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            breadcrumbs={resolvedBreadcrumbs}
            onOpenMobileMenu={() => setMobileOpen(true)}
            mobileMenuTriggerRef={mobileTriggerRef}
            onOpenSearch={enableCommandSearch || onOpenSearch ? openSearch : undefined}
            searchTriggerRef={searchTriggerRef}
            widthMode={prefs.widthMode}
            onToggleWidthMode={toggleWidthMode}
            mobileBrandSlot={brandSlot}
            onNavigate={handleLinkClick}
            actions={headerActions}
          />

          <main
            id="pb-main-content"
            tabIndex={-1}
            className={['pb-app-main space-y-6 focus:outline-none', contentClassName].filter(Boolean).join(' ')}
            data-width={prefs.widthMode}
            data-has-bottom-nav={effectiveBottomNav ? 'true' : 'false'}
          >
            {pageTitle && (
              <PageHeader title={pageTitle} subtitle={pageSubtitle} actions={pageActions} />
            )}
            {children}
          </main>
        </div>

        {/* Optional mobile bottom quick navigation (off by default; toggleable in Preferences) */}
        {effectiveBottomNav && (
          <nav
            aria-label="Mobile quick workspace navigation"
            className="pb-bottom-nav"
          >
            <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 py-1.5">
              {APP_MOBILE_BOTTOM_NAV_ITEMS.map(({ id, label, href, icon: Icon }) => {
                const active = isNavItemActive(currentPath, href, navGroups);
                return (
                  <Link
                    key={id}
                    prefetch={false}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={(e) => handleLinkClick(href, e)}
                    className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium"
                    style={{
                      backgroundColor: active ? 'var(--pb-accent-soft)' : 'transparent',
                      color: active ? 'var(--pb-accent-text)' : 'var(--pb-ink-secondary)',
                    }}
                  >
                    <Icon size={17} aria-hidden={true} />
                    <span className="truncate">{label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {/* Accessible focus-trapped mobile drawer */}
      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ariaLabel="Workspace navigation"
        side="left"
        initialFocusRef={mobileCloseRef}
        returnFocusRef={mobileTriggerRef}
      >
        <div
          className="flex items-center justify-between pb-4"
          style={{ borderBottom: '1px solid var(--pb-border)' }}
        >
          <div className="min-w-0 truncate">{brandSlot}</div>
          <IconButton
            ref={mobileCloseRef}
            label="Close workspace navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>

        {(enableCommandSearch || onOpenSearch) && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openSearch();
            }}
            className="mt-4 flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 text-[13px]"
            style={{
              backgroundColor: 'var(--pb-surface-subtle)',
              border: '1px solid var(--pb-border)',
              color: 'var(--pb-ink-muted)',
            }}
          >
            <Search size={15} aria-hidden="true" />
            <span>Search pages &amp; models…</span>
          </button>
        )}

        <nav aria-label="Mobile workspace navigation" className="mt-4 space-y-4">
          {navGroups.map((group) => {
            const isCollapsible = group.collapsible !== false;
            const expanded = !isCollapsible
              ? true
              : (prefs.expandedGroups[group.id] ?? group.defaultExpanded ?? true);
            const listId = `pb-mobile-group-${group.id}`;
            return (
              <div key={group.id} className="space-y-1">
                {isCollapsible ? (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={listId}
                    onClick={() => toggleGroup(group.id, expanded)}
                    className="pb-sidebar-group-btn min-h-[36px]"
                  >
                    <span>{group.heading}</span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      style={{
                        transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                        transition: 'transform 160ms var(--pb-ease-out)',
                      }}
                    />
                  </button>
                ) : (
                  <p
                    className="px-2 text-[11px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: 'var(--pb-ink-muted)' }}
                  >
                    {group.heading}
                  </p>
                )}

                {expanded && (
                  <ul id={listId} className="space-y-0.5">
                    {group.items.map(({ id, label, href, icon: Icon, badge }) => {
                      const active = isNavItemActive(currentPath, href, navGroups);
                      return (
                        <li key={id}>
                          <Link
                            prefetch={false}
                            href={href}
                            aria-current={active ? 'page' : undefined}
                            onClick={(e) => handleLinkClick(href, e)}
                            className="flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg px-2.5 text-[14px] font-medium"
                            style={{
                              backgroundColor: active ? 'var(--pb-accent-soft)' : 'transparent',
                              color: active ? 'var(--pb-accent-text)' : 'var(--pb-ink)',
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <Icon size={16} aria-hidden={true} className="shrink-0" />
                              <span className="truncate">{label}</span>
                            </span>
                            {badge && (
                              <span className="pb-badge-neutral px-1.5 py-0.5 text-[10px]">{badge}</span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        <div
          className="mt-5 space-y-1 pt-4"
          style={{ borderTop: '1px solid var(--pb-border)' }}
        >
          <Link
            prefetch={false}
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 text-[14px] font-medium"
            style={{ color: 'var(--pb-ink-secondary)' }}
          >
            <Home size={16} aria-hidden="true" />
            <span>Public Home</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              openPreferences();
            }}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[14px] font-medium"
            style={{ color: 'var(--pb-ink-secondary)' }}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Preferences</span>
          </button>
        </div>
      </Drawer>

      {/* Built-in ⌘K Command Search Dialog */}
      {enableCommandSearch && !onOpenSearch && (
        <AppCommandSearch
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          navGroups={navGroups}
          catalogEntries={catalogSearchEntries}
          onNavigate={onCommandNavigate ?? onNavigate}
          returnFocusRef={searchTriggerRef}
        />
      )}

      {/* Workspace Preferences Dialog (no invented /settings route needed) */}
      <Dialog
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        ariaLabel="Workspace Preferences"
        className="max-w-md"
      >
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="pb-h3">Workspace Preferences</h2>
              <p className="mt-0.5 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                Stored locally in your browser and synced across tabs. No account required.
              </p>
            </div>
            <IconButton label="Close preferences" onClick={() => setPrefsOpen(false)}>
              <X size={16} aria-hidden="true" />
            </IconButton>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <div>
              <p className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                Color theme
              </p>
              <p className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                Shared with the PromptBill homepage
              </p>
            </div>
            <SegmentedControl
              label="Color theme"
              value={theme}
              onChange={(val) => setTheme(val)}
              options={[
                { id: 'light' as const, label: 'Light' },
                { id: 'dark' as const, label: 'Dark' },
              ]}
            />
          </div>

          <div
            className="space-y-4 pt-4"
            style={{ borderTop: '1px solid var(--pb-border)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                  Compact sidebar
                </p>
                <p className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Collapse desktop sidebar to 64px icon rail
                </p>
              </div>
              <Switch
                label="Compact sidebar"
                checked={prefs.collapsed}
                onChange={(checked) => setCollapsed(checked)}
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                  Full-width analytical canvas
                </p>
                <p className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Expand wide comparison tables and charts
                </p>
              </div>
              <Switch
                label="Full-width analytical canvas"
                checked={prefs.widthMode === 'wide'}
                onChange={(checked) => setWidthMode(checked ? 'wide' : 'standard')}
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                  Mobile quick navigation bar
                </p>
                <p className="text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
                  Opt-in bottom bar below 768px (off by default)
                </p>
              </div>
              <Switch
                label="Mobile quick navigation bar"
                checked={prefs.showMobileBottomNav}
                onChange={(checked) => setShowMobileBottomNav(checked)}
              />
            </div>
          </div>

          <div
            className="flex flex-wrap gap-3 pt-4 text-[12px]"
            style={{ borderTop: '1px solid var(--pb-border)' }}
          >
            <Link
              prefetch={false}
              href="/alerts"
              onClick={(e) => {
                setPrefsOpen(false);
                handleLinkClick('/alerts', e);
              }}
              className="pb-link inline-flex items-center gap-1.5"
            >
              <Bell size={13} aria-hidden="true" />
              Alerts &amp; watches
            </Link>
            <Link
              prefetch={false}
              href="/privacy-policy"
              onClick={(e) => {
                setPrefsOpen(false);
                handleLinkClick('/privacy-policy', e);
              }}
              className="pb-link inline-flex items-center gap-1.5"
            >
              <ShieldCheck size={13} aria-hidden="true" />
              Privacy &amp; local data
            </Link>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
