'use client';

import React from 'react';
import Link from 'next/link';
import { useEffect } from 'react';

export type PricingRouteKey =
  | 'llm-pricing'
  | 'cheapest-models'
  | 'image-models'
  | 'video-models'
  | 'ai-subscriptions'
  | 'price-history';

const NAV_LINKS: Array<{ key: PricingRouteKey; label: string; href: string }> = [
  { key: 'llm-pricing', label: 'LLM Pricing', href: '/pricing' },
  { key: 'cheapest-models', label: 'Cheapest Models', href: '/pricing/cheapest-models' },
  { key: 'image-models', label: 'Image Models', href: '/pricing/image-models' },
  { key: 'video-models', label: 'Video Models', href: '/pricing/video-models' },
  { key: 'ai-subscriptions', label: 'AI Subscriptions', href: '/pricing/ai-subscriptions' },
  { key: 'price-history', label: 'Price History', href: '/pricing/price-history' },
];

export function PricingSectionNav({ active }: { active: PricingRouteKey }) {
  const strip = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const current = strip.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && strip.current) {
      strip.current.scrollLeft = current.offsetLeft - (strip.current.clientWidth - current.offsetWidth) / 2;
    }
    const root = document.documentElement;
    root.setAttribute('data-pricing-route', active);
    return () => root.removeAttribute('data-pricing-route');
  }, [active]);

  return (
    <nav
      aria-label="Pricing sections"
      data-pricing-route={active}
      className="pb-pricing-nav min-w-0 border-b border-[var(--pb-border)]"
    >
      <div ref={strip} className="relative flex overflow-x-auto overscroll-x-contain gap-1">
        {NAV_LINKS.map((item) => {
          const isCurrent = item.key === active;
          return (
            <Link
              prefetch={false}
              key={item.key}
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`min-h-[44px] inline-flex items-center px-3.5 text-sm whitespace-nowrap transition-colors border-b-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--pb-accent-text)] ${
                isCurrent
                  ? 'border-[var(--pb-accent)] bg-[var(--pb-accent-soft)] text-[var(--pb-accent-text)] font-semibold rounded-t-md'
                  : 'border-transparent font-medium text-[var(--pb-ink-muted)] hover:text-[var(--pb-ink)] hover:bg-[var(--pb-surface-hover)] rounded-t-md'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
