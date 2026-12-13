'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Global navigation progress bar.
 *
 * The per-button spinner (NavLink/useLinkStatus) covers header/tray
 * taps; this bar covers EVERY other navigation (footer links, in-page
 * links, programmatic pushes): the instant a navigation starts, a
 * slim emerald→indigo bar creeps across the top of the viewport, then
 * completes and fades when the route commits. Detection uses a
 * capture-phase click listener (instant, before any fetch) plus the
 * pathname/search change as the "done" signal, so feedback appears
 * within one frame of the tap — no dead air while the server works.
 *
 * Purely presentational: pointer-events-none, aria-hidden.
 */
function NavigationProgressInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const delayRef = useRef<number | null>(null);
  const failsafeRef = useRef<number | null>(null);
  const hideRef = useRef<number | null>(null);
  const firstRef = useRef(true);
  const targetRef = useRef<string | null>(null);
  const startedAtRef = useRef(0);

  const clearAll = () => {
    if (delayRef.current !== null) window.clearTimeout(delayRef.current);
    if (failsafeRef.current !== null) window.clearTimeout(failsafeRef.current);
    if (hideRef.current !== null) window.clearTimeout(hideRef.current);
    delayRef.current = failsafeRef.current = hideRef.current = null;
  };

  // Start on any internal anchor click (capture phase = pre-fetch).
  // DELAY-BEFORE-SHOW: the bar only appears if navigation is still
  // pending after 200ms — instant (prefetched) navigations never
  // flash it, so it never interferes with a normal tap.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest?.('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Same-page anchor/hash or current URL: nothing to load.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      clearAll();
      targetRef.current = `${url.pathname}${url.search}`;
      startedAtRef.current = Date.now();
      setDone(false);
      setVisible(false);
      delayRef.current = window.setTimeout(() => setVisible(true), 200);
      // Failsafe: never stay stuck (cancelled nav, back button, error).
      failsafeRef.current = window.setTimeout(() => {
        targetRef.current = null;
        setDone(true);
        hideRef.current = window.setTimeout(() => setVisible(false), 300);
      }, 8000);
    };

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Complete when the route actually changes. Match on the NORMALISED
  // key (search is appended only when non-empty) — the old version
  // compared "/pricing?" against "/pricing" and never matched, which
  // left the bar stuck at 90% forever.
  const search = searchParams?.toString() ?? '';
  const routeKey = search ? `${pathname}?${search}` : pathname;
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (targetRef.current === null) return;
    if (routeKey !== targetRef.current) return;
    targetRef.current = null;
    if (delayRef.current !== null) window.clearTimeout(delayRef.current);
    if (failsafeRef.current !== null) window.clearTimeout(failsafeRef.current);
    delayRef.current = failsafeRef.current = null;
    // Navigations faster than the delay: bar never appeared, and now
    // never will — no flicker, no leftover timers.
    if (Date.now() - startedAtRef.current < 200) {
      setVisible(false);
      return;
    }
    setDone(true);
    hideRef.current = window.setTimeout(() => {
      setVisible(false);
      setDone(false);
    }, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  if (!visible) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className={`h-full origin-left bg-gradient-to-r from-emerald-500 via-teal-400 to-indigo-500 shadow-[0_0_10px_rgba(16,185,129,0.55)] ease-out ${
          done ? 'nav-progress-done' : 'nav-progress-run'
        }`}
      />
    </div>
  );
}

/**
 * useSearchParams() requires a Suspense boundary at prerender time
 * (otherwise static export fails on /_not-found). The inner component
 * is the only search-param consumer; the fallback renders nothing.
 */
export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressInner />
    </Suspense>
  );
}
