'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export interface DataTableContainerProps {
  label: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible horizontal scroll container for analytical data tables.
 * Adds edge fade shadows dynamically only when the table actually overflows,
 * and keeps the region keyboard-focusable so keyboard users can scroll sideways.
 */
export function DataTableContainer({ label, className, children }: DataTableContainerProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflowLeft, setOverflowLeft] = useState(false);
  const [overflowRight, setOverflowRight] = useState(false);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setOverflowLeft(el.scrollLeft > 2);
    setOverflowRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    measure();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const isScrollable = overflowLeft || overflowRight;

  return (
    <div
      className={['pb-card pb-scroll-region overflow-hidden', className].filter(Boolean).join(' ')}
      data-overflow-left={overflowLeft ? 'true' : 'false'}
      data-overflow-right={overflowRight ? 'true' : 'false'}
    >
      <div
        ref={scrollerRef}
        role="region"
        aria-label={label}
        tabIndex={isScrollable ? 0 : undefined}
        onScroll={measure}
        className="pb-scroll-x"
      >
        {children}
      </div>
      {isScrollable && (
        <p
          className="border-t px-3 py-1.5 text-center text-[11px]"
          style={{
            borderColor: 'var(--pb-border-hairline)',
            color: 'var(--pb-ink-muted)',
            backgroundColor: 'var(--pb-surface-subtle)',
          }}
        >
          Scroll horizontally to view all columns →
        </p>
      )}
    </div>
  );
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={['pb-table', className].filter(Boolean).join(' ')} {...props} />;
}

export function TableHead(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TableBody(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />;
}

export function TableRow(props: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...props} />;
}

export type SortDirection = 'asc' | 'desc' | 'none';

export interface TableHeaderCellProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  sortDirection?: SortDirection;
  onSort?: () => void;
}

export function TableHeaderCell({
  sortDirection,
  onSort,
  scope = 'col',
  className,
  children,
  ...props
}: TableHeaderCellProps) {
  const ariaSort =
    sortDirection === 'asc'
      ? 'ascending'
      : sortDirection === 'desc'
        ? 'descending'
        : sortDirection === 'none'
          ? 'none'
          : undefined;

  return (
    <th scope={scope} aria-sort={ariaSort} className={className} {...props}>
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className="inline-flex items-center gap-1 rounded uppercase tracking-[0.06em] hover:text-[var(--pb-ink)]"
          style={{ font: 'inherit', color: 'inherit' }}
        >
          <span>{children}</span>
          {sortDirection === 'asc' ? (
            <ArrowUp size={12} aria-hidden="true" />
          ) : sortDirection === 'desc' ? (
            <ArrowDown size={12} aria-hidden="true" />
          ) : (
            <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: 0.65 }} />
          )}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function TableCell(props: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...props} />;
}
