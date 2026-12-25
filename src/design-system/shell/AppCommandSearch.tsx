'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, Cpu, Search } from 'lucide-react';
import {
  findMatchedAlias,
  getModelStatusBadge,
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '@/lib/catalogClient';
import { formatCurrency } from '@/lib/pricingEngine';
import { Dialog } from '../components/Dialog';
import { Badge } from '../components/Badge';
import type { AppCommandCatalogEntry, AppNavGroup, AppShellNavigateHandler } from './AppShellTypes';
import { APP_EXTRA_COMMAND_ITEMS } from './appNavigation';

interface CommandSearchItem {
  id: string;
  group: 'Navigation' | 'Models';
  title: string;
  subtitle: string;
  href: string;
  meta?: string;
  badgeLabel?: string;
  badgeTone?: 'verified' | 'estimated' | 'danger' | 'neutral' | 'accent';
}

export interface AppCommandSearchProps {
  open: boolean;
  onClose: () => void;
  navGroups: readonly AppNavGroup[];
  catalogEntries?: readonly AppCommandCatalogEntry[];
  onNavigate?: AppShellNavigateHandler;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

function fmtRateShort(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

export function AppCommandSearch({
  open,
  onClose,
  navGroups,
  catalogEntries,
  onNavigate,
  returnFocusRef,
}: AppCommandSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [lazyEntries, setLazyEntries] = useState<CatalogIndexEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  const effectiveEntries = useMemo<readonly AppCommandCatalogEntry[]>(() => {
    if (catalogEntries && catalogEntries.length > 0) return catalogEntries;
    return lazyEntries ?? [];
  }, [catalogEntries, lazyEntries]);

  useEffect(() => {
    if (!open) return;
    if (catalogEntries && catalogEntries.length > 0) return;
    if (lazyEntries) return;
    let active = true;
    // Schedule load asynchronously so React lint sees clean async state updates.
    Promise.resolve().then(() => {
      if (active) setLoading(true);
    });
    loadCatalogIndex()
      .then((fresh) => {
        if (active && Array.isArray(fresh)) setLazyEntries(fresh);
      })
      .catch(() => {
        /* Navigation commands remain fully usable if catalog index fails to load */
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, catalogEntries, lazyEntries]);

  const handleClose = useCallback(() => {
    setQuery('');
    setActiveIndex(0);
    onClose();
  }, [onClose]);

  const allNavRecords = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; label: string; href: string; desc: string; keywords: string }[] = [];
    for (const g of navGroups) {
      for (const item of g.items) {
        if (seen.has(item.href)) continue;
        seen.add(item.href);
        out.push({
          id: `nav-${item.id}`,
          label: item.label,
          href: item.href,
          desc: item.description ?? g.heading,
          keywords: [item.label, item.href, g.heading, item.description ?? '', ...(item.keywords ?? [])]
            .join(' ')
            .toLowerCase(),
        });
      }
    }
    for (const extra of APP_EXTRA_COMMAND_ITEMS) {
      if (seen.has(extra.href)) continue;
      seen.add(extra.href);
      out.push({
        id: `nav-${extra.id}`,
        label: extra.label,
        href: extra.href,
        desc: extra.description ?? 'PromptBill',
        keywords: [extra.label, extra.href, extra.description ?? ''].join(' ').toLowerCase(),
      });
    }
    return out;
  }, [navGroups]);

  const results = useMemo<CommandSearchItem[]>(() => {
    const q = query.trim().toLowerCase();

    const navMatches = q
      ? allNavRecords.filter((n) => n.keywords.includes(q)).slice(0, 6)
      : allNavRecords.slice(0, 6);

    const navItems: CommandSearchItem[] = navMatches.map((n) => ({
      id: n.id,
      group: 'Navigation',
      title: n.label,
      subtitle: n.desc,
      href: n.href,
      meta: n.href,
    }));

    const pool = effectiveEntries as CatalogIndexEntry[];
    let modelItems: CommandSearchItem[] = [];

    if (!q) {
      modelItems = pool.slice(0, 5).map((item) => {
        const badge = getModelStatusBadge(item);
        return {
          id: `model-${item.slug}`,
          group: 'Models',
          title: item.name ?? item.slug,
          subtitle: `${item.provider ?? 'Model'} · In ${fmtRateShort(item.inputPer1M)} / Out ${fmtRateShort(item.outputPer1M)}`,
          href: `/models/${item.slug}`,
          badgeLabel: badge?.label,
          badgeTone: badge?.label === 'Active' ? 'verified' : badge?.label === 'Deprecated' ? 'danger' : 'neutral',
        };
      });
    } else {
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
          return { item, score, matchedAlias, badge };
        })
        .filter((e) => e.score > 0)
        .sort((a, b) => b.score - a.score);

      const keeperByAlias = new Map<string, string>();
      for (const e of scored) {
        if (e.matchedAlias && !keeperByAlias.has(e.matchedAlias.slug)) {
          keeperByAlias.set(e.matchedAlias.slug, e.item.slug);
        }
      }
      const present = new Set(scored.map((e) => e.item.slug));
      const deduped = scored.filter((e) => {
        const keeper = keeperByAlias.get(e.item.slug);
        return !(keeper && keeper !== e.item.slug && present.has(keeper));
      });

      modelItems = deduped.slice(0, 8).map(({ item, matchedAlias, badge }) => ({
        id: `model-${item.slug}`,
        group: 'Models',
        title: item.name ?? item.slug,
        subtitle: matchedAlias
          ? `${item.provider ?? 'Model'} · Alias: ${matchedAlias.name ?? matchedAlias.slug}`
          : `${item.provider ?? 'Model'} · In ${fmtRateShort(item.inputPer1M)} / Out ${fmtRateShort(item.outputPer1M)}`,
        href: `/models/${item.slug}`,
        badgeLabel: badge?.label,
        badgeTone: badge?.label === 'Active' ? 'verified' : badge?.label === 'Deprecated' ? 'danger' : 'neutral',
      }));
    }

    return [...navItems, ...modelItems];
  }, [query, allNavRecords, effectiveEntries]);

  const safeActiveIndex = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);

  const selectItem = useCallback(
    (item: CommandSearchItem, event?: React.MouseEvent<HTMLElement>) => {
      handleClose();
      if (onNavigate) {
        onNavigate(item.href, event);
      } else if (typeof window !== 'undefined') {
        window.location.assign(item.href);
      }
    },
    [handleClose, onNavigate],
  );

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length > 0) setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length > 0) setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && safeActiveIndex >= 0 && results[safeActiveIndex]) {
      e.preventDefault();
      selectItem(results[safeActiveIndex]);
    }
  };

  const navSection = results.filter((r) => r.group === 'Navigation');
  const modelSection = results.filter((r) => r.group === 'Models');

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      ariaLabel="Search workspace and models"
      initialFocusRef={inputRef}
      returnFocusRef={returnFocusRef}
      className="max-w-xl overflow-hidden p-0"
    >
      <div
        className="flex items-center gap-3 px-4 py-3"
        style={{ borderBottom: '1px solid var(--pb-border)' }}
      >
        <Search size={17} aria-hidden="true" style={{ color: 'var(--pb-ink-muted)', flexShrink: 0 }} />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-activedescendant={safeActiveIndex >= 0 ? results[safeActiveIndex]?.id : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onInputKeyDown}
          placeholder="Search pages, tools, providers, or models..."
          className="w-full border-0 bg-transparent text-[14px] focus:outline-none"
          style={{ color: 'var(--pb-ink)' }}
        />
        <kbd
          className="pb-mono hidden shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline"
          style={{
            backgroundColor: 'var(--pb-surface-subtle)',
            border: '1px solid var(--pb-border)',
            color: 'var(--pb-ink-muted)',
          }}
        >
          ESC
        </kbd>
      </div>

      <div id={listboxId} role="listbox" aria-label="Search results" className="pb-command-list p-2">
        {results.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px]" style={{ color: 'var(--pb-ink-muted)' }}>
            {loading ? 'Loading model catalog index…' : `No pages or models matching "${query}".`}
          </div>
        ) : (
          <div className="space-y-3">
            {navSection.length > 0 && (
              <div>
                <p
                  className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: 'var(--pb-ink-muted)' }}
                >
                  Workspace &amp; Pages
                </p>
                <div className="space-y-0.5">
                  {navSection.map((item) => {
                    const idx = results.indexOf(item);
                    const active = idx === safeActiveIndex;
                    return (
                      <button
                        key={item.id}
                        id={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        data-active={active ? 'true' : 'false'}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={(e) => selectItem(item, e)}
                        className="pb-command-item"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Compass size={15} aria-hidden="true" style={{ color: 'var(--pb-accent-text)', flexShrink: 0 }} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold">{item.title}</span>
                            <span className="block truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                              {item.subtitle}
                            </span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="pb-mono hidden text-[11px] sm:inline" style={{ color: 'var(--pb-ink-muted)' }}>
                            {item.meta}
                          </span>
                          <ArrowRight size={13} aria-hidden="true" style={{ color: 'var(--pb-ink-muted)' }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {modelSection.length > 0 && (
              <div>
                <p
                  className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: 'var(--pb-ink-muted)' }}
                >
                  Models Catalog {loading ? '(loading…)' : ''}
                </p>
                <div className="space-y-0.5">
                  {modelSection.map((item) => {
                    const idx = results.indexOf(item);
                    const active = idx === safeActiveIndex;
                    return (
                      <button
                        key={item.id}
                        id={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        data-active={active ? 'true' : 'false'}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={(e) => selectItem(item, e)}
                        className="pb-command-item"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Cpu size={15} aria-hidden="true" style={{ color: 'var(--pb-ink-muted)', flexShrink: 0 }} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold">{item.title}</span>
                            <span className="pb-mono block truncate text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                              {item.subtitle}
                            </span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          {item.badgeLabel && (
                            <Badge variant={item.badgeTone ?? 'neutral'}>{item.badgeLabel}</Badge>
                          )}
                          <ArrowRight size={13} aria-hidden="true" style={{ color: 'var(--pb-ink-muted)' }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className="flex items-center justify-between gap-3 px-4 py-2.5 text-[11px]"
        style={{
          borderTop: '1px solid var(--pb-border)',
          backgroundColor: 'var(--pb-surface-subtle)',
          color: 'var(--pb-ink-muted)',
        }}
      >
        <span className="flex items-center gap-3">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </span>
        <span className="pb-mono">{effectiveEntries.length} models indexed</span>
      </div>
    </Dialog>
  );
}
