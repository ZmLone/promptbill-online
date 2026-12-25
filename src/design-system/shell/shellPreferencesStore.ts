/**
 * Pure persistence schema and parser for Stage 7B Application Shell preferences.
 * Kept React-free so Node test runners can verify serialization/resilience directly.
 */

import type { AppShellWidthMode } from './AppShellTypes';

export const SHELL_PREFS_STORAGE_KEY = 'promptbill-shell-prefs-v1';
export const SHELL_PREFS_CHANGE_EVENT = 'pb:shell-prefs-change';

export interface ShellPreferences {
  collapsed: boolean;
  widthMode: AppShellWidthMode;
  expandedGroups: Record<string, boolean>;
  showMobileBottomNav: boolean;
}

export const DEFAULT_SHELL_PREFERENCES: ShellPreferences = {
  collapsed: false,
  widthMode: 'standard',
  expandedGroups: {},
  showMobileBottomNav: false,
};

export function parseShellPreferences(
  raw: string | null | undefined,
  defaults: Partial<ShellPreferences> = {},
): ShellPreferences {
  const fallback: ShellPreferences = {
    collapsed: defaults.collapsed ?? DEFAULT_SHELL_PREFERENCES.collapsed,
    widthMode: defaults.widthMode ?? DEFAULT_SHELL_PREFERENCES.widthMode,
    expandedGroups: { ...(defaults.expandedGroups ?? {}) },
    showMobileBottomNav: defaults.showMobileBottomNav ?? DEFAULT_SHELL_PREFERENCES.showMobileBottomNav,
  };

  if (!raw || typeof raw !== 'string') return fallback;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const obj = parsed as Record<string, unknown>;

    const expandedGroups: Record<string, boolean> = { ...fallback.expandedGroups };
    if (obj.expandedGroups && typeof obj.expandedGroups === 'object' && !Array.isArray(obj.expandedGroups)) {
      for (const [k, v] of Object.entries(obj.expandedGroups as Record<string, unknown>)) {
        if (typeof v === 'boolean') expandedGroups[k] = v;
      }
    }

    return {
      collapsed: typeof obj.collapsed === 'boolean' ? obj.collapsed : fallback.collapsed,
      widthMode: obj.widthMode === 'wide' || obj.widthMode === 'standard' ? obj.widthMode : fallback.widthMode,
      expandedGroups,
      showMobileBottomNav:
        typeof obj.showMobileBottomNav === 'boolean' ? obj.showMobileBottomNav : fallback.showMobileBottomNav,
    };
  } catch {
    return fallback;
  }
}

export function serializeShellPreferences(prefs: ShellPreferences): string {
  return JSON.stringify({
    collapsed: Boolean(prefs.collapsed),
    widthMode: prefs.widthMode === 'wide' ? 'wide' : 'standard',
    expandedGroups: prefs.expandedGroups ?? {},
    showMobileBottomNav: Boolean(prefs.showMobileBottomNav),
  });
}
