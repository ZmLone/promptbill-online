import type { CatalogModel } from './catalog';
import { getModelLifecycleKey, isActivelyTrackedModel } from './catalogClient.ts';
import { parseContextTokens } from './pricingEngine.ts';
import type { ObservedAlternativeChange } from './workspaceAlerts.ts';

const revisions = 'https://github.com/ZmLone/promptbill-online/commit/';

// The parent of this revision links the original listing to Qwen3.5 Plus
// 2026-02-15. This revision changes the direct successor to Qwen3.7 Plus.
const reviewedChanges = [{
  slug: 'qwen3-5-plus-20260420',
  previousSuccessorSlug: 'qwen3-5-plus-02-15',
  successorSlug: 'qwen3-7-plus',
  date: '2026-12-20',
  revision: '3dc4317687689fe4cbb18bb2162a3a4937854256',
}];

type AlternativeAlertModel = Pick<CatalogModel, 'slug' | 'name' | 'providerSlug' |
  'lifecycleStatus' | 'successorSlug' | 'archived' | 'active' | 'deprecated' |
  'modality' | 'modalities' | 'pricingUnit' | 'isNonGenerative' |
  'capabilities' | 'license' | 'contextWindow' | 'maxOutputTokens' | 'hostingEndpoints'>;
const capabilities = ['reasoning', 'toolCall', 'structuredOutput', 'vision', 'openWeight'] as const;
const router = 'OpenRouter';

function tokenLimit(value: string | null | undefined) {
  const text = value?.trim();
  if (!text || !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?[KM])$/i.test(text)) return null;
  return parseContextTokens(text.replaceAll(',', ''));
}

function isActiveSuccessor(model: AlternativeAlertModel) {
  return isActivelyTrackedModel(model) && getModelLifecycleKey(model) === 'active';
}

export function getSuccessorAlertSlugs(models: AlternativeAlertModel[]) {
  const activeSuccessors = new Set(models.filter(isActiveSuccessor).map(model => model.slug));
  return models.filter(model => model.modality === 'text' && model.pricingUnit === 'per_1m_tokens' &&
    !model.isNonGenerative && (isActivelyTrackedModel(model) ||
      (model.successorSlug && model.successorSlug !== model.slug && activeSuccessors.has(model.successorSlug))))
    .map(model => model.slug);
}

export function buildCatalogAlternativeChanges(models: AlternativeAlertModel[]): ObservedAlternativeChange[] {
  return reviewedChanges.flatMap(({ slug, previousSuccessorSlug, successorSlug, date, revision }) => {
    const original = models.find(model => model.slug === slug);
    const successor = models.find(model => model.slug === successorSlug);
    if (!original || !successor || previousSuccessorSlug === successorSlug ||
        original.successorSlug !== successorSlug || isActivelyTrackedModel(original) ||
        !isActiveSuccessor(successor) ||
        original.providerSlug !== successor.providerSlug ||
        original.modality !== 'text' || successor.modality !== original.modality ||
        original.pricingUnit !== 'per_1m_tokens' || successor.pricingUnit !== original.pricingUnit ||
        original.isNonGenerative || successor.isNonGenerative ||
        !original.license || successor.license !== original.license ||
        !original.modalities.every(modality => successor.modalities.includes(modality))) return [];

    const originalCaps = original.capabilities;
    const successorCaps = successor.capabilities;
    if (!originalCaps || !successorCaps ||
        capabilities.some(key => originalCaps[key] && !successorCaps[key])) return [];

    const verifiedRouter = (model: AlternativeAlertModel) => model.hostingEndpoints.find(endpoint =>
      endpoint.host === router && endpoint.providerType === 'Router' && endpoint.evidenceStatus === 'Verified' &&
      endpoint.sourceUrl?.startsWith('https://openrouter.ai/'));
    const originalEndpoint = verifiedRouter(original);
    const successorEndpoint = verifiedRouter(successor);
    if (!originalEndpoint || !successorEndpoint) return [];

    const endpointCapabilities = ['reasoning', 'toolCall', 'structuredOutput'] as const;
    if (endpointCapabilities.some(key =>
      (originalEndpoint[key] === true && successorEndpoint[key] !== true) ||
      (originalCaps[key] && successorEndpoint[key] === false))) return [];

    const originalContext = tokenLimit(originalEndpoint.contextWindow ?? original.contextWindow);
    const context = tokenLimit(successorEndpoint.contextWindow ?? successor.contextWindow);
    const originalOutput = tokenLimit(originalEndpoint.maxOutputTokens ?? original.maxOutputTokens);
    const maxOutput = tokenLimit(successorEndpoint.maxOutputTokens ?? successor.maxOutputTokens);
    if (context === null || originalContext === null || context < originalContext ||
        (originalOutput !== null && (maxOutput === null || maxOutput < originalOutput))) return [];

    return [{
      id: `alternative-alert-${slug}-${successorSlug}-${revision}`,
      slug,
      modelName: original.name,
      successorSlug,
      successorName: successor.name,
      date,
      sourceUrl: revisions + revision,
      host: router,
      context,
      maxOutput,
    }];
  });
}
