'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Calculator, Cpu } from 'lucide-react';
import { PlaygroundNavButton } from './PlaygroundNavButton';
import { NavLink } from './NavLink';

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

  // Side tiles are INSET within their grid cell (m-1) with their own
  // radius, so the active black tile can never run underneath the
  // centre galaxy pill. min-w-0 lets each cell shrink independently.
  const sideLinkCls = (active: boolean) =>
    `touch-manipulation m-1 flex min-h-[52px] min-w-0 flex-col items-center justify-center rounded-2xl px-1 text-[11px] font-semibold transition-all duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-1 ${
      active ? 'bg-slate-950 text-white shadow-md' : 'text-slate-700 hover:bg-slate-100 active:bg-slate-200'
    }`;

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed inset-x-0 bottom-0 z-50 md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {/* Floating detached tray: rounded card hovering above the
          bottom edge instead of a hard full-width strip. Each cell
          is width-capped (min-w-0), so nothing can overlap. */}
      <div className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] rounded-[28px] border border-slate-200/90 bg-white/95 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.35)] ring-1 ring-slate-950/5 backdrop-blur-md">
        <div className="mx-auto grid max-w-md grid-cols-3 items-stretch gap-0 px-1.5 py-1.5">
          <NavLink
            href="/pricing"
            prefetch={true}
            aria-current={pricingActive ? 'page' : undefined}
            icon={<Calculator className="mb-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            className={sideLinkCls(pricingActive)}
          >
            <span>Pricing</span>
          </NavLink>

          {/* Galaxy focal pill: width-capped to its own cell so it
              can never overflow into Pricing/Models. */}
          <div className="flex min-w-0 items-center justify-center px-0.5">
            <PlaygroundNavButton
              active={playgroundActive}
              prefetch={true}
              className="touch-manipulation h-[56px] w-full max-w-[168px] justify-center px-3 text-[13px] ring-1 ring-white/20"
            />
          </div>

          <NavLink
            href="/models"
            prefetch={true}
            aria-current={modelsActive ? 'page' : undefined}
            icon={<Cpu className="mb-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            className={sideLinkCls(modelsActive)}
          >
            <span>Models</span>
          </NavLink>
        </div>
      </div>
    </nav>
  );
}
