'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function PricingError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShellError
      currentPath="/pricing"
      title="Unable to load API Token Pricing"
      description="Something went wrong while rendering the pricing table. Try again or navigate to another view."
      onReset={reset}
    />
  );
}
