'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ChevronDown, Ellipsis } from 'lucide-react';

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

// Desktop "More" (Tools + Guides) dropdown toggle. Imported directly
// (not lazy): SiteNavGroups is a tiny island (one button + one menu),
// and the ssr:false lazy boundary made the trigger pop in / feel dead
// until its chunk arrived — the exact "slow header" complaint. Direct
// import costs a few KB on every route but the control is interactive
// from first paint and SSR-stable (initial render is always closed).
const SiteNavGroupsLazy = dynamic(
  () => import('./SiteNavGroups').then((mod) => mod.SiteNavGroups),
  {
    ssr: true,
    loading: () => (
      <span
        aria-hidden="true"
        className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold text-slate-800"
      >
        <Ellipsis className="w-3.5 h-3.5 shrink-0" />
        <span>More</span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
      </span>
    ),
  },
);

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

// Header model search (fetches the slim catalog index on first use).
// SSR-enabled so the input is present in the initial HTML (no skeleton
// swap / CLS); the catalog index itself still loads lazily on focus.
const HeaderSearchBarLazy = dynamic(
  () => import('./HeaderSearchBar').then((mod) => mod.HeaderSearchBar),
  {
    ssr: true,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex min-h-9 items-center rounded-full border border-slate-200 bg-white/80 px-3"
      >
        <span className="text-[13px] font-medium text-slate-400">Search models</span>
      </div>
    ),
  },
);

export function SiteNavGroups() {
  return <SiteNavGroupsLazy />;
}

export function SiteMobileNavToggle() {
  return <SiteMobileNavToggleLazy />;
}

export function HeaderSearchBar(props: { className?: string }) {
  return <HeaderSearchBarLazy {...props} />;
}
