'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { AppShellProps } from './AppShellTypes';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { Drawer } from '../components/Dialog';
import { IconButton } from '../components/Button';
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
    <div className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between" style={{ borderColor: 'var(--pb-border)' }}>
      <div className="min-w-0 space-y-1">
        <h1 className="pb-h2 text-[1.5rem] sm:text-[1.75rem]">{title}</h1>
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
      ? 'grid-cols-1 md:grid-cols-2'
      : columns === 4
        ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
        : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';
  return <div className={['grid gap-4', cols, className].filter(Boolean).join(' ')}>{children}</div>;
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
    <section className="space-y-4">
      {(title || action) && (
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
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
 * Reusable Stage 7B workspace shell foundation.
 * NOT yet wired to legacy secondary routes — reserved for Stage 7B rollout.
 */
export function AppShellLayout({
  currentPath,
  navGroups,
  breadcrumbs,
  pageTitle,
  pageSubtitle,
  pageActions,
  onOpenSearch,
  brandSlot,
  footerNote,
  children,
}: AppShellProps) {
  const { theme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  return (
    <div data-pb-surface="app" data-pb-theme={theme} suppressHydrationWarning className="pb-app-shell">
      <div data-pb-inert-target="true" className="flex min-w-0 flex-1">
        <AppSidebar
          currentPath={currentPath}
          navGroups={navGroups}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          brandSlot={brandSlot}
          footerNote={footerNote}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader
            breadcrumbs={breadcrumbs}
            onOpenMobileMenu={() => setMobileOpen(true)}
            mobileMenuTriggerRef={mobileTriggerRef}
            onOpenSearch={onOpenSearch}
          />
          <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-6 p-4 sm:p-6">
            {pageTitle && (
              <PageHeader title={pageTitle} subtitle={pageSubtitle} actions={pageActions} />
            )}
            {children}
          </main>
        </div>
      </div>

      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        ariaLabel="Workspace navigation"
        side="left"
        initialFocusRef={mobileCloseRef}
        returnFocusRef={mobileTriggerRef}
      >
        <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid var(--pb-border)' }}>
          <div className="min-w-0 truncate">{brandSlot}</div>
          <IconButton ref={mobileCloseRef} label="Close workspace navigation" onClick={() => setMobileOpen(false)}>
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>
        <nav aria-label="Mobile workspace navigation" className="mt-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.07em]" style={{ color: 'var(--pb-ink-muted)' }}>
                {group.heading}
              </p>
              <ul className="space-y-0.5">
                {group.items.map(({ id, label, href, icon: Icon }) => {
                  const active = currentPath === href || (href !== '/' && currentPath.startsWith(`${href}/`));
                  return (
                    <li key={id}>
                      <Link
                        prefetch={false}
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 text-[14px] font-medium"
                        style={{
                          backgroundColor: active ? 'var(--pb-accent-soft)' : 'transparent',
                          color: active ? 'var(--pb-accent-text)' : 'var(--pb-ink)',
                        }}
                      >
                        <Icon size={16} aria-hidden={true} />
                        <span>{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </Drawer>
    </div>
  );
}
