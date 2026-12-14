'use client';

import React from 'react';
import { BRAND_LABELS, getBrandMonogram, resolveBrandIconKey } from './brandIconKeys';
import { LazyBrandIcon } from './LazyBrandIcon';
import type { ModelIconKey } from '../lib/modelTypes';

/**
 * Client-safe provider logo: the box/labels render identically on server
 * and client (deterministic monogram), and only the brand glyph upgrades
 * lazily after paint. Use this inside client components instead of
 * ProviderLogo, whose eager lobehub icons would bloat the route bundle.
 */

export interface LazyProviderLogoProps {
  provider: string;
  providerSlug?: string;
  modelId?: string;
  id?: string;
  modelName?: string;
  modelSlug?: string;
  logoUrl?: string | null;
  iconKey?: ModelIconKey | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<
  NonNullable<LazyProviderLogoProps['size']>,
  { box: string; iconPx: number; radius: string }
> = {
  xs: { box: 'h-4 w-4', iconPx: 12, radius: 'rounded-[4px]' },
  sm: { box: 'h-5 w-5', iconPx: 15, radius: 'rounded-[5px]' },
  md: { box: 'h-7 w-7', iconPx: 20, radius: 'rounded-[7px]' },
  lg: { box: 'h-9 w-9', iconPx: 25, radius: 'rounded-[9px]' },
  xl: { box: 'h-12 w-12', iconPx: 32, radius: 'rounded-xl' },
};

const KEY_COLORS = Object.fromEntries(
  Object.entries(BRAND_LABELS).map(([k, v]) => [k, v.color]),
) as Partial<Record<string, string>>;

export function LazyProviderLogo({
  provider,
  providerSlug,
  modelId,
  id,
  modelName = '',
  modelSlug = '',
  logoUrl = null,
  iconKey,
  size = 'sm',
  showBadge = false,
  className = '',
}: LazyProviderLogoProps) {
  const dims = SIZE_MAP[size];
  const resolvedKey = resolveBrandIconKey({
    provider,
    providerSlug,
    modelId: `${modelId ?? ''} ${id ?? ''}`,
    name: modelName,
    slug: modelSlug,
    iconKey,
  });
  const key = resolvedKey ?? 'unknown';
  const known = resolvedKey !== null;
  const monogram = getBrandMonogram(provider || modelName);
  const rawName = modelName ?? '';
  const displayName = provider?.trim() || rawName.trim() || 'AI';

  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      data-model-logo="true"
      data-brand-key={key}
      data-logo-state={logoUrl ? 'custom' : known ? 'lazy-icon' : 'monogram'}
    >
      <span
        role="img"
        aria-label={`${displayName} logo`}
        title={`${rawName || displayName} — ${displayName}`}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white dark:bg-white ring-1 ring-slate-200 dark:ring-slate-300 shadow-2xs ${dims.box} ${dims.radius} ${className}`}
      >
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            width={dims.iconPx}
            height={dims.iconPx}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain p-0.5"
          />
        ) : (
          <LazyBrandIcon
            iconKey={known ? (key as ModelIconKey) : null}
            size={dims.iconPx}
            color={KEY_COLORS[key] ?? '#0f172a'}
            monogram={monogram}
          />
        )}
      </span>
      {showBadge ? (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80">
          {displayName}
        </span>
      ) : null}
    </span>
  );
}
