import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Ultra-high-definition PromptBill brand mark.
 * Renders unboxed directly in the header and footer using `/icon.svg` with zero
 * enclosing box, border, or card frame.
 */
export function BrandMark({
  size = 38,
  className = '',
  alt = 'PromptBill logo',
}: BrandMarkProps) {
  return (
    <img
      src="/icon.svg"
      alt={alt}
      width={size}
      height={size}
      loading="eager"
      decoding="sync"
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
    />
  );
}
