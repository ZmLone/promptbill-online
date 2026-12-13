'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Cpu,
  ExternalLink,
  Menu,
  Play,
  Scale,
  Wrench,
  X,
} from 'lucide-react';
import { HeaderSearchBar } from './HeaderSearchBar';

/**
 * Client-only mobile navigation (hamburger menu) for the otherwise
 * server-rendered SiteShell. Splitting this out keeps the header/footer,
 * and therefore the above-the-fold hero, server-rendered, so initial
 * paint never waits on this JS. Open state is purely interaction-driven:
 * the first client render closed and identical to the server HTML.
 */

const PRIMARY_MOBILE_NAV: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/leaderboard', label: 'Leaderboard', icon: ArrowUpDown },
  { href: '/playground', label: 'Playground', icon: Play },
  { href: '/compare', label: 'Compare', icon: Scale },
  { href: '/models', label: 'Models', icon: Cpu },
];

const MOBILE_NAV_GROUPS: {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  links: { label: string; href: string }[];
}[] = [
  {
    id: 'tools',
    label: 'Tools',
    icon: Wrench,
    links: [
      { label: 'LLM Playground', href: '/playground' },
      { label: 'LLM Selector', href: '/tools/llm-selector' },
      { label: 'Token Counter', href: '/tools/token-counter' },
      { label: 'Routing Simulator', href: '/tools/routing-simulator' },
    ],
  },
  {
    id: 'guides',
    label: 'Guides',
    icon: BookOpen,
    links: [
      { label: 'Best for Coding', href: '/best-llms-for-coding' },
      { label: 'Best Open-Weight', href: '/best-open-weight-llms' },
      { label: 'Cheapest Classification', href: '/cheapest-llms-for-classification' },
      { label: 'Fastest (tok/s)', href: '/fastest-llms-tokens-per-second' },
    ],
  },
];

const INFO_LINKS: { label: string; href: string }[] = [
  { label: 'Methodology', href: '/methodology' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
  { label: 'Advertise', href: '/advertise' },
];

export function SiteMobileNavToggle() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={mobileMenuOpen}
        aria-controls="site-mobile-menu"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        className="xl:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
      >
        {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {mobileMenuOpen ? (
        <div
          id="site-mobile-menu"
          className="xl:hidden absolute inset-x-0 top-full border-t border-slate-200/80 bg-white px-4 py-5 shadow-xl max-h-[78vh] overflow-y-auto space-y-5"
        >
          <HeaderSearchBar className="lg:hidden" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PRIMARY_MOBILE_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname?.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    active
                      ? 'bg-slate-950 text-white'
                      : 'bg-slate-50 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
            {MOBILE_NAV_GROUPS.map((group) => {
              const GroupIcon = group.icon;
              return (
                <div key={group.id} className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2">
                    <GroupIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    {group.label}
                  </div>
                  <div className="flex flex-col gap-1">
                    {group.links.map((lnk) => (
                      <Link
                        key={lnk.href}
                        href={lnk.href}
                        prefetch={true}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                      >
                        <span className="flex-1">{lnk.label}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2">
                Info
              </div>
              <div className="flex flex-col gap-1">
                {INFO_LINKS.map((lnk) => (
                  <Link
                    key={lnk.href}
                    href={lnk.href}
                    prefetch={true}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-xl bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    {lnk.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href="/sitemap.xml"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
            >
              Sitemap <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/llms.txt"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
            >
              llms.txt <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/llms-full.txt"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
            >
              llms-full.txt <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      ) : null}
    </>
  );
}
