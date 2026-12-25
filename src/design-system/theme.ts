'use client';

/**
 * PromptBill Design System — Client Theme Hook & DOM Sync (Stage 7A)
 *
 * Cleans up root `<html>` theme attributes on unmount so navigating from a dark
 * design-system surface to a legacy `SiteShell` route leaves zero residue.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  readStoredTheme,
  resolveTheme,
  getPrePaintThemeScript,
  type ThemeMode,
  type ThemePreference,
} from './themeScript';

export {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  readStoredTheme,
  resolveTheme,
  getPrePaintThemeScript,
  type ThemeMode,
  type ThemePreference,
};

/** Apply active theme attributes on `document.documentElement` for overscroll/color-scheme sync. */
export function applyDocumentTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.pbActiveTheme = mode;
  // Backward-compatible alias used by Stage 6B stylesheets and tests
  document.documentElement.dataset.pbHomeTheme = mode;
}

/** Remove design-system theme attributes from `<html>` when unmounting to legacy routes. */
export function clearDocumentTheme(): void {
  if (typeof document === 'undefined') return;
  delete document.documentElement.dataset.pbActiveTheme;
  delete document.documentElement.dataset.pbHomeTheme;
}

/** Persist user theme selection and broadcast to same-tab subscribers. */
export function setStoredTheme(mode: ThemeMode): void {
  applyDocumentTheme(mode);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    }
  } catch {
    // ignore storage errors
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === THEME_STORAGE_KEY) onStoreChange();
  };
  const onLocalEvent = () => onStoreChange();
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onMediaChange = () => {
    if (readStoredTheme() === null) onStoreChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onLocalEvent);
  mq?.addEventListener?.('change', onMediaChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onLocalEvent);
    mq?.removeEventListener?.('change', onMediaChange);
  };
}

let activeThemeConsumers = 0;

/**
 * Pure helper: clear `<html>` theme attributes only when the last design-system
 * consumer unmounts and no `[data-pb-surface]` surface remains in the document.
 */
export function shouldClearDocumentTheme(activeConsumers: number, hasSurfaceInDom: boolean): boolean {
  return activeConsumers <= 0 && !hasSurfaceInDom;
}

/**
 * Hydration-safe React hook for reading and toggling the design-system theme.
 */
export function useTheme(): {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
} {
  const theme = useSyncExternalStore<ThemeMode>(
    subscribeTheme,
    () => resolveTheme(),
    () => 'light',
  );

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  useEffect(() => {
    activeThemeConsumers += 1;
    return () => {
      activeThemeConsumers = Math.max(0, activeThemeConsumers - 1);
      const hasSurfaceInDom =
        typeof document !== 'undefined' && document.querySelector('[data-pb-surface]') !== null;
      if (shouldClearDocumentTheme(activeThemeConsumers, hasSurfaceInDom)) {
        clearDocumentTheme();
      }
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setStoredTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setStoredTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme]);

  return { theme, setTheme, toggleTheme };
}
