import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Exact PromptBill geometric P brand mark.
 * Renders cleanly without any enclosing box, border, or background card so the mark
 * stays 100% consistent across the navbar, footer, favicon, and brand schema.
 */
export function BrandMark({
  size = 36,
  className = '',
  alt = 'PromptBill logo',
}: BrandMarkProps) {
  return (
    <img
      src="/logo-mark.png"
      alt={alt}
      width={size}
      height={size}
      decoding="async"
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
    />
  );
}
