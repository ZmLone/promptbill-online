'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items, className }: { items: BreadcrumbItem[]; className?: string }) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight size={12} aria-hidden="true" style={{ opacity: 0.65 }} />}
              {item.href && !isLast ? (
                <Link prefetch={false} href={item.href} className="rounded px-1 py-0.5 hover:text-[var(--pb-ink)] hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className="px-1 py-0.5 font-medium"
                  style={{ color: isLast ? 'var(--pb-ink)' : 'var(--pb-ink-muted)' }}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  summary?: string;
}

export function Pagination({ page, totalPages, onPageChange, summary }: PaginationProps) {
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.max(1, Math.min(page, safeTotal));
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="pb-mono text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
        {summary ?? `Page ${safePage} of ${safeTotal}`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="pb-btn-secondary pb-btn-sm"
        >
          <ChevronLeft size={14} aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          disabled={safePage >= safeTotal}
          onClick={() => onPageChange(safePage + 1)}
          className="pb-btn-secondary pb-btn-sm"
        >
          Next
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
