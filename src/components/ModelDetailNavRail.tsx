'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';

export interface NavSectionItem {
  id: string;
  label: string;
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
      className="hidden lg:flex lg:flex-col lg:justify-between fixed left-4 xl:left-6 top-24 z-30 w-52 xl:w-56 max-h-[calc(100vh-7.5rem)] overflow-y-auto rounded-[28px] border border-white/85 bg-white/85 backdrop-blur-xl px-3.5 py-5 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] transition-transform duration-300 ease-out hover:scale-[1.035] hover:shadow-[0_20px_44px_-12px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,1)]"
    >
      <div className="space-y-6">
        <nav aria-label="On this page" className="space-y-1.5">
          <div className="px-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            On This Page
          </div>
          <ul className="space-y-0.5 text-xs">
            {sections.map((sec) => {
              const isActive = activeId === sec.id;
              return (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    onClick={() => setActiveId(sec.id)}
                    className={`flex items-center gap-2.5 rounded-full px-3 py-2 font-semibold transition-all duration-200 hover:scale-[1.03] ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-950'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                        isActive ? 'bg-emerald-400' : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate">{sec.label}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        {siblingModels.length > 0 && (
          <div className="space-y-2 pt-4 border-t border-slate-200/70">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {providerName}
              </span>
              <Link
                href={`/providers/${providerSlug}`}
                className="text-[11px] font-semibold text-emerald-800 hover:underline"
              >
                All →
              </Link>
            </div>
            <ul className="space-y-0.5 text-xs">
              {siblingModels.map((sib) => (
                <li key={sib.slug}>
                  <Link
                    href={`/models/${sib.slug}`}
                    className="group flex items-center justify-between gap-2 rounded-full px-3 py-1.5 text-slate-700 hover:bg-slate-100/90 hover:text-slate-950 hover:scale-[1.02] transition-all duration-200"
                  >
                    <span className="truncate font-medium group-hover:font-semibold">
                      {sib.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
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
