// Independent, normalized use-case classification for P02-02.
//
// Rules:
// - Covers all 15 canonical use-case categories independently of modality,
//   lifecycle status, and licensing.
// - Preserves explicit verified classifications when present on a record.
// - Derives normalized classifications conservatively from curated `bestFor`
//   descriptions ONLY; never invents suitability from model names, slugs,
//   provider branding, modalities, licenses, or lifecycle fields.
// - Leaves models without curated use-case evidence as `unknown` (empty list),
//   never defaulting them to `general`.
//
// Pure functions only (no fs/React), erasable TypeScript compatible with
// Node --experimental-strip-types.

export const CANONICAL_USE_CASE_IDS = [
  'general',
  'coding',
  'agents',
  'reasoning',
  'research',
  'writing',
  'translation',
  'support',
  'extraction',
  'classification',
  'summarization',
  'rag',
  'long_context',
  'computer_use',
  'multimodal_understanding',
] as const;

export type CanonicalUseCaseId = (typeof CANONICAL_USE_CASE_IDS)[number];

export type UseCaseStatus = 'verified' | 'unsupported' | 'unknown';

export type UseCaseEvidenceSource = 'explicit_field' | 'curated_best_for';

export interface CanonicalUseCaseMetadata {
  id: CanonicalUseCaseId;
  label: string;
  description: string;
}

export const CANONICAL_USE_CASE_METADATA: Record<CanonicalUseCaseId, CanonicalUseCaseMetadata> = {
  general: {
    id: 'general',
    label: 'General Tasks',
    description: 'General-purpose assistant, everyday chat, and broad multi-topic workflows.',
  },
  coding: {
    id: 'coding',
    label: 'Coding',
    description: 'Software engineering, code generation, debugging, and repository workflows.',
  },
  agents: {
    id: 'agents',
    label: 'Agents',
    description: 'Autonomous multi-step workflows, orchestration, sub-agents, and tool-use execution.',
  },
  reasoning: {
    id: 'reasoning',
    label: 'Reasoning',
    description: 'Complex analytical, mathematical, scientific, and multi-step reasoning tasks.',
  },
  research: {
    id: 'research',
    label: 'Research',
    description: 'Deep research, synthesis, literature investigation, and exploratory analysis.',
  },
  writing: {
    id: 'writing',
    label: 'Writing',
    description: 'Drafting, editing, creative writing, copywriting, and editorial content.',
  },
  translation: {
    id: 'translation',
    label: 'Translation',
    description: 'Cross-lingual translation and localization workflows.',
  },
  support: {
    id: 'support',
    label: 'Support',
    description: 'Customer support, helpdesk triage, and conversational service desks.',
  },
  extraction: {
    id: 'extraction',
    label: 'Extraction',
    description: 'Structured information extraction, document parsing, and OCR data capture.',
  },
  classification: {
    id: 'classification',
    label: 'Classification',
    description: 'Categorization, content moderation, guardrails, scoring, and intent routing.',
  },
  summarization: {
    id: 'summarization',
    label: 'Summarization',
    description: 'Document, transcript, and thread condensation into structured summaries.',
  },
  rag: {
    id: 'rag',
    label: 'RAG',
    description: 'Retrieval-augmented generation, grounding over knowledge bases, and reranking.',
  },
  long_context: {
    id: 'long_context',
    label: 'Long Context',
    description: 'Large-document, multi-file, and long-horizon context window processing.',
  },
  computer_use: {
    id: 'computer_use',
    label: 'Computer Use',
    description: 'GUI automation, desktop interaction, and autonomous browser control.',
  },
  multimodal_understanding: {
    id: 'multimodal_understanding',
    label: 'Multimodal Understanding',
    description: 'Visual, chart, document, audio, or video comprehension tasks.',
  },
};

export interface CanonicalUseCaseEntry {
  id: CanonicalUseCaseId;
  label: string;
  source: UseCaseEvidenceSource;
  matchedPhrase: string | null;
}

export interface CanonicalUseCaseProfile {
  /** Ordered canonical use-case IDs verified for this model; empty when unknown. */
  verifiedUseCases: CanonicalUseCaseId[];
  /** Explicit use-case IDs marked unsupported when supplied by structured data. */
  unsupportedUseCases: CanonicalUseCaseId[];
  /** Overall classification status: never claims classified when no evidence exists. */
  classificationStatus: 'classified' | 'unknown';
  /** Per-use-case status map across all 15 canonical categories. */
  byUseCase: Record<CanonicalUseCaseId, UseCaseStatus>;
  /** Evidence records for each verified use case. */
  entries: CanonicalUseCaseEntry[];
  /** Preserved raw curated bestFor text, or null if absent. */
  rawBestFor: string | null;
}

export interface UseCaseClassificationInput {
  /** Curated best-for description from the catalog (the ONLY prose field inspected). */
  bestFor?: string | null;
  /** Explicit verified canonical use-case IDs (or aliases) if present on the record. */
  useCases?: ReadonlyArray<string> | null;
  /** Explicit unsupported canonical use-case IDs if present on the record. */
  unsupportedUseCases?: ReadonlyArray<string> | null;
  /** Optional non-generative flag used strictly for contradiction validation, not inference. */
  isNonGenerative?: boolean | null;
}

export interface UseCaseValidationIssue {
  code: 'unknown_use_case_id' | 'conflicting_use_case_status' | 'non_generative_generative_use_case';
  severity: 'error' | 'warning';
  slug?: string;
  message: string;
}

const USE_CASE_ID_SET = new Set<string>(CANONICAL_USE_CASE_IDS);

const USE_CASE_ALIAS_MAP: Record<string, CanonicalUseCaseId> = {
  general: 'general',
  'general-tasks': 'general',
  general_tasks: 'general',
  'general-purpose': 'general',
  coding: 'coding',
  code: 'coding',
  'software-engineering': 'coding',
  agents: 'agents',
  agentic: 'agents',
  'agentic-workflows': 'agents',
  reasoning: 'reasoning',
  math: 'reasoning',
  'math-reasoning': 'reasoning',
  'math/reasoning': 'reasoning',
  research: 'research',
  'deep-research': 'research',
  writing: 'writing',
  translation: 'translation',
  support: 'support',
  'customer-support': 'support',
  extraction: 'extraction',
  classification: 'classification',
  moderation: 'classification',
  summarization: 'summarization',
  rag: 'rag',
  long_context: 'long_context',
  'long-context': 'long_context',
  longcontext: 'long_context',
  computer_use: 'computer_use',
  'computer-use': 'computer_use',
  computeruse: 'computer_use',
  multimodal_understanding: 'multimodal_understanding',
  'multimodal-understanding': 'multimodal_understanding',
};

interface BestForRule {
  id: CanonicalUseCaseId;
  pattern: RegExp;
}

/**
 * Conservative curated-phrase rules applied strictly to `bestFor`.
 * Never inspects model `name`, `slug`, `family`, `modality`, `lifecycle`, or `license`.
 */
const BEST_FOR_RULES: readonly BestForRule[] = [
  {
    id: 'general',
    pattern:
      /\b(general[- ]purpose|general tasks?|everyday (?:chat|tasks?|use|assistant)|all[- ]purpose|versatile assistant)\b/i,
  },
  {
    id: 'coding',
    pattern:
      /\b(coding|software engineering|code generation|programming|codebase|frontend recreation|screenshot-to-(?:code|html)|debugging|swe[- ]bench)\b/i,
  },
  {
    id: 'agents',
    pattern:
      /\b(agentic|autonomous agents?|sub-agents?|multi-step agents?|agent workflows?|agent-ready|agents?\b|tool[- ]calling workflows?|orchestration)\b/i,
  },
  {
    id: 'reasoning',
    pattern:
      /\b(reasoning|math(?:ematics|ematical)?|stem\b|logic(?:al)? analysis|scientific analysis|problem[- ]solving)\b/i,
  },
  {
    id: 'research',
    pattern: /\b(deep research|browser research|research workflows?|scientific research|research)\b/i,
  },
  {
    id: 'writing',
    pattern:
      /\b(creative writing|copywriting|editorial writing|content writing|technical writing|writing)\b/i,
  },
  {
    id: 'translation',
    pattern: /\b(translation|voice translation|translate|localization)\b/i,
  },
  {
    id: 'support',
    pattern: /\b(customer support|support\b|helpdesk|service desk|ticket triage)\b/i,
  },
  {
    id: 'extraction',
    pattern:
      /\b(extraction|data extraction|structured extraction|document parsing|ocr(?:\/parsing)?|information extraction)\b/i,
  },
  {
    id: 'classification',
    pattern:
      /\b(classification|safety classification|classifier|content moderation|safety moderation|guardrails?|moderation|fast routing|intent routing)\b/i,
  },
  {
    id: 'summarization',
    pattern: /\b(summarization|summarizing|document summaries|summaries)\b/i,
  },
  {
    id: 'rag',
    pattern: /\b(rag\b|retrieval[- ]augmented|rag reranking|knowledge retrieval)\b/i,
  },
  {
    id: 'long_context',
    pattern: /\b(long[- ]context|long[- ]document|long[- ]horizon context|million-token context)\b/i,
  },
  {
    id: 'computer_use',
    pattern:
      /\b(computer[- ]use|computer\/browser use|browser use|gui automation|gui agents?|desktop interaction|visual grounding)\b/i,
  },
  {
    id: 'multimodal_understanding',
    pattern:
      /\b(multimodal understanding|vision[- ]language understanding|image\/video understanding|video\/image understanding|audio[- ]video understanding|audio understanding|document\/chart understanding|chart analysis|visual-text understanding|long-video understanding|multimodal (?:reasoning|document parsing|guardrails|inference|tasks?))\b/i,
  },
];

const GENERATIVE_ONLY_USE_CASES = new Set<CanonicalUseCaseId>([
  'writing',
  'coding',
  'agents',
  'computer_use',
]);

export function isCanonicalUseCaseId(value: unknown): value is CanonicalUseCaseId {
  return typeof value === 'string' && USE_CASE_ID_SET.has(value);
}

export function normalizeUseCaseId(raw: string): CanonicalUseCaseId | null {
  const key = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (!key) return null;
  if (USE_CASE_ID_SET.has(key)) return key as CanonicalUseCaseId;
  return USE_CASE_ALIAS_MAP[key] ?? null;
}

/**
 * Classifies a model into the 15 normalized canonical use-case categories (P02-02).
 * Completely independent of modality, lifecycle status, and licensing.
 */
export function classifyCanonicalUseCases(
  input: UseCaseClassificationInput
): CanonicalUseCaseProfile {
  const byUseCase = Object.fromEntries(
    CANONICAL_USE_CASE_IDS.map((id) => [id, 'unknown'])
  ) as Record<CanonicalUseCaseId, UseCaseStatus>;

  const entries: CanonicalUseCaseEntry[] = [];
  const verifiedSet = new Set<CanonicalUseCaseId>();
  const unsupportedSet = new Set<CanonicalUseCaseId>();

  // 1. Preserve explicit unsupported declarations first
  if (Array.isArray(input.unsupportedUseCases)) {
    for (const raw of input.unsupportedUseCases) {
      if (typeof raw !== 'string') continue;
      const id = normalizeUseCaseId(raw);
      if (id) {
        unsupportedSet.add(id);
        byUseCase[id] = 'unsupported';
      }
    }
  }

  // 2. Preserve explicit verified classifications verbatim
  if (Array.isArray(input.useCases)) {
    for (const raw of input.useCases) {
      if (typeof raw !== 'string') continue;
      const id = normalizeUseCaseId(raw);
      if (id && !verifiedSet.has(id)) {
        verifiedSet.add(id);
        byUseCase[id] = 'verified';
        entries.push({
          id,
          label: CANONICAL_USE_CASE_METADATA[id].label,
          source: 'explicit_field',
          matchedPhrase: raw.trim(),
        });
      }
    }
  }

  // 3. Conservative extraction strictly from curated `bestFor` text (never from name/modality/license/lifecycle)
  const rawBestFor = typeof input.bestFor === 'string' && input.bestFor.trim() ? input.bestFor.trim() : null;
  if (rawBestFor) {
    for (const rule of BEST_FOR_RULES) {
      if (verifiedSet.has(rule.id) || unsupportedSet.has(rule.id)) continue;
      const match = rule.pattern.exec(rawBestFor);
      if (match) {
        verifiedSet.add(rule.id);
        byUseCase[rule.id] = 'verified';
        entries.push({
          id: rule.id,
          label: CANONICAL_USE_CASE_METADATA[rule.id].label,
          source: 'curated_best_for',
          matchedPhrase: match[0],
        });
      }
    }
  }

  const verifiedUseCases = CANONICAL_USE_CASE_IDS.filter((id) => verifiedSet.has(id));
  const unsupportedUseCases = CANONICAL_USE_CASE_IDS.filter(
    (id) => unsupportedSet.has(id) && !verifiedSet.has(id)
  );

  return {
    verifiedUseCases,
    unsupportedUseCases,
    classificationStatus: verifiedUseCases.length > 0 ? 'classified' : 'unknown',
    byUseCase,
    entries,
    rawBestFor,
  };
}

/**
 * Validates explicit use-case inputs and checks for contradictory classifications
 * (unknown IDs, verified+unsupported conflicts, or non-generative models claiming generative tasks).
 */
export function validateUseCaseClassification(
  input: UseCaseClassificationInput & { slug?: string },
  profile?: CanonicalUseCaseProfile
): UseCaseValidationIssue[] {
  const issues: UseCaseValidationIssue[] = [];
  const slug = input.slug;

  const explicitVerified = new Set<CanonicalUseCaseId>();
  const explicitUnsupported = new Set<CanonicalUseCaseId>();

  for (const raw of input.useCases ?? []) {
    const id = normalizeUseCaseId(String(raw));
    if (!id) {
      issues.push({
        code: 'unknown_use_case_id',
        severity: 'error',
        slug,
        message: `Unrecognized use-case ID "${raw}" in useCases.`,
      });
    } else {
      explicitVerified.add(id);
    }
  }

  for (const raw of input.unsupportedUseCases ?? []) {
    const id = normalizeUseCaseId(String(raw));
    if (!id) {
      issues.push({
        code: 'unknown_use_case_id',
        severity: 'error',
        slug,
        message: `Unrecognized use-case ID "${raw}" in unsupportedUseCases.`,
      });
    } else {
      explicitUnsupported.add(id);
      if (explicitVerified.has(id)) {
        issues.push({
          code: 'conflicting_use_case_status',
          severity: 'error',
          slug,
          message: `Use case "${id}" is marked both verified and unsupported.`,
        });
      }
    }
  }

  const resolved = profile ?? classifyCanonicalUseCases(input);
  if (input.isNonGenerative === true) {
    for (const id of resolved.verifiedUseCases) {
      if (GENERATIVE_ONLY_USE_CASES.has(id)) {
        issues.push({
          code: 'non_generative_generative_use_case',
          severity: 'warning',
          slug,
          message: `Non-generative model "${slug ?? '(unnamed)'}" is classified for generative use case "${id}".`,
        });
      }
    }
  }

  return issues;
}
