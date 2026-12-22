import { escapeCsvCell } from './calculatorShare.ts';

type Cell = string | number | boolean | null | undefined;

export interface ComparisonExportModel {
  slug: string;
  name: string;
  provider: string;
  modality: string;
  endpoint: string;
  rateUnit: string;
  inputRate: number | null;
  outputRate: number | null;
  cachedRate: number | null;
  blendedRate: number | null;
  estimatedCost: number | null;
  score: number | null;
  tokensPerSecond: number | null;
  latencyMs: number | null;
  context: string | number | null;
  batchDiscount: number | null;
}

export interface ComparisonExportSnapshot {
  models: ComparisonExportModel[];
  endpointMode: string;
  inputTokens: number;
  outputTokens: number;
  workloadKind: 'saved-monthly' | 'token-volume';
  catalogVerifiedDate?: string;
  exportedAt: string;
}

// Export only this allowlist; browser URLs and local workspace records stay out.
export function buildComparisonExportCsv(snapshot: ComparisonExportSnapshot): string {
  const lines: Cell[][] = [['Section', 'Metric', 'Unit', ...snapshot.models.map(m => m.name)]];
  const metadata = (label: string, value: Cell, unit = '') => {
    lines.push(['Assumption', label, unit, ...snapshot.models.map(() => value ?? 'N/A')]);
  };
  const metric = (label: string, unit: string, value: (model: ComparisonExportModel) => Cell) => {
    lines.push(['Model', label, unit, ...snapshot.models.map(m => value(m) ?? 'N/A')]);
  };
  metadata('Exported at (UTC)', snapshot.exportedAt);
  metadata('Latest catalog verification', snapshot.catalogVerifiedDate);
  metadata('Source', 'PromptBill catalog snapshot; /compare; /methodology');
  metadata('Endpoint policy', snapshot.endpointMode);
  metadata('Workload kind', snapshot.workloadKind);
  metadata('Input tokens', snapshot.inputTokens, 'tokens');
  metadata('Output tokens', snapshot.outputTokens, 'tokens');
  metadata('Estimate limitations', 'Standard rates only; no cache, batch, retries, tiered or long-context adjustments. Estimates are not invoices.');
  metadata('Endpoint limitations', 'Catalog endpoint choices use a reference workload; endpoints are not reselected for these token totals.');
  metadata('Benchmark limitations', 'Scores across modalities are not comparable; scores do not establish task success.');
  metadata('Date limitations', 'Catalog verification date is not a per-rate effective date.');
  metric('Slug', '', m => m.slug);
  metric('Provider', '', m => m.provider);
  metric('Modality', '', m => m.modality);
  metric('Endpoint', '', m => m.endpoint);
  metric('Rate unit', '', m => m.rateUnit);
  metric('Input price', 'USD / listed rate unit', m => m.inputRate);
  metric('Output price', 'USD / listed rate unit', m => m.outputRate);
  metric('Cached input price', 'USD / listed rate unit', m => m.cachedRate);
  metric('3:1 blended price', 'USD / 1M tokens', m => m.blendedRate);
  metric('Estimated API cost', 'USD', m => m.estimatedCost);
  metric('Benchmark score', 'modality-specific', m => m.score);
  metric('Throughput', 'tokens / second', m => m.tokensPerSecond);
  metric('Latency', 'ms', m => m.latencyMs);
  metric('Context', 'tokens (K/M suffixes preserved)', m => m.context);
  metric('Batch discount', 'fraction (0-1); excluded from estimate', m => m.batchDiscount);
  return lines.map(row => row.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}
