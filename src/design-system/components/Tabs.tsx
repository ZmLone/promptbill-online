'use client';

import React, { useRef } from 'react';

export interface TabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  label: string;
  options: TabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export function Tabs<T extends string>({ label, options, value, onChange, className }: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = options.map((opt, idx) => (!opt.disabled ? idx : -1)).filter((i) => i >= 0);

  const moveFocus = (targetIndex: number) => {
    const opt = options[targetIndex];
    if (!opt || opt.disabled) return;
    onChange(opt.id);
    refs.current[targetIndex]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className={['pb-tablist', className].filter(Boolean).join(' ')}>
      {options.map((opt, idx) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={opt.disabled}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => {
              if (!enabled.length) return;
              const pos = enabled.indexOf(idx);
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                moveFocus(enabled[(pos + 1) % enabled.length]);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                moveFocus(enabled[(pos - 1 + enabled.length) % enabled.length]);
              } else if (e.key === 'Home') {
                e.preventDefault();
                moveFocus(enabled[0]);
              } else if (e.key === 'End') {
                e.preventDefault();
                moveFocus(enabled[enabled.length - 1]);
              }
            }}
            className="pb-tab"
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface SegmentedControlProps<T extends string> {
  label: string;
  options: TabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  className,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={['pb-tablist', className].filter(Boolean).join(' ')}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          aria-pressed={opt.id === value}
          disabled={opt.disabled}
          onClick={() => onChange(opt.id)}
          className={['pb-tab', size === 'sm' ? 'text-[12px]' : ''].filter(Boolean).join(' ')}
          style={size === 'sm' ? { minHeight: '30px', paddingInline: '0.625rem' } : undefined}
        >
          {opt.icon}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface FilterChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active: boolean;
}

export function FilterChip({ active, className, type = 'button', ...props }: FilterChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={['pb-chip', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function FilterBar({
  label = 'Filters',
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={['flex flex-wrap items-center gap-1.5', className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}
