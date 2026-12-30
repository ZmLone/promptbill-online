import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PB_COLORS, getContrastRatio } from '../tokens.ts';
import {
  getPrePaintThemeScript,
  readStoredTheme,
  resolveTheme,
  shouldClearDocumentTheme,
  THEME_STORAGE_KEY,
} from '../theme.ts';
import { getNextTrappedFocusIndex } from '../components/Dialog.tsx';
import {
  APP_EXTRA_COMMAND_ITEMS,
  APP_MOBILE_BOTTOM_NAV_ITEMS,
  APP_NAV_GROUPS,
  PROMPTBILL_ROUTE_INVENTORY,
  isNavItemActive,
  resolveActiveNavHref,
  resolveAppBreadcrumbs,
} from '../shell/appNavigation.ts';
import {
  DEFAULT_SHELL_PREFERENCES,
  parseShellPreferences,
  serializeShellPreferences,
} from '../shell/shellPreferencesStore.ts';

test('WCAG AA contrast holds for all core light-theme foreground/background pairs', () => {
  const c = PB_COLORS.light;
  assert.ok(getContrastRatio(c.ink, c.bg) >= 4.5, 'light ink on bg');
  assert.ok(getContrastRatio(c.inkSecondary, c.surface) >= 4.5, 'light inkSecondary on surface');
  assert.ok(getContrastRatio(c.inkMuted, c.surface) >= 4.5, 'light inkMuted on surface');
  assert.ok(getContrastRatio(c.inkMuted, c.bg) >= 4.5, 'light inkMuted on bg');
  assert.ok(getContrastRatio(c.accentInk, c.accent) >= 4.5, 'light accentInk on accent');
  assert.ok(getContrastRatio(c.accentText, c.surface) >= 4.5, 'light accentText on surface');
  assert.ok(getContrastRatio(c.verified, c.surface) >= 4.5, 'light verified on surface');
  assert.ok(getContrastRatio(c.estimated, c.surface) >= 4.5, 'light estimated on surface');
  assert.ok(getContrastRatio(c.danger, c.surface) >= 4.5, 'light danger on surface');
  assert.ok(getContrastRatio(c.info, c.surface) >= 4.5, 'light info on surface');
});

test('WCAG AA contrast holds for all core dark-theme foreground/background pairs', () => {
  const c = PB_COLORS.dark;
  assert.ok(getContrastRatio(c.ink, c.bg) >= 4.5, 'dark ink on bg');
  assert.ok(getContrastRatio(c.inkSecondary, c.surface) >= 4.5, 'dark inkSecondary on surface');
  assert.ok(getContrastRatio(c.inkMuted, c.surface) >= 4.5, 'dark inkMuted on surface');
  assert.ok(getContrastRatio(c.inkMuted, c.bg) >= 4.5, 'dark inkMuted on bg');
  assert.ok(getContrastRatio(c.accentInk, c.accent) >= 4.5, 'dark accentInk on accent');
  assert.ok(getContrastRatio(c.accentText, c.surface) >= 4.5, 'dark accentText on surface');
  assert.ok(getContrastRatio(c.verified, c.surface) >= 4.5, 'dark verified on surface');
  assert.ok(getContrastRatio(c.estimated, c.surface) >= 4.5, 'dark estimated on surface');
  assert.ok(getContrastRatio(c.danger, c.surface) >= 4.5, 'dark danger on surface');
  assert.ok(getContrastRatio(c.info, c.surface) >= 4.5, 'dark info on surface');
});

test('theme helpers resolve stored, system, and invalid preferences safely', () => {
  assert.equal(readStoredTheme({ getItem: () => 'dark' }), 'dark');
  assert.equal(readStoredTheme({ getItem: () => 'light' }), 'light');
  assert.equal(readStoredTheme({ getItem: () => 'invalid' }), null);
  assert.equal(resolveTheme({ stored: 'dark', systemPrefersDark: false }), 'dark');
  assert.equal(resolveTheme({ stored: null, systemPrefersDark: true }), 'dark');
  assert.equal(resolveTheme({ stored: null, systemPrefersDark: false }), 'light');
  const script = getPrePaintThemeScript('[data-pb-surface="unified-home"]');
  assert.ok(script.includes(THEME_STORAGE_KEY));
  assert.ok(script.includes('data-pb-surface'));
  assert.ok(script.includes('pbActiveTheme'));
  assert.ok(script.includes('pbHomeTheme'));
});

test('getNextTrappedFocusIndex wraps Tab and Shift+Tab strictly inside modal', () => {
  assert.equal(getNextTrappedFocusIndex(0, 0, false), -1);
  assert.equal(getNextTrappedFocusIndex(0, 4, false), 1);
  assert.equal(getNextTrappedFocusIndex(3, 4, false), 0); // Tab wraps last -> first
  assert.equal(getNextTrappedFocusIndex(0, 4, true), 3); // Shift+Tab wraps first -> last
  assert.equal(getNextTrappedFocusIndex(2, 4, true), 1);
  assert.equal(getNextTrappedFocusIndex(-1, 4, false), 0); // Focus outside enters first
  assert.equal(getNextTrappedFocusIndex(-1, 4, true), 3); // Shift+Tab outside enters last
});

function routeExistsInSrcApp(href: string): boolean {
  const clean = href.split('?')[0].split('#')[0];
  const appDir = path.resolve(process.cwd(), 'src/app');
  if (clean === '/') return fs.existsSync(path.join(appDir, 'page.tsx'));
  const direct = path.join(appDir, clean.replace(/^\/+/, ''), 'page.tsx');
  if (fs.existsSync(direct)) return true;
  // Support concrete dynamic routes like /providers/openai or /compare/providers/anthropic-vs-google
  const parts = clean.replace(/^\/+/, '').split('/');
  if (parts.length === 2 && parts[0] === 'providers') {
    return fs.existsSync(path.join(appDir, 'providers/[provider]/page.tsx'));
  }
  if (parts.length === 3 && parts[0] === 'compare' && parts[1] === 'providers') {
    return fs.existsSync(path.join(appDir, 'compare/providers/[slug]/page.tsx'));
  }
  return false;
}

test('Stage 7B navigation contains zero invented destinations and matches real src/app routes', () => {
  assert.equal(PROMPTBILL_ROUTE_INVENTORY.length, 50, 'route inventory should cover all 50 src/app page.tsx files');
  for (const group of APP_NAV_GROUPS) {
    for (const item of group.items) {
      assert.ok(routeExistsInSrcApp(item.href), `Missing src/app route for nav item ${item.id}: ${item.href}`);
    }
  }
  for (const item of APP_MOBILE_BOTTOM_NAV_ITEMS) {
    assert.ok(routeExistsInSrcApp(item.href), `Missing src/app route for mobile item ${item.id}: ${item.href}`);
  }
  for (const item of APP_EXTRA_COMMAND_ITEMS) {
    assert.ok(routeExistsInSrcApp(item.href), `Missing src/app route for command item ${item.id}: ${item.href}`);
  }
});

test('resolveActiveNavHref uses longest-prefix specificity', () => {
  assert.equal(resolveActiveNavHref('/pricing/price-history', APP_NAV_GROUPS), '/pricing/price-history');
  assert.equal(isNavItemActive('/pricing/price-history', '/pricing', APP_NAV_GROUPS), false);
  assert.equal(isNavItemActive('/pricing/price-history', '/pricing/price-history', APP_NAV_GROUPS), true);
  assert.equal(resolveActiveNavHref('/models/claude-sonnet-4', APP_NAV_GROUPS), '/models');
  assert.equal(resolveActiveNavHref('/tools/llm-selector', APP_NAV_GROUPS), '/tools/llm-selector');
  assert.equal(isNavItemActive('/tools/llm-selector', '/tools', APP_NAV_GROUPS), false);
  assert.equal(resolveActiveNavHref('/dashboard', APP_NAV_GROUPS), '/dashboard');
  assert.equal(resolveActiveNavHref('/unknown-route', APP_NAV_GROUPS), null);
});

test('shell preferences parser handles defaults, valid round-trip, and corrupt input', () => {
  const defaults = parseShellPreferences(null);
  assert.deepEqual(defaults, DEFAULT_SHELL_PREFERENCES);

  const custom = {
    collapsed: true,
    widthMode: 'wide' as const,
    expandedGroups: { workspace: true, providers: true, research: false },
    showMobileBottomNav: true,
  };
  assert.deepEqual(parseShellPreferences(serializeShellPreferences(custom)), custom);

  const recovered = parseShellPreferences('{not valid json');
  assert.deepEqual(recovered, DEFAULT_SHELL_PREFERENCES);

  const sanitized = parseShellPreferences(
    JSON.stringify({ collapsed: 'yes', widthMode: 'huge', expandedGroups: { workspace: true, bad: 'x' }, showMobileBottomNav: 123 }),
  );
  assert.equal(sanitized.collapsed, false);
  assert.equal(sanitized.widthMode, 'standard');
  assert.equal(sanitized.showMobileBottomNav, false);
  assert.deepEqual(sanitized.expandedGroups, { workspace: true });
});

test('shouldClearDocumentTheme clears only when zero consumers remain and no design-system surface is mounted', () => {
  assert.equal(shouldClearDocumentTheme(0, false), true);
  assert.equal(shouldClearDocumentTheme(0, true), false);
  assert.equal(shouldClearDocumentTheme(1, false), false);
  assert.equal(shouldClearDocumentTheme(2, true), false);
});

test('resolveAppBreadcrumbs produces deterministic route-aware crumbs anchored at Home', () => {
  assert.deepEqual(resolveAppBreadcrumbs('/models'), [
    { label: 'Home', href: '/' },
    { label: 'AI Models' },
  ]);
  assert.deepEqual(resolveAppBreadcrumbs('/pricing'), [
    { label: 'Home', href: '/' },
    { label: 'API Pricing' },
  ]);
  assert.deepEqual(resolveAppBreadcrumbs('/dashboard'), [
    { label: 'Home', href: '/' },
    { label: 'Workspace' },
    { label: 'Dashboard' },
  ]);
  assert.deepEqual(resolveAppBreadcrumbs('/pricing/price-history'), [
    { label: 'Home', href: '/' },
    { label: 'API Pricing', href: '/pricing' },
    { label: 'Price History' },
  ]);
  assert.deepEqual(resolveAppBreadcrumbs('/tools/token-counter'), [
    { label: 'Home', href: '/' },
    { label: 'All Tools', href: '/tools' },
    { label: 'Token Counter' },
  ]);
  assert.deepEqual(resolveAppBreadcrumbs('/models/gpt-6-2-astra'), [
    { label: 'Home', href: '/' },
    { label: 'AI Models', href: '/models' },
    { label: 'Gpt 6 2 Astra' },
  ]);
});

test('reduced-motion tokens disable transitions/animations cleanly without 0.01ms duration hacks', () => {
  const tokensCss = fs.readFileSync(path.resolve(process.cwd(), 'src/design-system/tokens.css'), 'utf8');
  const match = tokensCss.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/);
  assert.ok(match, 'prefers-reduced-motion block must exist in tokens.css');
  const block = match[0];
  assert.ok(block.includes('transition: none !important'), 'must set transition: none !important');
  assert.ok(block.includes('animation: none !important'), 'must set animation: none !important');
  assert.ok(!block.includes('0.01ms'), 'must not use 0.01ms durations that trigger transition events');
});

test('/best/[category] route inventory entry matches its EditorialShell surface', () => {
  const entry = PROMPTBILL_ROUTE_INVENTORY.find((r) => r.path === '/best/[category]');
  assert.ok(entry, 'missing /best/[category] inventory entry');
  assert.equal(entry.surface, 'editorial');
});
