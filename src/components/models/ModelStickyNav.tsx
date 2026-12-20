"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Scale } from "lucide-react";
import { PlaygroundNavButton } from "../PlaygroundNavButton";

export type NavItem = {
  id: string;
  label: string;
};

export type NavAction = {
  label: string;
  href: string;
};

type ModelStickyNavProps = {
  items: NavItem[];
  /** Quick actions rendered after the section jumps (e.g. Try in Playground). */
  actions?: NavAction[];
  /**
   * "bar" (default): single-row horizontal scroll bar for the top of
   * model/compare pages — works at 375px and 1280px+ with no wrapping.
   * "rail": vertical stack for the fixed desktop side rail on /compare.
   */
  variant?: "bar" | "rail";
  ariaLabel?: string;
};

/* Fixed site header (64px, h-16) + this bar (56px) = 120px, plus the
   server-rendered banner height (--site-banner-offset) when one is showing.
   Kept in sync with --model-subnav-offset in globals.css. The measured
   value is read live so anchor scroll targets stay exact with or without
   the banner. */
const DEFAULT_STICKY_OFFSET = 120;

function stickyOffset(): number {
  if (typeof window === 'undefined') return DEFAULT_STICKY_OFFSET;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(
    '--site-banner-offset',
  );
  const banner = Number.parseFloat(raw) || 0;
  return DEFAULT_STICKY_OFFSET + banner;
}

export function ModelStickyNav({ items, actions, variant = "bar", ariaLabel }: ModelStickyNavProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "overview");
  const linkRefs = useRef(new Map<string, HTMLAnchorElement>());
  const listRef = useRef<HTMLDivElement>(null);
  // Timestamp until which scroll/observer updates are ignored after a
  // pill click, so smooth-scrolling through intermediate sections does
  // not flicker the active state.
  const clickLockRef = useRef(0);

  // Active section tracking. An IntersectionObserver scoped to a band just
  // below the sticky bars sets the active item; a scroll fallback handles
  // very short sections the observer band can skip over.
  useEffect(() => {
    if (!items.length) return;
    const ids = items.map((item) => item.id);

    const computeFromScroll = () => {
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom < 60) {
        setActiveId(ids[ids.length - 1]);
        return;
      }
      const offset = stickyOffset();
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= offset + 8) {
          current = id;
        } else {
          break;
        }
      }
      setActiveId(current);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              if (clickLockRef.current > 0) return;
              for (const entry of entries) {
                if (entry.isIntersecting) setActiveId(entry.target.id);
              }
            },
            { rootMargin: `-${stickyOffset()}px 0px -55% 0px`, threshold: 0 },
          )
        : null;

    const observed: Element[] = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) {
        observer?.observe(el);
        observed.push(el);
      }
    }

    computeFromScroll();
    const onScroll = () => {
      if (clickLockRef.current > 0) return;
      computeFromScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      for (const el of observed) observer?.unobserve(el);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  // Keep the active pill in view inside the sideways-scrolling row
  // (rail variant has no horizontal scroll, so this is a no-op there).
  useEffect(() => {
    const link = linkRefs.current.get(activeId);
    const list = listRef.current;
    if (!link || !list) return;
    const linkLeft = link.offsetLeft;
    const linkRight = linkLeft + link.offsetWidth;
    if (linkLeft < list.scrollLeft + 8 || linkRight > list.scrollLeft + list.clientWidth - 8) {
      list.scrollTo({ left: Math.max(0, linkLeft - 16), behavior: "smooth" });
    }
  }, [activeId]);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // Modified clicks (new tab/window) keep native anchor behaviour.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setActiveId(id);
    // Timeout-based lock (no clock reads): cleared after 900ms; scroll and
    // observer handlers check the boolean ref only.
    clickLockRef.current = 1;
    window.setTimeout(() => {
      clickLockRef.current = 0;
    }, 900);
    const y = el.getBoundingClientRect().top + window.scrollY - stickyOffset();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, y), behavior: reduceMotion ? "auto" : "smooth" });
    window.history.replaceState(null, "", `#${id}`);
  };

  const registerLink = (id: string) => (node: HTMLAnchorElement | null) => {
    if (node) {
      linkRefs.current.set(id, node);
    } else {
      linkRefs.current.delete(id);
    }
  };

  if (variant === "rail") {
    return (
      <nav aria-label={ariaLabel ?? "Page sections"} className="w-full">
        <div className="flex flex-col gap-1">
          {items.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                ref={registerLink(item.id)}
                href={`#${item.id}`}
                onClick={(e) => handleClick(e, item.id)}
                aria-current={isActive ? "location" : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-full px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                  isActive
                    ? "bg-emerald-900 text-white"
                    : "text-stone-700 hover:bg-stone-100 hover:text-stone-950"
                }`}
              >
                {item.label}
              </a>
            );
          })}
          {actions?.map((action) => {
            const isPlayground = action.href.startsWith("/playground");
            if (isPlayground) {
              return (
                <PlaygroundNavButton
                  key={action.href}
                  href={action.href}
                  className="min-h-[44px] h-auto w-full justify-center px-3.5 py-2 text-xs"
                />
              );
            }
            return (
              <Link
                key={action.href}
                href={action.href}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 transition-colors hover:border-stone-400 hover:text-stone-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {action.label}
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav aria-label={ariaLabel ?? "Page sections"} className="w-full">
      <div
        ref={listRef}
        className="no-scrollbar chip-scroll-x flex flex-nowrap items-center gap-1.5 whitespace-nowrap px-3 py-1.5 sm:px-4"
      >
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              ref={registerLink(item.id)}
              href={`#${item.id}`}
              onClick={(e) => handleClick(e, item.id)}
              aria-current={isActive ? "location" : undefined}
              className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${
                isActive
                  ? "bg-emerald-900 text-white"
                  : "text-stone-700 hover:bg-stone-200/70 hover:text-stone-950"
              }`}
            >
              {item.label}
            </a>
          );
        })}
        {actions?.map((action) => {
          const isPlayground = action.href.startsWith("/playground");
          return (
            <React.Fragment key={action.href}>
              <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-stone-300" />
              {isPlayground ? (
                <PlaygroundNavButton
                  href={action.href}
                  className="min-h-[44px] h-auto shrink-0 px-3.5 py-2 text-xs"
                />
              ) : (
                <Link
                  href={action.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-800 transition-colors hover:border-stone-400 hover:text-stone-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                >
                  <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {action.label}
                </Link>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
}
