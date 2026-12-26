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

export interface ComparisonModalityInput {
  slug?: string | null;
  name?: string | null;
  modality?: string | null;
  modalities?: readonly string[] | null;
  pricingUnit?: string | null;
  isNonGenerative?: boolean | null;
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

export function isInputOnlyTokenModel(model: ComparisonModalityInput): boolean {
  if (model.pricingUnit !== 'per_1m_tokens') return false;
  return classifyModelTask(model) === 'embedding' || model.isNonGenerative === true;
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
