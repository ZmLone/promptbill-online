'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown, Home, PanelLeftClose, PanelLeftOpen, SlidersHorizontal } from 'lucide-react';
import type { AppNavGroup, AppShellNavigateHandler } from './AppShellTypes';
import { isNavItemActive } from './appNavigation';
import { IconButton } from '../components/Button';
import { Tooltip } from '../components/Overlay';

export interface AppSidebarProps {
  currentPath: string;
  navGroups: readonly AppNavGroup[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  expandedGroups: Record<string, boolean>;
  onToggleGroup: (groupId: string, currentExpanded: boolean) => void;
  onNavigate?: AppShellNavigateHandler;
  onOpenPreferences?: () => void;
  brandSlot?: React.ReactNode;
  footerNote?: string;
}

export function AppSidebar({
  currentPath,
  navGroups,
  collapsed,
  onToggleCollapse,
  expandedGroups,
  onToggleGroup,
  onNavigate,
  onOpenPreferences,
  brandSlot,
  footerNote = 'Local-first · No sign-in required',
}: AppSidebarProps) {
  const handleLinkClick = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href, e);
  };

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label="Application sidebar"
      className="pb-sidebar hidden lg:flex"
    >
      {/* Top brand + collapse toggle */}
      <div
        className="flex h-16 shrink-0 items-center justify-between px-3"
        style={{ borderBottom: '1px solid var(--pb-border)' }}
      >
        {!collapsed && <div className="min-w-0 truncate pl-1">{brandSlot}</div>}
        <Tooltip
          content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          placement="right"
          disabled={!collapsed}
        >
          <IconButton
            variant="ghost"
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            onClick={onToggleCollapse}
            className={collapsed ? 'mx-auto' : undefined}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={17} aria-hidden="true" />
            )}
          </IconButton>
        </Tooltip>
      </div>

      {/* Expandable navigation groups */}
      <nav
        aria-label="Workspace navigation"
        className={[
          'flex-1 overflow-y-auto overflow-x-hidden py-3',
          collapsed ? 'space-y-2 px-2.5' : 'space-y-4 px-3',
        ].join(' ')}
      >
        {navGroups.map((group, groupIdx) => {
          const isCollapsible = group.collapsible !== false;
          const groupExpanded =
            collapsed || !isCollapsible
              ? true
              : (expandedGroups[group.id] ?? group.defaultExpanded ?? true);
          const groupListId = `pb-nav-group-${group.id}`;

          return (
            <div key={group.id} className={collapsed && groupIdx > 0 ? 'border-t pt-2' : 'space-y-1'} style={collapsed && groupIdx > 0 ? { borderColor: 'var(--pb-border-hairline)' } : undefined}>
              {!collapsed && (
                isCollapsible ? (
                  <button
                    type="button"
                    aria-expanded={groupExpanded}
                    aria-controls={groupListId}
                    onClick={() => onToggleGroup(group.id, groupExpanded)}
                    className="pb-sidebar-group-btn"
                  >
                    <span className="truncate">{group.heading}</span>
                    <ChevronDown
                      size={13}
                      aria-hidden="true"
                      style={{
                        flexShrink: 0,
                        transform: groupExpanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                        transition: 'transform 160ms var(--pb-ease-out)',
                      }}
                    />
                  </button>
                ) : (
                  <p
                    className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: 'var(--pb-ink-muted)' }}
                  >
                    {group.heading}
                  </p>
                )
              )}

              {groupExpanded && (
                <ul id={groupListId} className="space-y-0.5">
                  {group.items.map(({ id, label, href, icon: Icon, badge }) => {
                    const active = isNavItemActive(currentPath, href, navGroups);
                    const linkNode = (
                      <Link
                        prefetch={false}
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        aria-label={collapsed ? label : undefined}
                        onClick={(e) => handleLinkClick(href, e)}
                        className="pb-sidebar-item"
                      >
                        <span
                          className={[
                            'flex min-w-0 items-center gap-2.5',
                            collapsed ? 'justify-center' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          <Icon size={16} aria-hidden={true} className="shrink-0" />
                          {!collapsed && <span className="truncate">{label}</span>}
                        </span>
                        {!collapsed && badge && (
                          <span className="pb-badge-neutral px-1.5 py-0.5 text-[10px]">{badge}</span>
                        )}
                      </Link>
                    );

                    return (
                      <li key={id}>
                        <Tooltip content={label} placement="right" disabled={!collapsed}>
                          {linkNode}
                        </Tooltip>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer utility links & preferences */}
      <div
        className={['shrink-0 space-y-1 py-2.5', collapsed ? 'px-2.5' : 'px-3'].join(' ')}
        style={{ borderTop: '1px solid var(--pb-border)' }}
      >
        <Tooltip content="Public Homepage" placement="right" disabled={!collapsed}>
          <Link
            prefetch={false}
            href="/"
            aria-label={collapsed ? 'Public Homepage' : undefined}
            onClick={(e) => handleLinkClick('/', e)}
            className="pb-sidebar-item"
          >
            <span className={['flex min-w-0 items-center gap-2.5', collapsed ? 'justify-center' : ''].filter(Boolean).join(' ')}>
              <Home size={16} aria-hidden={true} className="shrink-0" />
              {!collapsed && <span className="truncate">Public Home</span>}
            </span>
          </Link>
        </Tooltip>

        {onOpenPreferences && (
          <Tooltip content="Preferences" placement="right" disabled={!collapsed}>
            <button
              type="button"
              aria-label={collapsed ? 'Preferences' : undefined}
              onClick={onOpenPreferences}
              className="pb-sidebar-item"
            >
              <span className={['flex min-w-0 items-center gap-2.5', collapsed ? 'justify-center' : ''].filter(Boolean).join(' ')}>
                <SlidersHorizontal size={16} aria-hidden={true} className="shrink-0" />
                {!collapsed && <span className="truncate">Preferences</span>}
              </span>
            </button>
          </Tooltip>
        )}

        {!collapsed && (
          <p className="px-2.5 pt-1 text-[11px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
            {footerNote}
          </p>
        )}
      </div>
    </aside>
  );
}
