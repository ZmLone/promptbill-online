"use client";

import React from "react";
import { SiteShell } from "@/components/SiteShell";

export function ModelDetailShell({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell hidePageHeader={true} fullBleed>
      <style jsx global>{`
        body header {
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          width: 100% !important;
          z-index: 40 !important;
        }
      `}</style>
      {/* Full-bleed breakout without 100vw (which overflows by the scrollbar
          width): SiteShell fullBleed makes <main> span the viewport, and
          min-w-0 lets wide inner sections scroll internally instead of
          pushing the page sideways on mobile. */}
      <div className="relative w-full min-w-0 overflow-x-clip pt-[64px]">
        {children}
      </div>
    </SiteShell>
  );
}
