import React from "react";
import { SiteShell } from "@/components/SiteShell";

/**
 * Server wrapper for model/compare detail pages. The fixed-header override
 * that used to require styled-jsx (client-only) now lives in globals.css
 * under [data-model-shell], so this component ships no client JS.
 */
export function ModelDetailShell({ children, currentPath }: { children: React.ReactNode; currentPath?: string }) {
  return (
    <SiteShell currentPath={currentPath} hidePageHeader={true} fullBleed>
      {/* Full-bleed breakout without 100vw (which overflows by the scrollbar
          width): SiteShell fullBleed makes <main> span the viewport, and
          min-w-0 lets wide inner sections scroll internally instead of
          pushing the page sideways on mobile. */}
      <div data-model-shell="true" className="relative w-full min-w-0 overflow-x-clip pt-[calc(64px+var(--site-banner-offset))]">
        {children}
      </div>
    </SiteShell>
  );
}
