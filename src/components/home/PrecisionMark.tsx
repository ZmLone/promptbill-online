import React from 'react';

interface PrecisionMarkProps {
  size?: number;
  className?: string;
}

/**
 * PromptBill geometric Precision brand mark.
 * Architectural chamfered square enclosing three calibrated ledger bars
 * and a violet precision node representing verified pricing telemetry.
 */
export function PrecisionMark({ size = 28, className = '' }: PrecisionMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <path
        d="M8.5 3H23.5L29 8.5V23.5L23.5 29H8.5L3 23.5V8.5L8.5 3Z"
        stroke="var(--pb-mark-frame, #111113)"
        strokeWidth="2.1"
        strokeLinejoin="miter"
        fill="var(--pb-mark-bg, #FFFFFF)"
      />
      <rect x="8.5" y="10" width="9.5" height="2.4" rx="1" fill="var(--pb-mark-bar, #111113)" />
      <rect x="8.5" y="14.8" width="15" height="2.4" rx="1" fill="var(--pb-mark-bar, #111113)" />
      <rect x="8.5" y="19.6" width="11.5" height="2.4" rx="1" fill="var(--pb-mark-bar-muted, #71717A)" />
      <rect x="20.5" y="9.2" width="4" height="4" rx="0.8" fill="var(--pb-mark-accent, #6D28D9)" />
    </svg>
  );
}
