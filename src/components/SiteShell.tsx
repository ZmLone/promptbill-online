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

/**
 * Primary desktop order: Pricing · Playground (centered focal pill) ·
 * Models · Compare. Leaderboard lives in the "More" menu (SiteNavGroups)
 * so the bar stays clean at 1024px (search + Advertise + hamburger-less
 * desktop layout) through 1280px+.
 */
const PRIMARY_NAV: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/models', label: 'Models', icon: Cpu },
  { href: '/compare', label: 'Compare', icon: Scale },
];

/** Centered group renders as: Pricing · Playground · Models · Compare · More. */
const PRIMARY_NAV_BEFORE_PLAYGROUND = PRIMARY_NAV.slice(0, 1);
const PRIMARY_NAV_AFTER_PLAYGROUND = PRIMARY_NAV.slice(1);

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
    `inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2 ${
      active
        ? 'bg-slate-950 text-white shadow-2xs'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
    }`;

  const renderPrimaryItem = (item: (typeof PRIMARY_NAV)[number]) => {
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
  };

  const playgroundActive = isNavActive(currentPath, '/playground');

  return (
    <>
    <div
      data-site-shell="true"
      data-ads-suppressed={isPrivacyPolicyPage ? 'true' : 'false'}
      className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col text-[14px] sm:text-[15px] leading-relaxed overflow-x-clip"
    >
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/92 backdrop-blur-xl">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 sm:px-6">
          {/* Left zone: brand. Ring appears only on keyboard focus. */}
          <Link
            href="/"
            prefetch={false}
            aria-label="PromptBill Home"
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2"
          >
            <BrandMark size={36} className="transition-transform duration-200 group-hover:scale-[1.03]" />
            <div className="leading-none">
              <div className="text-[15px] font-bold tracking-tight text-slate-950">
                PromptBill
              </div>
              <div className="mt-1 text-[11px] font-mono leading-none text-slate-500">promptbill.online</div>
            </div>
          </Link>

          {/* Center zone: Pricing · Playground · Models · Compare · More. */}
          <nav
            aria-label="Main Navigation"
            className="hidden min-w-0 items-center justify-self-center gap-1.5 text-[13px] font-medium md:flex"
          >
            {PRIMARY_NAV_BEFORE_PLAYGROUND.map(renderPrimaryItem)}

            {/* Prominent centered focal pill: deep green (#064e3b) with a
                play affordance. On /playground it switches to the active
                #0f172a state so the current page is still unmistakable. */}
            <Link
              href="/playground"
              prefetch={false}
              aria-current={playgroundActive ? 'page' : undefined}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-bold text-white shadow-sm ring-1 ring-black/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2 ${
                playgroundActive
                  ? 'bg-[#0f172a] hover:bg-[#1e293b]'
                  : 'bg-[#064e3b] hover:bg-[#065f46]'
              }`}
            >
              <Play className="h-3.5 w-3.5 shrink-0" fill="currentColor" aria-hidden="true" />
              <span>Playground</span>
            </Link>

            {PRIMARY_NAV_AFTER_PLAYGROUND.map(renderPrimaryItem)}
            <SiteNavGroups />
          </nav>

          {/* Right zone: compact search trigger + Advertise, aligned at h-9. */}
          <div className="flex shrink-0 items-center justify-self-end gap-2">
            <HeaderSearchBar className="hidden w-36 min-w-0 shrink lg:block xl:w-44" />
            <Link
              href="/advertise"
              prefetch={false}
              aria-current={currentPath === '/advertise' ? 'page' : undefined}
              className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 focus-visible:ring-offset-2 lg:inline-flex"
            >
              <Megaphone className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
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
            ? 'w-full flex-1 pb-24 md:pb-12'
            : 'mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-4 pb-24 sm:space-y-8 sm:px-6 sm:py-5 md:pb-12 lg:px-8'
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

      <footer className="border-t border-slate-200 bg-white/92 pt-12 pb-28 text-xs text-slate-600 backdrop-blur-sm md:pb-12">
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
