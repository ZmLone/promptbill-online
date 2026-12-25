'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({
  items,
  className,
  onNavigate,
}: {
  items: BreadcrumbItem[];
  className?: string;
  onNavigate?: (href: string, event: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <nav aria-label="Breadcrumb" className={['min-w-0', className].filter(Boolean).join(' ')}>
      <ol className="flex min-w-0 items-center gap-1 overflow-hidden text-[12px]" style={{ color: 'var(--pb-ink-muted)' }}>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const isMiddle = items.length > 2 && idx > 0 && !isLast;
          return (
            <li
              key={`${item.label}-${idx}`}
              className={[
                isMiddle ? 'hidden sm:inline-flex' : 'inline-flex',
                'min-w-0 items-center gap-1',
                isLast ? 'truncate' : 'shrink-0',
              ].join(' ')}
            >
              {idx > 0 && (
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  className="shrink-0"
                  style={{ opacity: 0.65 }}
                />
              )}
              {item.href && !isLast ? (
                <Link
                  prefetch={false}
                  href={item.href}
                  onClick={onNavigate ? (e) => onNavigate(item.href!, e) : undefined}
                  className="shrink-0 whitespace-nowrap rounded px-1 py-0.5 hover:text-[var(--pb-ink)] hover:underline"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className="truncate px-1 py-0.5 font-medium"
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
