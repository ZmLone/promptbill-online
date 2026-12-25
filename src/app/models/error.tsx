'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ModelsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <AppShellError
      currentPath="/models"
      title="Unable to load AI Models directory"
      description="Something went wrong while rendering the model catalog. Try reloading this view or returning to your workspace."
      onReset={reset}
    />
  );
}
