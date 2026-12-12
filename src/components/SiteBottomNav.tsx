'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpDown, Calculator, Cpu, Scale } from 'lucide-react';

/**
 * Mobile bottom quick-nav (client island).
 *
 * Active state is derived from usePathname, so before hydration the links
 * render un-highlighted on both server and client, then highlight on the
 * client after mount. That post-hydration class change is a normal state
 * update, never a hydration mismatch.
 */

const BOTTOM_NAV: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/leaderboard', label: 'Leaderboard', icon: ArrowUpDown },
  { href: '/models', label: 'Models', icon: Cpu },
  { href: '/compare', label: 'Compare', icon: Scale },
];

export function SiteBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md px-2 py-1.5 shadow-lg"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-1.5">
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${
                pathname?.startsWith(item.href)
                  ? 'bg-slate-950 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
