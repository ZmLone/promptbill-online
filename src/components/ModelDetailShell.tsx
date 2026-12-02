"use client";

import React from "react";
import { SiteShell } from "@/components/SiteShell";

export function ModelDetailShell({ children }: { children: React.ReactNode }) {
  return (
    <SiteShell hidePageHeader={true}>
      <div className="-mx-4 -my-6 sm:-mx-6 sm:-my-10 lg:-mx-8">
        {children}
      </div>
    </SiteShell>
  );
}
