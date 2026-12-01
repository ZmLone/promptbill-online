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
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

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

  const activeIndex = Math.max(
    0,
    sections.findIndex((s) => s.id === activeId)
  );
  const totalCount = sections.length;

  const dialRadius = 112;
  const centerY = 144;
  const spreadDeg = Math.min(96, Math.max(58, (totalCount - 1) * 18));
  const stepDeg = totalCount > 1 ? spreadDeg / (totalCount - 1) : 0;

  const wheelRotationDeg = (activeIndex - (totalCount - 1) / 2) * -3.5;
  const progressPct =
    totalCount > 1 ? Math.round((activeIndex / (totalCount - 1)) * 100) : 100;

  const tickMarks = Array.from({ length: 21 }, (_, i) => -60 + i * 6);

  return (
    <aside
      aria-label="Page sections rotary dial"
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="hidden lg:block fixed left-0 top-1/2 -translate-y-1/2 z-30 h-[288px] w-[236px] xl:w-[264px] pointer-events-none select-none"
    >
      <div
        style={{
          transform: isExpanded
            ? 'translate3d(3px, 0, 0) scale(1.045)'
            : 'translate3d(0, 0, 0) scale(0.95)',
          transformOrigin: '0px 144px',
        }}
        className="relative h-full w-full transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      >
        {/* Crisp Golden-Hour Outer Arc Ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 264 288"
          className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible transition-opacity duration-300 ${
            isExpanded ? 'opacity-100' : 'opacity-75'
          }`}
        >
          <defs>
            <linearGradient id="pbGoldenArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.25" />
              <stop offset="48%" stopColor="#fb923c" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#f97316" stopOpacity="0.92" />
            </linearGradient>
          </defs>
          <circle
            cx={0}
            cy={centerY}
            r={dialRadius + 10}
            fill="none"
            stroke="url(#pbGoldenArcGrad)"
            strokeWidth={isExpanded ? 11 : 9}
            strokeLinecap="round"
            className="transition-[stroke-width] duration-300 ease-out"
          />
        </svg>

        {/* Rotating Semicircle Dial Body */}
        <div
          style={{
            left: -dialRadius,
            top: centerY - dialRadius,
            width: dialRadius * 2,
            height: dialRadius * 2,
            transform: `rotate3d(0, 0, 1, ${wheelRotationDeg}deg)`,
          }}
          className="pointer-events-auto absolute rounded-full border border-amber-200/95 bg-gradient-to-br from-[#fff7ed]/95 via-white/90 to-[#ffedd5]/85 backdrop-blur-xl shadow-[0_14px_34px_-12px_rgba(180,83,9,0.2),inset_0_1px_1px_rgba(255,255,255,0.98)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        >
          {/* Inner Recessed Dial Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-full border border-amber-900/10 bg-gradient-to-br from-amber-50/70 to-orange-50/45"
          />

          {/* Sharp Degree Tick Marks */}
          {tickMarks.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const tickR = dialRadius - 8;
            const tx = dialRadius + Math.cos(rad) * tickR;
            const ty = dialRadius + Math.sin(rad) * tickR;
            const isMajor = deg % 18 === 0;
            return (
              <span
                key={deg}
                aria-hidden="true"
                style={{
                  left: tx,
                  top: ty,
                  transform: `translate(-50%, -50%) rotate(${deg}deg)`,
                }}
                className={`pointer-events-none absolute block rounded-full ${
                  isMajor
                    ? 'h-[2px] w-2 bg-amber-900/40'
                    : 'h-[1.5px] w-1 bg-amber-900/20'
                }`}
              />
            );
          })}
        </div>

        {/* Center Half-Pill Status Readout hugging the left edge */}
        <div
          style={{ top: centerY }}
          className="pointer-events-none absolute left-0 -translate-y-1/2 rounded-r-full border-y border-r border-amber-200/95 bg-white/95 pl-2.5 pr-3.5 py-1.5 shadow-2xs"
        >
          <div className="text-[7.5px] font-bold uppercase tracking-widest text-amber-800/75 leading-none tabular-nums">
            Dial · {progressPct}%
          </div>
          <div className="mt-1 font-mono text-[10.5px] font-extrabold text-slate-900 leading-none tabular-nums">
            {String(activeIndex + 1).padStart(2, '0')}/{String(totalCount).padStart(2, '0')}
          </div>
        </div>

        {/* Orbiting Section Nodes & Smoothly Fan-Opening Labels */}
        <nav aria-label="On this page" className="relative h-full w-full">
          {sections.map((sec, idx) => {
            const baseAngle = -spreadDeg / 2 + idx * stepDeg;
            const rotatedAngle = baseAngle + wheelRotationDeg;
            const rad = (rotatedAngle * Math.PI) / 180;

            const nodeX = Math.cos(rad) * dialRadius;
            const nodeY = centerY + Math.sin(rad) * dialRadius;
            const isActive = activeId === sec.id;

            // Keep fan-out compact on 1024px-1279px screens so it never crowds the article
            const fanOffsetX = isExpanded ? (isActive ? 7 : 3) : 0;

            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => handleSectionClick(e, sec.id)}
                style={{
                  left: `${nodeX}px`,
                  top: `${nodeY}px`,
                  transform: `translate3d(${-10 + fanOffsetX}px, -50%, 0)`,
                }}
                className="pointer-events-auto group/node absolute flex items-center gap-1.5 xl:gap-2 transition-[transform,left,top] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-full"
              >
                <span
                  className={`flex items-center justify-center rounded-full font-mono text-[9.5px] font-extrabold tabular-nums transition-all duration-250 ${
                    isActive
                      ? 'h-6 w-6 bg-slate-950 text-amber-100 ring-2 ring-amber-400/80 shadow-xs'
                      : 'h-5 w-5 bg-white/95 text-slate-600 border border-amber-200/90 group-hover/node:border-slate-900 group-hover/node:text-slate-950'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 xl:px-2.5 py-0.5 text-[10.5px] xl:text-[11px] transition-all duration-250 ${
                    isActive
                      ? 'bg-slate-950 text-white font-semibold shadow-2xs'
                      : 'bg-white/92 text-slate-600 font-medium border border-amber-200/75 backdrop-blur-md group-hover/node:text-slate-950 group-hover/node:bg-amber-50/95'
                  }`}
                >
                  <span>{sec.label}</span>
                  {sec.badge ? (
                    <span
                      className={`text-[8.5px] font-bold uppercase tracking-wider ${
                        isActive ? 'text-amber-300' : 'text-orange-600'
                      }`}
                    >
                      • {sec.badge}
                    </span>
                  ) : null}
                </span>
              </a>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
