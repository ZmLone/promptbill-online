'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calculator, Cpu } from 'lucide-react';
import { PlaygroundNavButton } from './PlaygroundNavButton';

/**
 * Mobile bottom navigation bar (client component, server-rendered markup).
 *
 * SiteShell imports this component directly — no lazy island — so the bar
 * ships in the initial HTML on every public page, including /models and
 * /models/[slug]. (The previous lazy-loaded variant rendered only after
 * its chunk arrived, which on those heavier pages left the bar delayed
 * or missing.) Active highlighting derives from usePathname after
 * hydration; the server and first client render agree (no highlight),
 * so there is no hydration mismatch.
 *
 * Exactly three destinations: Pricing · Playground · Models. The center
 * Playground pill is the shared galaxy button (PlaygroundNavButton),
 * flush with the bar; Leaderboard and Compare live in the top mobile
 * drawer (SiteMobileNav). Home is the brand mark in the header.
 */

export function SiteBottomNav() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || (pathname?.startsWith(`${href}/`) ?? false);

  const pricingActive = isActive('/pricing');
  const playgroundActive = isActive('/playground');
  const modelsActive = isActive('/models');

  const sideLinkCls = (active: boolean) =>
    `touch-manipulation flex min-h-[52px] flex-col items-center justify-center rounded-xl px-2 text-[11px] font-semibold transition-all duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-1 ${
      active ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100 active:bg-slate-200'
    }`;

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed bottom-0 inset-x-0 z-50 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.25)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 items-center gap-1.5 px-3 py-2">
        <Link
          href="/pricing"
          prefetch={true}
          aria-current={pricingActive ? 'page' : undefined}
          className={sideLinkCls(pricingActive)}
        >
          <Calculator className="mb-0.5 h-4 w-4" aria-hidden="true" />
          <span>Pricing</span>
        </Link>

        {/* Galaxy focal pill, flush with the bar (no lifted offset):
            the starfield texture + glow make it the primary action
            while its baseline aligns with Pricing/Models. */}
        <PlaygroundNavButton
          active={playgroundActive}
          prefetch={true}
          className="touch-manipulation h-[52px] justify-self-center px-5 text-[13px] ring-1 ring-white/20"
        />

        <Link
          href="/models"
          prefetch={true}
          aria-current={modelsActive ? 'page' : undefined}
          className={sideLinkCls(modelsActive)}
        >
          <Cpu className="mb-0.5 h-4 w-4" aria-hidden="true" />
          <span>Models</span>
        </Link>
      </div>
    </nav>
  );
}
