import type { ReactNode } from 'react';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import './workbench.css';

export function ToolWorkspace({
  path,
  title,
  description,
  children,
}: {
  path: string;
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <ProductionAppShell currentPath={path}>
      <div className="pb-workbench">
        {title && (
          <header className="pb-tool-heading">
            <h1 data-hero-heading="true">{title}</h1>
            {description && <p>{description}</p>}
          </header>
        )}
        {children}
      </div>
    </ProductionAppShell>
  );
}
