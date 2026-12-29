import type { ReactNode } from 'react';
import '@/components/tools/workbench.css';
import './pricing.css';
import { ProductionAppShell } from '@/components/shell/ProductionAppShell';
import { PricingSectionNav, type PricingRouteKey } from '@/components/PricingSectionNav';

export interface PricingFrameProps {
  currentPath: string;
  active: PricingRouteKey;
  eyebrow: string;
  title: string;
  description: string;
  metaItems?: ReactNode[];
  action?: ReactNode;
  children: ReactNode;
}

export function PricingFrame({
  currentPath,
  active,
  eyebrow,
  title,
  description,
  metaItems,
  action,
  children,
}: PricingFrameProps) {
  return (
    <ProductionAppShell currentPath={currentPath}>
      <div className="pb-workbench pb-pricing space-y-6 pb-8">
        <header data-pricing-hero="true" className="pb-tool-heading pb-pricing-header">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 space-y-2">
              <p className="pb-pricing-eyebrow">{eyebrow}</p>
              <h1 data-hero-heading="true">{title}</h1>
              <p
                data-page-summary="true"
                className="max-w-3xl text-sm leading-relaxed text-[var(--pb-ink-muted)]"
              >
                {description}
              </p>
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>

          {metaItems && metaItems.length > 0 ? (
            <div className="pb-pricing-meta pt-1">
              {metaItems.map((item, idx) => (
                <span key={idx}>{item}</span>
              ))}
            </div>
          ) : null}
        </header>

        <PricingSectionNav active={active} />

        {children}
      </div>
    </ProductionAppShell>
  );
}
