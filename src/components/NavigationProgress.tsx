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
  const [active, setActive] = useState(false);
  const [widthPct, setWidthPct] = useState(0);
  const [done, setDone] = useState(false);
  const timerRef = useRef<number | null>(null);
  const firstRef = useRef(true);
  const targetRef = useRef<string | null>(null);

  // Start on any internal anchor click (capture phase = pre-fetch).
  useEffect(() => {
    const clearTimers = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };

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

      targetRef.current = `${url.pathname}${url.search}`;
      setDone(false);
      setActive(true);
      setWidthPct(8);
      clearTimers();
      // Creep toward 90% with diminishing steps; holds there until
      // the route commits, then completes to 100% and fades.
      timerRef.current = window.setInterval(() => {
        setWidthPct((prev) => (prev >= 90 ? prev : prev + Math.max(1, (90 - prev) * 0.12)));
      }, 140);
    };

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimers();
    };
  }, []);

  // Complete when the route actually changes.
  const routeKey = `${pathname}?${searchParams?.toString() ?? ''}`;
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (targetRef.current === null) {
      // Navigation not started by a tracked click (popstate, router
      // push from a handler): flash a quick completion anyway.
      setActive(true);
      setWidthPct(100);
      setDone(true);
      const t = window.setTimeout(() => setActive(false), 420);
      return () => window.clearTimeout(t);
    }
    if (routeKey !== targetRef.current) return;
    targetRef.current = null;
    setWidthPct(100);
    setDone(true);
    const t = window.setTimeout(() => {
      setActive(false);
      setWidthPct(0);
      setDone(false);
    }, 320);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  if (!active) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-indigo-500 shadow-[0_0_10px_rgba(16,185,129,0.55)] transition-[width,opacity] ease-out"
        style={{
          width: `${widthPct}%`,
          opacity: done ? 0 : 1,
          transitionDuration: done ? '320ms, 260ms' : '140ms, 150ms',
        }}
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
