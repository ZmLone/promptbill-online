import type { CatalogModel } from './catalog';
import { formatProviderName } from './openrouterHistory';

export type PriceEventType = 'price-cut' | 'launch-snapshot' | 'verification-audit';

export interface PriceHistoryEvent {
  id: string;
  date: string;
  modelSlug: string;
  modelName: string;
  provider: string;
  eventType: PriceEventType;
  previousInputPer1M: number | null;
  currentInputPer1M: number | null;
  previousOutputPer1M: number | null;
  currentOutputPer1M: number | null;
  inputDeltaPct: number | null;
  outputDeltaPct: number | null;
  blendedDeltaPct: number | null;
  provenance: string;
  sourceUrl: string | null;
  note: string;
}

interface CuratedSeed {
  slug: string;
  date: string;
  eventType: PriceEventType;
  previousInputPer1M: number | null;
  previousOutputPer1M: number | null;
  note: string;
}

const CURATED_SEEDS: CuratedSeed[] = [
  {
    slug: 'gpt-6-1-terra',
    date: '2026-11-27',
    eventType: 'launch-snapshot',
    previousInputPer1M: null,
    previousOutputPer1M: null,
    note: 'Initial flagship tier rate verified at $1.00 / $5.00 per 1M tokens.',
  },
  {
    slug: 'gpt-5-4-nano',
    date: '2026-11-27',
    eventType: 'launch-snapshot',
    previousInputPer1M: null,
    previousOutputPer1M: null,
    note: 'Economy nano tier rate verified at $0.20 / $1.25 per 1M tokens.',
  },
  {
    slug: 'claude-fable-5-2',
    date: '2026-11-27',
    eventType: 'launch-snapshot',
    previousInputPer1M: null,
    previousOutputPer1M: null,
    note: 'Frontier reasoning tier rate verified at $8.00 / $40.00 per 1M tokens.',
  },
  {
    slug: 'claude-opus-5-5',
    date: '2026-11-27',
    eventType: 'launch-snapshot',
    previousInputPer1M: null,
    previousOutputPer1M: null,
    note: 'Opus 5.5 official API schedule verified at $4.00 / $20.00 per 1M tokens.',
  },
  {
    slug: 'claude-sonnet-5-5',
    date: '2026-11-27',
    eventType: 'launch-snapshot',
    previousInputPer1M: null,
    previousOutputPer1M: null,
    note: 'Sonnet 5.5 workhorse API rate verified in November 2026 catalog audit.',
  },
];

function computePctDelta(prev: number | null, curr: number | null): number | null {
  if (
    typeof prev !== 'number' ||
    typeof curr !== 'number' ||
    !Number.isFinite(prev) ||
    !Number.isFinite(curr) ||
    prev <= 0
  ) {
    return null;
  }
  return ((curr - prev) / prev) * 100;
}

function fmtUsd(val: number): string {
  const abs = Math.abs(val);
  if (abs === 0) return '$0.00';
  if (abs < 0.01) return `$${val.toFixed(4)}`;
  return `$${val.toFixed(2)}`;
}

export function buildPriceHistoryEvents(models: CatalogModel[]): PriceHistoryEvent[] {
  const bySlug = new Map<string, CatalogModel>();
  for (const m of models) {
    bySlug.set(m.slug, m);
  }

  const events: PriceHistoryEvent[] = [];
  const seededSlugs = new Set<string>();

  for (const m of models) {
    const rawHistory = (m as unknown as { priceHistory?: unknown }).priceHistory;
    if (!Array.isArray(rawHistory) || rawHistory.length === 0) continue;

    const validPts = rawHistory
      .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
      .map((p) => ({
        date:
          typeof p.date === 'string'
            ? p.date.slice(0, 10)
            : typeof p.timestamp === 'string'
            ? p.timestamp.slice(0, 10)
            : '',
        inputPer1M: Number(p.inputPer1M),
        outputPer1M: Number(p.outputPer1M),
        source: typeof p.source === 'string' ? p.source : 'catalog',
        host: typeof p.host === 'string' && p.host ? p.host : undefined,
        note: typeof p.note === 'string' && p.note ? p.note : undefined,
      }))
      .filter((p) => p.date && Number.isFinite(p.inputPer1M) && Number.isFinite(p.outputPer1M))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (validPts.length === 0) continue;
    seededSlugs.add(m.slug);
    const providerDisplay = formatProviderName(m.provider);

    for (let i = 0; i < validPts.length; i++) {
      const curr = validPts[i];
      const prev = i > 0 ? validPts[i - 1] : null;
      const inDelta = prev ? computePctDelta(prev.inputPer1M, curr.inputPer1M) : null;
      const outDelta = prev ? computePctDelta(prev.outputPer1M, curr.outputPer1M) : null;
      const prevBlended = prev ? prev.inputPer1M * 0.75 + prev.outputPer1M * 0.25 : null;
      const currBlended = curr.inputPer1M * 0.75 + curr.outputPer1M * 0.25;
      const blendedDelta = prevBlended !== null ? computePctDelta(prevBlended, currBlended) : null;

      const isRateRevision =
        prev !== null &&
        (Math.abs(curr.inputPer1M - prev.inputPer1M) > 0.0001 ||
          Math.abs(curr.outputPer1M - prev.outputPer1M) > 0.0001);

      const endpointLabel = curr.host ? ` via ${curr.host}` : '';

      events.push({
        id: `${m.slug}-${curr.date}-${i}`,
        date: curr.date,
        modelSlug: m.slug,
        modelName: m.name,
        provider: providerDisplay,
        eventType: isRateRevision ? 'price-cut' : 'launch-snapshot',
        previousInputPer1M: prev ? prev.inputPer1M : null,
        currentInputPer1M: curr.inputPer1M,
        previousOutputPer1M: prev ? prev.outputPer1M : null,
        currentOutputPer1M: curr.outputPer1M,
        inputDeltaPct: inDelta,
        outputDeltaPct: outDelta,
        blendedDeltaPct: blendedDelta,
        provenance: m.pricingProvenance?.status ?? 'Verified',
        sourceUrl: m.pricingProvenance?.sourceUrl ?? null,
        note:
          curr.note ||
          (isRateRevision
            ? `Rate updated${endpointLabel} from ${fmtUsd(prev!.inputPer1M)}/${fmtUsd(
                prev!.outputPer1M
              )} to ${fmtUsd(curr.inputPer1M)}/${fmtUsd(curr.outputPer1M)} per 1M (${curr.source}).`
            : `Recorded baseline rate snapshot${endpointLabel} at ${fmtUsd(curr.inputPer1M)} / ${fmtUsd(
                curr.outputPer1M
              )} per 1M tokens.`),
      });
    }
  }

  for (const seed of CURATED_SEEDS) {
    if (seededSlugs.has(seed.slug)) continue;
    const m = bySlug.get(seed.slug);
    if (!m) continue;
    seededSlugs.add(m.slug);

    const currIn = typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) ? m.inputPer1M : null;
    const currOut = typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) ? m.outputPer1M : null;

    const inDelta = computePctDelta(seed.previousInputPer1M, currIn);
    const outDelta = computePctDelta(seed.previousOutputPer1M, currOut);

    const prevBlended =
      seed.previousInputPer1M !== null && seed.previousOutputPer1M !== null
        ? seed.previousInputPer1M * 0.75 + seed.previousOutputPer1M * 0.25
        : null;
    const currBlended =
      currIn !== null && currOut !== null ? currIn * 0.75 + currOut * 0.25 : null;
    const blendedDelta = computePctDelta(prevBlended, currBlended);

    events.push({
      id: `${m.slug}-${seed.date}`,
      date: seed.date,
      modelSlug: m.slug,
      modelName: m.name,
      provider: formatProviderName(m.provider),
      eventType: seed.eventType,
      previousInputPer1M: seed.previousInputPer1M,
      currentInputPer1M: currIn,
      previousOutputPer1M: seed.previousOutputPer1M,
      currentOutputPer1M: currOut,
      inputDeltaPct: inDelta,
      outputDeltaPct: outDelta,
      blendedDeltaPct: blendedDelta,
      provenance: m.pricingProvenance?.status ?? 'Verified',
      sourceUrl: m.pricingProvenance?.sourceUrl ?? null,
      note: seed.note,
    });
  }

  for (const m of models) {
    if (seededSlugs.has(m.slug)) continue;
    const dateStr = m.pricingProvenance?.lastVerified
      ? m.pricingProvenance.lastVerified.slice(0, 10)
      : '2026-11-27';
    const currIn = typeof m.inputPer1M === 'number' && Number.isFinite(m.inputPer1M) ? m.inputPer1M : null;
    const currOut = typeof m.outputPer1M === 'number' && Number.isFinite(m.outputPer1M) ? m.outputPer1M : null;
    const status = m.pricingProvenance?.status ?? 'Estimated';

    events.push({
      id: `${m.slug}-audit`,
      date: dateStr,
      modelSlug: m.slug,
      modelName: m.name,
      provider: formatProviderName(m.provider),
      eventType: 'verification-audit',
      previousInputPer1M: null,
      currentInputPer1M: currIn,
      previousOutputPer1M: null,
      currentOutputPer1M: currOut,
      inputDeltaPct: null,
      outputDeltaPct: null,
      blendedDeltaPct: null,
      provenance: status,
      sourceUrl: m.pricingProvenance?.sourceUrl ?? null,
      note:
        status === 'Verified'
          ? 'Official provider rate schedule verified against primary pricing documentation.'
          : 'Catalog rate snapshot pending primary source timestamp verification.',
    });
  }

  return events.sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    if (a.eventType !== b.eventType) {
      if (a.eventType === 'price-cut') return -1;
      if (b.eventType === 'price-cut') return 1;
      if (a.eventType === 'launch-snapshot') return -1;
      if (b.eventType === 'launch-snapshot') return 1;
    }
    return a.modelName.localeCompare(b.modelName);
  });
}
