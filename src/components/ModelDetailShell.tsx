"use client";

import React from "react";
import { SiteShell } from "@/components/SiteShell";

export function ModelDetailShell({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell hidePageHeader={true}>
      <div className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] -my-6 w-[100vw] max-w-[100vw] overflow-x-clip sm:-my-10">
        {children}
      </div>
    </SiteShell>
  );
}
