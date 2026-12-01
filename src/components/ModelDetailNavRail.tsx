'use client';

import React, { useEffect, useState } from 'react';

export interface NavSectionItem {
  id: string;
  label: string;
  badge?: string;
}

export function ModelDetailNavRail({
  sections,
}: {
  sections: NavSectionItem[];
}) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? 'overview');

  useEffect(() => {
    if (sections.length === 0) return;
    setActiveId((prev) =>
      sections.some((s) => s.id === prev) ? prev : sections[0].id
    );
  }, [sections]);

  useEffect(() => {
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0 && visible[0].target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-22% 0px -58% 0px',
        threshold: [0, 0.15, 0.5],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  const handleSectionClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    const target = document.getElementById(id);
    setActiveId(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.replaceState(null, '', `#${id}`);
    }
  };

  if (sections.length === 0) return null;

  return (
    <aside
      aria-label="On this page navigation"
      className="hidden lg:block fixed left-3 xl:left-5 top-1/2 -translate-y-1/2 z-30 select-none antialiased"
    >
      <nav
        aria-label="On this page"
        className="flex flex-col gap-1.5"
      >
        {sections.map((sec, idx) => {
          const isActive = activeId === sec.id;

          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              onClick={(e) => handleSectionClick(e, sec.id)}
              aria-current={isActive ? 'location' : undefined}
              className={`group/item flex items-center gap-2 rounded-full transition-[transform,background-color,color,border-color,box-shadow] duration-250 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isActive
                  ? 'translate-x-1 bg-slate-950 text-white px-3 py-1 shadow-[0_4px_14px_-3px_rgba(15,23,42,0.28)]'
                  : 'bg-white/80 text-slate-600 hover:translate-x-1 hover:bg-amber-50/95 hover:text-slate-950 px-2.5 py-1 border border-amber-200/75 hover:border-amber-300'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-extrabold tabular-nums transition-colors duration-200 ${
                  isActive
                    ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/50'
                    : 'bg-amber-50 text-amber-900/75 border border-amber-200/80 group-hover/item:bg-amber-100 group-hover/item:text-slate-950'
                }`}
              >
                {String(idx + 1).padStart(2, '0')}
              </span>

              <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] tracking-[-0.01em] font-medium">
                <span className={isActive ? 'font-semibold text-white' : ''}>
                  {sec.label}
                </span>
                {sec.badge ? (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[8.5px] font-bold uppercase tracking-wider ${
                      isActive
                        ? 'bg-amber-400/20 text-amber-300'
                        : 'bg-orange-100/90 text-orange-700'
                    }`}
                  >
                    {sec.badge}
                  </span>
                ) : null}
              </span>
            </a>
          );
        })}
      </nav>
    </aside>
  );
}
