"use client";

import React from "react";

export function FixedSideRail({ children }: { children: React.ReactNode }) {
  return (
    <aside className="w-full px-4 pt-4 sm:px-6 lg:fixed lg:top-[64px] lg:bottom-0 lg:left-0 lg:z-20 lg:w-[248px] lg:overflow-y-auto lg:border-r lg:border-stone-200/90 lg:bg-[#fffbf5] lg:p-3.5">
      {children}
    </aside>
  );
}
