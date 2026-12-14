'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { HeaderSearchBar } from './HeaderSearchBar';
import { SiteNavGroups } from './SiteNavGroups';

/**
 * Client-only shell islands, code-split out of every route's First Load JS.
 *
 * `ssr: false` is only permitted inside client components, so the dynamic
 * boundaries live here in a tiny wrapper while SiteShell itself stays a
 * server component. Each fallback below is static markup with identical
 * dimensions to the hydrated island, so there is no layout shift and no
 * hydration mismatch: the server renders the fallback, then the real
 * interactive island swaps in after its chunk loads.
 *
 * The mobile bottom navigation bar is the exception: it is imported
 * directly by SiteShell (not via this file) so it is server-rendered on
 * every page rather than gated on a lazy chunk.
 */

// Desktop "More" (Tools + Guides) dropdown + header search are imported
// directly below (not lazy): both are small SSR-stable islands (initial
// render always closed / empty), and the dynamic boundaries made them pop
// in after their chunks arrived — the search fallback could not even see
// SiteShell's width classes, so the input visibly resized on hydration.
// Direct import costs a few KB on every route but both controls are in
// the initial HTML at their final size from first paint.

// Hamburger button + mobile menu panel. The fallback is a real link to
// /models (not an inert button): until the client island hydrates, a tap
// still navigates instead of doing nothing.
const SiteMobileNavToggleLazy = dynamic(
  () => import('./SiteMobileNav').then((mod) => mod.SiteMobileNavToggle),
  {
    ssr: false,
    loading: () => (
      <Link
        href="/models"
        aria-label="Open navigation menu"
        aria-controls="site-mobile-menu"
        className="md:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </Link>
    ),
  },
);

// NOTE: the mobile bottom navigation bar is intentionally NOT a lazy
// island here. SiteShell imports SiteBottomNav directly so the bar is
// server-rendered into the initial HTML on every public page (including
// /models and /models/[slug]) instead of appearing only after a lazy
// chunk loads. See SiteBottomNav.tsx.

export { SiteNavGroups, HeaderSearchBar };

export function SiteMobileNavToggle() {
  return <SiteMobileNavToggleLazy />;
}
