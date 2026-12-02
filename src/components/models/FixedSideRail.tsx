"use client";

import React from "react";

export function FixedSideRail({ children }: { children: React.ReactNode }) {
  return (
    <aside
      aria-label="Model navigation sidebar"
      className="w-full border-b border-stone-200/90 bg-[#faf5ec] px-4 py-3 sm:px-6 lg:fixed lg:top-[64px] lg:bottom-0 lg:left-0 lg:z-20 lg:w-[228px] lg:border-b-0 lg:border-r lg:border-stone-200/90 lg:bg-[#faf5ec] lg:px-3 lg:py-4"
    >
      {children}
    </aside>
  );
}
