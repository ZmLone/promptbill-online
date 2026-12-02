"use client";

import React from "react";

export function FixedSideRail({ children }: { children: React.ReactNode }) {
  return (
    <aside
      aria-label="Model navigation sidebar"
      className="w-full px-4 pt-4 sm:px-6 lg:fixed lg:top-[80px] lg:left-4 lg:z-30 lg:w-[232px] lg:px-0 lg:pt-0"
    >
      {children}
    </aside>
  );
}
