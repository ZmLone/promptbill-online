'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ModelDetailError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <AppShellError
      currentPath="/models"
      title="Could not load model details"
      description="An unexpected error occurred while rendering this model's pricing and benchmark intelligence. You can retry or return to the model directory."
      onReset={reset}
    />
  );
}
