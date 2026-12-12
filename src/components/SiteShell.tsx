'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpDown,
  Calculator,
  Megaphone,
  BookOpen,
  Cpu,
  Scale,
  Wrench,
  ChevronDown,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { HeaderSearchBar } from './HeaderSearchBar';

// Decluttered header: four distinct top-level destinations only.
// Everything else lives once, in exactly one grouped dropdown below.
const PRIMARY_NAV: {
  href: string;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { href: '/pricing', label: 'Pricing', icon: Calculator },
  { href: '/leaderboard', label: 'Leaderboard', icon: ArrowUpDown },
  { href: '/compare', label: 'Compare', icon: Scale },
  { href: '/models', label: 'Models', icon: Cpu },
];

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

const INFO_LINKS: { label: string; href: string }[] = [
  { label: 'Methodology', href: '/methodology' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
  { label: 'Advertise', href: '/advertise' },
];

export function SiteShell({
  title,
  subtitle,
  hidePageHeader = false,
  fullBleed = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  hidePageHeader?: boolean;
  fullBleed?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isPrivacyPolicyPage = pathname === '/privacy-policy';

  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenGroup(null);
  }, [pathname]);

  const pillCls = (active: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 transition-colors whitespace-nowrap ${
      active
        ? 'bg-slate-950 text-white font-semibold shadow-2xs'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
    }`;

  const isGroupActive = (group: NavGroup) =>
    group.hrefs.some(
      (h) => pathname === h || (pathname?.startsWith(`${h}/`) ?? false),
    );

  return (
    <div
      data-site-shell="true"
      data-ads-suppressed={isPrivacyPolicyPage ? 'true' : 'false'}
      className="min-h-screen bg-[#fbfbfd] text-slate-900 flex flex-col pb-24 lg:pb-0 text-[14px] sm:text-[15px] leading-relaxed overflow-x-hidden"
    >
      <header
        className="sticky top-0 z-30 border-b border-slate-200/45 bg-white/45 backdrop-blur-xl"
        onMouseLeave={() => setOpenGroup(null)}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6 lg:px-8">
          <Link
            href="/"
            prefetch={false}
            aria-label="PromptBill Home"
            className="flex items-center gap-2.5 shrink-0 min-h-[42px] group"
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
            className="hidden min-w-0 flex-1 items-center justify-center gap-1.5 xl:flex text-[13px] font-medium"
          >
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== '/' && pathname?.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={pillCls(active)}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {NAV_GROUPS.map((group) => {
              const Icon = group.icon;
              const isOpen = openGroup === group.id;
              const groupActive = isGroupActive(group);
              const active = isOpen || groupActive;
              return (
                <div
                  key={group.id}
                  className="relative"
                  onMouseEnter={() => setOpenGroup(group.id)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    onClick={() => setOpenGroup(isOpen ? null : group.id)}
                    className={`inline-flex h-9 items-center gap-1 rounded-full px-3.5 transition-colors whitespace-nowrap ${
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

                  {isOpen && (
                    <div className="absolute right-0 z-40 mt-2 w-[300px] rounded-2xl border border-slate-200/90 bg-white/98 p-2 shadow-xl backdrop-blur-md">
                      <ul className="space-y-0.5 text-xs">
                        {group.links.map((lnk) => (
                          <li key={lnk.href}>
                            <Link
                              href={lnk.href}
                              prefetch={true}
                              onClick={() => setOpenGroup(null)}
                              className="block rounded-xl px-3 py-2 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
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
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* The site's single model search — immediately left of Advertise. */}
            <HeaderSearchBar className="hidden w-44 min-w-0 shrink lg:block xl:w-52" />
            <Link
              href="/advertise"
              prefetch={false}
              className="hidden sm:inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:bg-slate-50 transition-colors"
            >
              <Megaphone className="w-3.5 h-3.5 text-emerald-700" />
              <span>Advertise</span>
            </Link>

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="xl:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-slate-200/80 bg-white px-4 py-5 shadow-xl max-h-[78vh] overflow-y-auto space-y-5">
            <HeaderSearchBar className="lg:hidden" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PRIMARY_NAV.map((item) => {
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
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-2">
                    {group.label}
                  </div>
                  <div className="flex flex-col gap-1">
                    {group.links.map((lnk) => (
                      <Link
                        key={lnk.href}
                        href={lnk.href}
                        prefetch={true}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex min-h-[40px] items-center rounded-xl bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                      >
                        {lnk.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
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
                      className="flex min-h-[40px] items-center rounded-xl bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      {lnk.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <main
        data-open-canvas="true"
        className={
          fullBleed
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-7xl flex-1 space-y-8 sm:space-y-10 px-4 py-5 sm:py-8 sm:px-6 lg:px-8'
        }
      >
        {!hidePageHeader && title ? (
          <div className="border-b border-slate-200/80 pb-4 sm:pb-6">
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

      <footer
        aria-label="Site footer"
        className="border-t border-slate-200/45 bg-white/30 py-12 text-xs text-slate-600 backdrop-blur-sm"
      >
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
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  Sitemap <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="/llms.txt"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  llms.txt <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="/llms-full.txt"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50/70 px-3 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                >
                  llms-full.txt <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <nav aria-label="Models and pricing" className="lg:col-span-2 space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                Catalog
              </h2>
              <ul className="space-y-1.5">
                <li>
                  <Link href="/models" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Models Directory
                  </Link>
                </li>
                <li>
                  <Link href="/leaderboard" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Leaderboard
                  </Link>
                </li>
                <li>
                  <Link href="/compare" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Compare Models
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    API Pricing
                  </Link>
                </li>
              </ul>
            </nav>

            <nav aria-label="Cost tools" className="lg:col-span-2 space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                Cost Tools
              </h2>
              <ul className="space-y-1.5">
                <li>
                  <Link href="/tools/llm-selector" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    LLM Selector
                  </Link>
                </li>
                <li>
                  <Link href="/tools/token-counter" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Token Counter
                  </Link>
                </li>
                <li>
                  <Link href="/tools/routing-simulator" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Routing Simulator
                  </Link>
                </li>
              </ul>
            </nav>

            <nav aria-label="Use-case guides" className="lg:col-span-2 space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                Best-Of Guides
              </h2>
              <ul className="space-y-1.5">
                <li>
                  <Link href="/best-llms-for-coding" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Best for Coding
                  </Link>
                </li>
                <li>
                  <Link href="/best-open-weight-llms" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Best Open-Weight
                  </Link>
                </li>
                <li>
                  <Link href="/cheapest-llms-for-classification" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Cheapest Classification
                  </Link>
                </li>
                <li>
                  <Link href="/fastest-llms-tokens-per-second" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Fastest (tok/s)
                  </Link>
                </li>
              </ul>
            </nav>

            <nav aria-label="Company and methodology" className="lg:col-span-2 space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                Trust &amp; Info
              </h2>
              <ul className="space-y-1.5">
                <li>
                  <Link href="/methodology" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Methodology
                  </Link>
                </li>
                <li>
                  <Link href="/about" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    About PromptBill
                  </Link>
                </li>
                <li>
                  <Link href="/advertise" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Advertise
                  </Link>
                </li>
                <li>
                  <Link href="/contact" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Contact
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policy" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" prefetch={true} className="inline-flex py-1 hover:text-slate-950">
                    Terms of Use
                  </Link>
                </li>
              </ul>
            </nav>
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

      <nav
        aria-label="Mobile Quick Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md px-2 py-1.5 shadow-lg"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1.5">
          <Link
            href="/pricing"
            prefetch={false}
            className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${
              pathname?.startsWith('/pricing') ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calculator className="w-4 h-4 mb-0.5" />
            <span>Pricing</span>
          </Link>

          <Link
            href="/leaderboard"
            prefetch={false}
            className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${
              pathname?.startsWith('/leaderboard')
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ArrowUpDown className="w-4 h-4 mb-0.5" />
            <span>Leaderboard</span>
          </Link>

          <Link
            href="/models"
            prefetch={false}
            className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${
              pathname?.startsWith('/models')
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Cpu className="w-4 h-4 mb-0.5" />
            <span>Models</span>
          </Link>

          <Link
            href="/compare"
            prefetch={false}
            className={`touch-manipulation flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold ${
              pathname?.startsWith('/compare')
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Scale className="w-4 h-4 mb-0.5" />
            <span>Compare</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
