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
      className="hidden lg:block w-56 xl:w-64 shrink-0 sticky top-20 self-start space-y-8 pr-4 border-r border-slate-200/80"
    >
      {/* Scroll-Spy Section Links */}
      <nav aria-label="On this page" className="space-y-1.5">
        <div className="px-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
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
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 font-semibold transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${
                      isActive ? 'bg-emerald-400' : 'bg-slate-300'
                    }`}
                  />
                  <span>{sec.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Sibling Models from Same Provider */}
      {siblingModels.length > 0 && (
        <div className="space-y-2 pt-5 border-t border-slate-200/80">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              More {providerName}
            </span>
            <Link
              href={`/providers/${providerSlug}`}
              className="text-[11px] font-semibold text-emerald-800 hover:underline"
            >
              All →
            </Link>
          </div>
          <ul className="space-y-1 text-xs">
            {siblingModels.map((sib) => (
              <li key={sib.slug}>
                <Link
                  href={`/models/${sib.slug}`}
                  className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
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
    </aside>
  );
}
