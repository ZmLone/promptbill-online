import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * High-resolution PromptBill geometric P brand mark.
 * Renders crisp vector SVG (`/icon.svg`) with explicit width/height for zero CLS
 * and Retina/4K sharpness across navbar, footer, and brand citations.
 */
export function BrandMark({
  size = 38,
  className = '',
  alt = 'PromptBill logo',
}: BrandMarkProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/icon.svg"
        alt={alt}
        width={size}
        height={size}
        decoding="async"
        className="h-full w-full object-contain p-0.5 select-none"
      />
    </span>
  );
}
