'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import {
  findMatchedAlias,
  getModelStatusBadge,
  loadCatalogIndex,
  type CatalogIndexEntry,
} from '../lib/catalogClient';
import { formatCurrency } from '../lib/pricingEngine';
import { ModelStatusBadge } from './ModelStatusBadge';
import { LazyProviderLogo as ProviderLogo } from './LazyProviderLogo';

function fmtRate(val: number | null | undefined): string {
  return typeof val === 'number' && Number.isFinite(val) ? formatCurrency(val) : 'N/A';
}

/**
 * Compact header search. Fetches the slim /data/models-index.json index
 * lazily on first focus/query (via catalogClient) — never imports
 * src/data/models.json into the client bundle.
 */
export function HeaderSearchBar({
  className = '',
  onNavigate,
}: {
  className?: string;
  /** Called when a result is chosen (e.g. close the mobile drawer). */
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [entries, setEntries] = useState<CatalogIndexEntry[] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ensureLoaded = useCallback(() => {
    if (entries) return;
    loadCatalogIndex()
      .then((fresh) => {
        if (Array.isArray(fresh)) setEntries(fresh);
      })
      .catch(() => {
        /* full catalog remains available at /models */
      });
  }, [entries]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!containerRef.current?.getClientRects().length) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
        ensureLoaded();
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const handleClickOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    // pointerdown (not mousedown) so taps on touch screens close the
    // dropdown immediately instead of after the synthetic mouse delay.
    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [ensureLoaded]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = entries ?? [];
    if (!q) return pool.slice(0, 6).map((item) => ({ item, matchedAlias: null }));
    // Every lifecycle status is searchable; a status word (deprecated,
    // retired, superseded, preview, legacy) matches its badge label too.
    // Canonical aliases are searchable too: when the query only hits an
    // alias name/slug/openrouterId, the keeper card matches and is captioned
    // "Alias: <matched-alias>", and the alias record's own result is dropped
    // so the same canonical model never appears twice.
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
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);
    const keeperSlugByAliasSlug = new Map<string, string>();
    for (const entry of scored) {
      if (entry.matchedAlias && !keeperSlugByAliasSlug.has(entry.matchedAlias.slug)) {
        keeperSlugByAliasSlug.set(entry.matchedAlias.slug, entry.item.slug);
      }
    }
    const presentSlugs = new Set(scored.map((entry) => entry.item.slug));
    const deduped = scored.filter((entry) => {
      const keeperSlug = keeperSlugByAliasSlug.get(entry.item.slug);
      return !(keeperSlug && keeperSlug !== entry.item.slug && presentSlugs.has(keeperSlug));
    });
    return deduped.slice(0, 8).map((entry) => ({
      item: entry.item,
      matchedAlias: entry.matchedAlias,
    }));
  }, [query, entries]);

  // Resetting the highlight on query change happens in the change handler
  // (below), not in an effect — keyboard navigation remains the only other
  // writer of activeIndex.
  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      ensureLoaded();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (matches.length > 0 ? (prev + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setOpen(false);
      onNavigate?.();
      if (matches[activeIndex]) {
        router.push(`/models/${matches[activeIndex].item.slug}`);
      } else if (query.trim()) {
        router.push(`/models?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  return (
    <div ref={containerRef} data-search-open={open} className={`relative ${className}`}>
      <div
        onClick={() => {
          inputRef.current?.focus();
          setOpen(true);
          ensureLoaded();
        }}
        className="flex h-10 cursor-text items-center gap-2 rounded-full border border-slate-200 bg-white/85 px-3.5 shadow-2xs transition-all duration-200 hover:border-slate-300 focus-within:border-emerald-700 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-700/10"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            setOpen(true);
            ensureLoaded();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setOpen(true);
            ensureLoaded();
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search models…"
          aria-label="Search models"
          className="w-full min-w-0 bg-transparent text-[13px] font-medium text-slate-950 placeholder:text-slate-500 focus:outline-none"
        />
        {open && (
          <button type="button" aria-label="Close search" className="size-10 shrink-0 text-xl lg:hidden"
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
              inputRef.current?.blur();
            }}>×</button>
        )}
        <span className="hidden shrink-0 items-center gap-1 lg:inline-flex" aria-hidden="true">
          <kbd className="select-none rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:hidden">Ctrl K</kbd>
          <kbd className="hidden select-none rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:inline-flex">⌘K</kbd>
        </span>
      </div>

      {open && (
        <div className="menu-pop-in absolute right-0 top-full z-50 mt-2 w-[min(420px,92vw)] overflow-hidden rounded-xl border border-slate-300 bg-white text-left shadow-xl ring-1 ring-slate-950/5">
          {!entries ? (
            <div className="px-4 py-4 text-center text-xs text-slate-600">Loading catalog…</div>
          ) : matches.length > 0 ? (
            <ul className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto">
              {matches.map(({ item, matchedAlias }, idx) => (
                <li key={item.id}>
                  <Link prefetch={false}
                    href={`/models/${item.slug}`}
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`flex min-h-[44px] touch-manipulation items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                      idx === activeIndex ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProviderLogo
                        provider={item.provider ?? ''}
                        providerSlug={item.providerSlug ?? undefined}
                        modelId={item.id}
                        modelName={item.name ?? ''}
                        modelSlug={item.slug}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-bold text-slate-950">
                            {item.name ?? item.slug}
                          </span>
                          <ModelStatusBadge record={item} />
                        </div>
                        <div className="truncate text-[11px] text-slate-600">
                          {item.provider ?? 'Unknown'}
                        </div>
                        {matchedAlias ? (
                          <div className="truncate text-[11px] font-medium text-emerald-800">
                            Alias: {matchedAlias.name ?? matchedAlias.slug}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold text-slate-800">
                      <span>{fmtRate(item.inputPer1M)}</span>
                      <span className="text-slate-600">/</span>
                      <span>{fmtRate(item.outputPer1M)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-4 text-center text-xs text-slate-600">
              No matching models for &ldquo;{query}&rdquo;.
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold">
            <Link prefetch={false}
              href={query.trim() ? `/models?q=${encodeURIComponent(query.trim())}` : '/models'}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="inline-flex min-h-[40px] touch-manipulation items-center text-emerald-900 hover:underline"
            >
              Browse all models →
            </Link>
            <Link prefetch={false}
              href="/pricing"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="inline-flex min-h-[40px] touch-manipulation items-center text-slate-600 hover:text-slate-950"
            >
              Full pricing table
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
