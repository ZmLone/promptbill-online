import { AppShellLoading } from '@/components/shell/AppShellStates';

export default function Loading() {
  return <AppShellLoading currentPath="/pricing/price-history" label="Loading LLM price history" />;
}
