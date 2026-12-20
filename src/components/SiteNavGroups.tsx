'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown } from 'lucide-react';

/**
 * Desktop "More" dropdown for the SiteShell header: the Leaderboard
 * shortcut plus the Tools and Guides link groups, presented as one
 * compact menu so the single-row header stays spacious.
 *
 * `/playground` is deliberately NOT part of the active-route matching
 * here — Playground is its own centered primary pill, so on /playground
 * only that pill highlights and this trigger never lights up alongside it.
 *
 * Kept in a small client island so the (server-rendered) header itself
 * stays out of the client bundle. Open state is interaction-driven only:
 * the initial render is always closed, so SSR and hydration agree exactly.
 */

type NavGroup = {
  id: string;
  label: string;
  hrefs: string[];
  links: { label: string; href: string; hint: string }[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'tools',
    label: 'Tools',
    hrefs: ['/tools/llm-selector', '/tools/token-counter', '/tools/routing-simulator'],
    links: [
      { label: 'LLM Selector', href: '/tools/llm-selector', hint: 'Match a model to your workload & budget' },
      { label: 'Token Counter', href: '/tools/token-counter', hint: 'Count tokens in any prompt instantly' },
      { label: 'Routing Simulator', href: '/tools/routing-simulator', hint: 'Split traffic to cut monthly spend' },
    ],
  },
  {
    id: 'guides',
    label: 'Guides',
    hrefs: [
      '/best-llms-for-coding',
      '/best-open-weight-llms',
      '/cheapest-llms-for-classification',
      '/fastest-llms-tokens-per-second',
    ],
    links: [
      { label: 'Best for Coding', href: '/best-llms-for-coding', hint: 'Ranked by coding benchmark' },
      { label: 'Best Open-Weight', href: '/best-open-weight-llms', hint: 'MIT & Apache 2.0 models' },
      { label: 'Cheapest Classification', href: '/cheapest-llms-for-classification', hint: 'Lowest-cost high-volume picks' },
      { label: 'Fastest (tok/s)', href: '/fastest-llms-tokens-per-second', hint: 'Highest-throughput endpoints' },
    ],
  },
];

const LEADERBOARD_HREF = '/leaderboard';

const ALL_HREFS = [LEADERBOARD_HREF, ...NAV_GROUPS.flatMap((group) => group.hrefs)];

export function SiteNavGroups() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on every route change via render-phase adjustment.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const routeActive = (href: string) => pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
  const active = open || ALL_HREFS.some(routeActive);

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-all duration-150 hover:-translate-y-px active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2 ${
          active
            ? 'bg-slate-950 text-white shadow-sm'
            : 'text-slate-800 hover:bg-slate-100 hover:text-slate-950'
        }`}
      >
        <span>More</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 pt-2">
          <div className="menu-pop-in max-h-[calc(100vh-6rem)] w-[min(340px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xl ring-1 ring-slate-950/5">
            <div className="py-1.5 first:pt-0.5">
              <Link prefetch={false} href="/advertise" onClick={() => setOpen(false)}
                className="float-right rounded-lg px-2 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
                Advertise ↗
              </Link>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Featured
              </p>
              <Link prefetch={false}
                href={LEADERBOARD_HREF}
                aria-current={routeActive(LEADERBOARD_HREF) ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] flex-col justify-center rounded-xl px-2.5 py-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
              >
                <span className="block text-[13px] font-semibold text-slate-900">Leaderboard</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                  Ranked models by benchmark score, speed, and value
                </span>
              </Link>
            </div>
            {NAV_GROUPS.map((group) => (
              <div key={group.id} className="py-1.5 first:pt-0.5 last:pb-0.5 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-slate-100 [&:not(:first-child)]:pt-3">
                <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </p>
                <ul className="space-y-0.5 text-xs">
                  {group.links.map((lnk) => (
                    <li key={lnk.href}>
                      <Link
                        href={lnk.href}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        className="flex min-h-[44px] flex-col justify-center rounded-xl px-2.5 py-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
                      >
                        <span className="block text-[13px] font-semibold text-slate-900">
                          {lnk.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                          {lnk.hint}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
