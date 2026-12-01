'use client';

import React, { useMemo, useState } from 'react';
import { resolveBrandLogo, type BrandLogoDefinition } from '@/lib/logoManifest';

export interface ModelLogoProps {
  name?: string | null;
  provider?: string | null;
  slug?: string | null;
  logoUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showBadge?: boolean;
  className?: string;
}

const SIZE_MAP: Record<
  NonNullable<ModelLogoProps['size']>,
  { box: string; iconPx: number; radius: string }
> = {
  xs: { box: 'h-4 w-4', iconPx: 11, radius: 'rounded-[4px]' },
  sm: { box: 'h-5 w-5', iconPx: 13, radius: 'rounded-[5px]' },
  md: { box: 'h-7 w-7', iconPx: 17, radius: 'rounded-[7px]' },
  lg: { box: 'h-9 w-9', iconPx: 22, radius: 'rounded-[9px]' },
  xl: { box: 'h-12 w-12', iconPx: 28, radius: 'rounded-xl' },
};

export function resolveProviderKey(
  provider?: string | null,
  name?: string | null,
  slug?: string | null
): string {
  return resolveBrandLogo(provider, name, slug).key;
}

export function ModelLogo({
  name,
  provider,
  slug,
  logoUrl,
  size = 'md',
  showBadge = false,
  className = '',
}: ModelLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const brand: BrandLogoDefinition = useMemo(
    () => resolveBrandLogo(provider, name, slug),
    [provider, name, slug]
  );

  const dims = SIZE_MAP[size];
  const displayTitle = `${name || brand.brandName} — ${brand.brandName}`;

  if (logoUrl && !imgFailed) {
    return (
      <span className="inline-flex items-center gap-1.5 shrink-0" data-model-logo="true">
        <span
          title={displayTitle}
          className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-slate-200 shadow-2xs ${dims.box} ${dims.radius} ${className}`}
        >
          <img
            src={logoUrl}
            alt={`${name || brand.brandName} logo`}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-0.5"
          />
        </span>
        {showBadge && (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80">
            {brand.brandName}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" data-model-logo="true">
      <span
        title={displayTitle}
        style={{
          background: brand.badgeBgCss,
          color: brand.badgeFgCss,
        }}
        className={`inline-flex shrink-0 items-center justify-center shadow-2xs ring-1 ring-black/10 ${dims.box} ${dims.radius} ${className}`}
      >
        <svg
          width={dims.iconPx}
          height={dims.iconPx}
          viewBox={brand.viewBox}
          fill="none"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: brand.svgInner }}
        />
      </span>
      {showBadge && (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80">
          {brand.brandName}
        </span>
      )}
    </span>
  );
}
