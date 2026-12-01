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
  const [isDialHovered, setIsDialHovered] = useState(false);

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
    sections.findIndex((s) => s.id === (hoveredId ?? activeId))
  );

  // Half-dial geometry centered vertically on the left edge of the screen
  const dialRadius = 152;
  const centerY = 190;
  const totalCount = Math.max(1, sections.length);
  const spreadDeg = Math.min(116, Math.max(68, (totalCount - 1) * 20));
  const stepDeg = totalCount > 1 ? spreadDeg / (totalCount - 1) : 0;

  // Rotate the dial smoothly so the active/hovered node orbits toward the horizontal apex (0 deg)
  const wheelRotationDeg = (activeIndex - (totalCount - 1) / 2) * -4.5;

  const tickMarks = Array.from({ length: 25 }, (_, i) => -72 + i * 6);

  return (
    <aside
      aria-label="Page sections rotary dial"
      onMouseEnter={() => setIsDialHovered(true)}
      onMouseLeave={() => {
        setIsDialHovered(false);
        setHoveredId(null);
      }}
      className="hidden lg:block fixed left-0 top-1/2 -translate-y-1/2 z-30 h-[380px] w-[300px] pointer-events-none select-none"
    >
      <div
        style={{
          transform: isDialHovered ? 'scale(1.06)' : 'scale(1)',
          transformOrigin: '0px 190px',
        }}
        className="relative h-full w-full transition-transform duration-300 ease-out"
      >
        {/* Outer Frosted Semicircle Arc Track (Half-Dial emerging from left screen edge) */}
        <div
          style={{
            left: -dialRadius,
            top: centerY - dialRadius,
            width: dialRadius * 2,
            height: dialRadius * 2,
            transform: `rotate(${wheelRotationDeg}deg)`,
          }}
          className="pointer-events-auto absolute rounded-full border border-slate-300/80 bg-white/75 backdrop-blur-xl shadow-[0_18px_48px_-14px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,0.95)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          {/* Outer Luminous Progress Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-full border-[6px] border-slate-200/55"
          />

          {/* Inner Recessed Dial Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full border border-slate-200/75 bg-gradient-to-br from-slate-50/90 to-white/60 shadow-inner"
          />

          {/* Fine Radial Degree Tick Marks around the right half of the dial */}
          {tickMarks.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const tickR = dialRadius - 10;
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
                    ? 'h-[2px] w-2 bg-slate-400/80'
                    : 'h-[1.5px] w-1 bg-slate-300/75'
                }`}
              />
            );
          })}
        </div>

        {/* Center Half-Pill Status Readout hugging the left edge */}
        <div
          style={{ top: centerY }}
          className="pointer-events-none absolute left-0 -translate-y-1/2 rounded-r-full border-y border-r border-slate-200/90 bg-white/95 pl-2.5 pr-3.5 py-2 shadow-xs"
        >
          <div className="text-[8.5px] font-bold uppercase tracking-widest text-slate-400 leading-none">
            Section
          </div>
          <div className="mt-1 font-mono text-[11px] font-extrabold text-slate-900 leading-none">
            0{activeIndex + 1} / 0{totalCount}
          </div>
        </div>

        {/* Orbiting Section Nodes & Labels */}
        <nav aria-label="On this page" className="relative h-full w-full">
          {sections.map((sec, idx) => {
            const baseAngle = -spreadDeg / 2 + idx * stepDeg;
            const rotatedAngle = baseAngle + wheelRotationDeg;
            const rad = (rotatedAngle * Math.PI) / 180;

            const nodeX = Math.cos(rad) * dialRadius;
            const nodeY = centerY + Math.sin(rad) * dialRadius;

            const isActive = activeId === sec.id;
            const isHovered = hoveredId === sec.id;
            const isHighlighted = isActive || isHovered;

            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={() => setActiveId(sec.id)}
                onMouseEnter={() => setHoveredId(sec.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{
                  left: nodeX,
                  top: nodeY,
                  transform: 'translate(-12px, -50%)',
                }}
                className="pointer-events-auto group/node absolute flex items-center gap-2.5 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                {/* Circular Dial Node */}
                <span
                  className={`flex items-center justify-center rounded-full font-mono text-[10px] font-extrabold transition-all duration-300 ${
                    isHighlighted
                      ? 'h-7 w-7 bg-slate-950 text-white scale-110 shadow-[0_6px_16px_rgba(15,23,42,0.28),0_0_0_4px_rgba(255,255,255,0.95)]'
                      : 'h-6 w-6 bg-white text-slate-500 border border-slate-300/90 shadow-xs group-hover/node:border-slate-900 group-hover/node:text-slate-950'
                  }`}
                >
                  0{idx + 1}
                </span>

                {/* Crisp Pill Label */}
                <span
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] transition-all duration-300 ${
                    isHighlighted
                      ? 'bg-slate-950 text-white font-semibold shadow-sm translate-x-0.5'
                      : 'bg-white/90 text-slate-500 font-medium border border-slate-200/80 backdrop-blur-md group-hover/node:text-slate-950 group-hover/node:border-slate-300'
                  }`}
                >
                  <span>{sec.label}</span>
                  {sec.badge ? (
                    <span
                      className={`text-[9px] font-bold uppercase tracking-wider ${
                        isHighlighted ? 'text-emerald-300' : 'text-purple-600'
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
