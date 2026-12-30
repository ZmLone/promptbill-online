import React, { type ReactNode } from 'react';
import Link from 'next/link';
import '@/design-system/tokens.css';
import '@/design-system/primitives.css';
import '@/components/pricing/pricing.css';
import './generated-shell.css';
import { getPrePaintThemeScript } from '@/design-system/themeScript';
import { ThemeToggle } from '@/design-system/components/ThemeToggle';
import { PrecisionMark } from '@/components/home/PrecisionMark';
import { HeaderSearchBar } from '@/components/HeaderSearchBar';
import { NavigationProgress } from '@/components/NavigationProgress';
import { ConsentPreferencesButton } from '@/components/ConsentPreferencesButton';
import { GeneratedSurfaceTheme } from './GeneratedSurfaceTheme';

const PRE_PAINT_APP_THEME_SCRIPT = getPrePaintThemeScript('[data-pb-surface="app"]');

const PRIMARY_LINKS = [
  { href: '/models', label: 'Models' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/compare', label: 'Compare' },
  { href: '/tools', label: 'Tools' },
  { href: '/playground', label: 'Playground' },
  { href: '/dashboard', label: 'Dashboard' },
];

const NAV_GROUPS: Array<{
  label: string;
  ariaLabel: string;
  links: Array<{ href: string; label: string }>;
}> = [
  {
    label: 'Workspace & Catalog',
    ariaLabel: 'Workspace and catalog',
    links: [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/workloads', label: 'Saved Workloads' },
      { href: '/watchlist', label: 'Watchlist' },
      { href: '/alerts', label: 'Alerts' },
      { href: '/updates', label: 'Catalog Updates' },
      { href: '/models', label: 'AI Models' },
      { href: '/leaderboard', label: 'Leaderboard' },
    ],
  },
  {
    label: 'Pricing & Tiers',
    ariaLabel: 'Pricing and tiers',
    links: [
      { href: '/pricing', label: 'LLM Pricing' },
      { href: '/pricing/cheapest-models', label: 'Cheapest Models' },
      { href: '/pricing/price-history', label: 'Price History' },
      { href: '/pricing/image-models', label: 'Image Models' },
      { href: '/pricing/video-models', label: 'Video Models' },
      { href: '/tiers/under-1-dollar-per-1m', label: 'Under $1 / 1M Output' },
      { href: '/tiers/flagship-reasoning', label: 'Flagship Reasoning' },
      { href: '/tiers/high-throughput-speed', label: 'Fastest Throughput' },
    ],
  },
  {
    label: 'Calculators & Tools',
    ariaLabel: 'Calculators and tools',
    links: [
      { href: '/tools', label: 'All Tools' },
      { href: '/tools/llm-selector', label: 'LLM Selector' },
      { href: '/tools/token-counter', label: 'Token Counter' },
      { href: '/tools/cache-batch-calculator', label: 'Cache & Batch' },
      { href: '/tools/image-cost-calculator', label: 'Image Calculator' },
      { href: '/tools/video-cost-calculator', label: 'Video Calculator' },
      { href: '/compare', label: 'Compare Models' },
    ],
  },
  {
    label: 'Trust & Guides',
    ariaLabel: 'Trust and guides',
    links: [
      { href: '/methodology', label: 'Methodology' },
      { href: '/about', label: 'About PromptBill' },
      { href: '/advertise', label: 'Advertise' },
      { href: '/contact', label: 'Contact' },
      { href: '/privacy-policy', label: 'Privacy Policy' },
      { href: '/terms', label: 'Terms of Use' },
    ],
  },
];

export interface GeneratedBreadcrumb {
  label: string;
  href?: string;
}

export interface GeneratedPageShellProps {
  currentPath: string;
  breadcrumbs: GeneratedBreadcrumb[];
  children: ReactNode;
}

/**
 * Server-rendered Precision shell for generated organic-search pages
 * (/cost/[slug], /tiers/[tier]). Avoids bundling ProductionAppShell's
 * interactive sidebar/command-modal/dialog stack into 326 static pages while
 * reusing canonical Precision tokens, theme store, search, toggle, and footer.
 */
export function GeneratedPageShell({
  currentPath,
  breadcrumbs,
  children,
}: GeneratedPageShellProps) {
  return (
    <GeneratedSurfaceTheme>
      <div className="pb-gen-shell">
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_APP_THEME_SCRIPT }} />
        <NavigationProgress />
        <a className="pb-gen-skip" href="#pb-main-content">
          Skip to content
        </a>

        <header className="pb-gen-header">
          <div className="pb-gen-frame pb-gen-header-row">
            <Link prefetch={false} href="/" aria-label="PromptBill Home" className="pb-gen-brand">
              <PrecisionMark size={24} />
              <span>PromptBill</span>
            </Link>

            <nav className="pb-gen-primary" aria-label="Main navigation">
              {PRIMARY_LINKS.map(({ href, label }) => {
                const isActive =
                  currentPath === href ||
                  (href === '/pricing' && currentPath.startsWith('/cost/')) ||
                  (href === '/models' && (currentPath.startsWith('/tiers/') || currentPath.startsWith('/models/')));
                return (
                  <Link
                    key={href}
                    href={href}
                    prefetch={false}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>

            <HeaderSearchBar className="pb-gen-search" />
            <ThemeToggle />

            <details className="pb-gen-menu">
              <summary>Menu</summary>
              <nav aria-label="Explore PromptBill">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label}>
                    <p>{group.label}</p>
                    <ul>
                      {group.links.map(({ href, label }) => (
                        <li key={href}>
                          <Link
                            href={href}
                            prefetch={false}
                            aria-current={currentPath === href ? 'page' : undefined}
                          >
                            {label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
            </details>
          </div>
        </header>

        <main id="pb-main-content" tabIndex={-1} className="pb-gen-frame pb-gen-main">
          {breadcrumbs.length > 0 ? (
            <nav aria-label="Breadcrumb" className="pb-gen-breadcrumbs">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 ? <span aria-hidden="true">/</span> : null}
                    {!isLast && crumb.href ? (
                      <Link prefetch={false} href={crumb.href}>
                        {crumb.label}
                      </Link>
                    ) : (
                      <span aria-current={isLast ? 'page' : undefined}>{crumb.label}</span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          ) : null}

          <div className="pb-pricing space-y-6">{children}</div>
        </main>

        <footer className="pb-gen-footer">
          <div className="pb-gen-frame">
            <div className="pb-gen-footer-grid">
              {NAV_GROUPS.map((group) => (
                <nav key={group.label} aria-label={group.ariaLabel}>
                  <h2>{group.label}</h2>
                  <ul>
                    {group.links.map(({ href, label }) => (
                      <li key={href}>
                        <Link prefetch={false} href={href}>
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
            <div className="pb-gen-footer-meta">
              <span>© 2026 PromptBill</span>
              <ConsentPreferencesButton />
              <a href="/sitemap.xml">Sitemap</a>
              <a href="/llms.txt">llms.txt</a>
              <a href="/llms-full.txt">llms-full.txt</a>
              <a href="mailto:contact@promptbill.online">contact@promptbill.online</a>
            </div>
          </div>
        </footer>
      </div>
    </GeneratedSurfaceTheme>
  );
}
