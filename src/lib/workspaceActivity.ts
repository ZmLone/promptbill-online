import { dated, nonnegative, record } from './savedWorkloads.ts';

export type RecentComparison = {
  id: string;
  slugs: string[];
  labels: string[];
  href: string;
  visited: string;
};

export type PlaygroundSession = {
  id: string;
  models: string[];
  totalTokens: number;
  estimatedUsd: number | null;
  ranAt: string;
};

export const recentComparisonsKey = 'promptbill-recent-comparisons-v1';
export const playgroundSessionsKey = 'promptbill-playground-sessions-v1';
export const activityChangeEvent = 'promptbill-workspace-activity-change';

const MAX_ITEMS = 5;

function isSafeRelativeHref(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('/compare') && !value.startsWith('//');
}

export function parseRecentComparisons(value: unknown): RecentComparison[] {
  if (!Array.isArray(value)) return [];
  const items: RecentComparison[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!record(entry)) continue;
    const { id, slugs, labels, href, visited } = entry;
    if (
      typeof id !== 'string' || !id
      || !Array.isArray(slugs) || slugs.length === 0 || !slugs.every(item => typeof item === 'string' && item.trim())
      || !Array.isArray(labels) || labels.length === 0 || !labels.every(item => typeof item === 'string' && item.trim())
      || !isSafeRelativeHref(href)
      || !dated(visited)
      || seen.has(href)
    ) {
      continue;
    }
    seen.add(href);
    items.push({ id, slugs: slugs.slice(0, 6), labels: labels.slice(0, 6), href, visited });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

export function parsePlaygroundSessions(value: unknown): PlaygroundSession[] {
  if (!Array.isArray(value)) return [];
  const items: PlaygroundSession[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!record(entry)) continue;
    const { id, models, totalTokens, estimatedUsd, ranAt } = entry;
    if (
      typeof id !== 'string' || !id
      || !Array.isArray(models) || models.length === 0 || !models.every(item => typeof item === 'string' && item.trim())
      || !nonnegative(totalTokens)
      || (estimatedUsd !== null && !nonnegative(estimatedUsd))
      || !dated(ranAt)
      || seen.has(id)
    ) {
      continue;
    }
    seen.add(id);
    items.push({ id, models: models.slice(0, 4), totalTokens, estimatedUsd, ranAt });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

export function readRecentComparisons(storage: Storage): RecentComparison[] {
  try {
    const raw = storage.getItem(recentComparisonsKey);
    return raw ? parseRecentComparisons(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function readPlaygroundSessions(storage: Storage): PlaygroundSession[] {
  try {
    const raw = storage.getItem(playgroundSessionsKey);
    return raw ? parsePlaygroundSessions(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function notifyActivityChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(activityChangeEvent));
  }
}

export function recordRecentComparison(storage: Storage, entry: Omit<RecentComparison, 'id' | 'visited'> & { visited?: string }) {
  if (!isSafeRelativeHref(entry.href) || entry.slugs.length === 0 || entry.labels.length === 0) return;
  try {
    const visited = entry.visited ?? new Date().toISOString();
    const nextItem: RecentComparison = {
      id: entry.href,
      slugs: entry.slugs.slice(0, 6),
      labels: entry.labels.slice(0, 6),
      href: entry.href,
      visited,
    };
    const existing = readRecentComparisons(storage).filter(item => item.href !== entry.href);
    storage.setItem(recentComparisonsKey, JSON.stringify([nextItem, ...existing].slice(0, MAX_ITEMS)));
    notifyActivityChange();
  } catch {
    // Ignore storage quota / blocked storage errors for optional activity history.
  }
}

export function recordPlaygroundSession(storage: Storage, entry: Omit<PlaygroundSession, 'id' | 'ranAt'> & { id?: string; ranAt?: string }) {
  if (entry.models.length === 0 || !nonnegative(entry.totalTokens)) return;
  if (entry.estimatedUsd !== null && !nonnegative(entry.estimatedUsd)) return;
  try {
    const ranAt = entry.ranAt ?? new Date().toISOString();
    const nextItem: PlaygroundSession = {
      id: entry.id ?? `${ranAt}-${entry.models.join(',')}`,
      models: entry.models.slice(0, 4),
      totalTokens: Math.round(entry.totalTokens),
      estimatedUsd: entry.estimatedUsd,
      ranAt,
    };
    const existing = readPlaygroundSessions(storage).filter(item => item.id !== nextItem.id);
    storage.setItem(playgroundSessionsKey, JSON.stringify([nextItem, ...existing].slice(0, MAX_ITEMS)));
    notifyActivityChange();
  } catch {
    // Ignore storage quota / blocked storage errors for optional activity history.
  }
}

export function clearRecentComparisons(storage: Storage) {
  try {
    storage.removeItem(recentComparisonsKey);
    notifyActivityChange();
  } catch {
    // Ignore blocked storage.
  }
}

export function clearPlaygroundSessions(storage: Storage) {
  try {
    storage.removeItem(playgroundSessionsKey);
    notifyActivityChange();
  } catch {
    // Ignore blocked storage.
  }
}
