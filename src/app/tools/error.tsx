'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/tools" title="Unable to load this tool" onReset={reset} />;
}
