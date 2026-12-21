export type SavedWorkload = {
  id: string;
  name: string;
  slug: string;
  input: number;
  output: number;
  calls: number;
  baseline: number | null;
  saved: string;
};

export const savedWorkloadsKey = 'promptbill-workloads-v1';

export function readSavedWorkloads(storage: Storage): SavedWorkload[] {
  const data: unknown = JSON.parse(storage.getItem(savedWorkloadsKey) ?? '[]');
  if (!Array.isArray(data) || !data.every(item =>
    item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.slug === 'string'
    && [item.input, item.output, item.calls].every(value => Number.isFinite(value) && value >= 0)
    && (item.baseline === null || Number.isFinite(item.baseline)) && typeof item.saved === 'string'
  )) {
    throw new Error('Invalid saved workloads');
  }
  return data;
}
