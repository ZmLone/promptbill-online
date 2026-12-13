import {
  getModelStatusBadge,
  type CatalogLifecycleRecord,
} from '../lib/catalogClient';

/**
 * Small lifecycle pill (Preview / Deprecated / Retired / Superseded /
 * Legacy). Renders nothing for active models or records with no status.
 */
export function ModelStatusBadge({
  record,
  status,
  className = '',
}: {
  record?: CatalogLifecycleRecord | null;
  status?: string | null;
  className?: string;
}) {
  const badge = getModelStatusBadge(record ?? status ?? null);
  if (!badge) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${badge.className} ${className}`}
    >
      {badge.label}
    </span>
  );
}
