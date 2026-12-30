import type { CatalogModel } from '@/lib/catalog';
import type { CompatibleBenchmarkGroup, ModelIntelligenceProfile } from '@/lib/modelProfileServer';

type Row = {
  slug: string;
  name: string;
  value: number;
  current: boolean;
  source?: string | null;
  evidence?: string;
};

export type BenchmarkView = {
  id: string;
  kind: string;
  label: string;
  unit: string;
  axis: number;
  direction: 'higher' | 'lower';
  method: string;
  rows: Row[];
};

const DOMAINS = [
  ['Coding', 'co'], ['Reasoning', 're'], ['Agentic', 'ag'], ['Multimodal', 'mm'],
  ['Knowledge', 'kn'], ['Multilingual', 'ml'], ['Instruction following', 'if'], ['Math', 'ma'],
] as const;

export function buildBenchmarkViews(model: CatalogModel, profile: ModelIntelligenceProfile,
  peers: CatalogModel[], matched: CompatibleBenchmarkGroup[]): BenchmarkView[] {
  const vendor = (profile.evaluations ?? []).map((test, index): BenchmarkView => {
    const compatible = matched.find((group) =>
      group.benchmark === test.name && group.unit === test.unit &&
      group.direction === (test.direction ?? 'higher'),
    );
    const rows = (compatible?.rows ?? []).filter((row) => !row.isCurrent &&
      row.reportedBy === test.reportedBy && row.method === test.method &&
      row.date === test.date && row.url === test.url && Number.isFinite(row.value),
    ).map((row) => ({ slug: row.slug, name: row.name, value: row.value, current: false, source: row.url }));
    rows.push({ slug: model.slug, name: model.name, value: test.value, current: true, source: test.url });
    const direction = test.direction ?? 'higher';
    rows.sort((a, b) => direction === 'higher' ? b.value - a.value : a.value - b.value);
    return {
      id: `vendor-${index}`, kind: 'Vendor-reported evaluation', label: test.name, unit: test.unit,
      axis: test.unit === 'percent' ? 100 : Math.max(1, ...rows.map((row) => row.value)),
      direction, method: `${test.reportedBy} · ${test.date} · ${test.method}`, rows,
    };
  });
  const independent = (profile.independentBenchmarks ?? []).map((test, index): BenchmarkView => ({
    id: `independent-${index}`, kind: 'Independent evaluation', label: test.name, unit: test.unit,
    axis: test.unit === 'percent' ? 100 : Math.max(1, test.value),
    direction: test.direction ?? 'higher',
    method: `${test.reportedBy} · ${test.date} · ${test.method} · ${test.conditions} (n=${test.samples})`,
    rows: [{ slug: model.slug, name: model.name, value: test.value, current: true, source: test.url }],
  }));
  const catalog = model.modality !== 'text' ? [] : DOMAINS.flatMap(([label, key]): BenchmarkView[] => {
    if (model[key] === null) return [];
    const rows = [model, ...peers.slice(0, 4)].flatMap((item): Row[] => {
      const value = item[key];
      if (value === null || !Number.isFinite(value) || value < 0 || value > 100) return [];
      return [{
        slug: item.slug, name: item.name, value, current: item.slug === model.slug,
        source: item.benchmarkProvenance.sourceUrl, evidence: item.benchmarkProvenance.status,
      }];
    }).sort((a, b) => b.value - a.value);
    if (!rows.some((row) => row.current)) return [];
    return [{
      id: key, kind: 'Catalog capability scores', label, unit: '', axis: 100, direction: 'higher',
      method: 'Catalog scores can come from different sources and test conditions. Use them for discovery.',
      rows,
    }];
  });
  return [...independent, ...vendor.sort((a, b) => b.rows.length - a.rows.length), ...catalog];
}
