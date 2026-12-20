'use client';

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import ReactDOM from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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
import { PlaygroundNavButton } from './PlaygroundNavButton';

/**
 * Client-only mobile navigation (hamburger menu) for the otherwise
 * server-rendered SiteShell. Splitting this out keeps the header/footer,
 * and therefore the above-the-fold hero, server-rendered, so initial
 * paint never waits on this JS. Open state is purely interaction-driven:
 * the first client render closed and identical to the server HTML.
 *
 * The drawer carries Leaderboard and Compare (plus Pricing, Playground,
 * Models): the mobile bottom bar is intentionally limited to Pricing ·
 * Playground · Models, so this menu is where those two routes live on
 * small screens.
 *
 * The open drawer renders through a portal at the document root because
 * the site header creates a stacking context (fixed/sticky + backdrop
 * blur): a panel positioned inside it can never paint above the sticky
 * section bars on model/compare pages, and those bars swallowed taps
 * meant for the menu. The portal panel sits above a full-screen
 * backdrop (tap-to-close) and below nothing interactive, so every
 * link fires immediately on touch/click.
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
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Portal target (document.body) exists only after mount; subscribed via
  // useSyncExternalStore (server snapshot false) — no sync setState effect.
  const portalReady = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setMobileMenuOpen(false), []);

  // Close cleanly on every route change (also covers back/forward) via
  // render-phase adjustment (React docs pattern for prop-driven resets).
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    if (mobileMenuOpen) setMobileMenuOpen(false);
  }

  // (portalReady now comes from useSyncExternalStore above.)

  // While open: lock body scroll, close on Escape, and restore focus to
  // the toggle when the drawer closes.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    desktop.addEventListener("change", closeMenu);
    const trigger = toggleRef.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('keydown', onKeyDown);
    panelRef.current?.querySelector<HTMLElement>('input, a, button')?.focus();
    return () => {
      desktop.removeEventListener("change", closeMenu);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
      trigger?.focus();
    };
  }, [mobileMenuOpen, closeMenu]);

  // Tapping a link closes the drawer AND navigates immediately. router.push
  // runs synchronously in the tap handler, so navigation never depends on
  // the drawer's unmount timing, and same-route taps scroll to top instead
  // of silently doing nothing while the menu stays open.
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    closeMenu();
    if (pathname === href) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      router.push(href);
    }
  };

  const drawer =
    mobileMenuOpen && portalReady ? (
      <>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMenu}
          className="fixed inset-0 z-[59] cursor-default bg-slate-950/45 backdrop-blur-[2px] md:hidden"
        />
        <div
          ref={panelRef}
          id="site-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className="drawer-drop-in fixed inset-x-0 top-0 z-[60] max-h-[88dvh] space-y-5 overflow-y-auto overscroll-contain border-b border-slate-200 bg-white px-4 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl md:hidden"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-950">Menu</span>
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={closeMenu}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <HeaderSearchBar className="md:hidden" onNavigate={closeMenu} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PRIMARY_MOBILE_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname?.startsWith(`${item.href}/`));
              const isPlayground = item.href === '/playground';
              if (isPlayground) {
                return (
                  <PlaygroundNavButton
                    key={item.href}
                    href={item.href}
                    active={active}
                    prefetch={false}
                    onClick={(e) => handleLinkClick(e, item.href)}
                    className="h-auto min-h-[48px] w-full justify-center rounded-xl px-3.5 py-2 text-xs"
                  />
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={active ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, item.href)}
                  className={`flex min-h-[48px] touch-manipulation items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                    active
                      ? 'bg-slate-950 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-900 hover:bg-slate-100 active:bg-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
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
                        prefetch={false}
                        onClick={(e) => handleLinkClick(e, lnk.href)}
                        className="flex min-h-[44px] touch-manipulation items-center gap-1.5 rounded-xl bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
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
                    prefetch={false}
                    onClick={(e) => handleLinkClick(e, lnk.href)}
                    className="flex min-h-[44px] touch-manipulation items-center rounded-xl bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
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
      </>
    ) : null;

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={mobileMenuOpen}
        aria-controls="site-mobile-menu"
        aria-haspopup="dialog"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        className="inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xs transition-all duration-150 hover:bg-slate-50 active:scale-95 md:hidden"
      >
        {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
      </button>
      {portalReady ? ReactDOM.createPortal(drawer, document.body) : null}
    </>
  );
}
