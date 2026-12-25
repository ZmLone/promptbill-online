'use client';

import React, { forwardRef, useId } from 'react';
import { Search, X } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, className, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = hint || error ? `${inputId}-desc` : undefined;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={descId}
        className={['pb-input', error ? 'pb-input-error' : '', className].filter(Boolean).join(' ')}
        {...props}
      />
      {(error || hint) && (
        <p id={descId} className="text-[11px]" style={{ color: error ? 'var(--pb-danger)' : 'var(--pb-ink-muted)' }}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  onClear?: () => void;
  label?: string;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onClear, label = 'Search', className, ...props },
  ref,
) {
  const hasValue = typeof value === 'string' && value.length > 0;
  return (
    <div className={['relative flex items-center', className].filter(Boolean).join(' ')}>
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3"
        style={{ color: 'var(--pb-ink-muted)' }}
      />
      <input
        ref={ref}
        type="search"
        value={value}
        aria-label={props['aria-label'] ?? label}
        className="pb-input pb-input-search"
        {...props}
      />
      {hasValue && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="pb-icon-btn pb-icon-btn-ghost absolute right-1 h-8 w-8"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  options: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, options, id, className, ...props },
  ref,
) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
          {label}
        </label>
      )}
      <select ref={ref} id={selectId} className={['pb-select', className].filter(Boolean).join(' ')} {...props}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
      {hint && (
        <p className="text-[11px]" style={{ color: 'var(--pb-ink-muted)' }}>
          {hint}
        </p>
      )}
    </div>
  );
});

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export function Checkbox({ label, description, id, className, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <label htmlFor={inputId} className={['flex cursor-pointer items-start gap-2.5', props.disabled ? 'opacity-55 cursor-not-allowed' : '', className].filter(Boolean).join(' ')}>
      <input id={inputId} type="checkbox" className="pb-checkbox mt-0.5" {...props} />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium leading-snug" style={{ color: 'var(--pb-ink)' }}>
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

export interface RadioGroupProps {
  name: string;
  legend: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; description?: string; disabled?: boolean }[];
}

export function RadioGroup({ name, legend, value, onChange, options }: RadioGroupProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[12px] font-medium" style={{ color: 'var(--pb-ink-secondary)' }}>
        {legend}
      </legend>
      <div className="space-y-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={['flex cursor-pointer items-start gap-2.5', opt.disabled ? 'opacity-55 cursor-not-allowed' : '']
              .filter(Boolean)
              .join(' ')}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              disabled={opt.disabled}
              onChange={() => onChange(opt.value)}
              className="pb-radio mt-0.5"
            />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-snug" style={{ color: 'var(--pb-ink)' }}>
                {opt.label}
              </span>
              {opt.description && (
                <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
                  {opt.description}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, description, disabled = false }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className={disabled ? 'opacity-55' : 'cursor-pointer'}>
        <span className="block text-[13px] font-medium leading-snug" style={{ color: 'var(--pb-ink)' }}>
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: 'var(--pb-ink-muted)' }}>
            {description}
          </span>
        )}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="pb-switch"
      >
        <span className="pb-switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

export interface RangeSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueLabel: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function RangeSlider({ label, value, min, max, step = 1, valueLabel, onChange, disabled = false }: RangeSliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-[12px]" style={{ color: 'var(--pb-ink-secondary)' }}>
        <span>{label}</span>
        <strong className="pb-mono font-semibold" style={{ color: 'var(--pb-ink)' }}>
          {valueLabel}
        </strong>
      </span>
      <input
        type="range"
        className="pb-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={valueLabel}
        style={{ ['--pb-progress' as string]: `${Math.max(0, Math.min(100, pct)).toFixed(1)}%` }}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
      />
    </label>
  );
}
