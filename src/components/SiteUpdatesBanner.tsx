'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { SiteUpdate } from '@/lib/siteUpdates';

const DISMISSED_KEY = 'promptbill_site_updates_dismissed_v1';

function readDismissed(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed).map(([k, v]) => [k, v === true])
    );
  } catch {
    return {};
  }
}

function writeDismissed(id: string) {
  try {
    const current = readDismissed();
    current[id] = true;
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(current));
  } catch {
    // Storage unavailable; dismissal lasts for this session only.
  }
}

function safeHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

export function SiteUpdatesBanner({ updates }: { updates: SiteUpdate[] }) {
  // Lazy initializer: reads localStorage on the client only (try/catch
  // returns {} on the server), so SSR and hydration agree; the pre-paint
  // script in layout.tsx already hides dismissed banners, and this state
  // aligns React with that DOM on the first client render.
  const [dismissed, setDismissed] = useState<Record<string, boolean>>(() => readDismissed());

  // Server-rendered into the initial HTML (layout.tsx) so the banner is part
  // of first paint on every route — never injected after hydration, which
  // used to push the header and all page content down. A beforeInteractive
  // script in layout.tsx hides already-dismissed updates pre-paint and
  // zeroes --site-banner-offset, so this first client render (everything
  // visible) matches the painted DOM; only a click changes it.
  if (updates.length === 0) return null;
  const visible = updates.filter((u) => !dismissed[u.id]);
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    writeDismissed(id);
    setDismissed((prev) => ({ ...prev, [id]: true }));
    // Keep the sticky/fixed header offset in sync without a reload when the
    // last in-flow banner goes away. The pre-paint script owns this on the
    // next load; here we just release the reserved space immediately.
    if (typeof document !== 'undefined') {
      const remaining = document.querySelectorAll('[data-site-update-bar]:not([hidden])');
      if (remaining.length <= 1) {
        document.documentElement.style.setProperty('--site-banner-offset', '0px');
      }
    }
  };

  return (
    // suppressHydrationWarning: the pre-paint script in layout.tsx may hide
    // already-dismissed banners (display:none) and adjust the CSS offset var
    // before React hydrates; that DOM drift is intentional and must not
    // surface as a #418 mismatch anywhere (it also renders on /admin).
    <div className="space-y-2" aria-label="Site updates" suppressHydrationWarning>
      {visible.map((update) => {
        const href = safeHref(update.linkUrl);
        const isSticky = update.displayStyle === 'sticky-note';
        if (isSticky) {
          return (
            <div
              key={update.id}
              data-site-update={update.id}
              className="fixed right-4 z-50 max-w-sm rounded-xl border border-slate-300 bg-white p-4 shadow-lg bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-6"
              role="status"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900">
                  {update.badgeLabel}
                </span>
                <button
                  type="button"
                  onClick={() => dismiss(update.id)}
                  aria-label="Dismiss update"
                  className="rounded px-1 text-sm font-semibold text-slate-500 hover:text-slate-900"
                >
                  ×
                </button>
              </div>
              {update.title ? (
                <p className="mt-2 text-sm font-bold text-slate-950">{update.title}</p>
              ) : null}
              {update.message ? (
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{update.message}</p>
              ) : null}
              {href && update.linkText ? (
                <Link
                  href={href}
                  className="mt-2 inline-block text-xs font-semibold text-emerald-800 underline"
                >
                  {update.linkText} →
                </Link>
              ) : null}
            </div>
          );
        }
        return (
          <div
            key={update.id}
            data-site-update={update.id}
            data-site-update-bar="true"
            className="border-b border-slate-200 bg-slate-900 text-white"
            role="status"
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-6 lg:px-8">
              <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950">
                {update.badgeLabel}
              </span>
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-slate-100 sm:text-sm">
                {update.title ? <strong className="font-semibold">{update.title} — </strong> : null}
                {update.message}
              </p>
              {href && update.linkText ? (
                <Link href={href} className="text-xs font-semibold text-emerald-300 underline sm:text-sm">
                  {update.linkText} →
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => dismiss(update.id)}
                aria-label="Dismiss update"
                className="rounded px-1.5 text-base font-semibold leading-none text-slate-300 hover:text-white"
              >
                ×
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
