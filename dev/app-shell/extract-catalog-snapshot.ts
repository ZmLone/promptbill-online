/**
 * Extracts a live, read-only JSON snapshot from canonical repository helpers
 * and `src/data/models.json` for the isolated Stage 7B dev-only prototype.
 * Never mutates data or imports into `src/app/` production routes.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  getActivelyTrackedCatalogModels,
  getAllProviderSlugs,
  getIncludedCatalogModels,
  getModelEvidenceProfile,
  type CatalogModel,
} from '@/lib/catalog';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import { buildCompareModelProjection } from '@/lib/compareModelData';
import { buildCatalogTimeline } from '@/lib/catalogUpdates';
import { computeTokenBlended3to1 } from '@/lib/discoveryFoundation';
import { getEffectiveModelRates } from '@/lib/endpointPricing';
import type { AppCommandCatalogEntry } from '@/design-system/shell/AppShellTypes';
import type {
  AppShellSnapshot,
  CatalogModelRow,
  ProviderBreakdownPoint,
  TimelineSnapshotEvent,
} from './types';

function evidenceLabel(status: string): 'Verified' | 'Estimated' | 'Unavailable' {
  const s = status.toLowerCase();
  if (s === 'verified') return 'Verified';
  if (s === 'estimated') return 'Estimated';
  return 'Unavailable';
}

function isOpenWeight(model: CatalogModel): boolean {
  const lic = (model.license ?? '').toLowerCase();
  return (
    lic.includes('apache') ||
    lic.includes('mit') ||
    lic.includes('llama') ||
    lic.includes('open') ||
    lic.includes('bsd') ||
    lic.includes('gemma') ||
    lic.includes('qwen')
  );
}

function hasReasoningFlag(model: CatalogModel): boolean {
  const caps = model.capabilities as Record<string, unknown> | undefined;
  if (caps && typeof caps.reasoning === 'boolean') return caps.reasoning;
  if (caps && typeof caps.thinking === 'boolean') return caps.thinking;
  return typeof model.re === 'number' && model.re >= 75;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function buildSnapshot(): AppShellSnapshot {
  const includedModels = getIncludedCatalogModels();
  const activeModels = getActivelyTrackedCatalogModels();
  const freshness = getRegistryFreshnessSummary();
  const providers = getAllProviderSlugs();

  const verifiedEndpoints = activeModels.reduce(
    (sum, m) =>
      sum +
      (Array.isArray(m.hostingEndpoints)
        ? m.hostingEndpoints.filter((e) => e.evidenceStatus === 'Verified').length
        : 0),
    0,
  );

  const modalityCounts = includedModels.reduce(
    (acc, m) => {
      const mod = m.modality || 'text';
      acc[mod] = (acc[mod] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const textActiveModels = activeModels
    .filter(
      (m) =>
        m.modality === 'text' &&
        m.pricingUnit === 'per_1m_tokens' &&
        typeof m.inputPer1M === 'number' &&
        typeof m.outputPer1M === 'number',
    )
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));

  const catalogRows: CatalogModelRow[] = textActiveModels.map((m) => {
    const rates = getEffectiveModelRates(m);
    const input = rates.inputPer1M ?? m.inputPer1M ?? null;
    const output = rates.outputPer1M ?? m.outputPer1M ?? null;
    const blended = computeTokenBlended3to1(m.pricingUnit, input, output);
    const ev = getModelEvidenceProfile(m);
    const speed =
      typeof m.tokPerSec === 'number'
        ? m.tokPerSec
        : typeof m.tokensPerSecond === 'number'
          ? m.tokensPerSecond
          : typeof m.speedTokensPerSec === 'number'
            ? m.speedTokensPerSec
            : null;
    return {
      slug: m.slug,
      name: m.name,
      provider: m.provider,
      providerSlug: m.providerSlug,
      score: typeof m.score === 'number' ? m.score : null,
      contextWindow: m.contextWindow ?? null,
      inputPer1M: typeof input === 'number' ? input : null,
      outputPer1M: typeof output === 'number' ? output : null,
      blended3to1: typeof blended === 'number' ? blended : null,
      tokensPerSec: speed,
      openWeights: isOpenWeight(m),
      reasoning: hasReasoningFlag(m),
      evidenceStatus: evidenceLabel(ev.overallStatus),
      lifecycleStatus: m.lifecycleStatus ?? 'Active',
      releaseDate: m.releaseDate ?? null,
    };
  });

  const blendedValues = catalogRows
    .map((r) => r.blended3to1)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);

  const calculatorModels = textActiveModels.slice(0, 40).map((m) => buildCompareModelProjection(m));

  const timeline = buildCatalogTimeline(includedModels);
  const recentEvents: TimelineSnapshotEvent[] = timeline.slice(0, 12).map((e, idx) => ({
    id: `${e.category}-${e.date}-${idx}`,
    date: (e.date ?? '').slice(0, 10),
    category: e.category,
    title: e.title,
    subtitle: e.detail ?? '',
    href: e.modelSlug ? `/models/${e.modelSlug}` : '/updates',
  }));

  // Aggregate provider breakdown (top 6 by model count with valid scores & prices)
  const byProvider = new Map<string, { name: string; slug: string; blended: number[]; scores: number[] }>();
  for (const r of catalogRows) {
    if (r.blended3to1 === null || r.blended3to1 <= 0 || r.score === null) continue;
    const entry = byProvider.get(r.providerSlug) ?? {
      name: r.provider,
      slug: r.providerSlug,
      blended: [],
      scores: [],
    };
    entry.blended.push(r.blended3to1);
    entry.scores.push(r.score);
    byProvider.set(r.providerSlug, entry);
  }

  const providerBreakdown: ProviderBreakdownPoint[] = [...byProvider.values()]
    .sort((a, b) => b.blended.length - a.blended.length)
    .slice(0, 6)
    .map((entry, idx) => ({
      provider: entry.name,
      providerSlug: entry.slug,
      modelCount: entry.blended.length,
      medianBlended: median(entry.blended) ?? 0,
      topScore: Math.max(...entry.scores),
      colorIndex: idx,
    }));

  // Reuse slim public/data/models-index.json when present for exact ⌘K parity
  let searchIndex: AppCommandCatalogEntry[] = [];
  const indexPath = path.resolve(process.cwd(), 'public/data/models-index.json');
  if (fs.existsSync(indexPath)) {
    const parsed = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { models?: unknown[] }).models)
        ? (parsed as { models: AppCommandCatalogEntry[] }).models
        : [];
    searchIndex = arr.slice(0, 400).map((e) => ({
      id: String(e.id ?? e.slug),
      slug: e.slug,
      name: e.name ?? e.slug,
      provider: e.provider ?? null,
      providerSlug: e.providerSlug ?? null,
      modality: e.modality ?? 'text',
      pricingUnit: e.pricingUnit ?? 'per_1m_tokens',
      evidence: e.evidence ?? null,
      lifecycleStatus: e.lifecycleStatus ?? null,
      successorSlug: e.successorSlug ?? null,
      inputPer1M: e.inputPer1M ?? null,
      outputPer1M: e.outputPer1M ?? null,
      inputPrice: e.inputPrice ?? null,
      outputPrice: e.outputPrice ?? null,
      openWeight: Boolean(e.openWeight),
      aliases: e.aliases,
    }));
  }

  return {
    generatedAt: new Date().toISOString(),
    syncDateIso: freshness.latestVerifiedDate ? freshness.latestVerifiedDate.slice(0, 10) : '2026-12-05',
    includedCount: includedModels.length,
    activeCount: activeModels.length,
    providerCount: providers.length,
    verifiedEndpoints,
    medianBlended3to1: median(blendedValues),
    modalityCounts,
    catalogRows,
    calculatorModels,
    recentEvents,
    providerBreakdown,
    searchIndex,
  };
}

process.stdout.write(JSON.stringify(buildSnapshot()));
