'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/alternatives" title="Unable to load model alternatives" onReset={reset} />;
}
