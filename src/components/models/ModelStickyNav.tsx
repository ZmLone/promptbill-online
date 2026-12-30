"use client";

import React, { useEffect, useRef, useState } from "react";
export type NavItem = {
  id: string;
  label: string;
};

type ModelStickyNavProps = {
  items: NavItem[];
  variant?: "bar" | "rail";
  ariaLabel?: string;
  useAnchorOffset?: boolean;
};

const DEFAULT_STICKY_OFFSET = 120;

function stickyOffset(target?: Element | null): number {
  if (target) {
    const offset = Number.parseFloat(getComputedStyle(target).scrollMarginTop);
    if (Number.isFinite(offset)) return offset;
  }
  if (typeof window === 'undefined') return DEFAULT_STICKY_OFFSET;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(
    '--site-banner-offset',
  );
  const banner = Number.parseFloat(raw) || 0;
  return DEFAULT_STICKY_OFFSET + banner;
}

export function ModelStickyNav({ items, variant = "bar", ariaLabel, useAnchorOffset = false }: ModelStickyNavProps) {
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
    const offsetTarget = useAnchorOffset ? document.getElementById(ids[0]) : null;

    const computeFromScroll = () => {
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom < 60) {
        setActiveId(ids[ids.length - 1]);
        return;
      }
      const offset = stickyOffset(offsetTarget);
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
            { rootMargin: `-${stickyOffset(offsetTarget)}px 0px -55% 0px`, threshold: 0 },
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
  }, [items, useAnchorOffset]);

  // Keep the active pill in view inside the sideways-scrolling row
  // (rail variant has no horizontal scroll, so this is a no-op there).
  useEffect(() => {
    const link = linkRefs.current.get(activeId);
    const list = listRef.current;
    if (!link || !list) return;
    const linkLeft = link.offsetLeft;
    const linkRight = linkLeft + link.offsetWidth;
    if (linkLeft < list.scrollLeft + 8 || linkRight > list.scrollLeft + list.clientWidth - 8) {
      list.scrollTo({ left: Math.max(0, linkLeft - 16), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [activeId]);

  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    setActiveId(id);
    // Timeout-based lock (no clock reads): cleared after 900ms; scroll and
    // observer handlers check the boolean ref only.
    clickLockRef.current = 1;
    window.setTimeout(() => {
      clickLockRef.current = 0;
    }, 900);
    const y = el.getBoundingClientRect().top + window.scrollY - stickyOffset(useAnchorOffset ? el : null);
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

  return (
    <nav className={`section-links section-links--${variant}`} aria-label={ariaLabel ?? "Page sections"}>
      <span className="section-label">On this page</span>
      {variant === "bar" && (
        <select aria-label={ariaLabel ?? "Page sections"} value={activeId}
          onChange={event => jump(event.target.value)}>
          {items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      )}
      <div ref={listRef}>
        {items.map(item => (
          <a key={item.id} ref={registerLink(item.id)} href={`#${item.id}`}
            aria-current={activeId === item.id ? "location" : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              jump(item.id);
            }}>
            {item.label}
          </a>
        ))}
      </div>
    </nav>
  );
}
