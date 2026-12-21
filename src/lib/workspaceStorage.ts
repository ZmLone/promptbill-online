import { dated, nonnegative, parseSavedWorkloads, record, savedWorkloadsKey, type SavedWorkload } from './savedWorkloads.ts';

export type Watch = { slug: string; input: number | null; output: number | null; seen: string };

type Workspace = { workloads: SavedWorkload[]; watches: Watch[] };
type Collection = keyof Workspace;

export const workspaceKey = 'promptbill-workspace-v2';
export const watchlistKey = 'promptbill-watchlist-v1';
const changeEvent = 'promptbill-workspace-change';

const collections: { [K in Collection]: { legacyKey: string; parse: (value: unknown) => Workspace[K] } } = {
  workloads: { legacyKey: savedWorkloadsKey, parse: parseSavedWorkloads },
  watches: {
    legacyKey: watchlistKey,
    parse(value) {
      if (!Array.isArray(value)) throw new Error('Invalid watchlist');
      const items = value.map((item: unknown): Watch => {
        if (!record(item)) throw new Error('Invalid watched model');
        const { slug, input, output, seen } = item;
        if (typeof slug !== 'string' || !slug.trim() || !dated(seen)
          || (input !== null && !nonnegative(input)) || (output !== null && !nonnegative(output))) {
          throw new Error('Invalid watched model');
        }
        return { slug, input, output, seen };
      });
      if (new Set(items.map(item => item.slug)).size !== items.length) throw new Error('Duplicate watched model');
      return items;
    },
  },
};

function readEnvelope(storage: Storage): Record<string, unknown> {
  const envelope: unknown = JSON.parse(storage.getItem(workspaceKey) ?? '{}');
  if (!record(envelope)) throw new Error('Invalid workspace data');
  return envelope;
}

function readCollection<K extends Collection>(storage: Storage, envelope: Record<string, unknown>, key: K): Workspace[K] {
  const { legacyKey, parse } = collections[key];
  return parse(Object.hasOwn(envelope, key) ? envelope[key] : JSON.parse(storage.getItem(legacyKey) ?? '[]'));
}

export function readWorkspace<K extends Collection>(storage: Storage, key: K): Workspace[K] {
  return readCollection(storage, readEnvelope(storage), key);
}

export function updateWorkspace<K extends Collection>(
  storage: Storage, key: K, change: (current: Workspace[K]) => Workspace[K],
): Workspace[K] {
  const envelope = readEnvelope(storage);
  const next = collections[key].parse(change(readCollection(storage, envelope, key)));
  // Preserve the other collection verbatim, even when that collection cannot be read.
  storage.setItem(workspaceKey, JSON.stringify({ ...envelope, [key]: next }));
  return next;
}

export function exportWorkspace(storage: Storage): string {
  const envelope = readEnvelope(storage);
  return JSON.stringify({
    version: 1,
    workloads: readCollection(storage, envelope, 'workloads'),
    watches: readCollection(storage, envelope, 'watches'),
  }, null, 2);
}

export function parseWorkspaceBackup(contents: string): Workspace {
  const backup: unknown = JSON.parse(contents);
  if (!record(backup) || backup.version !== 1) throw new Error('Unsupported workspace backup');
  return { workloads: collections.workloads.parse(backup.workloads), watches: collections.watches.parse(backup.watches) };
}

export function restoreWorkspace(storage: Storage, backup: Workspace) {
  const workloads = collections.workloads.parse(backup.workloads);
  const watches = collections.watches.parse(backup.watches);
  storage.setItem(workspaceKey, JSON.stringify({ workloads, watches }));
}

export class WorkspaceConflict extends Error {}

export async function saveWorkspace<T>(write: (storage: Storage) => T): Promise<T> {
  const commit = () => write(window.localStorage);
  const result = navigator.locks ? await navigator.locks.request(workspaceKey, commit) : commit();
  window.dispatchEvent(new Event(changeEvent));
  return result;
}

export function subscribeToWorkspace(refresh: () => void, additionalKeys: string[] = []) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || [workspaceKey, savedWorkloadsKey, watchlistKey, ...additionalKeys].includes(event.key)) refresh();
  }

  window.addEventListener('storage', onStorage);
  window.addEventListener(changeEvent, refresh);
  const timer = window.setTimeout(refresh, 0);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changeEvent, refresh);
  };
}
