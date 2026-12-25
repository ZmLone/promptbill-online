/**
 * PromptBill Design System — Typed Token Registry (Stage 7A)
 *
 * Single TypeScript source of truth mirroring `src/design-system/tokens.css`.
 * Derived strictly from the approved Stage 6B homepage (commit 94dd1a5).
 */

export const PB_COLORS = {
  light: {
    bg: '#FAFAF9',
    surface: '#FFFFFF',
    surfaceSubtle: '#F3F2EE',
    surfaceElevated: '#FFFFFF',
    surfaceHover: '#EEEDE8',
    headerBg: 'rgba(250, 250, 249, 0.92)',

    border: '#E5E4DE',
    borderStrong: '#CECCC3',
    borderHairline: '#ECEBE6',

    ink: '#111113',
    inkSecondary: '#43434B',
    inkMuted: '#5C5C66',

    accent: '#6D28D9',
    accentHover: '#5B21B6',
    accentText: '#5B21B6',
    accentInk: '#FFFFFF',
    accentSoft: '#F3EEFF',
    accentBorder: '#DDD1FE',

    verified: '#0F766E',
    verifiedSoft: '#EAF7F5',
    verifiedBorder: '#BCE3DE',

    estimated: '#92400E',
    estimatedSoft: '#FEF5E7',
    estimatedBorder: '#F5D8A8',

    danger: '#B91C1C',
    dangerSoft: '#FEF2F2',
    dangerBorder: '#FECACA',

    info: '#1D4ED8',
    infoSoft: '#EFF6FF',
    infoBorder: '#BFDBFE',

    neutralSoft: '#F1F0EC',
    neutralText: '#4A4A53',

    logoChipBg: '#FFFFFF',
    logoChipBorder: '#E5E4DE',

    chart: {
      1: '#6D28D9', // Violet (Primary / Frontier)
      2: '#0F766E', // Verified Teal
      3: '#2563EB', // Cobalt Blue
      4: '#B45309', // Amber
      5: '#BE123C', // Rose
      6: '#52525B', // Slate Neutral
      grid: '#E8E7E1',
      defaultDot: '#71717A',
    },
  },
  dark: {
    bg: '#0B0B0E',
    surface: '#121216',
    surfaceSubtle: '#18181E',
    surfaceElevated: '#1D1D24',
    surfaceHover: '#22222B',
    headerBg: 'rgba(11, 11, 14, 0.92)',

    border: '#262630',
    borderStrong: '#373746',
    borderHairline: '#1E1E26',

    ink: '#F4F4F6',
    inkSecondary: '#C2C2CE',
    inkMuted: '#9898A8',

    accent: '#7C3AED',
    accentHover: '#6D28D9',
    accentText: '#C4B5FD',
    accentInk: '#FFFFFF',
    accentSoft: 'rgba(139, 92, 246, 0.14)',
    accentBorder: 'rgba(167, 139, 250, 0.32)',

    verified: '#34D399',
    verifiedSoft: 'rgba(16, 185, 129, 0.12)',
    verifiedBorder: 'rgba(52, 211, 153, 0.28)',

    estimated: '#FBBF24',
    estimatedSoft: 'rgba(245, 158, 11, 0.12)',
    estimatedBorder: 'rgba(251, 191, 36, 0.28)',

    danger: '#F87171',
    dangerSoft: 'rgba(239, 68, 68, 0.12)',
    dangerBorder: 'rgba(248, 113, 113, 0.3)',

    info: '#60A5FA',
    infoSoft: 'rgba(59, 130, 246, 0.12)',
    infoBorder: 'rgba(96, 165, 250, 0.3)',

    neutralSoft: '#1E1E26',
    neutralText: '#B4B4C2',

    logoChipBg: '#F4F4F6',
    logoChipBorder: 'rgba(255, 255, 255, 0.16)',

    chart: {
      1: '#A78BFA', // Soft Violet
      2: '#34D399', // Emerald
      3: '#60A5FA', // Sky Blue
      4: '#FBBF24', // Amber
      5: '#FB7185', // Rose
      6: '#94A3B8', // Slate
      grid: '#202029',
      defaultDot: '#7C7C8E',
    },
  },
} as const;

export const PB_TYPOGRAPHY = {
  fontSans: 'var(--font-inter), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  scale: {
    eyebrow: { size: '0.6875rem', lineHeight: '1.2', weight: 600, tracking: '0.08em' },
    xs: { size: '0.75rem', lineHeight: '1.4', weight: 400, tracking: '0' },
    sm: { size: '0.8125rem', lineHeight: '1.45', weight: 400, tracking: '0' },
    base: { size: '0.875rem', lineHeight: '1.5', weight: 400, tracking: '0' },
    md: { size: '0.9375rem', lineHeight: '1.55', weight: 400, tracking: '-0.005em' },
    lg: { size: '1.0625rem', lineHeight: '1.5', weight: 500, tracking: '-0.01em' },
    h3: { size: '1rem', lineHeight: '1.3', weight: 620, tracking: '-0.015em' },
    h2: { size: 'clamp(1.5rem, 2.8vw, 2.125rem)', lineHeight: '1.12', weight: 650, tracking: '-0.03em' },
    display: { size: 'clamp(2.125rem, 4.8vw, 3.625rem)', lineHeight: '1.04', weight: 680, tracking: '-0.04em' },
  },
} as const;

export const PB_SPACING = {
  0: '0px',
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  8: '2rem',
  10: '2.5rem',
  12: '3rem',
  16: '4rem',
  20: '5rem',
} as const;

export const PB_RADII = {
  xs: '6px',
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
  full: '9999px',
} as const;

export const PB_ELEVATION = {
  light: {
    xs: '0 1px 2px rgba(17, 17, 19, 0.04)',
    sm: '0 2px 6px -1px rgba(17, 17, 19, 0.05), 0 1px 2px rgba(17, 17, 19, 0.03)',
    md: '0 12px 32px -12px rgba(17, 17, 19, 0.12), 0 2px 8px -2px rgba(17, 17, 19, 0.05)',
  },
  dark: {
    xs: '0 1px 2px rgba(0, 0, 0, 0.35)',
    sm: '0 2px 8px rgba(0, 0, 0, 0.4)',
    md: '0 16px 40px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.04)',
  },
} as const;

export const PB_BREAKPOINTS = {
  xs: 320,
  mobile: 390,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  desktop: 1440,
  wide: 1920,
} as const;

export const PB_MOTION = {
  easeOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  durationFastMs: 160,
  durationBaseMs: 260,
  durationSlowMs: 420,
} as const;

export const PB_Z_INDEX = {
  base: 0,
  sticky: 20,
  header: 40,
  dropdown: 45,
  overlay: 50,
  modal: 60,
  tooltip: 70,
  toast: 80,
} as const;

export const PB_LAYOUT = {
  maxWidthPx: 1280,
  headerHeightPx: 64,
  sidebarWidthPx: 248,
  sidebarCollapsedWidthPx: 64,
} as const;

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Unsupported color format for contrast calculation: ${hex}`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linear = [r, g, b].map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** Pure WCAG 2.1 contrast ratio helper for hex color pairs (rounded to 2 decimals). */
export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(parseHexColor(foregroundHex));
  const l2 = relativeLuminance(parseHexColor(backgroundHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}
