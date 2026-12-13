'use client';

import dynamic from 'next/dynamic';

const ModelJobMatcher = dynamic(
  () => import('../ModelJobMatcher').then((mod) => mod.ModelJobMatcher),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-500">
        Loading model finder…
      </div>
    ),
  },
);

export function LazyModelJobMatcher(props: {
  currentSlug?: string;
  currentModelName?: string;
}) {
  return (
    <ModelJobMatcher
      currentSlug={props.currentSlug}
      currentModelName={props.currentModelName}
    />
  );
}
