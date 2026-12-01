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

  // Vertical-elongated golden-hour dial hugging the far-left edge
  const rx = 56;
  const ry = 136;
  const centerY = 148;
  const spreadDeg = Math.min(72, Math.max(46, (totalCount - 1) * 13));
  const stepDeg = totalCount > 1 ? spreadDeg / (totalCount - 1) : 0;

  // Gentle vertical wheel tilt tied to active section
  const wheelTiltDeg = (activeIndex - (totalCount - 1) / 2) * -2.2;
  const progressPct =
    totalCount > 1 ? Math.round((activeIndex / (totalCount - 1)) * 100) : 100;

  const tickAngles = Array.from({ length: 37 }, (_, i) => -54 + i * 3);

  return (
    <aside
      aria-label="Page sections vertical dial"
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="hidden lg:block fixed left-1 top-1/2 -translate-y-1/2 z-30 h-[296px] w-[205px] xl:w-[225px] pointer-events-none select-none antialiased"
    >
      <div
        style={{
          transform: isExpanded
            ? 'translate3d(4px, 0, 0) scale(1.04)'
            : 'translate3d(0, 0, 0) scale(0.97)',
          transformOrigin: `0px ${centerY}px`,
        }}
        className="relative h-full w-full transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      >
        {/* High-DPI Vertical Golden-Hour Dial SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 220 296"
          shapeRendering="geometricPrecision"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id="pbVertArcGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#fb923c" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0.95" />
            </linearGradient>

            <linearGradient id="pbVertSurfaceGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff7ed" stopOpacity="0.98" />
              <stop offset="60%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#ffedd5" stopOpacity="0.92" />
            </linearGradient>

            <filter id="pbVertShadow" x="-30%" y="-20%" width="180%" height="150%">
              <feDropShadow
                dx="0"
                dy="8"
                stdDeviation="10"
                floodColor="#9a3412"
                floodOpacity="0.14"
              />
            </filter>
          </defs>

          {/* Outer Vertical Golden-Hour Luminous Rim */}
          <ellipse
            cx={8}
            cy={centerY}
            rx={rx + 8}
            ry={ry + 8}
            fill="none"
            stroke="url(#pbVertArcGrad)"
            strokeWidth={isExpanded ? 8.5 : 7}
            opacity={isExpanded ? 1 : 0.82}
            className="transition-[stroke-width,opacity] duration-300 ease-out"
          />

          {/* Tilting Vertical Dial Body & Vernier Ticks */}
          <g
            style={{
              transform: `rotate(${wheelTiltDeg}deg)`,
              transformOrigin: `8px ${centerY}px`,
            }}
            className="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <ellipse
              cx={8}
              cy={centerY}
              rx={rx}
              ry={ry}
              fill="url(#pbVertSurfaceGrad)"
              stroke="#fed7aa"
              strokeWidth="1.25"
              filter="url(#pbVertShadow)"
            />

            <ellipse
              cx={8}
              cy={centerY}
              rx={rx - 9}
              ry={ry - 11}
              fill="none"
              stroke="#78350f"
              strokeOpacity="0.12"
              strokeWidth="0.85"
            />

            {tickAngles.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const isMajor = Math.abs(deg % 15) < 0.01;
              const isMedium = !isMajor && Math.abs(deg % 6) < 0.01;

              const outerRx = rx - 2.5;
              const outerRy = ry - 2.5;
              const innerRx = isMajor ? rx - 8.5 : isMedium ? rx - 6.2 : rx - 4.5;
              const innerRy = isMajor ? ry - 9.5 : isMedium ? ry - 7 : ry - 5;

              const x1 = 8 + Math.cos(rad) * innerRx;
              const y1 = centerY + Math.sin(rad) * innerRy;
              const x2 = 8 + Math.cos(rad) * outerRx;
              const y2 = centerY + Math.sin(rad) * outerRy;

              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#78350f"
                  strokeOpacity={isMajor ? 0.45 : isMedium ? 0.28 : 0.16}
                  strokeWidth={isMajor ? 1.25 : isMedium ? 0.9 : 0.65}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        </svg>

        {/* Hover Hit Target over Vertical Dial */}
        <div
          style={{
            left: 8 - rx,
            top: centerY - ry,
            width: rx * 2,
            height: ry * 2,
          }}
          className="pointer-events-auto absolute rounded-full"
        />

        {/* Compact Left-Edge Status Hub */}
        <div
          style={{ top: centerY }}
          className="pointer-events-none absolute left-0 -translate-y-1/2 rounded-r-full border-y border-r border-amber-300/90 bg-white/98 pl-2 pr-2.5 py-1 shadow-[0_2px_8px_-2px_rgba(120,53,15,0.12)]"
        >
          <div className="text-[7px] font-bold uppercase tracking-wider text-amber-800/80 leading-none tabular-nums">
            {progressPct}%
          </div>
          <div className="mt-0.5 font-mono text-[10px] font-extrabold text-slate-900 leading-none tabular-nums">
            {String(activeIndex + 1).padStart(2, '0')}/{String(totalCount).padStart(2, '0')}
          </div>
        </div>

        {/* Section Nodes Hugging the Left Edge & Fanning Out on Hover */}
        <nav aria-label="On this page" className="relative h-full w-full">
          {sections.map((sec, idx) => {
            const baseAngle = -spreadDeg / 2 + idx * stepDeg;
            const tiltedAngle = baseAngle + wheelTiltDeg;
            const rad = (tiltedAngle * Math.PI) / 180;

            // Keep labels tightly aligned near the left side while following the vertical dial curve
            const rawX = 8 + Math.cos(rad) * rx;
            const nodeX = Math.min(48, Math.max(6, rawX * 0.68));
            const nodeY = centerY + Math.sin(rad) * (ry - 14);
            const isActive = activeId === sec.id;

            const hoverSpreadX = isExpanded ? (isActive ? 14 : 8) : 0;

            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => handleSectionClick(e, sec.id)}
                style={{
                  left: `${nodeX}px`,
                  top: `${nodeY}px`,
                  transform: `translate3d(${hoverSpreadX}px, -50%, 0)`,
                }}
                className={`pointer-events-auto group/node absolute flex items-center gap-1.5 transition-[transform,left,top,opacity] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-full ${
                  isExpanded || isActive ? 'opacity-100' : 'opacity-70'
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-full font-mono text-[9px] font-extrabold tabular-nums transition-all duration-250 ${
                    isActive
                      ? 'h-5 w-5 bg-slate-950 text-amber-100 ring-2 ring-amber-400/85 shadow-xs'
                      : isExpanded
                      ? 'h-4.5 w-4.5 bg-white text-slate-700 border border-amber-300/90 group-hover/node:border-slate-900 group-hover/node:text-slate-950'
                      : 'h-4.5 w-4.5 bg-amber-50/85 text-slate-600 border border-amber-200/75'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] xl:text-[10.5px] tracking-[-0.01em] transition-all duration-250 ${
                    isActive
                      ? 'bg-slate-950 text-white font-semibold shadow-[0_3px_10px_-2px_rgba(15,23,42,0.28)]'
                      : isExpanded
                      ? 'bg-white/95 text-slate-700 font-medium border border-amber-200/90 shadow-[0_1px_3px_rgba(120,53,15,0.06)] group-hover/node:text-slate-950 group-hover/node:border-amber-400 group-hover/node:bg-amber-50'
                      : 'bg-white/65 text-slate-500 font-medium border border-amber-200/45'
                  }`}
                >
                  <span>{sec.label}</span>
                  {sec.badge ? (
                    <span
                      className={`text-[8px] font-bold uppercase tracking-wider ${
                        isActive ? 'text-amber-300' : 'text-orange-600/85'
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
