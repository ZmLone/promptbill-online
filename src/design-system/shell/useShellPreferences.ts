'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { AppShellWidthMode } from './AppShellTypes';
import {
  SHELL_PREFS_CHANGE_EVENT,
  SHELL_PREFS_STORAGE_KEY,
  parseShellPreferences,
  serializeShellPreferences,
  type ShellPreferences,
} from './shellPreferencesStore';

function readRaw(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SHELL_PREFS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getClientSnapshot(): string | null {
  return readRaw();
}

function getServerSnapshot(): string | null {
  return null;
}

function subscribePrefs(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === SHELL_PREFS_STORAGE_KEY) onStoreChange();
  };
  const onLocal = () => onStoreChange();
  window.addEventListener('storage', onStorage);
  window.addEventListener(SHELL_PREFS_CHANGE_EVENT, onLocal);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SHELL_PREFS_CHANGE_EVENT, onLocal);
  };
}

function writePrefs(next: ShellPreferences): void {
  const serialized = serializeShellPreferences(next);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SHELL_PREFS_STORAGE_KEY, serialized);
      window.dispatchEvent(new Event(SHELL_PREFS_CHANGE_EVENT));
    }
  } catch {
    // ignore storage quota / private mode failures
  }
}

export function useShellPreferences(defaults: {
  widthMode?: AppShellWidthMode;
  showMobileBottomNav?: boolean;
  defaultExpandedGroups?: Record<string, boolean>;
} = {}) {
  const raw = useSyncExternalStore(subscribePrefs, getClientSnapshot, getServerSnapshot);

  const prefs = useMemo(
    () =>
      parseShellPreferences(raw, {
        widthMode: defaults.widthMode,
        showMobileBottomNav: defaults.showMobileBottomNav,
        expandedGroups: defaults.defaultExpandedGroups,
      }),
    [raw, defaults.widthMode, defaults.showMobileBottomNav, defaults.defaultExpandedGroups],
  );

  const update = useCallback(
    (updater: (prev: ShellPreferences) => ShellPreferences) => {
      const current = parseShellPreferences(readRaw(), {
        widthMode: defaults.widthMode,
        showMobileBottomNav: defaults.showMobileBottomNav,
        expandedGroups: defaults.defaultExpandedGroups,
      });
      writePrefs(updater(current));
    },
    [defaults.widthMode, defaults.showMobileBottomNav, defaults.defaultExpandedGroups],
  );

  const toggleCollapsed = useCallback(() => {
    update((prev) => ({ ...prev, collapsed: !prev.collapsed }));
  }, [update]);

  const setCollapsed = useCallback(
    (collapsed: boolean) => {
      update((prev) => ({ ...prev, collapsed }));
    },
    [update],
  );

  const toggleWidthMode = useCallback(() => {
    update((prev) => ({ ...prev, widthMode: prev.widthMode === 'wide' ? 'standard' : 'wide' }));
  }, [update]);

  const setWidthMode = useCallback(
    (widthMode: AppShellWidthMode) => {
      update((prev) => ({ ...prev, widthMode }));
    },
    [update],
  );

  const toggleGroup = useCallback(
    (groupId: string, currentExpanded: boolean) => {
      update((prev) => ({
        ...prev,
        expandedGroups: {
          ...prev.expandedGroups,
          [groupId]: !currentExpanded,
        },
      }));
    },
    [update],
  );

  const setShowMobileBottomNav = useCallback(
    (showMobileBottomNav: boolean) => {
      update((prev) => ({ ...prev, showMobileBottomNav }));
    },
    [update],
  );

  return {
    prefs,
    toggleCollapsed,
    setCollapsed,
    toggleWidthMode,
    setWidthMode,
    toggleGroup,
    setShowMobileBottomNav,
  };
}
