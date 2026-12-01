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

  // Ultra-subtle micro-rotation so the dial stays calm while reading
  const wheelRotationDeg = (activeIndex - (totalCount - 1) / 2) * -1.5;
  const progressPct =
    totalCount > 1 ? Math.round((activeIndex / (totalCount - 1)) * 100) : 100;

  const tickMarks = Array.from({ length: 49 }, (_, i) => -60 + i * 2.5);

  return (
    <aside
      aria-label="Page sections rotary dial"
      onMouseEnter={() => setIsExpanded(true)}
      onMouseLeave={() => setIsExpanded(false)}
      className="hidden lg:block fixed left-0 top-1/2 -translate-y-1/2 z-30 h-[288px] w-[240px] xl:w-[268px] pointer-events-none select-none antialiased"
    >
      <div
        style={{
          transform: isExpanded
            ? 'translate3d(4px, 0, 0) scale(1.045)'
            : 'translate3d(0, 0, 0) scale(0.95)',
          transformOrigin: '0px 144px',
        }}
        className="relative h-full w-full transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
      >
        {/* Ultra-Crisp Retina Vector Dial Assembly */}
        <svg
          aria-hidden="true"
          viewBox="0 0 264 288"
          shapeRendering="geometricPrecision"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id="pbGoldenArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.3" />
              <stop offset="48%" stopColor="#fb923c" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0.95" />
            </linearGradient>

            <radialGradient id="pbDialSurfaceGrad" cx="25%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#fff7ed" stopOpacity="0.98" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#ffedd5" stopOpacity="0.9" />
            </radialGradient>

            <linearGradient id="pbInnerRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#fed7aa" stopOpacity="0.55" />
            </linearGradient>

            <filter id="pbDialDropShadow" x="-30%" y="-30%" width="180%" height="180%">
              <feDropShadow
                dx="0"
                dy="10"
                stdDeviation="12"
                floodColor="#9a3412"
                floodOpacity="0.14"
              />
            </filter>
          </defs>

          {/* Outer Golden-Hour Luminous Arc */}
          <circle
            cx={0}
            cy={centerY}
            r={dialRadius + 10}
            fill="none"
            stroke="url(#pbGoldenArcGrad)"
            strokeWidth={isExpanded ? 11 : 9}
            strokeLinecap="round"
            opacity={isExpanded ? 1 : 0.78}
            className="transition-[stroke-width,opacity] duration-300 ease-out"
          />

          {/* Main Dial Plate + Sub-Pixel Hairline Rings + Precision Ticks */}
          <g
            style={{
              transform: `rotate(${wheelRotationDeg}deg)`,
              transformOrigin: `0px ${centerY}px`,
            }}
            className="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <circle
              cx={0}
              cy={centerY}
              r={dialRadius}
              fill="url(#pbDialSurfaceGrad)"
              stroke="#fed7aa"
              strokeWidth="1.25"
              filter="url(#pbDialDropShadow)"
            />

            <circle
              cx={0}
              cy={centerY}
              r={dialRadius - 1.5}
              fill="none"
              stroke="url(#pbInnerRimGrad)"
              strokeWidth="1"
            />

            <circle
              cx={0}
              cy={centerY}
              r={dialRadius - 14}
              fill="none"
              stroke="#78350f"
              strokeOpacity="0.12"
              strokeWidth="0.85"
            />

            <circle
              cx={0}
              cy={centerY}
              r={dialRadius - 24}
              fill="none"
              stroke="#9a3412"
              strokeOpacity="0.08"
              strokeWidth="0.75"
              strokeDasharray="2 3"
            />

            {tickMarks.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const isMajor = Math.abs(deg % 15) < 0.01;
              const isMedium = !isMajor && Math.abs(deg % 5) < 0.01;

              const outerR = dialRadius - 3.5;
              const innerR = isMajor
                ? dialRadius - 11.5
                : isMedium
                ? dialRadius - 8.5
                : dialRadius - 6.5;

              const x1 = Math.cos(rad) * innerR;
              const y1 = centerY + Math.sin(rad) * innerR;
              const x2 = Math.cos(rad) * outerR;
              const y2 = centerY + Math.sin(rad) * outerR;

              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#78350f"
                  strokeOpacity={isMajor ? 0.45 : isMedium ? 0.28 : 0.16}
                  strokeWidth={isMajor ? 1.35 : isMedium ? 0.95 : 0.65}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        </svg>

        {/* Interactive Hit Target Layer for Dial Hover */}
        <div
          style={{
            left: -dialRadius,
            top: centerY - dialRadius,
            width: dialRadius * 2,
            height: dialRadius * 2,
          }}
          className="pointer-events-auto absolute rounded-full"
        />

        {/* Center Half-Pill Status Readout hugging the left edge */}
        <div
          style={{ top: centerY }}
          className="pointer-events-none absolute left-0 -translate-y-1/2 rounded-r-full border-y border-r border-amber-300/90 bg-white/98 pl-2.5 pr-3.5 py-1.5 shadow-[0_2px_8px_-2px_rgba(120,53,15,0.12)]"
        >
          <div className="text-[7.5px] font-bold uppercase tracking-widest text-amber-800/80 leading-none tabular-nums">
            Dial · {progressPct}%
          </div>
          <div className="mt-1 font-mono text-[10.5px] font-extrabold text-slate-900 leading-none tabular-nums">
            {String(activeIndex + 1).padStart(2, '0')}/{String(totalCount).padStart(2, '0')}
          </div>
        </div>

        {/* Orbiting Section Nodes: Calm & Softened While Reading, Crisp & Opened on Hover */}
        <nav aria-label="On this page" className="relative h-full w-full">
          {sections.map((sec, idx) => {
            const baseAngle = -spreadDeg / 2 + idx * stepDeg;
            const rotatedAngle = baseAngle + wheelRotationDeg;
            const rad = (rotatedAngle * Math.PI) / 180;

            const nodeX = Math.cos(rad) * dialRadius;
            const nodeY = centerY + Math.sin(rad) * dialRadius;
            const isActive = activeId === sec.id;

            const fanOffsetX = isExpanded ? (isActive ? 8 : 4) : 0;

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
                className={`pointer-events-auto group/node absolute flex items-center gap-1.5 xl:gap-2 transition-[transform,left,top,opacity] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-full ${
                  isExpanded || isActive ? 'opacity-100' : 'opacity-65'
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-full font-mono text-[9.5px] font-extrabold tabular-nums transition-all duration-250 ${
                    isActive
                      ? 'h-6 w-6 bg-slate-950 text-amber-100 ring-2 ring-amber-400/85 shadow-xs'
                      : isExpanded
                      ? 'h-5 w-5 bg-white text-slate-700 border border-amber-300/90 shadow-[0_1px_2px_rgba(120,53,15,0.08)] group-hover/node:border-slate-900 group-hover/node:text-slate-950'
                      : 'h-5 w-5 bg-amber-50/80 text-slate-600 border border-amber-200/70'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 xl:px-2.5 py-0.5 text-[10.5px] xl:text-[11px] tracking-[-0.01em] transition-all duration-250 ${
                    isActive
                      ? 'bg-slate-950 text-white font-semibold shadow-[0_3px_10px_-2px_rgba(15,23,42,0.28)]'
                      : isExpanded
                      ? 'bg-white/95 text-slate-700 font-medium border border-amber-200/90 shadow-[0_1px_3px_rgba(120,53,15,0.06)] group-hover/node:text-slate-950 group-hover/node:border-amber-400 group-hover/node:bg-amber-50'
                      : 'bg-white/65 text-slate-500 font-medium border border-amber-200/45 shadow-none'
                  }`}
                >
                  <span>{sec.label}</span>
                  {sec.badge ? (
                    <span
                      className={`text-[8.5px] font-bold uppercase tracking-wider ${
                        isActive ? 'text-amber-300' : 'text-orange-600/80'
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
