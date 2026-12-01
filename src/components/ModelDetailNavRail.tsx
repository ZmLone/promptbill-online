'use client';

import React, { useEffect, useRef, useState } from 'react';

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
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const scrollLockTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (sections.length === 0) return;
    setActiveId((prev) =>
      sections.some((s) => s.id === prev) ? prev : sections[0].id
    );
  }, [sections]);

  useEffect(() => {
    if (sections.length === 0 || typeof window === 'undefined') return;

    const computeActiveSection = () => {
      rafRef.current = null;
      if (isProgrammaticScrollRef.current) return;

      const anchorLine = Math.min(220, window.innerHeight * 0.28);
      let currentId = sections[0].id;

      for (const sec of sections) {
        const el = document.getElementById(sec.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= anchorLine) {
          currentId = sec.id;
        } else {
          break;
        }
      }

      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 48;
      if (nearBottom) {
        currentId = sections[sections.length - 1].id;
      }

      setActiveId((prev) => (prev === currentId ? prev : currentId));
    };

    const onScrollOrResize = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(computeActiveSection);
    };

    computeActiveSection();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (scrollLockTimerRef.current !== null) {
        window.clearTimeout(scrollLockTimerRef.current);
      }
    };
  }, [sections]);

  const handleSectionClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string
  ) => {
    const target = document.getElementById(id);
    setActiveId(id);

    if (target) {
      e.preventDefault();

      // Lock scroll spy briefly so intermediate sections don't flicker during smooth scroll
      isProgrammaticScrollRef.current = true;
      if (scrollLockTimerRef.current !== null) {
        window.clearTimeout(scrollLockTimerRef.current);
      }
      scrollLockTimerRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 850);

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
      <nav aria-label="On this page" className="flex flex-col gap-1.5">
        {sections.map((sec, idx) => {
          const isActive = activeId === sec.id;

          return (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              onClick={(e) => handleSectionClick(e, sec.id)}
              aria-current={isActive ? 'location' : undefined}
              style={{
                transform: isActive ? 'translate3d(4px, 0, 0)' : 'translate3d(0, 0, 0)',
              }}
              className={`group/item flex items-center gap-2 rounded-full border px-2.5 py-1 transition-[transform,background-color,color,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isActive
                  ? 'bg-slate-950 text-white border-slate-950 shadow-[0_4px_14px_-3px_rgba(15,23,42,0.28)]'
                  : 'bg-white/85 text-slate-600 border-amber-200/75 hover:translate-x-1 hover:bg-amber-50/95 hover:text-slate-950 hover:border-amber-300'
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
                    className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider leading-none ${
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
