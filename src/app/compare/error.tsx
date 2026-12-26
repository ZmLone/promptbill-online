'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/compare" title="Unable to load comparisons" onReset={reset} />;
}
