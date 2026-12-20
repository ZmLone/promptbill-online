import React from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { PlaygroundNavButton } from './PlaygroundNavButton';
import { NavLink } from './NavLink';
import { NavigationProgress } from './NavigationProgress';
// Imported directly (not via the lazy islands) so the mobile bottom bar is
// server-rendered into the initial HTML on every public page.
import { SiteBottomNav } from './SiteBottomNav';
import { HeaderSearchBar, SiteMobileNavToggle, SiteNavGroups } from './SiteShellIslands';


/**
 * Server-rendered site shell (header / main / footer).
 *
 * This used to be a single client component, which forced every page,
 * including the hero and its LCP element, through client hydration before
 * first paint and shipped the full header/footer markup as JS. The shell is
 * now static HTML. The only client islands are:
 *  - SiteNavGroups       (desktop Tools/Guides dropdowns)
 *  - SiteMobileNavToggle (hamburger menu + mobile search)
 *  - SiteBottomNav       (mobile bottom bar — imported directly, so its
 *                         markup is server-rendered on every page)
 * Active-link highlighting for the primary nav is handled by aria-current
 * set server-side via the optional `currentPath` prop (falls back to none).
 */

const PRIMARY_NAV = [
  { href: '/pricing', label: 'Pricing' },
  { href: '/models', label: 'Models' },
  { href: '/compare', label: 'Compare' },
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

  const playgroundActive = isNavActive(currentPath, '/playground');

  return (
    <>
    <NavigationProgress />
    <div
      data-site-shell="true"
      data-ads-suppressed={isPrivacyPolicyPage ? 'true' : 'false'}
      className="min-h-dvh w-full max-w-full min-w-0 bg-[#f8fafc] text-slate-900 flex flex-col text-[14px] sm:text-[15px] leading-relaxed overflow-x-clip"
    >
      <header className="site-header sticky z-40">
        <div className="header-row">
          <Link prefetch={false} href="/" aria-label="PromptBill Home" className="wordmark">
            <BrandMark size={34} />
            PromptBill
          </Link>
          <nav aria-label="Main Navigation" className="primary-links">
            {PRIMARY_NAV.map(({ href, label }) => (
              <NavLink key={href} href={href} showPendingSpinner={false}
                aria-current={isNavActive(currentPath, href) ? 'page' : undefined}>
                {label}
              </NavLink>
            ))}
            <SiteNavGroups />
          </nav>
          <div className="header-tools">
            <HeaderSearchBar className="global-search" />
            <PlaygroundNavButton active={playgroundActive} />
            <SiteMobileNavToggle />
          </div>
        </div>
      </header>

      <main
        data-open-canvas="true"
        className={
          fullBleed
            ? 'w-full min-w-0 flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12'
            : 'mx-auto w-full min-w-0 max-w-7xl flex-1 space-y-6 px-4 py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:space-y-8 sm:px-6 sm:py-5 md:pb-12 lg:px-8'
        }
      >
        {!hidePageHeader && title ? (
          <div className="page-title">
            {subtitle ? (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 break-words">
                {subtitle}
              </p>
            ) : null}
            <h1 data-hero-heading="true" className="mt-1.5 text-xl sm:text-3xl font-bold tracking-tight text-slate-950 leading-snug">
              {title}
            </h1>
          </div>
        ) : null}
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white/92 pt-12 pb-[calc(6rem+env(safe-area-inset-bottom))] text-xs text-slate-600 backdrop-blur-sm md:pb-12">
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
                      <Link prefetch={false}
                        href={lnk.href}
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
    </div>

      {/* Mobile bottom bar: rendered at the root of the shell, outside the
          overflow-x-clip shell div, so no ancestor can clip, transform, or
          obscure it on any page (including /models and /models/[slug]).
          Present on every public page — no route-based hiding. */}
      <SiteBottomNav />
    </>
  );
}

/** Deterministic match for aria-current; mirrors the former client logic. */
function isNavActive(pathname: string | undefined, href: string): boolean {
  if (!pathname || !href) return false;
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}
