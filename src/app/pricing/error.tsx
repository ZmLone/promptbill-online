'use client';

import { usePathname } from 'next/navigation';
import { AppShellError } from '@/components/shell/AppShellStates';

const ROUTE_TITLES: Record<string, string> = {
  '/pricing': 'API Token Pricing',
  '/pricing/cheapest-models': 'Cheapest LLM API Models',
  '/pricing/price-history': 'LLM API Price History',
  '/pricing/ai-subscriptions': 'AI Subscriptions Pricing',
  '/pricing/image-models': 'Image Model Pricing',
  '/pricing/video-models': 'Video Model Pricing',
};

export default function PricingError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const pathname = usePathname() || '/pricing';
  const currentPath = pathname.startsWith('/pricing') ? pathname : '/pricing';
  const sectionName = ROUTE_TITLES[currentPath] ?? 'Pricing';

  return (
    <AppShellError
      currentPath={currentPath}
      title={`Unable to load ${sectionName}`}
      description="Something went wrong while rendering this pricing view. Try again or navigate to another section."
      onReset={reset}
    />
  );
}
