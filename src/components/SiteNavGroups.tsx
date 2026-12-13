'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, ChevronDown, Wrench } from 'lucide-react';

/**
 * Desktop "Tools" / "Guides" dropdown groups for the SiteShell header.
 *
 * Kept in a small client island so the (server-rendered) header itself stays
 * out of the client bundle. Open state is interaction-driven only: the
 * initial render is always closed, so SSR and hydration agree exactly.
 */

type NavGroup = {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  hrefs: string[];
  links: { label: string; href: string; hint: string }[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'tools',
    label: 'Tools',
    icon: Wrench,
    hrefs: ['/playground', '/tools/llm-selector', '/tools/token-counter', '/tools/routing-simulator'],
    links: [
      { label: 'LLM Playground', href: '/playground', hint: 'Test up to 4 models side by side' },
      { label: 'LLM Selector', href: '/tools/llm-selector', hint: 'Match a model to your workload & budget' },
      { label: 'Token Counter', href: '/tools/token-counter', hint: 'Count tokens in any prompt instantly' },
      { label: 'Routing Simulator', href: '/tools/routing-simulator', hint: 'Split traffic to cut monthly spend' },
    ],
  },
  {
    id: 'guides',
    label: 'Guides',
    icon: BookOpen,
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

export function SiteNavGroups() {
  const pathname = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  useEffect(() => {
    setOpenGroup(null);
  }, [pathname]);

  const isGroupActive = (group: NavGroup) =>
    group.hrefs.some((h) => pathname === h || (pathname?.startsWith(`${h}/`) ?? false));

  return (
    <>
      {NAV_GROUPS.map((group) => {
        const Icon = group.icon;
        const isOpen = openGroup === group.id;
        const active = isOpen || isGroupActive(group);
        return (
          <div
            key={group.id}
            className="relative"
            onMouseEnter={() => setOpenGroup(group.id)}
            onMouseLeave={() => setOpenGroup(null)}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-haspopup="true"
              onClick={() => setOpenGroup(isOpen ? null : group.id)}
              className={`inline-flex h-11 items-center gap-1 rounded-full px-3.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-950 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{group.label}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isOpen ? (
              <div className="absolute inset-x-0 top-full z-40 pt-2">
                <div className="w-[min(320px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                <ul className="space-y-0.5 text-xs">
                  {group.links.map((lnk) => (
                    <li key={lnk.href}>
                      <Link
                        href={lnk.href}
                        prefetch={true}
                        onClick={() => setOpenGroup(null)}
                        className="flex min-h-[44px] flex-col justify-center rounded-xl px-3 py-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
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
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
