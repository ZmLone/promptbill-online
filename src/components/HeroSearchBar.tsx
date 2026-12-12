'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { ProviderLogo } from './ProviderLogo';

export interface HeroSearchItem {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug?: string;
  hosts: string[];
  inputPer1M: string;
  outputPer1M: string;
}

export function HeroSearchBar({
  totalModels,
  searchItems,
}: {
  totalModels: number;
  searchItems: HeroSearchItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return searchItems.slice(0, 6);
    return searchItems
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.provider.toLowerCase().includes(q) ||
          item.slug.toLowerCase().includes(q) ||
          item.hosts.some((h) => h.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [query, searchItems]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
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
      if (matches[activeIndex]) {
        setOpen(false);
        router.push(`/models/${matches[activeIndex].slug}`);
      } else if (query.trim()) {
        setOpen(false);
        router.push(`/models?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative z-20 mx-auto w-full max-w-[560px]">
      <div
        onClick={() => {
          inputRef.current?.focus();
          setOpen(true);
        }}
        className="flex h-11 cursor-text items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-3.5 shadow-sm transition-all focus-within:border-emerald-700 focus-within:ring-4 focus-within:ring-emerald-700/10"
      >
        <Search className="h-4 w-4 shrink-0 text-slate-500" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={`Search ${totalModels} models, providers, endpoints…`}
          aria-label={`Search ${totalModels} models and endpoints`}
          className="w-full bg-transparent text-sm font-medium text-slate-950 placeholder:text-slate-500 focus:outline-none"
        />
        <kbd className="inline-flex shrink-0 select-none items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-500">
          ⌘K
        </kbd>
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full mt-2 overflow-hidden rounded-xl border border-slate-300 bg-white text-left shadow-xl">
          {matches.length > 0 ? (
            <ul className="max-h-[300px] divide-y divide-slate-100 overflow-y-auto">
              {matches.map((item, idx) => (
                <li key={item.id}>
                  <Link
                    href={`/models/${item.slug}`}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                      idx === activeIndex ? 'bg-emerald-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProviderLogo
                        provider={item.provider}
                        providerSlug={item.providerSlug}
                        modelId={item.id}
                        modelName={item.name}
                        modelSlug={item.slug}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-bold text-slate-950">{item.name}</div>
                        <div className="truncate text-[11px] text-slate-600">
                          {item.provider}
                          {item.hosts.length > 0 ? ` · ${item.hosts.slice(0, 2).join(', ')}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold text-slate-800">
                      <span>{item.inputPer1M}</span>
                      <span className="text-slate-300">/</span>
                      <span>{item.outputPer1M}</span>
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
            <Link
              href={query.trim() ? `/models?q=${encodeURIComponent(query.trim())}` : '/models'}
              onClick={() => setOpen(false)}
              className="text-emerald-900 hover:underline"
            >
              Browse all {totalModels} models →
            </Link>
            <Link href="/pricing" onClick={() => setOpen(false)} className="text-slate-600 hover:text-slate-950">
              Full pricing table
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
