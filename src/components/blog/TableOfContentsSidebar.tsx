"use client";

import { useEffect, useState } from "react";

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

interface TableOfContentsSidebarProps {
  items: TocItem[];
  shareUrl: string;
  shareTitle: string;
}

export function TableOfContentsSidebar({
  items,
  shareUrl,
  shareTitle,
}: TableOfContentsSidebarProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (items.length === 0) return;

    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
          );
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-96px 0px -65% 0px",
        threshold: [0, 1],
      }
    );

    headings.forEach((h) => observer.observe(h));
    return () => observer.disconnect();
  }, [items]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(shareTitle);

  return (
    <aside
      aria-label="Table of contents and sharing"
      className="lg:sticky lg:top-24 lg:self-start"
    >
      <div className="rounded-2xl border border-slate-200/90 bg-white/90 p-5 shadow-xs backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/70">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          On This Page
        </div>

        <nav aria-label="Article sections" className="mt-3.5">
          <ul className="space-y-2 text-sm">
            {items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li
                  key={item.id}
                  className={item.level === 3 ? "pl-3.5" : ""}
                >
                  <a
                    href={`#${item.id}`}
                    className={`block border-l-2 py-0.5 pl-3 transition ${
                      isActive
                        ? "border-blue-600 font-semibold text-blue-600 dark:border-blue-400 dark:text-blue-400"
                        : "border-transparent text-slate-600 hover:border-slate-300 hover:text-[#0F172A] dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-white"
                    }`}
                  >
                    {item.text}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-6 border-t border-slate-200/80 pt-5 dark:border-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Share Guide
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={`https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Share on X
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              LinkedIn
            </a>
            <button
              type="button"
              onClick={handleCopyLink}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copied ? "Copied!" : "Copy URL"}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
