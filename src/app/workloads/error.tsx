'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/workloads" title="Unable to load workloads" onReset={reset} />;
}
