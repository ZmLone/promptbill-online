'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/watchlist" title="Unable to load watchlist" onReset={reset} />;
}
