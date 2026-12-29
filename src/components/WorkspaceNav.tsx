import Link from 'next/link';

const pages = {
  dashboard: 'Dashboard',
  workloads: 'Workloads',
  watchlist: 'Watchlist',
  alerts: 'Alerts',
  updates: 'Updates',
} as const;

export type WorkspacePage = keyof typeof pages;

export function WorkspaceNav({ current }: { current: WorkspacePage }) {
  return <nav aria-label="Personal workspace" className="ws-nav flex flex-wrap gap-3">
    {Object.entries(pages).map(([path, label]) =>
      <Link prefetch={false} key={path} aria-current={path === current ? 'page' : undefined} href={'/' + path}
        className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold aria-[current=page]:bg-emerald-900 aria-[current=page]:text-white">
        {label}
      </Link>
    )}
  </nav>;
}
