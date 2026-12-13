import { getIncludedCatalogModels, getModelBySlug } from './catalog';
import {
  recommendModels,
  type MatchableModel,
  type ModelRecommendation,
  type WorkloadConstraints,
} from './llmSelectorData';

/**
 * Server-side grounding for /api/recommend.
 *
 * Step 1 of the recommender: score the full actively-tracked catalog
 * (189 models) with the deterministic ranker in llmSelectorData, keep the
 * top candidates with their exact verified figures, and always include
 * the current model when called from a model detail page. Those records
 * are the ONLY facts the AI analysis may use.
 */

export interface GroundedCandidate {
  slug: string;
  name: string;
  provider: string;
  fitScore: number;
  badge: string;
  inputPer1M: number | null;
  outputPer1M: number | null;
  cachedInputPer1M: number | null;
  contextWindow: string | null;
  tokPerSec: number | null;
  score: number | null;
  licenseLabel: string | null;
  license: string | null;
  modalities: string[];
  family: string | null;
  reasons: string[];
  tradeoffs: string[];
  domainLabel: string | null;
  domainScore: number | null;
  isCurrentModel: boolean;
}

export interface RecommendGrounding {
  constraints: WorkloadConstraints;
  recommendations: ModelRecommendation[];
  candidates: GroundedCandidate[];
}

function toCandidate(
  rec: ModelRecommendation,
  currentSlug: string | null,
): GroundedCandidate {
  const m = rec.model;
  const modalities = Array.isArray(m.modalities)
    ? m.modalities.map((x) => String(x))
    : m.modality
      ? [String(m.modality)]
      : [];
  return {
    slug: m.slug,
    name: m.name ?? m.slug,
    provider: m.provider ?? 'Unknown',
    fitScore: rec.fitScore,
    badge: rec.badge,
    inputPer1M: m.inputPer1M ?? null,
    outputPer1M: m.outputPer1M ?? null,
    cachedInputPer1M: m.cachedInputPer1M ?? null,
    contextWindow: m.contextWindow ?? null,
    tokPerSec: m.tokPerSec ?? null,
    score: m.score ?? null,
    licenseLabel: m.licenseLabel ?? null,
    license: m.license ?? null,
    modalities,
    family: (m as { family?: string | null }).family ?? null,
    reasons: rec.reasons,
    tradeoffs: rec.tradeoffs,
    domainLabel: rec.domainLabel,
    domainScore: rec.domainScore,
    isCurrentModel: currentSlug !== null && m.slug === currentSlug,
  };
}

export function buildRecommendCandidates(
  query: string,
  currentSlug?: string | null,
  limit = 8,
): RecommendGrounding {
  const pool = getIncludedCatalogModels() as unknown as MatchableModel[];
  const { constraints, recommendations } = recommendModels(
    query,
    pool,
    Math.min(10, Math.max(limit, 1)),
  );

  const candidates = recommendations
    .slice(0, limit)
    .map((rec) => toCandidate(rec, currentSlug ?? null));

  // On a model detail page the current model must always be present so the
  // analysis can compare it against the rest of the catalog, even when it
  // does not rank in the top results for the query.
  if (currentSlug && !candidates.some((c) => c.slug === currentSlug)) {
    const current = getModelBySlug(currentSlug);
    if (current && getIncludedCatalogModels().some((m) => m.slug === current.slug)) {
      candidates.push({
        slug: current.slug,
        name: current.name,
        provider: current.provider,
        fitScore: Math.round(current.score ?? 50),
        badge: 'This model',
        inputPer1M: current.inputPer1M,
        outputPer1M: current.outputPer1M,
        cachedInputPer1M: current.cachedInputPer1M,
        contextWindow: current.contextWindow,
        tokPerSec: current.tokPerSec,
        score: current.score,
        licenseLabel: current.licenseLabel,
        license: current.license,
        modalities: Array.isArray(current.modalities)
          ? current.modalities.map((x) => String(x))
          : [String(current.modality)],
        family: current.family,
        reasons: ['The model you are viewing on this page'],
        tradeoffs: [],
        domainLabel: null,
        domainScore: null,
        isCurrentModel: true,
      });
    }
  }

  return { constraints, recommendations, candidates };
}
