'use client';

import { usePathname } from 'next/navigation';
import { Calculator, Cpu, Play, Scale, Trophy } from 'lucide-react';
import { NavLink } from './NavLink';

const destinations = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/models', label: 'Models', icon: Cpu },
  { href: '/playground', label: 'Playground', icon: Play },
  { href: '/compare', label: 'Compare', icon: Scale },
  { href: '/leaderboard', label: 'Ranks', icon: Trophy },
];

export function SiteBottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mobile Quick Navigation"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_#102e3108] md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-[1fr_1fr_1.3fr_1fr_1fr] p-1">
        {destinations.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(href + '/');
          return (
            <NavLink key={href} href={href} aria-current={active ? 'page' : undefined}
              icon={<Icon size={18} aria-hidden="true"/>}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition-colors min-[380px]:text-[11px] ${active ? 'bg-emerald-50 text-emerald-900' : 'text-slate-600 active:bg-slate-100'}`}>
              {label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
