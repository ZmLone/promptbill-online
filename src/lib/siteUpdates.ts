import type { AdminSiteUpdate } from './adminModelSchema';

export type { AdminSiteUpdate };

export interface SiteUpdate extends AdminSiteUpdate {}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeSiteUpdateRecord(value: unknown): SiteUpdate | null {
  const rec = asRecord(value);
  if (!rec) return null;
  const now = new Date().toISOString();
  return {
    id: str(rec.id) || `update-${Date.now()}`,
    title: str(rec.title),
    message: str(rec.message),
    badgeLabel: str(rec.badgeLabel) || 'Update',
    linkText: str(rec.linkText),
    linkUrl: str(rec.linkUrl),
    displayStyle: rec.displayStyle === 'sticky-note' ? 'sticky-note' : 'top-bar',
    active: rec.active === true,
    createdAt: str(rec.createdAt) || now,
    updatedAt: str(rec.updatedAt) || now,
  };
}

export function parseSiteUpdatesFile(parsed: unknown): SiteUpdate[] {
  const list = Array.isArray(parsed)
    ? parsed
    : asRecord(parsed) && Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: unknown[] }).items)
      : [];
  return list
    .map((item) => normalizeSiteUpdateRecord(item))
    .filter((item): item is SiteUpdate => item !== null);
}

/** Active updates only, newest first. Empty array = render nothing. */
export function getActiveSiteUpdates(updates: SiteUpdate[]): SiteUpdate[] {
  return updates
    .filter((u) => u.active)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}
