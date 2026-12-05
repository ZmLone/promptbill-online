'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, ArrowUpRight } from 'lucide-react';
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

export interface HeroPreviewRow {
  id: string;
  slug: string;
  name: string;
  provider: string;
  providerSlug?: string;
  inputPer1M: string;
  outputPer1M: string;
  pillBg: string;
  pillText: string;
}

export function HeroSearchAndPreview({
  totalModels,
  searchItems,
  previewRows,
}: {
  totalModels: number;
  searchItems: HeroSearchItem[];
  previewRows: HeroPreviewRow[];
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
          item.hosts.some((h) => h.toLowerCase().includes(q))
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
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0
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
    <div className="w-full flex flex-col items-center">
      {/* Centered ⌘K Search Input */}
      <div ref={containerRef} className="relative w-full max-w-[490px] mx-auto z-20">
        <div
          onClick={() => {
            inputRef.current?.focus();
            setOpen(true);
          }}
          className="flex items-center justify-between gap-2.5 h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3.5 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.08)] focus-within:border-emerald-500/70 focus-within:ring-4 focus-within:ring-emerald-500/10 transition-all cursor-text"
        >
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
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
            placeholder={`Search ${totalModels} models, endpoints...`}
            aria-label={`Search ${totalModels} models and endpoints`}
            className="w-full bg-transparent text-[13.5px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-500 shrink-0 select-none">
            ⌘K
          </kbd>
        </div>

        {/* Instant Dropdown Results */}
        {open && (
          <div className="absolute left-0 right-0 mt-2 rounded-2xl border border-slate-200/95 bg-white/98 backdrop-blur-md shadow-xl overflow-hidden text-left">
            {matches.length > 0 ? (
              <ul className="divide-y divide-slate-100 max-h-[300px] overflow-y-auto">
                {matches.map((item, idx) => (
                  <li key={item.id}>
                    <Link
                      href={`/models/${item.slug}`}
                      onClick={() => setOpen(false)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                        idx === activeIndex ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProviderLogo
                          provider={item.provider}
                          providerSlug={item.providerSlug}
                          modelId={item.id}
                          modelName={item.name}
                          modelSlug={item.slug}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-950 truncate">{item.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.provider}
                            {item.hosts.length > 0 ? ` · ${item.hosts.slice(0, 2).join(', ')}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] font-semibold text-slate-800">
                        <span>{item.inputPer1M}</span>
                        <span className="text-slate-300">/</span>
                        <span>{item.outputPer1M}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-4 text-xs text-slate-500 text-center">
                No matching models for &ldquo;{query}&rdquo;.
              </div>
            )}
            <div className="border-t border-slate-100 bg-slate-50/80 px-3.5 py-2 flex items-center justify-between text-[11px] font-semibold">
              <Link
                href={query.trim() ? `/models?q=${encodeURIComponent(query.trim())}` : '/models'}
                onClick={() => setOpen(false)}
                className="text-emerald-900 hover:underline"
              >
                Browse all {totalModels} models →
              </Link>
              <Link
                href="/pricing"
                onClick={() => setOpen(false)}
                className="text-slate-600 hover:text-slate-950"
              >
                Full pricing table
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Three Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-3.5">
        <Link
          href="/pricing"
          className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded-full bg-slate-950 px-5 text-[13px] font-semibold text-white shadow-xs hover:bg-slate-800 transition-colors"
        >
          <span>Explore Token Rates</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          href="/leaderboard"
          className="inline-flex h-[38px] items-center justify-center rounded-full border border-slate-300 bg-white/90 px-5 text-[13px] font-semibold text-slate-900 hover:bg-white transition-colors"
        >
          Benchmark Leaderboard
        </Link>
        <Link
          href="/compare"
          className="inline-flex h-[38px] items-center justify-center rounded-full px-3 text-[13px] font-semibold text-slate-800 hover:text-slate-950 transition-colors"
        >
          Compare Models →
        </Link>
      </div>

      {/* Floating Mini Rate Preview Table Card — Compact Height to Keep Telemetry Strip Above the Fold */}
      <div className="mt-4 w-full max-w-[490px] mx-auto rounded-2xl border border-slate-200/80 bg-white/80 backdrop-blur-md shadow-[0_12px_30px_-10px_rgba(15,23,42,0.12)] overflow-x-auto text-left">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/70 text-[11px] font-bold text-slate-800">
              <th scope="col" className="py-1.5 pl-4 pr-2 text-left whitespace-nowrap">
                Model
              </th>
              <th scope="col" className="py-1.5 px-2 text-left whitespace-nowrap">
                Provider
              </th>
              <th scope="col" className="py-1.5 px-2 text-right whitespace-nowrap">
                Input/1M
              </th>
              <th scope="col" className="py-1.5 pl-2 pr-4 text-right whitespace-nowrap">
                Output/1M
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/60">
            {previewRows.map((row) => (
              <tr
                key={row.id}
                className="hover:bg-white/60 transition-colors"
              >
                <td className="py-1.5 pl-4 pr-2 whitespace-nowrap">
                  <Link
                    href={`/models/${row.slug}`}
                    className="inline-flex items-center gap-2 font-semibold text-slate-900 hover:text-emerald-900"
                  >
                    <ProviderLogo
                      provider={row.provider}
                      providerSlug={row.providerSlug}
                      modelId={row.id}
                      modelName={row.name}
                      modelSlug={row.slug}
                      size="xs"
                    />
                    <span className="truncate max-w-[140px]">{row.name}</span>
                  </Link>
                </td>
                <td className="py-1.5 px-2 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${row.pillBg} ${row.pillText}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75 shrink-0" />
                    <span className="truncate max-w-[125px]">{row.name}</span>
                  </span>
                </td>
                <td className="py-1.5 px-2 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                  {row.inputPer1M}
                </td>
                <td className="py-1.5 pl-2 pr-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                  {row.outputPer1M}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
