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
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    if (sections.length === 0) return;

    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-18% 0px -65% 0px',
        threshold: [0, 0.15, 0.5],
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sections]);

  const activeIndex = Math.max(
    0,
    sections.findIndex((s) => s.id === (hoveredId ?? activeId))
  );

  return (
    <aside
      aria-label="Page sections"
      className="group/dial hidden lg:block fixed left-3 xl:left-5 top-36 z-30 w-44 xl:w-48 select-none"
    >
      <style>{`
        @keyframes pbDialEntrance {
          0% {
            opacity: 0;
            transform: translate3d(-12px, 0, 0);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .pb-dial-shell {
          animation: pbDialEntrance 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
          position: relative;
        }
        .pb-dial-arc {
          position: relative;
          transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
          transform-origin: 18px 50%;
        }
        .group\\/dial:hover .pb-dial-arc {
          transform: scale(1.06);
        }
        .pb-dial-wheel {
          transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
          transform-origin: 18px 110px;
        }
        .group\\/dial:hover .pb-dial-wheel {
          transform: rotate(9deg) scale(1.05);
        }
        .pb-dial-row {
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
                      color 0.2s ease,
                      opacity 0.22s ease;
        }
        .pb-dial-row:hover {
          transform: translateX(7px) scale(1.06);
        }
        .pb-dial-tick {
          transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
                      background-color 0.22s ease,
                      box-shadow 0.25s ease;
        }
        .pb-dial-row:hover .pb-dial-tick {
          transform: rotate(45deg) scale(1.35);
        }
        @media (prefers-reduced-motion: reduce) {
          .pb-dial-shell,
          .pb-dial-arc,
          .pb-dial-wheel,
          .pb-dial-row,
          .pb-dial-tick {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="pb-dial-shell py-2">
        {/* Rotary Dial Track & Detent Tick Marks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[13px] top-3 bottom-3 w-[1.5px] bg-gradient-to-b from-transparent via-slate-200 to-transparent"
        />

        <nav aria-label="On this page" className="pb-dial-arc relative">
          <ul className="pb-dial-wheel space-y-3 text-[12.5px]">
            {sections.map((sec, idx) => {
              const isActive = activeId === sec.id;
              const isHovered = hoveredId === sec.id;
              const distance = Math.abs(idx - activeIndex);

              // Subtle radial/rotary curve offset so it feels like a mechanical/optical dial
              const radialOffset =
                distance === 0 ? 5 : distance === 1 ? 2.5 : 0;

              return (
                <li
                  key={sec.id}
                  style={{
                    transform: `translateX(${radialOffset}px)`,
                  }}
                  className="transition-transform duration-300 ease-out"
                >
                  <a
                    href={`#${sec.id}`}
                    onClick={() => setActiveId(sec.id)}
                    onMouseEnter={() => setHoveredId(sec.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={`pb-dial-row flex items-center gap-3 py-0.5 ${
                      isActive || isHovered
                        ? 'font-semibold text-slate-950'
                        : 'font-normal text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pb-dial-tick h-2 w-2 shrink-0 rounded-[1.5px] ${
                        isActive || isHovered
                          ? 'bg-slate-950 scale-125 rotate-45 shadow-[0_0_0_3px_rgba(15,23,42,0.08)]'
                          : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate tracking-[-0.01em]">{sec.label}</span>
                    {sec.badge ? (
                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold uppercase tracking-wider text-purple-600">
                        <span>•</span>
                        <span>{sec.badge}</span>
                      </span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </aside>
  );
}
