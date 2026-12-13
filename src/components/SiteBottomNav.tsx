'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Calculator, Cpu, Play } from 'lucide-react';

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
 * Playground pill is the prominent focal action; Leaderboard and Compare
 * live in the top mobile drawer (SiteMobileNav).
 */

export function SiteBottomNav() {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || (pathname?.startsWith(`${href}/`) ?? false);

  const pricingActive = isActive('/pricing');
  const playgroundActive = isActive('/playground');
  const modelsActive = isActive('/models');

  const sideLinkCls = (active: boolean) =>
    `touch-manipulation flex min-h-[48px] flex-col items-center justify-center rounded-xl px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-1 ${
      active ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="fixed bottom-0 inset-x-0 z-50 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-lg backdrop-blur md:hidden"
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

        {/* Prominent centered focal button: elevated dark-emerald pill,
            lifted above the bar so it reads as the primary action. */}
        <Link
          href="/playground"
          prefetch={true}
          aria-current={playgroundActive ? 'page' : undefined}
          className={`touch-manipulation inline-flex -translate-y-1.5 items-center justify-center gap-1.5 self-center justify-self-center whitespace-nowrap rounded-full px-4 py-2.5 text-[12px] font-bold text-white shadow-md ring-1 ring-black/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2 ${
            playgroundActive
              ? 'bg-[#0f172a] hover:bg-[#1e293b]'
              : 'bg-[#064e3b] hover:bg-[#065f46]'
          }`}
        >
          <Play className="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden="true" />
          <span>Playground</span>
        </Link>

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
