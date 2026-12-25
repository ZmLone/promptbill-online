import assert from 'node:assert/strict';
import test from 'node:test';
import { PB_COLORS, getContrastRatio } from '../tokens.ts';
import { getPrePaintThemeScript, readStoredTheme, resolveTheme, THEME_STORAGE_KEY } from '../theme.ts';
import { getNextTrappedFocusIndex } from '../components/Dialog.tsx';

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
