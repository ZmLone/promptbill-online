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
        rootMargin: '-22% 0px -60% 0px',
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
    sections.findIndex((s) => s.id === activeId)
  );
  const totalCount = Math.max(1, sections.length);

  // Compact half-dial geometry centered vertically on the left edge
  const dialRadius = 112;
  const centerY = 144;
  const spreadDeg = Math.min(96, Math.max(58, (totalCount - 1) * 18));
  const stepDeg = totalCount > 1 ? spreadDeg / (totalCount - 1) : 0;

  // Gentle wheel rotation tied only to scroll/active section (never jitters on link hover)
  const wheelRotationDeg = (activeIndex - (totalCount - 1) / 2) * -3.5;
  const progressPct = totalCount > 1 ? (activeIndex / (totalCount - 1)) * 100 : 100;

  const tickMarks = Array.from({ length: 21 }, (_, i) => -60 + i * 6);

  return (
    <aside
      aria-label="Page sections rotary dial"
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="hidden lg:block fixed left-0 top-1/2 -translate-y-1/2 z-30 h-[288px] w-[260px] pointer-events-none select-none"
    >
      <div
        style={{
          transform: isExpanded ? 'scale(1.06)' : 'scale(0.96)',
          transformOrigin: '0px 144px',
        }}
        className="relative h-full w-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      >
        {/* Warm Sunset / Golden-Hour Luminous Outer Arc (inspired by reference dial) */}
        <div
          aria-hidden="true"
          style={{
            left: -dialRadius - 10,
            top: centerY - dialRadius - 10,
            width: (dialRadius + 10) * 2,
            height: (dialRadius + 10) * 2,
            background:
              'conic-gradient(from 265deg, rgba(251,146,60,0.72), rgba(253,186,116,0.45), rgba(254,243,199,0.22), rgba(251,146,60,0.72))',
            WebkitMaskImage:
              'radial-gradient(circle, transparent 102px, black 103px, black 122px, transparent 123px)',
            maskImage:
              'radial-gradient(circle, transparent 102px, black 103px, black 122px, transparent 123px)',
          }}
          className={`pointer-events-none absolute rounded-full transition-opacity duration-300 ${
            isExpanded ? 'opacity-95' : 'opacity-65'
          }`}
        />

        {/* Rotating Semicircle Dial Body */}
        <div
          style={{
            left: -dialRadius,
            top: centerY - dialRadius,
            width: dialRadius * 2,
            height: dialRadius * 2,
            transform: `rotate(${wheelRotationDeg}deg)`,
          }}
          className="pointer-events-auto absolute rounded-full border border-amber-200/90 bg-gradient-to-br from-[#fff7ed]/90 via-white/85 to-[#ffedd5]/80 backdrop-blur-xl shadow-[0_14px_34px_-12px_rgba(180,83,9,0.18),inset_0_1px_1px_rgba(255,255,255,0.95)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          {/* Inner Recessed Dial Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-full border border-amber-900/10 bg-gradient-to-br from-amber-50/60 to-orange-50/40"
          />

          {/* Fine Degree Tick Marks */}
          {tickMarks.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const tickR = dialRadius - 8;
            const tx = dialRadius + Math.cos(rad) * tickR;
            const ty = dialRadius + Math.sin(rad) * tickR;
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
                  deg % 18 === 0
                    ? 'h-[2px] w-1.5 bg-amber-900/35'
                    : 'h-[1.5px] w-1 bg-amber-900/20'
                }`}
              />
            );
          })}
        </div>

        {/* Center Half-Pill Status Readout hugging the left edge */}
        <div
          style={{ top: centerY }}
          className="pointer-events-none absolute left-0 -translate-y-1/2 rounded-r-full border-y border-r border-amber-200/90 bg-white/95 pl-2 pr-3 py-1.5 shadow-2xs"
        >
          <div className="text-[7.5px] font-bold uppercase tracking-widest text-amber-800/70 leading-none">
            Dial · {Math.round(progressPct)}%
          </div>
          <div className="mt-1 font-mono text-[10.5px] font-extrabold text-slate-900 leading-none">
            0{activeIndex + 1}/0{totalCount}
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

            // Fan-open labels smoothly when the dial is hovered; keep clean & compact when idle
            const fanOffsetX = isExpanded ? (isActive ? 8 : 4) : 0;

            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={() => setActiveId(sec.id)}
                style={{
                  left: nodeX,
                  top: nodeY,
                  transform: `translate(${-10 + fanOffsetX}px, -50%)`,
                }}
                className="pointer-events-auto group/node absolute flex items-center gap-2 transition-[transform,left,top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <span
                  className={`flex items-center justify-center rounded-full font-mono text-[9.5px] font-extrabold transition-colors duration-200 ${
                    isActive
                      ? 'h-6 w-6 bg-slate-950 text-amber-100 ring-2 ring-amber-400/70 shadow-xs'
                      : 'h-5 w-5 bg-white/95 text-slate-600 border border-amber-200/90 group-hover/node:border-slate-900 group-hover/node:text-slate-950'
                  }`}
                >
                  0{idx + 1}
                </span>

                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] transition-colors duration-200 ${
                    isActive
                      ? 'bg-slate-950 text-white font-semibold shadow-2xs'
                      : 'bg-white/90 text-slate-600 font-medium border border-amber-200/70 backdrop-blur-md group-hover/node:text-slate-950 group-hover/node:bg-amber-50/90'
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
