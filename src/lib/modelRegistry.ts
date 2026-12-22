import modelsJson from '../data/models.json';
import { getActivelyTrackedCatalogModels } from './catalog';
import { type LiveModelRecord } from './liveRegistryBridge';
import { computeBlendedPrice, formatCurrency } from './pricingEngine';
import { workloadValue } from './ranking';

export interface RegistrySnapshot {
  version: string;
  generatedMonthYear: string;
  lastModifiedIso: string | null;
  changelog: {
    date: string;
    title: string;
    impact: string;
    modelSlug?: string;
  }[];
  legacyUpgrades: Record<
    string,
    {
      status: 'Archived / Legacy Model';
      successorSlug: string;
      successorName: string;
      summary: string;
    }
  >;
}

export const REGISTRY_SNAPSHOT: RegistrySnapshot = {
  version: '2026.11-stage1',
  generatedMonthYear: 'November 2026',
  lastModifiedIso: '2026-11-26T20:23:00+05:30',
  changelog: [
    {
      date: 'November 2026',
      title: 'Separated official API pricing from third-party router rates and removed synthetic fallbacks',
      impact: 'Missing or unverified metrics are marked Estimated or Unavailable rather than guessed',
      modelSlug: 'deepseek-v4-1-flash',
    },
  ],
  legacyUpgrades: {
    'gpt-6-astra': {
      status: 'Archived / Legacy Model',
      successorSlug: 'gpt-6-2-astra',
      successorName: 'GPT-6.2 Astra',
      summary: 'Prior entry in catalog; verify current model availability with OpenAI.',
    },
    'claude-fable-5-1': {
      status: 'Archived / Legacy Model',
      successorSlug: 'claude-fable-5-2',
      successorName: 'Claude Fable 5.2',
      summary: 'Prior entry in catalog; verify current model availability with Anthropic.',
    },
  },
};

export function getPricingModels(): LiveModelRecord[] {
  return Array.isArray(modelsJson) ? (modelsJson as unknown as LiveModelRecord[]) : [];
}

export function computeDerivedMetrics(
  score: number | null,
  inputPer1M: number | null,
  outputPer1M: number | null,
  tokPerSec: number | null
) {
  // Standardized 3:1 input-to-output blended price: (3 * input + 1 * output) / 4
  const blendedPricePer1M = computeBlendedPrice(inputPer1M, outputPer1M, 3, 1);
  const rawValueRatio = workloadValue(score, inputPer1M, outputPer1M);
  const valueRatio = rawValueRatio !== null ? Number(rawValueRatio.toFixed(2)) : null;
  const speedValueRatio =
    tokPerSec !== null && outputPer1M !== null && outputPer1M > 0
      ? Number((tokPerSec / outputPer1M).toFixed(2))
      : null;
  return {
    blendedPricePer1M,
    valueRatio,
    speedValueRatio,
  };
}

export function buildDynamicSeoCopy(monthYear = REGISTRY_SNAPSHOT.generatedMonthYear) {
  const withScoreAndPrice = getActivelyTrackedCatalogModels().filter(
    (m): m is typeof m & { score: number; outputPer1M: number; inputPer1M: number } =>
      m.modality === 'text' &&
      m.pricingUnit === 'per_1m_tokens' &&
      typeof m.score === 'number' &&
      typeof m.outputPer1M === 'number' &&
      typeof m.inputPer1M === 'number'
  );
  const topScore = [...withScoreAndPrice].sort((a, b) => b.score - a.score)[0];
  const topValueEntry = withScoreAndPrice
    .map((m) => ({ model: m, value: workloadValue(m.score, m.inputPer1M, m.outputPer1M) }))
    .filter((entry): entry is { model: (typeof withScoreAndPrice)[number]; value: number } => entry.value !== null)
    .sort((a, b) => b.value - a.value)[0];
  const withSpeed = getActivelyTrackedCatalogModels().filter(
    (m): m is typeof m & { tokPerSec: number; inputPer1M: number; outputPer1M: number } =>
      typeof m.tokPerSec === 'number' && typeof m.inputPer1M === 'number' && typeof m.outputPer1M === 'number'
  );
  const fastestModel = [...withSpeed].sort((a, b) => b.tokPerSec - a.tokPerSec)[0];

  return {
    monthYear,
    codingLeaderLine: topScore
      ? `Highest listed score (${monthYear}, Estimated): ${topScore.name} (Score ${topScore.score.toFixed(1)}) at ${formatCurrency(topScore.inputPer1M)}/${formatCurrency(topScore.outputPer1M)} per 1M tokens.`
      : `Model benchmark scores for ${monthYear} are listed per model where available.`,
    valueLeaderLine: topValueEntry
      ? `Highest listed Score/$ ratio (Estimated, 3,500 in / 500 out reference workload): ${topValueEntry.model.name} (${topValueEntry.value.toFixed(1)} Score/$) at ${formatCurrency(topValueEntry.model.inputPer1M)}/${formatCurrency(topValueEntry.model.outputPer1M)} per 1M tokens.`
      : `Cost-per-score ratios are computed only where benchmark score and token pricing are available.`,
    speedLeaderLine: fastestModel
      ? `Highest listed throughput (Estimated): ${fastestModel.name} at ${fastestModel.tokPerSec} tok/s (${formatCurrency(fastestModel.inputPer1M)}/${formatCurrency(fastestModel.outputPer1M)} per 1M tokens).`
      : `Output speed measurements are shown where available.`,
  };
}
