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
  const [scrollState, setScrollState] = React.useState({
    init: false,
    left: false,
    right: false,
  });

  useEffect(() => {
    const el = strip.current;
    const current = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && el) {
      el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
    }

    const updateEdges = () => {
      if (!el) return;
      const left = el.scrollLeft > 2;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setScrollState((prev) =>
        prev.init && prev.left === left && prev.right === right
          ? prev
          : { init: true, left, right },
      );
    };

    updateEdges();
    el?.addEventListener('scroll', updateEdges, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(updateEdges) : null;
    if (observer && el) observer.observe(el);

    const root = document.documentElement;
    root.setAttribute('data-pricing-route', active);
    return () => {
      el?.removeEventListener('scroll', updateEdges);
      observer?.disconnect();
      root.removeAttribute('data-pricing-route');
    };
  }, [active]);

  return (
    <nav
      aria-label="Pricing sections"
      data-pricing-route={active}
      data-scroll-hint="true"
      data-scroll-init={scrollState.init ? 'true' : undefined}
      data-scroll-left={scrollState.left ? 'true' : undefined}
      data-scroll-right={scrollState.right ? 'true' : undefined}
      className="pb-section-tabs pb-pricing-nav"
    >
      <div ref={strip} className="pb-section-tabs-strip">
        {NAV_LINKS.map((item) => {
          const isCurrent = item.key === active;
          return (
            <Link
              prefetch={false}
              key={item.key}
              href={item.href}
              aria-current={isCurrent ? 'page' : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
