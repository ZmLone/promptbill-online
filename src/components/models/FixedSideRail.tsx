"use client";

import React from "react";

export function FixedSideRail({ children }: { children: React.ReactNode }) {
  return (
    <aside className="w-full px-4 pt-4 sm:px-6 lg:fixed lg:top-[64px] lg:left-0 lg:z-20 lg:w-[248px] lg:px-3.5 lg:pt-4">
      {children}
    </aside>
  );
}
