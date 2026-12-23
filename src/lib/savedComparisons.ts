// Browser-local saved comparisons store (P03-02).
// Pure validation + Storage helpers compatible with Node unit tests.

import type { EndpointSelectionMode } from './endpointPricing.ts';

export const SAVED_COMPARISONS_STORAGE_KEY = 'promptbill-saved-comparisons-v1';
export const SAVED_COMPARISONS_EVENT = 'promptbill-saved-comparisons-change';
const MAX_SAVED_COMPARISONS = 25;

export interface SavedComparisonRecord {
  id: string;
  name: string;
  slugs: string[];
  labels: string[];
  endpointMode: EndpointSelectionMode;
  volumeM: number;
  workloadInput: number | null;
  workloadOutput: number | null;
  cacheHitPercent: number;
  batchPercent: number;
  priority: string;
  diffOnly: boolean;
  href: string;
  savedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeCompareHref(href: unknown): href is string {
  return typeof href === 'string' && href.startsWith('/compare') && !href.startsWith('//');
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export function parseSavedComparisons(raw: unknown): SavedComparisonRecord[] {
  if (!Array.isArray(raw)) return [];
  const results: SavedComparisonRecord[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
    const slugs = Array.isArray(item.slugs)
      ? item.slugs.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
      : [];
    const labels = Array.isArray(item.labels)
      ? item.labels.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
      : [];
    const endpointMode: EndpointSelectionMode =
      item.endpointMode === 'first-party' || item.endpointMode === 'official'
        ? 'first-party'
        : 'cheapest';
    const volumeM = isFiniteNonNeg(item.volumeM) && item.volumeM > 0 ? item.volumeM : 1;
    const workloadInput = isFiniteNonNeg(item.workloadInput) ? item.workloadInput : null;
    const workloadOutput = isFiniteNonNeg(item.workloadOutput) ? item.workloadOutput : null;
    const cacheHitPercent =
      isFiniteNonNeg(item.cacheHitPercent) && item.cacheHitPercent <= 100 ? item.cacheHitPercent : 0;
    const batchPercent =
      isFiniteNonNeg(item.batchPercent) && item.batchPercent <= 100 ? item.batchPercent : 0;
    const priority = typeof item.priority === 'string' ? item.priority : 'all';
    const diffOnly = item.diffOnly === true;
    const href = item.href;
    const savedAt = typeof item.savedAt === 'string' ? item.savedAt : '';

    if (
      !id ||
      !name ||
      slugs.length < 2 ||
      labels.length < 2 ||
      !isSafeCompareHref(href) ||
      Number.isNaN(Date.parse(savedAt)) ||
      seenIds.has(id)
    ) {
      continue;
    }

    seenIds.add(id);
    results.push({
      id,
      name,
      slugs,
      labels,
      endpointMode,
      volumeM,
      workloadInput,
      workloadOutput,
      cacheHitPercent,
      batchPercent,
      priority,
      diffOnly,
      href,
      savedAt,
    });
    if (results.length >= MAX_SAVED_COMPARISONS) break;
  }

  return results;
}

export function readSavedComparisons(storage: Storage): SavedComparisonRecord[] {
  try {
    const raw = storage.getItem(SAVED_COMPARISONS_STORAGE_KEY);
    return raw ? parseSavedComparisons(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveComparisonRecord(
  storage: Storage,
  entry: Omit<SavedComparisonRecord, 'id' | 'savedAt'> & { id?: string; savedAt?: string },
): SavedComparisonRecord[] {
  const savedAt = entry.savedAt ?? new Date().toISOString();
  const id = entry.id ?? `${entry.slugs.join('::')}::${entry.endpointMode}::${entry.cacheHitPercent}::${entry.batchPercent}`;
  const candidate: SavedComparisonRecord = {
    ...entry,
    id,
    name: entry.name.trim().slice(0, 120) || entry.labels.slice(0, 3).join(' vs '),
    savedAt,
  };
  const existing = readSavedComparisons(storage).filter((r) => r.id !== id);
  const next = parseSavedComparisons([candidate, ...existing]).slice(0, MAX_SAVED_COMPARISONS);
  try {
    storage.setItem(SAVED_COMPARISONS_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SAVED_COMPARISONS_EVENT));
    }
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
  return next;
}

export function deleteSavedComparisonRecord(
  storage: Storage,
  id: string,
): SavedComparisonRecord[] {
  const next = readSavedComparisons(storage).filter((r) => r.id !== id);
  try {
    storage.setItem(SAVED_COMPARISONS_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SAVED_COMPARISONS_EVENT));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}
