import Link from 'next/link';

export type PricingRouteKey =
  | 'overview'
  | 'pricing'
  | 'cheapest-models'
  | 'image-models'
  | 'price-history'
  | 'ai-subscriptions';

interface PricingSectionNavProps {
  active?: PricingRouteKey;
}

const NAV_ITEMS: Array<{ key: PricingRouteKey; label: string; href: string }> = [
  { key: 'overview', label: 'All LLM APIs', href: '/pricing' },
  { key: 'cheapest-models', label: 'Cheapest Models', href: '/pricing/cheapest-models' },
  { key: 'image-models', label: 'Image & Vision', href: '/pricing/image-models' },
  { key: 'price-history', label: 'Price History', href: '/pricing/price-history' },
  { key: 'ai-subscriptions', label: 'AI Subscriptions', href: '/pricing/ai-subscriptions' },
];

export function PricingSectionNav({ active = 'overview' }: PricingSectionNavProps) {
  const normalizedActive = active === 'pricing' ? 'overview' : active;

  return (
    <nav
      aria-label="Pricing sections"
      className="flex flex-wrap items-center justify-center gap-2 border-b border-slate-200 pb-4"
    >
      {NAV_ITEMS.map((item) => {
        const isActive = item.key === normalizedActive;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-slate-950 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
