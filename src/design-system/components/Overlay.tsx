'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

export interface DropdownItem {
  label: string;
  description?: string;
  href?: string;
  onSelect?: () => void;
  disabled?: boolean;
}

export interface DropdownMenuProps {
  label: string;
  items: DropdownItem[];
  align?: 'left' | 'right';
  triggerClassName?: string;
}

export function DropdownMenu({ label, items, align = 'left', triggerClassName }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={['pb-btn-ghost', triggerClassName].filter(Boolean).join(' ')}
        style={open ? { backgroundColor: 'var(--pb-surface-hover)', color: 'var(--pb-ink)' } : undefined}
      >
        <span>{label}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 160ms ease' }}
        />
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          className={[
            'pb-pop pb-popover-surface absolute top-full mt-2 w-64 max-w-[calc(100vw-2rem)] p-2',
            align === 'right' ? 'right-0' : 'left-0',
          ].join(' ')}
          style={{ zIndex: 'var(--pb-z-dropdown)' }}
        >
          {items.map((item) => {
            const cls =
              'block w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-[var(--pb-surface-subtle)] disabled:opacity-50';
            if (item.href && !item.disabled) {
              return (
                <Link
                  key={item.label}
                  role="menuitem"
                  prefetch={false}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  <span className="block text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                    {item.label}
                  </span>
                  {item.description && (
                    <span className="mt-0.5 block text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                      {item.description}
                    </span>
                  )}
                </Link>
              );
            }
            return (
              <button
                key={item.label}
                role="menuitem"
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  item.onSelect?.();
                  setOpen(false);
                }}
                className={cls}
              >
                <span className="block text-[13px] font-semibold" style={{ color: 'var(--pb-ink)' }}>
                  {item.label}
                </span>
                {item.description && (
                  <span className="mt-0.5 block text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
                    {item.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface PopoverProps {
  triggerLabel: string;
  align?: 'left' | 'right';
  children: React.ReactNode;
}

export function Popover({ triggerLabel, align = 'left', children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="pb-btn-secondary pb-btn-sm"
      >
        {triggerLabel}
      </button>
      {open && (
        <div
          className={[
            'pb-pop pb-popover-surface absolute top-full mt-2 w-72 max-w-[calc(100vw-2rem)] p-4',
            align === 'right' ? 'right-0' : 'left-0',
          ].join(' ')}
          style={{ zIndex: 'var(--pb-z-dropdown)' }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export interface TooltipProps {
  content: string;
  placement?: 'top' | 'right';
  disabled?: boolean;
  children: React.ReactElement<{ 'aria-describedby'?: string }>;
}

export function Tooltip({ content, placement = 'top', disabled = false, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const id = useId();

  const show = () => {
    if (disabled || !content) return;
    if (placement === 'right' && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setCoords({
        top: rect.top + rect.height / 2,
        left: rect.right + 10,
      });
    }
    setVisible(true);
  };

  const hide = () => {
    setVisible(false);
    setCoords(null);
  };

  if (disabled || !content) {
    return children;
  }

  const fixedStyle: React.CSSProperties | undefined =
    placement === 'right' && coords
      ? {
          position: 'fixed',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          transform: 'translateY(-50%)',
          whiteSpace: 'nowrap',
          maxWidth: 'none',
          zIndex: 'var(--pb-z-tooltip)',
        }
      : undefined;

  return (
    <span
      ref={anchorRef}
      className={placement === 'right' ? 'relative flex w-full' : 'relative inline-flex'}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === 'Escape') hide();
      }}
    >
      {React.cloneElement(children, {
        'aria-describedby': visible ? id : children.props['aria-describedby'],
      })}
      {visible && (
        <span
          id={id}
          role="tooltip"
          className={
            placement === 'right'
              ? 'pb-tooltip'
              : 'pb-tooltip bottom-full left-1/2 mb-1.5 -translate-x-1/2'
          }
          style={fixedStyle}
        >
          {content}
        </span>
      )}
    </span>
  );
}
