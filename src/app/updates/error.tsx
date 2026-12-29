'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/updates" title="Unable to load updates" onReset={reset} />;
}
