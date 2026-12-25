'use client';

import React, { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Pure helper returning visible, keyboard-focusable elements inside a container. */
export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && el.getClientRects().length > 0,
  );
}

/** Pure focus-trap index helper (exported for unit tests). */
export function getNextTrappedFocusIndex(currentIndex: number, count: number, shiftKey: boolean): number {
  if (count <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= count) {
    return shiftKey ? count - 1 : 0;
  }
  if (shiftKey) {
    return currentIndex === 0 ? count - 1 : currentIndex - 1;
  }
  return currentIndex === count - 1 ? 0 : currentIndex + 1;
}

/**
 * Shared accessible modal hook:
 * - Moves focus into the dialog on open (initialFocusRef or first focusable control)
 * - Traps Tab / Shift+Tab strictly within dialogRef
 * - Marks background `[data-pb-inert-target]` elements `inert` + `aria-hidden="true"`
 * - Locks body scroll while open
 * - Closes on Escape and reliably restores focus to returnFocusRef or prior activeElement
 */
function useModalBehavior({
  open,
  onClose,
  dialogRef,
  initialFocusRef,
  returnFocusRef,
}: {
  open: boolean;
  onClose: () => void;
  dialogRef: React.RefObject<HTMLDivElement | null>;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const onCloseRef = useRef(onClose);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousFocusRef.current = previouslyFocused;
    const capturedReturnTarget = returnFocusRef?.current ?? null;

    // Make background content inert so Tab / screen readers / clicks cannot escape the modal
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-pb-inert-target="true"]')).filter(
      (el) => !dialogRef.current?.contains(el),
    );
    const savedStates = targets.map((el) => ({
      el,
      hadInert: el.hasAttribute('inert'),
      prevAriaHidden: el.getAttribute('aria-hidden'),
    }));
    for (const el of targets) {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus transfer into the modal on next animation frame
    const rafId = requestAnimationFrame(() => {
      const explicitTarget = initialFocusRef?.current;
      if (explicitTarget && dialogRef.current?.contains(explicitTarget)) {
        explicitTarget.focus();
        return;
      }
      const focusables = getFocusableElements(dialogRef.current);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const container = dialogRef.current;
      if (!container) return;
      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        e.preventDefault();
        container.focus();
        return;
      }
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const currentIndex = active ? focusables.indexOf(active) : -1;
      const nextIndex = getNextTrappedFocusIndex(currentIndex, focusables.length, e.shiftKey);
      if (nextIndex >= 0) {
        e.preventDefault();
        focusables[nextIndex].focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      for (const state of savedStates) {
        if (!state.hadInert) state.el.removeAttribute('inert');
        if (state.prevAriaHidden === null) state.el.removeAttribute('aria-hidden');
        else state.el.setAttribute('aria-hidden', state.prevAriaHidden);
      }
      const restoreTarget = capturedReturnTarget ?? previousFocusRef.current;
      if (restoreTarget && document.contains(restoreTarget)) {
        requestAnimationFrame(() => restoreTarget.focus());
      }
    };
  }, [open, dialogRef, initialFocusRef, returnFocusRef]);
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  className?: string;
  backdropClassName?: string;
  children: React.ReactNode;
}

export function Dialog({
  open,
  onClose,
  ariaLabel,
  initialFocusRef,
  returnFocusRef,
  className,
  backdropClassName,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalBehavior({ open, onClose, dialogRef, initialFocusRef, returnFocusRef });

  if (!open) return null;

  return (
    <div
      className={[
        'fixed inset-0 flex items-start justify-center px-3 pt-16 sm:pt-24',
        backdropClassName,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ backgroundColor: 'var(--pb-backdrop)', zIndex: 'var(--pb-z-modal)' }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className={['pb-pop pb-popover-surface w-full max-w-xl overflow-hidden', className]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </div>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  side?: 'left' | 'right';
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  className?: string;
  backdropClassName?: string;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  ariaLabel,
  side = 'right',
  initialFocusRef,
  returnFocusRef,
  className,
  backdropClassName,
  children,
}: DrawerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalBehavior({ open, onClose, dialogRef, initialFocusRef, returnFocusRef });

  if (!open) return null;

  return (
    <div
      className={['fixed inset-0 flex', side === 'left' ? 'justify-start' : 'justify-end', backdropClassName]
        .filter(Boolean)
        .join(' ')}
      style={{ backgroundColor: 'var(--pb-backdrop)', zIndex: 'var(--pb-z-modal)' }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
        className={[
          'pb-pop flex h-full w-full max-w-xs flex-col overflow-y-auto p-5',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={{
          backgroundColor: 'var(--pb-surface)',
          borderLeft: side === 'right' ? '1px solid var(--pb-border)' : undefined,
          borderRight: side === 'left' ? '1px solid var(--pb-border)' : undefined,
          boxShadow: 'var(--pb-shadow-md)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
