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
      <div className="rounded-xl border border-stone-200 bg-white px-5 py-10 text-sm text-stone-500">
        Loading comparison workspace...
      </div>
    ),
  },
);

export const LazyCompareDetailWorkspace = CompareDetailWorkspace;
export default CompareDetailWorkspace;
