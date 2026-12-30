import type { CatalogModel } from '@/lib/catalog';
import { buildMultimodalToolModelData } from '@/lib/multimodalToolData';
import type { ModelIntelligenceProfile } from '@/lib/modelProfileServer';
import { parseCatalogContextLimit } from '@/lib/multimodalPricingEngine';
import { inspectImageModelRates } from '@/lib/imageCostCalculator';
import { inspectVideoModelRates } from '@/lib/videoCostCalculator';
import { getEmbeddingRateOptions } from '@/lib/embeddingsCalculator';
import { inspectAudioVoiceModel } from '@/lib/audioVoiceCalculator';
import type { UnitOffer, Workload } from './workload';

export function buildBriefWorkload(model: CatalogModel, profile: ModelIntelligenceProfile): Workload | null {
  if (model.modality === 'text') {
    if (model.pricingUnit !== 'per_1m_tokens' || model.isNonGenerative) return null;
    const { direct, observed, router } = profile;
    const quote = direct?.quote;
    const offers: Extract<Workload, { kind: 'text' }>['offers'] = [];
    if (quote?.currency === 'USD' && quote.unit === '1M text tokens' &&
        quote.scope === 'whole request' && quote.standard.length && !direct?.timeWindows?.length) {
      const limits = {
        context: direct?.context ?? parseCatalogContextLimit(model.contextWindow),
        outputLimit: direct?.outputLimitMode === 'shared_with_context' ? null : direct?.outputLimit ?? parseCatalogContextLimit(model.maxOutputTokens),
      };
      offers.push({
        label: 'Direct API',
        source: quote.url,
        checked: observed,
        standard: quote.standard,
        batch: quote.batch,
        validThrough: quote.validThrough ?? [...(quote.scheduledQuotes ?? [])].sort((a,b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0]?.effectiveFrom,
        ...limits,
      });
      for (const scheduled of quote.scheduledQuotes ?? []) {
        offers.push({
          label: `Direct from ${scheduled.effectiveFrom}`,
          source: scheduled.url,
          checked: observed,
          standard: scheduled.standard,
          batch: scheduled.batch,
          validThrough: scheduled.until ?? undefined,
          ...limits,
        });
      }
    }

    if (router && !router.variableRate && !router.tariff.overrides?.length && !profile.inactiveRoute) {
      const readPrice = (raw: unknown) => typeof raw === 'number' || (typeof raw === 'string' && raw.trim())
        ? Number(raw) * 1_000_000 : NaN;
      const { prompt, completion, input_cache_read } = router.tariff.base;
      const input = readPrice(prompt);
      const output = readPrice(completion);
      const read = readPrice(input_cache_read);
      if ([input, output].every(rate => Number.isFinite(rate) && rate >= 0)) {
        offers.push({
          label: 'OpenRouter listing',
          source: router.url,
          checked: observed,
          standard: [{ above: 0, input, output, ...(Number.isFinite(read) && read >= 0 ? {read} : {}) }],
          context: router.routerContext ?? null,
          outputLimit: router.routerOutputLimit ?? null,
        });
      }
    }

    return offers.length ? { kind: 'text', offers } : null;
  }

  const category = { image: 'image', video: 'video', audio: 'audio_voice', embedding: 'embeddings' } as const;
  const [data] = buildMultimodalToolModelData([model], category[model.modality], { includeNonActive: true });
  if (!data) return null;
  function withSource(rows: Omit<UnitOffer, 'source' | 'checked'>[]): Workload | null {
    const offers = rows.flatMap(row => {
      const source = row.rate.sourceUrl ?? data.pricingSourceUrl;
      return source ? [{...row, source, checked: data.pricingVerifiedDate ?? null}] : [];
    });
    if (!offers.length) return null;
    return { kind: model.modality as Exclude<CatalogModel['modality'], 'text'>, offers };
  }

  switch (model.modality) {
    case 'image':
      return withSource(inspectImageModelRates(data).outputOptions.map(({ label, rate, billingMethod, ceilMegapixels }) => ({
        label, rate,
        sizeLabel: billingMethod === 'per_megapixel' ? 'Megapixels / image' :
          billingMethod === 'per_1m_image_output_tokens' ? 'Output tokens / image' : undefined,
        sizeDefault: billingMethod === 'per_1m_image_output_tokens' ? 1000 : 1,
        increment: ceilMegapixels ? 1 : null,
      })));
    case 'video':
      return withSource(inspectVideoModelRates(data).options.map((option) => ({
        label: option.label, rate: option.rate,
        sizeLabel: option.unit === 'per_video' ? undefined : 'Seconds / clip',
        sizeDefault: Math.max(5, option.minDurationSeconds ?? 0),
        min: option.minDurationSeconds, max: option.maxDurationSeconds, increment: option.billingIncrementSeconds,
      })));
    case 'embedding':
      return withSource(getEmbeddingRateOptions(data).standardOptions.map(({ rate }) => ({
        label: rate.metric, rate, sizeLabel: 'Input tokens / item', sizeDefault: 500,
        max: parseCatalogContextLimit(model.contextWindow),
      })));
    case 'audio': {
      const audio = inspectAudioVoiceModel(data);
      if (audio.billingKind !== 'stt_per_minute') return null;
      return withSource(audio.tierOptions.map(({ label, primaryRate }) => ({
        label, rate: primaryRate, sizeLabel: 'Minutes / recording', sizeDefault: 3,
      })));
    }
  }
}
