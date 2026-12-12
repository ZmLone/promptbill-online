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
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-pricing-route', active);
    return () => root.removeAttribute('data-pricing-route');
  }, [active]);

  const activeColors: Record<PricingRouteKey, string> = {
    'llm-pricing': 'border-emerald-500 text-emerald-800',
    'cheapest-models': 'border-lime-500 text-lime-800',
    'image-models': 'border-fuchsia-500 text-fuchsia-800',
    'video-models': 'border-indigo-500 text-indigo-800',
    'ai-subscriptions': 'border-cyan-500 text-cyan-800',
    'price-history': 'border-amber-500 text-amber-800',
  };

  return (
    <nav
      aria-label="Pricing sections"
      data-pricing-route={active}
      className="flex justify-center border-b border-slate-200 pb-3"
    >
      <div className="inline-flex flex-wrap items-center justify-center gap-2 sm:gap-4">
        {NAV_LINKS.map((item) => {
          const isCurrent = item.key === active;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`min-h-[44px] inline-flex items-center px-3 text-sm transition-colors border-b-2 -mb-[13px] ${
                isCurrent
                  ? `${activeColors[item.key]} font-semibold`
                  : 'border-transparent font-medium text-slate-600 hover:text-slate-950'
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
