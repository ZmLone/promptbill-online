import React, { useCallback, useMemo, useState } from 'react';
import { PrecisionMark } from '@/components/home/PrecisionMark';
import {
  APP_NAV_GROUPS,
  Alert,
  AppShellLayout,
  useShellPreferences,
  type BreadcrumbItem,
} from '@/design-system';
import type { AppShellSnapshot } from './types';
import { DashboardView } from './views/DashboardView';
import { ModelCatalogView } from './views/ModelCatalogView';
import { CalculatorWorkspaceView, type CalculatorPreset } from './views/CalculatorWorkspaceView';

declare global {
  interface Window {
    __PB_APP_SHELL_SNAPSHOT__?: AppShellSnapshot;
  }
}

type ProtoRoute = '/dashboard' | '/models' | '/calculator';

function normalizeRoute(pathname: string): ProtoRoute {
  if (pathname === '/models' || pathname.startsWith('/models/')) return '/models';
  if (pathname === '/calculator' || pathname.startsWith('/calculator/')) return '/calculator';
  return '/dashboard';
}

export function AppShellPrototype({ snapshot }: { snapshot: AppShellSnapshot }) {
  const [route, setRoute] = useState<ProtoRoute>(() =>
    typeof window !== 'undefined' ? normalizeRoute(window.location.pathname) : '/dashboard',
  );
  const [calcPreset, setCalcPreset] = useState<CalculatorPreset | null>(null);
  const [externalNotice, setExternalNotice] = useState<string | null>(null);
  const { prefs, toggleWidthMode } = useShellPreferences();

  const navigate = useCallback((href: string) => {
    const clean = href.split('?')[0].split('#')[0];
    if (clean === '/' ) {
      // Same-origin homepage preview served at /__home for theme continuity testing
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/__home');
      return;
    }
    if (clean === '/dashboard' || clean === '/models' || clean === '/calculator') {
      setExternalNotice(null);
      setRoute(clean);
      if (typeof window !== 'undefined' && window.location.pathname !== clean) {
        window.history.pushState({ route: clean }, '', clean);
      }
      window.scrollTo({ top: 0 });
      return;
    }
    setExternalNotice(href);
  }, []);

  React.useEffect(() => {
    const onPop = () => {
      setRoute(normalizeRoute(window.location.pathname));
      setExternalNotice(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    if (route === '/models') {
      return [
        { label: 'Workspace', href: '/dashboard' },
        { label: 'Intelligence' },
        { label: 'AI Models' },
      ];
    }
    if (route === '/calculator') {
      return [
        { label: 'Workspace', href: '/dashboard' },
        { label: 'Pricing & Tools' },
        { label: 'Cost Calculator' },
      ];
    }
    return [
      { label: 'Workspace', href: '/dashboard' },
      { label: 'Dashboard' },
    ];
  }, [route]);

  const brandSlot = (
    <a
      href="/__home"
      className="inline-flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em] no-underline"
      style={{ color: 'var(--pb-ink)' }}
    >
      <PrecisionMark size={24} />
      <span className="truncate">PromptBill</span>
    </a>
  );

  return (
    <AppShellLayout
      currentPath={route}
      navGroups={APP_NAV_GROUPS}
      breadcrumbs={breadcrumbs}
      brandSlot={brandSlot}
      onNavigate={navigate}
      catalogSearchEntries={snapshot.searchIndex}
      footerNote="Stage 7B prototype · Isolated from production"
    >
      {externalNotice && (
        <Alert
          variant="info"
          title="Production route destination (prototype scope)"
          onDismiss={() => setExternalNotice(null)}
        >
          Navigation to <code className="pb-mono text-[12px]">{externalNotice}</code> is wired to a verified real route in the repository. Only <strong>Dashboard</strong>, <strong>AI Models</strong>, and <strong>Cost Calculator</strong> are rendered in this isolated Stage 7B prototype.
        </Alert>
      )}

      {route === '/dashboard' && (
        <DashboardView
          snapshot={snapshot}
          widthMode={prefs.widthMode}
          onToggleWidthMode={toggleWidthMode}
          onOpenCatalog={() => navigate('/models')}
          onOpenCalculator={(preset) => {
            setCalcPreset(preset ?? null);
            navigate('/calculator');
          }}
          onNavigateExternal={navigate}
        />
      )}

      {route === '/models' && (
        <ModelCatalogView
          rows={snapshot.catalogRows}
          widthMode={prefs.widthMode}
          onToggleWidthMode={toggleWidthMode}
          onCompareSelected={(slugs) => {
            navigate(`/compare?models=${encodeURIComponent(slugs.join(','))}`);
          }}
          onOpenModelInCalculator={(slug) => {
            setCalcPreset({ slug, inputM: 7.5, outputM: 2.5, cache: 0, batch: 0 });
            navigate('/calculator');
          }}
        />
      )}

      {route === '/calculator' && (
        <CalculatorWorkspaceView
          models={snapshot.calculatorModels}
          initialPreset={calcPreset}
          onNavigateExternal={navigate}
        />
      )}
    </AppShellLayout>
  );
}
