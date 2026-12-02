"use client";

import React, { useEffect, useState } from "react";

export interface StickyNavItem {
  id: string;
  label: string;
}

interface ModelStickyNavProps {
  items: StickyNavItem[];
}

export function ModelStickyNav({ items }: ModelStickyNavProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");

  useEffect(() => {
    if (!items.length || typeof window === "undefined") return;

    const handleScroll = () => {
      const scrollPos = window.scrollY + 160;
      let current = items[0].id;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el && el.offsetTop <= scrollPos) {
          current = item.id;
        }
      }
      setActiveId(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [items]);

  if (!items.length) return null;

  return (
    <nav
      aria-label="Page sections"
      className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
    >
      {items.map((item) => {
        const active = activeId === item.id;
        return (
          <a
            key={item.id}
            href={`#${item.id}`}
            onClick={() => setActiveId(item.id)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors lg:w-full ${
              active
                ? "bg-amber-100/90 text-amber-950 ring-1 ring-amber-300/80"
                : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
            }`}
          >
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}
