'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShellError
      currentPath="/dashboard"
      title="Unable to load your dashboard"
      description="Something went wrong while reading your workspace view. Your local browser watchlist and saved workloads have been preserved."
      onReset={reset}
    />
  );
}
