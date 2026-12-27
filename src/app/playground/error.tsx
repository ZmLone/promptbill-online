'use client';

import { AppShellError } from '@/components/shell/AppShellStates';

export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return <AppShellError currentPath="/playground" title="Unable to load Playground" onReset={reset} />;
}
