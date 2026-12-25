'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ProviderHubError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AppShellError
      currentPath="/models"
      title="Could not load provider hub"
      description="An unexpected error occurred while rendering this provider's model portfolio and pricing analysis. You can retry or return to the model directory."
      onReset={reset}
    />
  );
}
