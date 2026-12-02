"use client";

import React, { useEffect, useState } from "react";

export type NavItem = {
  id: string;
  label: string;
};

export function ModelStickyNav({ items }: { items: NavItem[] }) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "overview");

  useEffect(() => {
    if (!items.length) return;

    const HEADER_OFFSET = 110;

    const computeActive = () => {
      // If scrolled near the bottom of the document, activate the last item (e.g. FAQ)
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom < 60) {
        setActiveId(items[items.length - 1].id);
        return;
      }

      let current = items[0].id;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= HEADER_OFFSET) {
          current = item.id;
        } else {
          break;
        }
      }
      setActiveId(current);
    };

    computeActive();
    window.addEventListener("scroll", computeActive, { passive: true });
    window.addEventListener("resize", computeActive, { passive: true });
    return () => {
      window.removeEventListener("scroll", computeActive);
      window.removeEventListener("resize", computeActive);
    };
  }, [items]);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    setActiveId(id);
    const y = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${id}`);
    }
  };

  return (
    <nav aria-label="Section navigation" className="w-full">
      {/* Mobile / Tablet horizontal pill strip */}
      <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => handleClick(e, item.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "border-amber-300 bg-amber-100/90 text-amber-950"
                  : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50 hover:text-stone-900"
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </div>

      {/* Desktop vertical rail */}
      <ul className="hidden space-y-1 lg:block">
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={(e) => handleClick(e, item.id)}
                aria-current={isActive ? "true" : undefined}
                className={`block rounded-xl border px-3.5 py-2 text-[13px] transition-all ${
                  isActive
                    ? "border-amber-300/90 bg-amber-100/90 font-bold text-amber-950 shadow-2xs"
                    : "border-transparent font-medium text-stone-600 hover:bg-stone-200/50 hover:text-stone-900"
                }`}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
