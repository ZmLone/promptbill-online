import React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Calculator,
  Cpu,
  ExternalLink,
  Megaphone,
  Play,
  Scale,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { HeaderSearchBar, SiteBottomNav, SiteMobileNavToggle, SiteNavGroups } from './SiteShellIslands';


/**
 * Server-rendered site shell (header / main / footer).
 *
 * This used to be a single client component, which forced every page,
 * including the hero and its LCP element, through client hydration before
 * first paint and shipped the full header/footer markup as JS. The shell is
 * now static HTML; only three small client islands remain:
 *  - SiteNavGroups       (desktop Tools/Guides dropdowns)
 *  - SiteMobileNavToggle (hamburger menu + mobile search)
 *  - SiteBottomNav       (mobile quick navigation bar)
 * Active-link highlighting for the primary nav is handled by aria-current
 * set server-side via the optional `currentPath` prop (falls back to none).
 */

/**
 * Primary desktop order: Pricing · Playground (centered focal pill) ·
 * Models · Compare. Leaderboard lives in the "More" menu (SiteNavGroups)
 * so the bar stays clean at 1024px (search + Advertise + hamburger-less
 * desktop layout) through 1280px+.
 */
const PRIMARY_NAV_LEFT: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [{ href: '/pricing', label: 'Pricing', icon: Calculator }];

const PRIMARY_NAV_RIGHT: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/models', label: 'Models', icon: Cpu },
  { href: '/compare', label: 'Compare', icon: Scale },
];

const FOOTER_GROUPS: {
  label: string;
  ariaLabel: string;
  links: { label: string; href: string }[];
}[] = [
  {
    label: 'Catalog',
    ariaLabel: 'Models and pricing',
    links: [
      { label: 'Models Directory', href: '/models' },
      { label: 'Leaderboard', href: '/leaderboard' },
      { label: 'LLM Playground', href: '/playground' },
      { label: 'Compare Models', href: '/compare' },
      { label: 'API Pricing', href: '/pricing' },
    ],
  },
  {
    label: 'Cost Tools',
    ariaLabel: 'Cost tools',
    links: [
      { label: 'LLM Selector', href: '/tools/llm-selector' },
      { label: 'Token Counter', href: '/tools/token-counter' },
      { label: 'Routing Simulator', href: '/tools/routing-simulator' },
    ],
  },
  {
    label: 'Best-Of Guides',
    ariaLabel: 'Use-case guides',
    links: [
      { label: 'Best for Coding', href: '/best-llms-for-coding' },
      { label: 'Best Open-Weight', href: '/best-open-weight-llms' },
      { label: 'Cheapest Classification', href: '/cheapest-llms-for-classification' },
      { label: 'Fastest (tok/s)', href: '/fastest-llms-tokens-per-second' },
    ],
  },
  {
    label: 'Trust & Info',
    ariaLabel: 'Company and methodology',
    links: [
      { label: 'Methodology', href: '/methodology' },
      { label: 'About PromptBill', href: '/about' },
      { label: 'Advertise', href: '/advertise' },
      { label: 'Contact', href: '/contact' },
      { label: 'Privacy Policy', href: '/privacy-policy' },
      { label: 'Terms of Use', href: '/terms' },
    ],
  },
];


export function SiteShell({
  title,
  subtitle,
  hidePageHeader = false,
  fullBleed = false,
  currentPath,
  children,
}: {
  title?: string;
  subtitle?: string;
  hidePageHeader?: boolean;
  fullBleed?: boolean;
  currentPath?: string;
  children: React.ReactNode;
}) {
  const isPrivacyPolicyPage = currentPath === '/privacy-policy';

  // Font weight stays constant between states so toggling the active pill
  // never changes a trigger's width and shifts its neighbours sideways.
  const pillCls = (active: boolean) =>
    `inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 transition-colors ${
      active
        ? 'bg-slate-950 text-white shadow-2xs'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
    }`;

  const playgroundActive = isNavActive(currentPath, '/playground');

  return (
    <div
      data-site-shell="true"
      data-ads-suppressed={isPrivacyPolicyPage ? 'true' : 'false'}
      className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col pb-24 lg:pb-0 text-[14px] sm:text-[15px] leading-relaxed overflow-x-clip"
    >
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/92 backdrop-blur-xl">
        <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            prefetch={false}
            aria-label="PromptBill Home"
            className="flex items-center gap-2.5 shrink-0 min-h-[44px] group"
          >
            <BrandMark size={38} className="transition-transform duration-200 group-hover:scale-[1.03]" />
            <div>
              <div className="text-[15px] font-bold tracking-tight text-slate-950 leading-none">
                PromptBill
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">promptbill.online</div>
            </div>
          </Link>

          <nav
            aria-label="Main Navigation"
            className="hidden min-w-0 flex-1 items-center justify-center gap-1.5 lg:flex text-[13px] font-medium"
          >
            <div className="flex items-center gap-1.5">
              {PRIMARY_NAV_LEFT.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(currentPath, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    className={pillCls(active)}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            {/* Centered focal pill: the one element in the bar that is
                never flat — deep green (#064e3b) with a play affordance.
                On /playground it switches to the active #0f172a state so
                the current page is still unmistakable. */}
            <Link
              href="/playground"
              prefetch={false}
              aria-current={playgroundActive ? 'page' : undefined}
              className={`mx-1 inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 text-[13px] font-bold text-white shadow-sm ring-1 ring-black/5 transition-colors ${
                playgroundActive
                  ? 'bg-[#0f172a] hover:bg-[#1e293b]'
                  : 'bg-[#064e3b] hover:bg-[#065f46]'
              }`}
            >
              <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Playground</span>
            </Link>

            <div className="flex items-center gap-1.5">
              {PRIMARY_NAV_RIGHT.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(currentPath, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    className={pillCls(active)}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <SiteNavGroups />
            </div>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* The site's single model search, immediately left of Advertise. */}
            <HeaderSearchBar className="hidden w-44 min-w-0 shrink lg:block xl:w-52" />
            <Link
              href="/advertise"
              prefetch={false}
              aria-current={currentPath === '/advertise' ? 'page' : undefined}
              className="hidden sm:inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-50 transition-colors"
            >
              <Megaphone className="w-3.5 h-3.5 text-emerald-700" />
              <span>Advertise</span>
            </Link>

            <SiteMobileNavToggle />
          </div>
        </div>
      </header>

      <main
        data-open-canvas="true"
        className={
          fullBleed
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-5 lg:px-8'
        }
      >
        {!hidePageHeader && title ? (
          <div className="mx-auto max-w-3xl border-b border-slate-200 pb-5 text-center sm:pb-6">
            {subtitle ? (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 break-words">
                {subtitle}
              </p>
            ) : null}
            <h1 className="mt-1.5 text-xl sm:text-3xl font-bold tracking-tight text-slate-950 leading-snug">
              {title}
            </h1>
          </div>
        ) : null}
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white/92 py-12 text-xs text-slate-600 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <BrandMark size={30} />
                <span className="font-bold text-slate-950 text-sm">PromptBill</span>
              </div>
              <p className="text-slate-500 leading-relaxed max-w-sm">
                Verified LLM API token pricing, caching &amp; batch cost math, and multi-endpoint
                benchmarks across Official APIs, Inference Clouds, and Routers.
              </p>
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

            {FOOTER_GROUPS.map((group) => (
              <nav key={group.label} aria-label={group.ariaLabel} className="lg:col-span-2 space-y-2.5">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  {group.label}
                </h2>
                <ul className="space-y-0.5">
                  {group.links.map((lnk) => (
                    <li key={lnk.href}>
                      <Link
                        href={lnk.href}
                        prefetch={true}
                        className="inline-flex min-h-[40px] items-center hover:text-slate-950"
                      >
                        {lnk.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-slate-500">
            <div className="space-y-1">
              <div>
                PromptBill · Normalized USD per 1M token pricing &amp; LLM benchmark intelligence.
              </div>
              <div>All token rates normalized per 1,000,000 tokens (USD).</div>
            </div>
          </div>
        </div>
      </footer>

      <SiteBottomNav />
    </div>
  );
}

/** Deterministic match for aria-current; mirrors the former client logic. */
function isNavActive(pathname: string | undefined, href: string): boolean {
  if (!pathname || !href) return false;
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}
