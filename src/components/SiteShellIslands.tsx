'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowUpDown,
  BookOpen,
  Calculator,
  ChevronDown,
  Cpu,
  Scale,
  Wrench,
} from 'lucide-react';

/**
 * Client-only shell islands, code-split out of every route's First Load JS.
 *
 * `ssr: false` is only permitted inside client components, so the dynamic
 * boundaries live here in a tiny wrapper while SiteShell itself stays a
 * server component. Each fallback below is static markup with identical
 * dimensions to the hydrated island, so there is no layout shift and no
 * hydration mismatch: the server renders the fallback, then the real
 * interactive island swaps in after its chunk loads.
 */

// Desktop "Tools" / "Guides" dropdown toggles.
const SiteNavGroupsLazy = dynamic(
  () => import('./SiteNavGroups').then((mod) => mod.SiteNavGroups),
  {
    ssr: false,
    loading: () => (
      <>
        {[
          { label: 'Tools', Icon: Wrench },
          { label: 'Guides', Icon: BookOpen },
        ].map(({ label, Icon }) => (
          <span
            key={label}
            aria-hidden="true"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-3.5 whitespace-nowrap text-slate-600"
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </span>
        ))}
      </>
    ),
  },
);

// Hamburger button + mobile menu panel.
const SiteMobileNavToggleLazy = dynamic(
  () => import('./SiteMobileNav').then((mod) => mod.SiteMobileNavToggle),
  {
    ssr: false,
    loading: () => (
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-controls="site-mobile-menu"
        className="xl:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900"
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
      </button>
    ),
  },
);

// Mobile bottom quick-navigation bar.
const BOTTOM_NAV_FALLBACK: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/leaderboard', label: 'Leaderboard', icon: ArrowUpDown },
  { href: '/models', label: 'Models', icon: Cpu },
  { href: '/compare', label: 'Compare', icon: Scale },
];

const SiteBottomNavLazy = dynamic(
  () => import('./SiteBottomNav').then((mod) => mod.SiteBottomNav),
  {
    ssr: false,
    loading: () => (
      <nav
        aria-label="Mobile Quick Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md px-2 py-1.5 shadow-lg"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1.5">
          {BOTTOM_NAV_FALLBACK.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className="touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold text-slate-600"
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    ),
  },
);

// Header model search (fetches the slim catalog index on first use).
const HeaderSearchBarLazy = dynamic(
  () => import('./HeaderSearchBar').then((mod) => mod.HeaderSearchBar),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex min-h-[44px] items-center rounded-full border border-slate-200 bg-white/80 px-3.5"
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

export function SiteBottomNav() {
  return <SiteBottomNavLazy />;
}

export function HeaderSearchBar(props: { className?: string }) {
  return <HeaderSearchBarLazy {...props} />;
}
