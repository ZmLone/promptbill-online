/**
 * Server-safe theme constants and inline pre-paint script generator.
 * Safe to import from Next.js Server Components (`src/app/page.tsx`) as well
 * as client modules and Node unit tests.
 */

export type ThemeMode = 'light' | 'dark';
export type ThemePreference = ThemeMode | 'system';

export const THEME_STORAGE_KEY = 'promptbill-theme-v1';
export const THEME_CHANGE_EVENT = 'pb-theme-change';

/** Read explicit user preference from localStorage ('light' | 'dark' | null). */
export function readStoredTheme(storage?: Pick<Storage, 'getItem'> | null): ThemeMode | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return null;
    const raw = store.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
}

/** Resolve effective ThemeMode from stored preference and system prefers-color-scheme. */
export function resolveTheme(options?: {
  stored?: ThemeMode | null;
  systemPrefersDark?: boolean;
}): ThemeMode {
  const stored = options && 'stored' in options ? options.stored : readStoredTheme();
  if (stored === 'light' || stored === 'dark') return stored;
  if (options && typeof options.systemPrefersDark === 'boolean') {
    return options.systemPrefersDark ? 'dark' : 'light';
  }
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore matchMedia errors
  }
  return 'light';
}

/**
 * Inline pre-paint script to eliminate flash-of-wrong-theme on static exports.
 * Sets `data-pb-active-theme`, `data-pb-home-theme`, and `data-pb-theme` on the
 * matching `[data-pb-surface]` container before first paint.
 */
export function getPrePaintThemeScript(surfaceSelector = '[data-pb-surface]'): string {
  const keyJson = JSON.stringify(THEME_STORAGE_KEY);
  const selectorJson = JSON.stringify(surfaceSelector);
  return `(function(){try{var k=${keyJson};var s=localStorage.getItem(k);var t=(s==='light'||s==='dark')?s:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.pbActiveTheme=t;document.documentElement.dataset.pbHomeTheme=t;var el=document.querySelector(${selectorJson});if(el)el.setAttribute('data-pb-theme',t);}catch(e){}})();`;
}
