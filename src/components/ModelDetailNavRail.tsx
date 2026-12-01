'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface NavSectionItem {
  id: string;
  label: string;
  badge?: string;
}

export interface SiblingModelItem {
  slug: string;
  name: string;
  score: number | null;
  outputPer1M: number | null;
}

export function ModelDetailNavRail({
  sections,
  providerName,
  providerSlug,
  siblingModels,
}: {
  sections: NavSectionItem[];
  providerName: string;
  providerSlug: string;
  siblingModels: SiblingModelItem[];
}) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? 'overview');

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

  return (
    <aside
      aria-label="Page sections and provider models"
      className="group/rail hidden lg:block fixed left-5 xl:left-8 top-28 z-30 w-52 select-none"
    >
      <style>{`
        @keyframes pbRailSpringIn {
          0% {
            opacity: 0;
            transform: translate3d(-14px, 0, 0);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .pb-aa-rail {
          animation: pbRailSpringIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
          transform-origin: left center;
          transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .pb-aa-rail:hover {
          transform: scale(1.045) translateX(2px);
        }
        .pb-aa-item {
          transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                      color 0.2s ease;
        }
        .pb-aa-item:hover {
          transform: translateX(4px);
        }
        .pb-aa-square {
          transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                      background-color 0.2s ease,
                      box-shadow 0.24s ease;
        }
        .pb-aa-item:hover .pb-aa-square {
          transform: scale(1.25);
        }
        @media (prefers-reduced-motion: reduce) {
          .pb-aa-rail,
          .pb-aa-item,
          .pb-aa-square {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="pb-aa-rail space-y-6 py-2">
        {/* Clean Borderless Artificial Analysis-Style Vertical Index */}
        <nav aria-label="On this page">
          <ul className="space-y-3 text-[13px]">
            {sections.map((sec) => {
              const isActive = activeId === sec.id;
              return (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    onClick={() => setActiveId(sec.id)}
                    className={`pb-aa-item flex items-center gap-3 py-0.5 ${
                      isActive
                        ? 'font-semibold text-slate-950'
                        : 'font-normal text-slate-400 hover:text-slate-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pb-aa-square h-2 w-2 shrink-0 rounded-[1.5px] ${
                        isActive
                          ? 'bg-slate-950 scale-110 shadow-[0_0_0_3px_rgba(15,23,42,0.08)]'
                          : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate tracking-[-0.01em]">{sec.label}</span>
                    {sec.badge ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-600">
                        <span className="text-purple-400">•</span>
                        {sec.badge}
                      </span>
                    ) : null}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Minimal Same-Provider Siblings */}
        {siblingModels.length > 0 && (
          <div className="space-y-2.5 pt-4 border-t border-slate-200/70">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>{providerName}</span>
              <Link
                href={`/providers/${providerSlug}`}
                className="text-slate-500 hover:text-slate-950 transition-colors"
              >
                All ↗
              </Link>
            </div>
            <ul className="space-y-2 text-[12px]">
              {siblingModels.map((sib) => (
                <li key={sib.slug}>
                  <Link
                    href={`/models/${sib.slug}`}
                    className="pb-aa-item group flex items-center justify-between gap-2 text-slate-400 hover:text-slate-950"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="pb-aa-square h-1.5 w-1.5 shrink-0 rounded-[1px] bg-slate-300 group-hover:bg-slate-900"
                      />
                      <span className="truncate">{sib.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400 group-hover:text-slate-700">
                      {typeof sib.score === 'number'
                        ? sib.score.toFixed(1)
                        : typeof sib.outputPer1M === 'number'
                        ? `$${sib.outputPer1M.toFixed(2)}`
                        : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}
