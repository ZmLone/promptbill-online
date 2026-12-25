'use client';

import React from 'react';
import Link from 'next/link';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { AppNavGroup } from './AppShellTypes';
import { IconButton } from '../components/Button';

export interface AppSidebarProps {
  currentPath: string;
  navGroups: AppNavGroup[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  brandSlot?: React.ReactNode;
  footerNote?: string;
}

export function AppSidebar({
  currentPath,
  navGroups,
  collapsed,
  onToggleCollapse,
  brandSlot,
  footerNote = 'Local-first storage · No sign-in required',
}: AppSidebarProps) {
  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="Application sidebar"
      className="pb-sidebar hidden lg:flex"
    >
      <div
        className="flex h-16 items-center justify-between px-4"
        style={{ borderBottom: '1px solid var(--pb-border)' }}
      >
        {!collapsed && <div className="min-w-0 truncate">{brandSlot}</div>}
        <IconButton
          variant="ghost"
          label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggleCollapse}
          className={collapsed ? 'mx-auto' : undefined}
        >
          {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
        </IconButton>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto p-3">
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-1">
            {!collapsed && (
              <p
                className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em]"
                style={{ color: 'var(--pb-ink-muted)' }}
              >
                {group.heading}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map(({ id, label, href, icon: Icon, badge }) => {
                const active = currentPath === href || (href !== '/' && currentPath.startsWith(`${href}/`));
                return (
                  <li key={id}>
                    <Link
                      prefetch={false}
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? label : undefined}
                      className="flex min-h-[38px] items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--pb-accent-soft)' : 'transparent',
                        color: active ? 'var(--pb-accent-text)' : 'var(--pb-ink-secondary)',
                      }}
                    >
                      <span className={['flex min-w-0 items-center gap-2.5', collapsed ? 'mx-auto' : ''].filter(Boolean).join(' ')}>
                        <Icon size={16} aria-hidden={true} />
                        {!collapsed && <span className="truncate">{label}</span>}
                      </span>
                      {!collapsed && badge && (
                        <span className="pb-badge-neutral px-1.5 py-0.5 text-[10px]">{badge}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div
          className="px-4 py-3 text-[11px] leading-snug"
          style={{ borderTop: '1px solid var(--pb-border)', color: 'var(--pb-ink-muted)' }}
        >
          {footerNote}
        </div>
      )}
    </aside>
  );
}
