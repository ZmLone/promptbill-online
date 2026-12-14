'use client';

import React from 'react';
import { Play, Sparkles } from 'lucide-react';
import { NavLink } from './NavLink';

/**
 * The single shared "Playground" call-to-action, used in the desktop
 * header, the mobile bottom bar, the mobile drawer, and the model
 * sticky nav. One component + one CSS class (.galaxy-playground-btn in
 * globals.css) means the button can no longer drift into different
 * looks per surface (the old flat-emerald copies in four files):
 *
 *  - deep-space navy/indigo base with a layered starfield and soft
 *    violet + faint-emerald nebula washes ("sprinkled galaxy"),
 *  - solid white bold label (never gradient text) over a base dark
 *    enough to stay AA-readable at every star position,
 *  - same pill geometry as its neighbouring nav items so it stands
 *    out by texture/glow, not by breaking the row's alignment.
 *
 * The play glyph sits in a tiny frosted disc; a Sparkles star marks
 * the "try it" affordance without competing with the label.
 */
export function PlaygroundNavButton({
  href = '/playground',
  active = false,
  className = '',
  prefetch,
  onClick,
  compact = false,
}: {
  href?: string;
  active?: boolean;
  className?: string;
  prefetch?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  /**
   * Tray-compact variant for the mobile bottom bar: NO Sparkles,
   * smaller disc, tighter gaps, and the label can shrink (min-w-0
   * truncate) instead of forcing the pill wider than its grid cell
   * (≈138px of nowrap content in a ≈100px cell was what pushed the
   * Play disc out of frame on 320–390px phones).
   */
  compact?: boolean;
}) {
  return (
    <NavLink
      href={href}
      prefetch={prefetch}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      showPendingSpinner={false}
      className={`galaxy-playground-btn inline-flex h-10 items-center rounded-full font-bold text-white transition-transform duration-150 hover:-translate-y-px active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
        compact
          ? 'min-w-0 gap-1.5 overflow-hidden whitespace-normal px-2.5 text-[12px]'
          : 'min-w-[176px] shrink-0 justify-center gap-1.5 whitespace-nowrap px-4 text-[13px]'
      } ${className}`}
    >
      {(pending) => (
        <>
          <span
            aria-hidden="true"
            className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 backdrop-blur-[2px] ${
              compact ? 'h-6 w-6' : 'h-5 w-5'
            }`}
          >
            {pending ? (
              <span
                className={`animate-spin rounded-full border-2 border-white/40 border-t-white ${
                  compact ? 'h-3.5 w-3.5' : 'h-3 w-3'
                }`}
              />
            ) : (
              <Play
                className={compact ? 'h-3.5 w-3.5 translate-x-px' : 'h-3 w-3 translate-x-px'}
                fill="currentColor"
                aria-hidden="true"
              />
            )}
          </span>
          <span className={compact ? 'min-w-0 truncate' : undefined}>Playground</span>
          {compact ? null : (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-200" aria-hidden="true" />
          )}
        </>
      )}
    </NavLink>
  );
}
