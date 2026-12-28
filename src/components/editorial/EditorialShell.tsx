import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';
import { ConsentPreferencesButton } from '@/components/ConsentPreferencesButton';
import { HeaderSearchBar } from '@/components/HeaderSearchBar';
import { NavigationProgress } from '@/components/NavigationProgress';
import { ThemeToggle } from '@/design-system/components/ThemeToggle';
import { getPrePaintThemeScript } from '@/design-system/themeScript';
import { EditorialTheme } from './EditorialTheme';
import '@/design-system/tokens.css';
import '@/design-system/primitives.css';
import './editorial.css';

const themeScript = getPrePaintThemeScript('[data-pb-surface="editorial"]');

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
      { label: 'All tools', href: '/tools' },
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

const RESEARCH_NOTES: Record<string, string> = {
  '/best-llms-for-coding': 'Ranked by recorded coding scores. Market coverage and available benchmark results can change.',
  '/best-open-weight-llms': 'Review the license for the specific model before deploying it. Open weights do not confer identical usage rights.',
  '/cheapest-llms-for-classification': 'Costs are estimates for the reference workload. Check the model’s rates and quality against your own inputs.',
  '/fastest-llms-tokens-per-second': 'Recorded throughput can vary by provider and setup. Tokens per second does not measure time to first token.',
};

const PRIMARY_LINKS = [
  { href: '/models', label: 'Models' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/compare', label: 'Compare' },
  { href: '/tools', label: 'Tools' },
  { href: '/playground', label: 'Playground' },
];

export type EditorialSection = { id: string; title: string };

function EditorialHeader({ currentPath }: { currentPath: string }) {
  return (
    <header className="pb-editorial-header">
      <div className="pb-editorial-frame pb-editorial-header-row">
        <Link className="pb-editorial-brand" prefetch={false} href="/" aria-label="PromptBill Home">
          <BrandMark size={28} />
          PromptBill
        </Link>
        <nav className="pb-editorial-primary" aria-label="Main navigation">
          {PRIMARY_LINKS.map(({ href, label }) => <Link key={href} href={href} prefetch={false}>{label}</Link>)}
        </nav>
        <HeaderSearchBar className="pb-editorial-search" />
        <ThemeToggle />
        <details className="pb-editorial-menu">
          <summary>Menu</summary>
          <nav aria-label="Explore PromptBill">
            {FOOTER_GROUPS.map(group => (
              <div key={group.label}>
                <p>{group.label}</p>
                <ul>
                  {group.links.map(({ href, label }) => (
                    <li key={href}><Link href={href} prefetch={false} aria-current={currentPath === href ? 'page' : undefined}>{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </details>
      </div>
    </header>
  );
}

function EditorialFooter() {
  return (
    <footer className="pb-editorial-footer">
      <div className="pb-editorial-frame">
        <div className="pb-editorial-footer-grid">
          {FOOTER_GROUPS.map(group => (
            <nav key={group.label} aria-label={group.ariaLabel}>
              <h2>{group.label}</h2>
              <ul>
                {group.links.map(({ href, label }) => (
                  <li key={href}><Link href={href} prefetch={false}>{label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="pb-editorial-footer-meta">
          <span>© 2026 PromptBill</span>
          <ConsentPreferencesButton />
          <a href="/sitemap.xml">Sitemap</a>
          <a href="/llms.txt">llms.txt</a>
          <a href="/llms-full.txt">llms-full.txt</a>
          <a href="mailto:contact@promptbill.online">contact@promptbill.online</a>
        </div>
      </div>
    </footer>
  );
}

export function EditorialTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="pb-editorial-table">
      {children}
    </div>
  );
}

export function EditorialShell({ title, subtitle, currentPath, sections, children }: {
  title: string;
  subtitle?: string;
  currentPath: string;
  sections?: EditorialSection[];
  children: ReactNode;
}) {
  const research = !['/about','/advertise','/contact','/privacy-policy','/terms'].includes(currentPath);
  const indexPath = research ? '/methodology' : '/about';
  const note = RESEARCH_NOTES[currentPath];

  return (
    <EditorialTheme suppressAds={currentPath === '/privacy-policy'}>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <NavigationProgress />
      <Link className="pb-editorial-skip" href="#editorial-main" prefetch={false}>Skip to content</Link>
      <EditorialHeader currentPath={currentPath} />
      <main id="editorial-main" tabIndex={-1} className="pb-editorial-frame pb-editorial-main">
        <header className="pb-editorial-heading">
          <nav aria-label="Breadcrumb">
            <Link href="/" prefetch={false}>Home</Link>
            <span aria-hidden="true"> / </span>
            {currentPath === indexPath
              ? <span aria-current="page">{research ? 'Methodology' : 'About'}</span>
              : <Link href={indexPath} prefetch={false}>{research ? 'Research methodology' : 'About PromptBill'}</Link>}
          </nav>
          <h1 data-hero-heading="true">{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </header>
        {note && (
          <aside aria-label="Research evidence" className="pb-editorial-evidence">
            <p>{note}</p>
            <Link href="/methodology" prefetch={false}>How PromptBill evaluates evidence</Link>
          </aside>
        )}
        <div className={sections ? 'pb-editorial-reading-grid' : undefined}>
          {sections && (
            <nav aria-label="On this page" className="pb-editorial-toc">
              <p>On this page</p>
              <ol>
                {sections.map(section => <li key={section.id}><Link href={'#' + section.id} prefetch={false}>{section.title}</Link></li>)}
              </ol>
            </nav>
          )}
          {note && (
          <aside aria-label="Research evidence" className="pb-editorial-evidence">
            <p>{note}</p>
            <Link href="/methodology" prefetch={false}>How PromptBill evaluates evidence</Link>
          </aside>
        )}
        <div className={sections ? 'pb-editorial-copy' : 'pb-editorial-content'}>{children}</div>
        </div>
        {research && (
          <nav aria-label="Related research" className="pb-editorial-related">
            <h2>Related research</h2>
            <ul>
              {[{ href: '/methodology', label: 'Methodology' }, ...FOOTER_GROUPS[2].links]
                .filter(link => link.href !== currentPath)
                .map(({ href, label }) => <li key={href}><Link href={href} prefetch={false}>{label}</Link></li>)}
            </ul>
          </nav>
        )}
      </main>
      <EditorialFooter />
    </EditorialTheme>
  );
}
