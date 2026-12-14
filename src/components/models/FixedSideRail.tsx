"use client";

import React from "react";

/**
 * Fixed desktop side rail for model/compare detail pages.
 *
 * Position is pure CSS: `top: calc(84px + var(--site-banner-offset))`
 * (64px fixed header + 20px breathing room + the server-rendered banner
 * height when one shows). No JS measurement, no state — the previous
 * mount-effect version corrected 84px -> 296px after hydration whenever
 * the banner was up, which CLS counts as a 212px shift of the rail.
 * The non-lg fallback keeps the original in-flow padded box.
 */
export function FixedSideRail({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <aside
      aria-label="Model navigation sidebar"
      className={`w-full px-4 pt-4 sm:px-6 lg:fixed lg:left-4 lg:top-[calc(84px+var(--site-banner-offset))] lg:z-30 lg:w-[232px] lg:px-0 lg:pt-0 ${className}`}
    >
      {children}
    </aside>
  );
}
