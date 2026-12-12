import dynamic from 'next/dynamic';

/**
 * Lazy brand-icon swapper hint for client parents: prefer importing
 * ModelLogo directly (it is now a server component, so it costs no client
 * JS). This wrapper exists for call sites that must stay client islands
 * (search dropdowns, tables) — it resolves to the same server component
 * through a dynamic boundary so the lobehub icons stay off the client path.
 */
const ModelLogo = dynamic(
  () => import('./ModelLogo.server').then((mod) => mod.ModelLogo),
  {
    ssr: true,
    loading: () => (
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-white ring-1 ring-slate-200" aria-hidden="true" />
    ),
  },
);

export const LazyModelLogo = ModelLogo;
export default ModelLogo;
