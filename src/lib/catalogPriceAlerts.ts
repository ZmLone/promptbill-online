import type { CatalogModel } from './catalog';
import { isActivelyTrackedModel, type CatalogLifecycleRecord } from './catalogClient';
import { isCalendarDate } from './updateTimeline.ts';
import type { ObservedPriceChange } from './workspaceAlerts.ts';

const feed = 'https://openrouter.ai/api/v1/models';
const host = 'OpenRouter';
const revisions = 'https://github.com/ZmLone/promptbill-online/commit/';

// Both approved revisions record the same OpenRouter listing (deepseek/deepseek-v3.2)
// and USD per 1M token units. The dates are observations of the router quote.
const reviewedChanges = [{
  slug: 'deepseek-v3-2',
  before: { date: '2026-12-05', revision: '2a90869e4cdae20e9eacf7fdbd556b54d4cd213e', inputPer1M: 0.259, outputPer1M: 0.8 },
  after: { date: '2026-12-06', revision: '8ac3cc3d446880ae8c8103b0f765f86d7da36e2f', inputPer1M: 0.28, outputPer1M: 0.42 },
}];

type PriceAlertModel = Pick<CatalogModel, 'slug' | 'name' | 'modality' | 'pricingUnit' |
  'priceHistory' | 'hostingEndpoints' | 'contextWindow' | 'longContextThresholdTokens'> & CatalogLifecycleRecord;

export function buildCatalogPriceChanges(models: PriceAlertModel[]): ObservedPriceChange[] {
  return reviewedChanges.flatMap(({ slug, before, after }) => {
    const model = models.find(candidate => candidate.slug === slug);
    if (!model || !isActivelyTrackedModel(model) || model.modality !== 'text' || model.pricingUnit !== 'per_1m_tokens') return [];

    const observations = model.priceHistory.filter(point => point.observation?.host === host &&
      point.observation.source === 'openrouter-live' && isCalendarDate(point.date));
    const matchesEvidence = (recorded: typeof before) => {
      const points = observations.filter(point => point.date === recorded.date);
      return points.length > 0 && points.every(point =>
        point.inputPer1M === recorded.inputPer1M && point.outputPer1M === recorded.outputPer1M);
    };
    if (!matchesEvidence(before) || !matchesEvidence(after) || observations.some(point => {
      if (point.date <= before.date) return false;
      const expected = point.date < after.date ? before : after;
      return point.inputPer1M !== expected.inputPer1M || point.outputPer1M !== expected.outputPer1M;
    })) return [];

    const endpoints = model.hostingEndpoints.filter(endpoint => endpoint.host === host);
    if (!endpoints.length || !endpoints.every(endpoint => {
      const verifiedDate = endpoint.lastVerified?.slice(0, 10) ?? '';
      return endpoint.providerType === 'Router' && endpoint.sourceUrl === feed &&
        endpoint.evidenceStatus === 'Verified' && endpoint.currency === 'USD' &&
        endpoint.pricingUnit === 'per 1M tokens' && isCalendarDate(verifiedDate) && verifiedDate >= after.date &&
        endpoint.inputPer1M === after.inputPer1M && endpoint.outputPer1M === after.outputPer1M;
    })) return [];

    const withSource = ({ revision, ...rates }: typeof before) => ({ ...rates, sourceUrl: revisions + revision });

    return [{
      id: `price-alert-${slug}-openrouter-${after.date}`,
      slug,
      modelName: model.name,
      host,
      before: withSource(before),
      after: withSource(after),
      contextWindow: model.contextWindow,
      longContextThresholdTokens: model.longContextThresholdTokens,
    }];
  });
}
