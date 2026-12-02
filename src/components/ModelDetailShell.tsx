"use client";

import React from "react";
import { SiteShell } from "@/components/SiteShell";

export function ModelDetailShell({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell hidePageHeader={true}>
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
      <div className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -my-6 w-[100vw] max-w-[100vw] overflow-x-clip pt-[64px] sm:-my-10 sm:pt-[64px]">
        {children}
      </div>
    </SiteShell>
  );
}
