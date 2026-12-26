/**
 * Pure modality and task compatibility helpers shared by comparison candidate
 * generation, server-rendered /compare/[slug] pages, and client workspaces.
 * Zero Node/fs imports so both server and client bundles can share one source of truth.
 */

export type ComparisonTaskCategory =
  | 'text'
  | 'embedding'
  | 'image'
  | 'video'
  | 'audio_stt'
  | 'audio_tts'
  | 'audio_general';

export interface VerifiedRateEntry {
  category?: string | null;
  metric?: string | null;
  unit?: string | null;
  amountUsd?: number | null;
  status?: string | null;
  effectiveDate?: string | null;
}

export interface ComparisonModalityInput {
  slug?: string | null;
  name?: string | null;
  modality?: string | null;
  modalities?: readonly string[] | null;
  pricingUnit?: string | null;
  isNonGenerative?: boolean | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  structuredRates?: readonly VerifiedRateEntry[] | null;
}

export interface ComparisonCompatibilityResult {
  compatible: boolean;
  taskA: ComparisonTaskCategory;
  taskB: ComparisonTaskCategory;
  labelA: string;
  labelB: string;
  isTextPair: boolean;
  isEmbeddingPair: boolean;
  isNonTextSameTask: boolean;
  compatibilityNotice: string | null;
}

export function classifyModelTask(model: ComparisonModalityInput): ComparisonTaskCategory {
  const singleMod = String(model.modality || '').trim().toLowerCase();
  const mods = Array.isArray(model.modalities)
    ? model.modalities.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
    : singleMod
      ? [singleMod]
      : [];
  const slug = String(model.slug || '').trim().toLowerCase();
  const hasText = mods.includes('text');

  if (singleMod === 'embedding' || mods.includes('embedding') || slug.includes('embedding')) {
    return 'embedding';
  }
  if (
    singleMod === 'image' ||
    (mods.length === 1 && mods[0] === 'image') ||
    (!hasText && /-image(?:-|$)/.test(slug))
  ) {
    return 'image';
  }
  if (
    singleMod === 'video' ||
    (mods.length === 1 && mods[0] === 'video') ||
    (!hasText && /-video(?:-|$)/.test(slug))
  ) {
    return 'video';
  }
  if (
    singleMod === 'audio' ||
    (mods.length === 1 && mods[0] === 'audio') ||
    (!hasText && /-(?:audio|tts|transcribe|stt|whisper)(?:-|$)/.test(slug))
  ) {
    if (slug.includes('transcribe') || slug.includes('stt') || slug.includes('whisper')) {
      return 'audio_stt';
    }
    if (slug.includes('tts')) {
      return 'audio_tts';
    }
    return 'audio_general';
  }
  return 'text';
}

export function taskCategoryLabel(category: ComparisonTaskCategory): string {
  switch (category) {
    case 'text':
      return 'Text LLM';
    case 'embedding':
      return 'Embedding Model';
    case 'image':
      return 'Image Generation';
    case 'video':
      return 'Video Generation';
    case 'audio_stt':
      return 'Speech-to-Text';
    case 'audio_tts':
      return 'Text-to-Speech';
    case 'audio_general':
      return 'Audio Model';
  }
}

export function taskCalculatorLink(
  category: ComparisonTaskCategory,
): { href: string; label: string } | null {
  switch (category) {
    case 'embedding':
      return { href: '/tools/embeddings-calculator', label: 'Embeddings Cost Calculator' };
    case 'image':
      return { href: '/tools/image-cost-calculator', label: 'Image Cost Calculator' };
    case 'video':
      return { href: '/tools/video-cost-calculator', label: 'Video Cost Calculator' };
    case 'audio_stt':
    case 'audio_tts':
    case 'audio_general':
      return { href: '/tools/audio-voice-calculator', label: 'Audio & Voice Calculator' };
    case 'text':
      return null;
  }
}

export function formatPricingUnitName(unit?: string | null): string {
  switch (unit) {
    case 'per_image':
      return 'per image';
    case 'per_second':
      return 'per second';
    case 'per_minute':
      return 'per minute';
    case 'per_1m_chars':
      return 'per 1M characters';
    case 'per_1m_tokens':
      return 'per 1M tokens';
    default:
      return 'unverified billing unit';
  }
}

/**
 * Only classify a model as input-only token-billed when:
 * 1) its billing unit is explicitly `per_1m_tokens`,
 * 2) it has no explicit finite `outputPer1M` rate, and
 * 3) its primary task is `embedding`.
 * Non-embedding models flagged `isNonGenerative` are NOT assumed input-only.
 */
export function isInputOnlyTokenModel(model: ComparisonModalityInput): boolean {
  if (model.pricingUnit !== 'per_1m_tokens') return false;
  if (typeof model.outputPer1M === 'number' && Number.isFinite(model.outputPer1M)) return false;
  return classifyModelTask(model) === 'embedding';
}

function getActiveVerifiedRates(
  model: ComparisonModalityInput,
  asOfDate = '2026-12-31',
): VerifiedRateEntry[] {
  if (!Array.isArray(model.structuredRates)) return [];
  return model.structuredRates.filter((r) => {
    if (!r || typeof r.amountUsd !== 'number' || !Number.isFinite(r.amountUsd)) return false;
    if (r.status && r.status !== 'verified') return false;
    if (typeof r.effectiveDate === 'string' && r.effectiveDate > asOfDate) return false;
    return true;
  });
}

function findMinRateUsd(rates: readonly VerifiedRateEntry[], unit: string): number | null {
  const matches = rates
    .filter((r) => r.unit === unit && typeof r.amountUsd === 'number' && Number.isFinite(r.amountUsd))
    .map((r) => r.amountUsd as number);
  if (matches.length === 0) return null;
  return Math.min(...matches);
}

function findFirstTextRateUsd(
  rates: readonly VerifiedRateEntry[],
  unit: string,
  excludeMetricSubstrings: readonly string[] = [],
): number | null {
  for (const r of rates) {
    if (r.unit !== unit) continue;
    const metric = String(r.metric || '').toLowerCase();
    if (excludeMetricSubstrings.some((s) => metric.includes(s))) continue;
    if (typeof r.amountUsd === 'number' && Number.isFinite(r.amountUsd)) return r.amountUsd;
  }
  return null;
}

/**
 * Formats a model's API pricing strictly using verified billing units.
 * Never labels non-token units (per_image, per_second, per_minute, per_1m_chars)
 * as "per 1M tokens", and surfaces modality-specific structuredRates (e.g.
 * image output tokens, audio input/output tokens) when present.
 */
export function formatVerifiedModelPricing(
  model: ComparisonModalityInput,
  formatUsd: (amount: number) => string,
  asOfDate = '2026-12-31',
): string {
  const unit = model.pricingUnit;
  const activeRates = getActiveVerifiedRates(model, asOfDate);

  if (unit && unit !== 'per_1m_tokens') {
    const unitPhrase = formatPricingUnitName(unit);
    const matching = activeRates
      .filter((r) => r.unit === unit && typeof r.amountUsd === 'number' && Number.isFinite(r.amountUsd))
      .map((r) => r.amountUsd as number);
    if (matching.length === 1) {
      return `${formatUsd(matching[0])} ${unitPhrase}`;
    }
    if (matching.length > 1) {
      const min = Math.min(...matching);
      const max = Math.max(...matching);
      return min === max
        ? `${formatUsd(min)} ${unitPhrase}`
        : `from ${formatUsd(min)} to ${formatUsd(max)} ${unitPhrase}`;
    }
    return `billed ${unitPhrase} (see model page for unit tiers)`;
  }

  const finiteIn =
    typeof model.inputPer1M === 'number' && Number.isFinite(model.inputPer1M)
      ? model.inputPer1M
      : null;
  const finiteOut =
    typeof model.outputPer1M === 'number' && Number.isFinite(model.outputPer1M)
      ? model.outputPer1M
      : null;

  if (isInputOnlyTokenModel(model)) {
    return finiteIn !== null
      ? `${formatUsd(finiteIn)} per 1M input tokens (input-only)`
      : 'input-only token pricing unlisted';
  }

  const task = classifyModelTask(model);
  if (task !== 'text' && activeRates.length > 0) {
    const imgOutTok = findMinRateUsd(activeRates, 'per_1m_image_output_tokens');
    const audioInTok = findMinRateUsd(activeRates, 'per_1m_audio_input_tokens');
    const audioOutTok = findMinRateUsd(activeRates, 'per_1m_audio_output_tokens');
    const textIn =
      findFirstTextRateUsd(activeRates, 'per_1m_input_tokens', ['image', 'cached', 'batch']) ?? finiteIn;
    const textOut =
      findFirstTextRateUsd(activeRates, 'per_1m_output_tokens', ['image', 'cached', 'batch']) ?? finiteOut;

    if (task === 'image' && imgOutTok !== null) {
      const parts: string[] = [];
      if (textIn !== null) parts.push(`${formatUsd(textIn)}/1M text input`);
      parts.push(`${formatUsd(imgOutTok)}/1M image output tokens`);
      return parts.join(' + ');
    }
    if (task === 'audio_tts' && audioOutTok !== null) {
      const parts: string[] = [];
      if (textIn !== null) parts.push(`${formatUsd(textIn)}/1M text input`);
      parts.push(`${formatUsd(audioOutTok)}/1M audio output tokens`);
      return parts.join(' + ');
    }
    if (task === 'audio_stt' && audioInTok !== null) {
      const textPart =
        textIn !== null && textOut !== null
          ? `, ${formatUsd(textIn)}/${formatUsd(textOut)} text in/out`
          : textOut !== null
            ? `, ${formatUsd(textOut)}/1M text output`
            : '';
      return `${formatUsd(audioInTok)}/1M audio input${textPart} tokens`;
    }
    if (task === 'audio_general' && (audioInTok !== null || audioOutTok !== null)) {
      const audioParts: string[] = [];
      if (audioInTok !== null) audioParts.push(`${formatUsd(audioInTok)}/1M audio input`);
      if (audioOutTok !== null) audioParts.push(`${formatUsd(audioOutTok)}/1M audio output`);
      const textSuffix =
        textIn !== null && textOut !== null
          ? ` (${formatUsd(textIn)}/${formatUsd(textOut)} text tokens)`
          : '';
      return `${audioParts.join(' / ')} tokens${textSuffix}`;
    }
  }

  const inLabel = finiteIn !== null ? formatUsd(finiteIn) : 'unlisted';
  const outLabel = finiteOut !== null ? formatUsd(finiteOut) : 'unlisted';
  if (unit === 'per_1m_tokens') {
    if (finiteIn === null && finiteOut === null) return 'pricing unlisted';
    return `${inLabel} input / ${outLabel} output per 1M tokens`;
  }
  return 'billing unit unverified (see model page)';
}

export function evaluateComparisonCompatibility(
  modelA: ComparisonModalityInput,
  modelB: ComparisonModalityInput,
): ComparisonCompatibilityResult {
  const taskA = classifyModelTask(modelA);
  const taskB = classifyModelTask(modelB);
  const labelA = taskCategoryLabel(taskA);
  const labelB = taskCategoryLabel(taskB);
  const compatible = taskA === taskB;
  const isTextPair = compatible && taskA === 'text';
  const isEmbeddingPair = compatible && taskA === 'embedding';
  const isNonTextSameTask = compatible && taskA !== 'text';

  const nameA = modelA.name || modelA.slug || 'Model A';
  const nameB = modelB.name || modelB.slug || 'Model B';
  const compatibilityNotice = compatible
    ? null
    : `${nameA} is a ${labelA} model while ${nameB} is a ${labelB} model. Direct blended token-cost, throughput, and benchmark comparisons do not apply across different model categories.`;

  return {
    compatible,
    taskA,
    taskB,
    labelA,
    labelB,
    isTextPair,
    isEmbeddingPair,
    isNonTextSameTask,
    compatibilityNotice,
  };
}
