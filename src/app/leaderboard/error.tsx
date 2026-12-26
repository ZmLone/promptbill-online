'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/leaderboard" title="Unable to load the leaderboard" onReset={reset} />;
}
