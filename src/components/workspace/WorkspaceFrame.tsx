import type { ReactNode } from 'react';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import { WorkspaceNav, type WorkspacePage } from '@/components/WorkspaceNav';
import './workspace.css';

export function WorkspaceFrame({ page, title, description, children }: {
  page: Exclude<WorkspacePage, 'dashboard'>;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <ProductionAppShell currentPath={`/${page}`} pageTitle={title} pageSubtitle={description}>
      <div className="pb-workspace space-y-5">
        <WorkspaceNav current={page} />
        {children}
      </div>
    </ProductionAppShell>
  );
}
