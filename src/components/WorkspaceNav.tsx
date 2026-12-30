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
  return (
    <nav aria-label="Personal workspace" className="pb-section-tabs pb-ws-nav">
      <div className="pb-section-tabs-strip">
        {Object.entries(pages).map(([path, label]) => (
          <Link
            prefetch={false}
            key={path}
            aria-current={path === current ? 'page' : undefined}
            href={'/' + path}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
