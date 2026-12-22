// P02-03: Tri-state canonical modalities and capabilities normalization.
//
// Core guarantees:
// - Strictly distinguishes 'supported' | 'unsupported' | 'unknown'.
// - Never infers generation capability from input modality (e.g. imageInput
//   never implies imageGeneration; videoInput never implies videoGeneration;
//   audio/speechRecognition never implies speechGeneration).
// - Treats legacy flat boolean `capabilities` `false` values as 'unknown'
//   rather than 'unsupported' because legacy ingestion defaulted missing
//   booleans to `false`. Explicit tri-state inputs preserve all 3 states.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

export type CapabilitySupportState = 'supported' | 'unsupported' | 'unknown';

export const CANONICAL_MODALITY_KEYS = [
  'text',
  'imageInput',
  'imageGeneration',
  'videoInput',
  'videoGeneration',
  'speechRecognition',
  'speechGeneration',
  'embeddings',
  'reranking',
] as const;

export type CanonicalModalityKey = (typeof CANONICAL_MODALITY_KEYS)[number];

export type CanonicalModalityMatrix = Record<CanonicalModalityKey, CapabilitySupportState>;

export const CANONICAL_CAPABILITY_KEYS = [
  'tools',
  'parallelTools',
  'structuredOutput',
  'reasoning',
  'search',
  'codeExecution',
  'caching',
  'fineTuning',
  'batch',
  'streaming',
] as const;

export type CanonicalCapabilityKey = (typeof CANONICAL_CAPABILITY_KEYS)[number];

export type CanonicalCapabilityMatrix = Record<CanonicalCapabilityKey, CapabilitySupportState>;

export interface CanonicalCapabilityProfile {
  modalities: CanonicalModalityMatrix;
  capabilities: CanonicalCapabilityMatrix;
  /** True if any explicit tri-state declarations were supplied on the source record. */
  hasExplicitTriState: boolean;
}

export interface CapabilityNormalizationInput {
  modality?: string | null;
  modalities?: ReadonlyArray<string> | null;
  isNonGenerative?: boolean | null;
  /** Legacy flat boolean bag where `false` was defaulted for missing values. */
  legacyCapabilities?: {
    reasoning?: boolean | null;
    toolCall?: boolean | null;
    structuredOutput?: boolean | null;
    vision?: boolean | null;
    openWeight?: boolean | null;
  } | null;
  /** Optional explicit tri-state modality overrides (authoritative when supplied). */
  modalityStates?: Partial<Record<CanonicalModalityKey, CapabilitySupportState | boolean | null>> | null;
  /** Optional explicit tri-state capability overrides (authoritative when supplied). */
  capabilityStates?: Partial<Record<CanonicalCapabilityKey, CapabilitySupportState | boolean | null>> | null;
  /** Verified pricing fields that objectively demonstrate prompt caching or batch API support. */
  cachedInputPer1M?: number | null;
  cacheWritePer1M?: number | null;
  batchDiscount?: number | null;
  /** Optional endpoints whose explicit capability booleans or cache/batch pricing provide evidence. */
  hostingEndpoints?: ReadonlyArray<{
    cachedInputPer1M?: number | null;
    cacheWritePer1M?: number | null;
    batchDiscount?: number | null;
    reasoning?: boolean | null;
    toolCall?: boolean | null;
    structuredOutput?: boolean | null;
  }> | null;
  /** Curated bestFor text inspected ONLY for explicit image/speech/video generation or STT confirmations when modality already matches. */
  bestFor?: string | null;
}

export interface CapabilityValidationIssue {
  code:
    | 'invalid_capability_state'
    | 'non_generative_generation_contradiction'
    | 'modality_capability_mismatch';
  severity: 'error' | 'warning';
  slug?: string;
  message: string;
}

const VALID_STATES = new Set<CapabilitySupportState>(['supported', 'unsupported', 'unknown']);

export function normalizeTriState(value: unknown): CapabilitySupportState | null {
  if (value === 'supported' || value === 'unsupported' || value === 'unknown') {
    return value;
  }
  if (value === true) return 'supported';
  if (value === false) return 'unsupported';
  return null;
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function emptyModalityMatrix(): CanonicalModalityMatrix {
  return {
    text: 'unknown',
    imageInput: 'unknown',
    imageGeneration: 'unknown',
    videoInput: 'unknown',
    videoGeneration: 'unknown',
    speechRecognition: 'unknown',
    speechGeneration: 'unknown',
    embeddings: 'unknown',
    reranking: 'unknown',
  };
}

function emptyCapabilityMatrix(): CanonicalCapabilityMatrix {
  return {
    tools: 'unknown',
    parallelTools: 'unknown',
    structuredOutput: 'unknown',
    reasoning: 'unknown',
    search: 'unknown',
    codeExecution: 'unknown',
    caching: 'unknown',
    fineTuning: 'unknown',
    batch: 'unknown',
    streaming: 'unknown',
  };
}

/**
 * Normalizes canonical tri-state modalities and capabilities (P02-03).
 *
 * Strictly enforces:
 * 1. Explicit tri-state declarations take precedence.
 * 2. Input modalities NEVER imply generation modalities.
 * 3. Legacy boolean `false` values remain `'unknown'`, never `'unsupported'`.
 */
export function normalizeCanonicalCapabilities(
  input: CapabilityNormalizationInput
): CanonicalCapabilityProfile {
  const modalities = emptyModalityMatrix();
  const capabilities = emptyCapabilityMatrix();
  let hasExplicitTriState = false;

  const primaryModality = typeof input.modality === 'string' ? input.modality.trim().toLowerCase() : '';
  const modalityList = Array.isArray(input.modalities)
    ? input.modalities.map((m) => String(m).trim().toLowerCase()).filter(Boolean)
    : [];
  const bestFor = typeof input.bestFor === 'string' ? input.bestFor.trim() : '';

  // --- 1. Conservative modality normalization from existing structured fields ---
  if (primaryModality === 'text' || modalityList.includes('text')) {
    modalities.text = 'supported';
  }

  // Vision / image input on text models -> imageInput ONLY (NEVER imageGeneration!)
  if (
    (primaryModality === 'text' && modalityList.includes('image')) ||
    (primaryModality === 'text' && input.legacyCapabilities?.vision === true)
  ) {
    modalities.imageInput = 'supported';
  }

  // Video in modalities array on text models -> videoInput ONLY (NEVER videoGeneration!)
  if (primaryModality === 'text' && modalityList.includes('video')) {
    modalities.videoInput = 'supported';
  }

  // Primary image models: confirm imageGeneration ONLY when curated description explicitly confirms generation
  // (never infer from input modality alone).
  if (primaryModality === 'image' && /\bimage generation\b/i.test(bestFor)) {
    modalities.imageGeneration = 'supported';
  }

  // Primary audio models: distinguish speech recognition vs speech generation conservatively;
  // music generation models (e.g. Lyria) stay 'unknown' for both speechRecognition and speechGeneration.
  if (primaryModality === 'audio') {
    if (/\b(speech transcription|speech recognition|audio transcription|stt)\b/i.test(bestFor)) {
      modalities.speechRecognition = 'supported';
    }
    if (/\b(speech generation|text[- ]to[- ]speech|tts|voice synthesis)\b/i.test(bestFor)) {
      modalities.speechGeneration = 'supported';
    }
  }

  // Explicit embedding modality
  if (primaryModality === 'embedding' || modalityList.includes('embedding')) {
    modalities.embeddings = 'supported';
  }

  // Non-generative single-pass models cannot generate media outputs
  if (input.isNonGenerative === true) {
    modalities.imageGeneration = 'unsupported';
    modalities.videoGeneration = 'unsupported';
    modalities.speechGeneration = 'unsupported';
  }

  // --- 2. Conservative capability normalization ---
  // Legacy capabilities: only `true` is an affirmative signal; legacy `false` remains 'unknown'.
  const legacy = input.legacyCapabilities;
  const endpoints = Array.isArray(input.hostingEndpoints) ? input.hostingEndpoints : [];

  if (legacy?.reasoning === true || endpoints.some((ep) => ep?.reasoning === true)) {
    capabilities.reasoning = 'supported';
  }
  if (legacy?.toolCall === true || endpoints.some((ep) => ep?.toolCall === true)) {
    capabilities.tools = 'supported';
  }
  if (legacy?.structuredOutput === true || endpoints.some((ep) => ep?.structuredOutput === true)) {
    capabilities.structuredOutput = 'supported';
  }

  // Pricing-evidenced capabilities (prompt caching & batch API)
  const hasCachingPrice =
    isFiniteNonNeg(input.cachedInputPer1M) ||
    isFiniteNonNeg(input.cacheWritePer1M) ||
    endpoints.some((ep) => isFiniteNonNeg(ep?.cachedInputPer1M) || isFiniteNonNeg(ep?.cacheWritePer1M));
  if (hasCachingPrice) {
    capabilities.caching = 'supported';
  }

  const hasBatchDiscount =
    (isFiniteNonNeg(input.batchDiscount) && input.batchDiscount > 0) ||
    endpoints.some((ep) => isFiniteNonNeg(ep?.batchDiscount) && ep.batchDiscount > 0);
  if (hasBatchDiscount) {
    capabilities.batch = 'supported';
  }

  // --- 3. Apply explicit tri-state overrides verbatim (authoritative for all 3 states) ---
  if (input.modalityStates && typeof input.modalityStates === 'object') {
    for (const key of CANONICAL_MODALITY_KEYS) {
      const normalized = normalizeTriState(input.modalityStates[key]);
      if (normalized) {
        modalities[key] = normalized;
        hasExplicitTriState = true;
      }
    }
  }

  if (input.capabilityStates && typeof input.capabilityStates === 'object') {
    for (const key of CANONICAL_CAPABILITY_KEYS) {
      const normalized = normalizeTriState(input.capabilityStates[key]);
      if (normalized) {
        capabilities[key] = normalized;
        hasExplicitTriState = true;
      }
    }
  }

  return {
    modalities,
    capabilities,
    hasExplicitTriState,
  };
}

/**
 * Validates tri-state modality and capability matrices for schema compliance
 * and logical contradictions (e.g. non-generative model claiming media generation,
 * or parallelTools supported while tools is explicitly unsupported).
 */
export function validateCapabilityProfile(
  profile: CanonicalCapabilityProfile,
  context?: { slug?: string; isNonGenerative?: boolean | null }
): CapabilityValidationIssue[] {
  const issues: CapabilityValidationIssue[] = [];
  const slug = context?.slug;

  for (const key of CANONICAL_MODALITY_KEYS) {
    if (!VALID_STATES.has(profile.modalities[key])) {
      issues.push({
        code: 'invalid_capability_state',
        severity: 'error',
        slug,
        message: `Invalid tri-state value for modality "${key}".`,
      });
    }
  }

  for (const key of CANONICAL_CAPABILITY_KEYS) {
    if (!VALID_STATES.has(profile.capabilities[key])) {
      issues.push({
        code: 'invalid_capability_state',
        severity: 'error',
        slug,
        message: `Invalid tri-state value for capability "${key}".`,
      });
    }
  }

  if (context?.isNonGenerative === true) {
    for (const genKey of ['imageGeneration', 'videoGeneration', 'speechGeneration'] as const) {
      if (profile.modalities[genKey] === 'supported') {
        issues.push({
          code: 'non_generative_generation_contradiction',
          severity: 'error',
          slug,
          message: `Non-generative model "${slug ?? '(unnamed)'}" cannot claim "${genKey}: supported".`,
        });
      }
    }
  }

  if (profile.capabilities.parallelTools === 'supported' && profile.capabilities.tools === 'unsupported') {
    issues.push({
      code: 'modality_capability_mismatch',
      severity: 'error',
      slug,
      message: `Model "${slug ?? '(unnamed)'}" claims parallelTools=supported while tools=unsupported.`,
    });
  }

  return issues;
}
