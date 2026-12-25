'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bell,
  Bookmark,
  Calculator,
  ChevronDown,
  Clock,
  Cpu,
  ExternalLink,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Scale,
  Search,
  Sparkles,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import {
  findMatchedAlias,
  getModelStatusBadge,
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '@/lib/catalogClient';
import { formatCurrency } from '@/lib/pricingEngine';
import { LazyProviderLogo } from '@/components/LazyProviderLogo';
import { NavigationProgress } from '@/components/NavigationProgress';
import { PrecisionMark } from './PrecisionMark';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'promptbill-theme-v1';

interface DropdownGroup {
  heading: string;
  items: { label: string; href: string; desc: string }[];
}

const TOOLS_MENU: DropdownGroup[] = [
  {
    heading: 'Core Calculators',
    items: [
      { label: 'All Calculators & Tools', href: '/tools', desc: 'Complete directory of 13 interactive tools' },
      { label: 'LLM Selector', href: '/tools/llm-selector', desc: 'Match models to workload & budget caps' },
      { label: 'Token Counter', href: '/tools/token-counter', desc: 'Count prompt tokens across families' },
      { label: 'Routing Simulator', href: '/tools/routing-simulator', desc: 'Split traffic between frontier & economy' },
      { label: 'Cache & Batch Calculator', href: '/tools/cache-batch-calculator', desc: 'Quantify prompt cache & batch savings' },
    ],
  },
  {
    heading: 'Multimodal & Capacity',
    items: [
      { label: 'Embeddings Cost', href: '/tools/embeddings-calculator', desc: 'Indexing, re-indexing & query budgets' },
      { label: 'Image Generation Cost', href: '/tools/image-cost-calculator', desc: 'Per-image, MP & token billing tiers' },
      { label: 'Video Generation Cost', href: '/tools/video-cost-calculator', desc: 'Per-second & resolution estimates' },
      { label: 'Audio & Voice Cost', href: '/tools/audio-voice-calculator', desc: 'STT, TTS, music & realtime audio' },
      { label: 'Self-Hosting Break-Even', href: '/tools/self-hosting-calculator', desc: 'Compare GPU hosting vs metered API' },
    ],
  },
];

const WORKSPACE_MENU: DropdownGroup[] = [
  {
    heading: 'Local-First Workspace',
    items: [
      { label: 'Dashboard', href: '/dashboard', desc: 'Overview of watches, workloads & backups' },
      { label: 'Saved Workloads', href: '/workloads', desc: 'Reusable 30-day traffic & budget profiles' },
      { label: 'Watchlist', href: '/watchlist', desc: 'Track pricing & lifecycle changes locally' },
      { label: 'Alerts Inbox', href: '/alerts', desc: 'Reviewed price & deprecation notifications' },
      { label: 'Catalog Updates', href: '/updates', desc: 'Immutable release & rate observation log' },
    ],
  },
];

const FOOTER_COLUMNS: { heading: string; links: { label: string; href: string }[] }[] = [
  {
    heading: 'Catalog & Pricing',
    links: [
      { label: 'Models Directory', href: '/models' },
      { label: 'API Token Pricing', href: '/pricing' },
      { label: 'Cheapest Models', href: '/pricing/cheapest-models' },
      { label: 'Price History', href: '/pricing/price-history' },
      { label: 'AI Subscriptions', href: '/pricing/ai-subscriptions' },
      { label: 'Model Alternatives', href: '/alternatives' },
    ],
  },
  {
    heading: 'Compare & Rankings',
    links: [
      { label: 'Head-to-Head Compare', href: '/compare' },
      { label: 'Benchmark Leaderboard', href: '/leaderboard' },
      { label: 'Best for Coding', href: '/best-llms-for-coding' },
      { label: 'Best Open-Weight', href: '/best-open-weight-llms' },
      { label: 'Cheapest Classification', href: '/cheapest-llms-for-classification' },
      { label: 'Fastest (tok/s)', href: '/fastest-llms-tokens-per-second' },
    ],
  },
  {
    heading: 'Tools & Workspace',
    links: [
      { label: 'All Calculators', href: '/tools' },
      { label: 'LLM Playground', href: '/playground' },
      { label: 'Token Counter', href: '/tools/token-counter' },
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'Saved Workloads', href: '/workloads' },
      { label: 'Catalog Updates', href: '/updates' },
    ],
  },
  {
    heading: 'Trust & Company',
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

function fmtRate(v: number | null | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? formatCurrency(v) : 'N/A';
}

interface UnifiedHomeShellProps {
  syncDateIso: string;
  children: React.ReactNode;
}

export function UnifiedHomeShell({ syncDateIso, children }: UnifiedHomeShellProps) {
  const router = useRouter();
  const [openMenu, setOpenMenu] = useState<'tools' | 'workspace' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeResult, setActiveResult] = useState(0);
  const [entries, setEntries] = useState<CatalogIndexEntry[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const navRef = useRef<HTMLDivElement>(null);
  const toolsTriggerRef = useRef<HTMLButtonElement>(null);
  const workspaceTriggerRef = useRef<HTMLButtonElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);

  const theme = React.useSyncExternalStore<ThemeMode>(
    (onStoreChange) => {
      const onStorage = (e: StorageEvent) => {
        if (e.key === THEME_STORAGE_KEY) onStoreChange();
      };
      const onThemeEvent = () => onStoreChange();
      window.addEventListener('storage', onStorage);
      window.addEventListener('pb-theme-change', onThemeEvent);
      return () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('pb-theme-change', onThemeEvent);
      };
    },
    () => {
      try {
        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') return saved;
        if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
      } catch {
        // ignore storage errors
      }
      return 'light';
    },
    () => 'light',
  );

  // Sync root dataset attribute for overscroll color-scheme without mutating React state
  useEffect(() => {
    document.documentElement.dataset.pbHomeTheme = theme;
    return () => {
      delete document.documentElement.dataset.pbHomeTheme;
    };
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.pbHomeTheme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event('pb-theme-change'));
  }, [theme]);

  const ensureCatalogLoaded = useCallback(() => {
    if (entries || searchLoading) return;
    setSearchLoading(true);
    loadCatalogIndex()
      .then((fresh) => {
        if (Array.isArray(fresh)) setEntries(fresh);
      })
      .catch(() => {
        /* fallback links remain available */
      })
      .finally(() => setSearchLoading(false));
  }, [entries, searchLoading]);

  const openCommandSearch = useCallback(() => {
    setOpenMenu(null);
    setMobileOpen(false);
    setSearchOpen(true);
    setActiveResult(0);
    ensureCatalogLoaded();
  }, [ensureCatalogLoaded]);

  const closeCommandSearch = useCallback(() => {
    setSearchOpen(false);
    requestAnimationFrame(() => searchTriggerRef.current?.focus());
  }, []);

  // Focus search input when modal opens
  useEffect(() => {
    if (!searchOpen) return;
    const id = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [searchOpen]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Escape) & click-outside menus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (searchOpen) {
          closeCommandSearch();
        } else {
          openCommandSearch();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (searchOpen) {
          e.preventDefault();
          closeCommandSearch();
        } else if (openMenu) {
          const prev = openMenu;
          setOpenMenu(null);
          if (prev === 'tools') toolsTriggerRef.current?.focus();
          if (prev === 'workspace') workspaceTriggerRef.current?.focus();
        } else if (mobileOpen) {
          setMobileOpen(false);
          mobileTriggerRef.current?.focus();
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (openMenu && navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [searchOpen, openMenu, mobileOpen, openCommandSearch, closeCommandSearch]);

  // Lock background scroll while overlays are open
  useEffect(() => {
    if (!searchOpen && !mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [searchOpen, mobileOpen]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = entries ?? [];
    if (!q) {
      return pool.slice(0, 7).map((item) => ({ item, matchedAlias: null }));
    }
    const scored = pool
      .map((item) => {
        const badge = getModelStatusBadge(item);
        const nameHit = (item.name ?? '').toLowerCase().includes(q);
        const providerHit = (item.provider ?? '').toLowerCase().includes(q);
        const slugHit = item.slug.toLowerCase().includes(q);
        const statusHit =
          (item.lifecycleStatus ?? '').toLowerCase().includes(q) ||
          (badge?.label ?? '').toLowerCase().includes(q);
        const matchedAlias = findMatchedAlias(item, q);
        const score =
          (nameHit ? 4 : 0) +
          (slugHit ? 2 : 0) +
          (providerHit ? 1 : 0) +
          (statusHit ? 3 : 0) +
          (matchedAlias ? 5 : 0);
        return { item, score, matchedAlias };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score);

    const keeperByAlias = new Map<string, string>();
    for (const r of scored) {
      if (r.matchedAlias && !keeperByAlias.has(r.matchedAlias.slug)) {
        keeperByAlias.set(r.matchedAlias.slug, r.item.slug);
      }
    }
    const presentSlugs = new Set(scored.map((r) => r.item.slug));
    return scored
      .filter((r) => {
        const keeper = keeperByAlias.get(r.item.slug);
        return !(keeper && keeper !== r.item.slug && presentSlugs.has(keeper));
      })
      .slice(0, 8)
      .map((r) => ({ item: r.item, matchedAlias: r.matchedAlias }));
  }, [entries, query]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResult((prev) => (matches.length ? (prev + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResult((prev) => (matches.length ? (prev - 1 + matches.length) % matches.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = matches[activeResult];
      setSearchOpen(false);
      if (target) {
        router.push(`/models/${target.item.slug}`);
      } else if (query.trim()) {
        router.push(`/models?q=${encodeURIComponent(query.trim())}`);
      } else {
        router.push('/models');
      }
    }
  };

  return (
    <>
      <NavigationProgress />
      <div
        data-pb-surface="unified-home"
        data-pb-theme={theme}
        suppressHydrationWarning
        className="flex flex-col"
      >
        {/* Skip link for keyboard accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 pb-btn-primary"
        >
          Skip to main content
        </a>

        {/* Unified Global Header */}
        <header className="pb-header">
          <div className="pb-container flex h-full items-center justify-between gap-3">
            {/* Brand */}
            <Link
              prefetch={false}
              href="/"
              aria-label="PromptBill Home"
              className="flex shrink-0 items-center gap-2.5 rounded-md py-1"
            >
              <PrecisionMark size={28} />
              <span
                className="text-[1.0625rem] font-semibold tracking-[-0.03em]"
                style={{ color: 'var(--pb-ink)' }}
              >
                PromptBill
              </span>
            </Link>

            {/* Primary Navigation (Desktop) */}
            <nav
              ref={navRef}
              aria-label="Main navigation"
              className="hidden items-center gap-0.5 lg:flex"
            >
              <Link prefetch={false} href="/models" className="pb-btn-ghost">
                Models
              </Link>
              <Link prefetch={false} href="/pricing" className="pb-btn-ghost">
                Pricing
              </Link>
              <Link prefetch={false} href="/compare" className="pb-btn-ghost">
                Compare
              </Link>
              <Link prefetch={false} href="/leaderboard" className="pb-btn-ghost">
                Leaderboard
              </Link>

              {/* Tools Dropdown */}
              <div className="relative">
                <button
                  ref={toolsTriggerRef}
                  type="button"
                  aria-expanded={openMenu === 'tools'}
                  aria-haspopup="true"
                  onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
                  className="pb-btn-ghost"
                  style={
                    openMenu === 'tools'
                      ? { backgroundColor: 'var(--pb-surface-hover)', color: 'var(--pb-ink)' }
                      : undefined
                  }
                >
                  <span>Tools</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    style={{
                      transform: openMenu === 'tools' ? 'rotate(180deg)' : undefined,
                      transition: 'transform 160ms ease',
                    }}
                  />
                </button>
                {openMenu === 'tools' && (
                  <div
                    className="pb-pop absolute left-0 top-full mt-2 w-[560px] max-w-[calc(100vw-2rem)] p-4"
                    style={{
                      backgroundColor: 'var(--pb-surface)',
                      border: '1px solid var(--pb-border-strong)',
                      borderRadius: 'var(--pb-radius-lg)',
                      boxShadow: 'var(--pb-shadow-md)',
                    }}
                  >
                    <div className="grid grid-cols-2 gap-5">
                      {TOOLS_MENU.map((group) => (
                        <div key={group.heading} className="space-y-1.5">
                          <p
                            className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em]"
                            style={{ color: 'var(--pb-ink-muted)' }}
                          >
                            {group.heading}
                          </p>
                          <ul className="space-y-0.5">
                            {group.items.map((item) => (
                              <li key={item.href}>
                                <Link
                                  prefetch={false}
                                  href={item.href}
                                  onClick={() => setOpenMenu(null)}
                                  className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-[var(--pb-surface-subtle)]"
                                >
                                  <span
                                    className="block text-[13px] font-semibold"
                                    style={{ color: 'var(--pb-ink)' }}
                                  >
                                    {item.label}
                                  </span>
                                  <span
                                    className="mt-0.5 block text-[11px] leading-snug"
                                    style={{ color: 'var(--pb-ink-muted)' }}
                                  >
                                    {item.desc}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Workspace Dropdown */}
              <div className="relative">
                <button
                  ref={workspaceTriggerRef}
                  type="button"
                  aria-expanded={openMenu === 'workspace'}
                  aria-haspopup="true"
                  onClick={() => setOpenMenu((m) => (m === 'workspace' ? null : 'workspace'))}
                  className="pb-btn-ghost"
                  style={
                    openMenu === 'workspace'
                      ? { backgroundColor: 'var(--pb-surface-hover)', color: 'var(--pb-ink)' }
                      : undefined
                  }
                >
                  <span>Workspace</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    style={{
                      transform: openMenu === 'workspace' ? 'rotate(180deg)' : undefined,
                      transition: 'transform 160ms ease',
                    }}
                  />
                </button>
                {openMenu === 'workspace' && (
                  <div
                    className="pb-pop absolute right-0 top-full mt-2 w-[310px] p-3"
                    style={{
                      backgroundColor: 'var(--pb-surface)',
                      border: '1px solid var(--pb-border-strong)',
                      borderRadius: 'var(--pb-radius-lg)',
                      boxShadow: 'var(--pb-shadow-md)',
                    }}
                  >
                    {WORKSPACE_MENU.map((group) => (
                      <div key={group.heading} className="space-y-1">
                        <p
                          className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.07em]"
                          style={{ color: 'var(--pb-ink-muted)' }}
                        >
                          {group.heading}
                        </p>
                        <ul className="space-y-0.5">
                          {group.items.map((item) => (
                            <li key={item.href}>
                              <Link
                                prefetch={false}
                                href={item.href}
                                onClick={() => setOpenMenu(null)}
                                className="block rounded-lg px-2.5 py-2 transition-colors hover:bg-[var(--pb-surface-subtle)]"
                              >
                                <span
                                  className="block text-[13px] font-semibold"
                                  style={{ color: 'var(--pb-ink)' }}
                                >
                                  {item.label}
                                </span>
                                <span
                                  className="mt-0.5 block text-[11px] leading-snug"
                                  style={{ color: 'var(--pb-ink-muted)' }}
                                >
                                  {item.desc}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </nav>

            {/* Right Controls */}
            <div className="flex items-center gap-2">
              <button
                ref={searchTriggerRef}
                type="button"
                onClick={openCommandSearch}
                aria-label="Search models (Ctrl+K)"
                className="flex min-h-[38px] items-center gap-2 rounded-lg px-2.5 text-[13px] transition-colors sm:px-3"
                style={{
                  backgroundColor: 'var(--pb-surface-subtle)',
                  border: '1px solid var(--pb-border)',
                  color: 'var(--pb-ink-secondary)',
                }}
              >
                <Search size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
                <kbd
                  className="pb-mono hidden rounded px-1.5 py-0.5 text-[10px] font-medium xl:inline"
                  style={{
                    backgroundColor: 'var(--pb-surface)',
                    border: '1px solid var(--pb-border)',
                    color: 'var(--pb-ink-muted)',
                  }}
                >
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--pb-surface-hover)]"
                style={{
                  border: '1px solid var(--pb-border)',
                  color: 'var(--pb-ink)',
                }}
              >
                {theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
              </button>

              <Link
                prefetch={false}
                href="/playground"
                className="hidden min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold transition-colors sm:inline-flex"
                style={{
                  backgroundColor: 'var(--pb-accent)',
                  color: 'var(--pb-accent-ink)',
                }}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Playground</span>
              </Link>

              <button
                ref={mobileTriggerRef}
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg lg:hidden"
                style={{
                  border: '1px solid var(--pb-border)',
                  color: 'var(--pb-ink)',
                }}
              >
                <Menu size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main
          id="main-content"
          className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-16"
        >
          {children}
        </main>

        {/* Professional Editorial Footer */}
        <footer
          style={{
            borderTop: '1px solid var(--pb-border)',
            backgroundColor: 'var(--pb-surface)',
          }}
          className="pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-14 md:pb-12"
        >
          <div className="pb-container space-y-12">
            <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-4">
                <Link prefetch={false} href="/" className="inline-flex items-center gap-2.5">
                  <PrecisionMark size={26} />
                  <span
                    className="text-[15px] font-semibold tracking-[-0.025em]"
                    style={{ color: 'var(--pb-ink)' }}
                  >
                    PromptBill
                  </span>
                </Link>
                <p
                  className="max-w-sm text-[13px] leading-relaxed"
                  style={{ color: 'var(--pb-ink-muted)' }}
                >
                  Independent AI model pricing intelligence, canonical token cost math, and
                  multi-endpoint benchmark verification across official APIs, inference clouds, and
                  routers.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {['/sitemap.xml', '/llms.txt', '/llms-full.txt'].map((href) => (
                    <a
                      key={href}
                      href={href}
                      className="pb-mono inline-flex min-h-[34px] items-center rounded-md px-2.5 text-[11px] transition-colors hover:bg-[var(--pb-surface-hover)]"
                      style={{
                        border: '1px solid var(--pb-border)',
                        color: 'var(--pb-ink-secondary)',
                      }}
                    >
                      {href.replace('/', '')}
                    </a>
                  ))}
                </div>
              </div>

              {FOOTER_COLUMNS.map((col) => (
                <nav
                  key={col.heading}
                  aria-label={col.heading}
                  className="space-y-3 lg:col-span-2"
                >
                  <h2
                    className="text-[11px] font-semibold uppercase tracking-[0.07em]"
                    style={{ color: 'var(--pb-ink)' }}
                  >
                    {col.heading}
                  </h2>
                  <ul className="space-y-1">
                    {col.links.map((lnk) => (
                      <li key={lnk.href}>
                        <Link
                          prefetch={false}
                          href={lnk.href}
                          className="inline-flex min-h-[34px] items-center text-[13px] transition-colors hover:text-[var(--pb-ink)]"
                          style={{ color: 'var(--pb-ink-muted)' }}
                        >
                          {lnk.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>

            <div
              className="flex flex-col gap-2 pt-6 text-[12px] sm:flex-row sm:items-center sm:justify-between"
              style={{
                borderTop: '1px solid var(--pb-border)',
                color: 'var(--pb-ink-muted)',
              }}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>© 2026 PromptBill</span>
                <span aria-hidden="true">·</span>
                <span className="pb-mono">Catalog verified {syncDateIso}</span>
              </div>
              <a
                href="mailto:contact@promptbill.online"
                className="transition-colors hover:text-[var(--pb-ink)]"
              >
                contact@promptbill.online
              </a>
            </div>
          </div>
        </footer>

        {/* Mobile Bottom Quick Bar */}
        <nav aria-label="Mobile quick navigation" className="pb-bottom-nav">
          <ul className="grid grid-cols-5">
            {[
              { href: '/pricing', label: 'Pricing', Icon: Table2 },
              { href: '/models', label: 'Models', Icon: Layers },
              { href: '/compare', label: 'Compare', Icon: Scale },
              { href: '/leaderboard', label: 'Ranks', Icon: BarChart3 },
              { href: '/tools', label: 'Tools', Icon: Calculator },
            ].map(({ href, label, Icon }) => (
              <li key={href}>
                <Link
                  prefetch={false}
                  href={href}
                  className="flex min-h-[54px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors"
                  style={{ color: 'var(--pb-ink-secondary)' }}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Command Search Dialog */}
        {searchOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search models"
            className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-16 sm:pt-24"
            style={{ backgroundColor: 'var(--pb-backdrop)' }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) closeCommandSearch();
            }}
          >
            <div
              className="pb-pop w-full max-w-xl overflow-hidden"
              style={{
                backgroundColor: 'var(--pb-surface)',
                border: '1px solid var(--pb-border-strong)',
                borderRadius: 'var(--pb-radius-lg)',
                boxShadow: 'var(--pb-shadow-md)',
              }}
            >
              <div
                className="flex items-center gap-2.5 px-4"
                style={{ borderBottom: '1px solid var(--pb-border)' }}
              >
                <Search size={17} style={{ color: 'var(--pb-ink-muted)', flexShrink: 0 }} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveResult(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search models, providers, aliases, or status…"
                  aria-label="Search models"
                  className="h-14 w-full bg-transparent text-[15px] focus:outline-none"
                  style={{ color: 'var(--pb-ink)' }}
                />
                <button
                  type="button"
                  onClick={closeCommandSearch}
                  aria-label="Close search"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-[var(--pb-surface-hover)]"
                  style={{ color: 'var(--pb-ink-muted)' }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div className="max-h-[360px] overflow-y-auto p-2">
                {searchLoading && !entries ? (
                  <p className="px-3 py-6 text-center text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Loading catalog index…
                  </p>
                ) : matches.length > 0 ? (
                  <ul role="listbox" aria-label="Matching models">
                    {matches.map(({ item, matchedAlias }, idx) => {
                      const active = idx === activeResult;
                      return (
                        <li key={item.slug} role="option" aria-selected={active}>
                          <Link
                            prefetch={false}
                            href={`/models/${item.slug}`}
                            onClick={() => setSearchOpen(false)}
                            onMouseEnter={() => setActiveResult(idx)}
                            className="flex min-h-[52px] items-center justify-between gap-3 rounded-lg px-3 py-2 transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--pb-accent-soft)' : 'transparent',
                            }}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <LazyProviderLogo
                                provider={item.provider ?? ''}
                                providerSlug={item.providerSlug ?? undefined}
                                modelId={item.id}
                                modelName={item.name ?? item.slug}
                                modelSlug={item.slug}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p
                                  className="truncate text-[13px] font-semibold"
                                  style={{ color: 'var(--pb-ink)' }}
                                >
                                  {item.name ?? item.slug}
                                </p>
                                <p
                                  className="truncate text-[11px]"
                                  style={{ color: 'var(--pb-ink-muted)' }}
                                >
                                  {item.provider}
                                  {matchedAlias ? ` · Alias: ${matchedAlias.name}` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              className="pb-mono shrink-0 text-[12px]"
                              style={{ color: 'var(--pb-ink-secondary)' }}
                            >
                              {item.pricingUnit === 'per_1m_tokens'
                                ? `${fmtRate(item.inputPer1M)} / ${fmtRate(item.outputPer1M)}`
                                : 'View →'}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="px-3 py-6 text-center">
                    <p className="text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      No direct matches for &ldquo;{query.trim()}&rdquo;.
                    </p>
                    <Link
                      prefetch={false}
                      href={query.trim() ? `/models?q=${encodeURIComponent(query.trim())}` : '/models'}
                      onClick={() => setSearchOpen(false)}
                      className="pb-link mt-2 inline-flex items-center gap-1 text-[13px]"
                    >
                      Search full directory <ExternalLink size={13} aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>

              <div
                className="flex items-center justify-between px-4 py-2.5 text-[11px]"
                style={{
                  borderTop: '1px solid var(--pb-border)',
                  backgroundColor: 'var(--pb-surface-subtle)',
                  color: 'var(--pb-ink-muted)',
                }}
              >
                <span>↑↓ Navigate · Enter Open · Esc Close</span>
                <Link
                  prefetch={false}
                  href="/models"
                  onClick={() => setSearchOpen(false)}
                  className="pb-link"
                >
                  Browse all models
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="fixed inset-0 z-50 lg:hidden"
            style={{ backgroundColor: 'var(--pb-backdrop)' }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                setMobileOpen(false);
                mobileTriggerRef.current?.focus();
              }
            }}
          >
            <div
              className="pb-pop ml-auto flex h-full w-full max-w-xs flex-col overflow-y-auto p-5"
              style={{
                backgroundColor: 'var(--pb-surface)',
                borderLeft: '1px solid var(--pb-border)',
              }}
            >
              <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid var(--pb-border)' }}>
                <span className="flex items-center gap-2">
                  <PrecisionMark size={24} />
                  <span className="text-[15px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                    PromptBill
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    mobileTriggerRef.current?.focus();
                  }}
                  aria-label="Close navigation menu"
                  className="flex h-10 w-10 items-center justify-center rounded-lg"
                  style={{ border: '1px solid var(--pb-border)', color: 'var(--pb-ink)' }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={openCommandSearch}
                  className="flex min-h-[44px] flex-1 items-center gap-2 rounded-lg px-3 text-[13px]"
                  style={{
                    backgroundColor: 'var(--pb-surface-subtle)',
                    border: '1px solid var(--pb-border)',
                    color: 'var(--pb-ink-secondary)',
                  }}
                >
                  <Search size={15} aria-hidden="true" />
                  <span>Search models</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                  className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg"
                  style={{ border: '1px solid var(--pb-border)', color: 'var(--pb-ink)' }}
                >
                  {theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
                </button>
              </div>

              <nav aria-label="Mobile menu" className="mt-5 space-y-5">
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.07em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Platform
                  </p>
                  {[
                    { label: 'Models Directory', href: '/models', Icon: Layers },
                    { label: 'API Token Pricing', href: '/pricing', Icon: Table2 },
                    { label: 'Compare Models', href: '/compare', Icon: Scale },
                    { label: 'Leaderboard', href: '/leaderboard', Icon: BarChart3 },
                    { label: 'LLM Playground', href: '/playground', Icon: Sparkles },
                    { label: 'All Calculators', href: '/tools', Icon: Calculator },
                    { label: 'Alternatives', href: '/alternatives', Icon: Cpu },
                  ].map(({ label, href, Icon }) => (
                    <Link
                      key={href}
                      prefetch={false}
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-[14px] font-medium hover:bg-[var(--pb-surface-subtle)]"
                      style={{ color: 'var(--pb-ink)' }}
                    >
                      <Icon size={16} style={{ color: 'var(--pb-accent-text)' }} aria-hidden="true" />
                      {label}
                    </Link>
                  ))}
                </div>

                <div className="space-y-1 pt-3" style={{ borderTop: '1px solid var(--pb-border)' }}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.07em]" style={{ color: 'var(--pb-ink-muted)' }}>
                    Workspace
                  </p>
                  {[
                    { label: 'Dashboard', href: '/dashboard', Icon: LayoutDashboard },
                    { label: 'Saved Workloads', href: '/workloads', Icon: FolderKanban },
                    { label: 'Watchlist', href: '/watchlist', Icon: Bookmark },
                    { label: 'Alerts Inbox', href: '/alerts', Icon: Bell },
                    { label: 'Catalog Updates', href: '/updates', Icon: Clock },
                    { label: 'Methodology', href: '/methodology', Icon: Activity },
                  ].map(({ label, href, Icon }) => (
                    <Link
                      key={href}
                      prefetch={false}
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-[14px] font-medium hover:bg-[var(--pb-surface-subtle)]"
                      style={{ color: 'var(--pb-ink-secondary)' }}
                    >
                      <Icon size={16} style={{ color: 'var(--pb-ink-muted)' }} aria-hidden="true" />
                      {label}
                    </Link>
                  ))}
                </div>
              </nav>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
