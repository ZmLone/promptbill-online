import dynamic from 'next/dynamic';

/**
 * Code-split compare workspace for /compare/[slug]: the server page's hero
 * (h1 + verdict summary) renders instantly and the heavy interactive
 * workspace hydrates as its own chunk.
 */
const CompareDetailWorkspace = dynamic(
  () => import('./compare/CompareDetailWorkspace').then((mod) => mod.CompareDetailWorkspace),
  {
    ssr: true,
    loading: () => (
      <div className="pb-panel space-y-3 p-5" role="status">
        <p className="text-sm text-[var(--pb-ink-muted)]">Loading comparison workspace…</p>
        <div className="pb-skeleton h-24" aria-hidden="true" />
      </div>
    ),
  },
);

export const LazyCompareDetailWorkspace = CompareDetailWorkspace;
export default CompareDetailWorkspace;
