import type { CompareModelProjection } from '@/lib/compareEngine';
import type { AppCommandCatalogEntry } from '@/design-system/shell/AppShellTypes';

export interface CatalogModelRow {
  slug: string;
  name: string;
  provider: string;
  providerSlug: string;
  score: number | null;
  contextWindow: string | null;
  inputPer1M: number | null;
  outputPer1M: number | null;
  blended3to1: number | null;
  tokensPerSec: number | null;
  openWeights: boolean;
  reasoning: boolean;
  evidenceStatus: 'Verified' | 'Estimated' | 'Unavailable';
  lifecycleStatus: string;
  releaseDate: string | null;
}

export interface TimelineSnapshotEvent {
  id: string;
  date: string;
  category: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface ProviderBreakdownPoint {
  provider: string;
  providerSlug: string;
  modelCount: number;
  medianBlended: number;
  topScore: number;
  colorIndex: number;
}

export interface AppShellSnapshot {
  generatedAt: string;
  syncDateIso: string;
  includedCount: number;
  activeCount: number;
  providerCount: number;
  verifiedEndpoints: number;
  medianBlended3to1: number | null;
  modalityCounts: Record<string, number>;
  catalogRows: CatalogModelRow[];
  calculatorModels: CompareModelProjection[];
  recentEvents: TimelineSnapshotEvent[];
  providerBreakdown: ProviderBreakdownPoint[];
  searchIndex: AppCommandCatalogEntry[];
}
