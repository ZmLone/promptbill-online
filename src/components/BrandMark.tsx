import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * High-resolution PromptBill "P." brand mark.
 * Uses crisp vector SVG (`/icon.svg`) with explicit width/height for zero CLS
 * and Retina/4K sharpness across navbar, footer, and structured citations.
 */
export function BrandMark({
  size = 36,
  className = '',
  alt = 'PromptBill logo',
}: BrandMarkProps) {
  return (
    <img
      src="/icon.svg"
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      className={`shrink-0 select-none rounded-[22%] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
