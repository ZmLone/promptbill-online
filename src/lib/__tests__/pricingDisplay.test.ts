import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHistorySources,
  extractHostname,
  formatPriceChangePct,
  formatPricingRate,
  formatPricingUnitLabel,
  formatStructuredUnitSuffix,
  formatVerificationDate,
} from '../pricingDisplay.ts';

test('formatPricingRate preserves sub-cent precision, guards tiny positives, and separates zero from unavailable', () => {
  assert.equal(formatPricingRate(0), '$0.00');
  assert.equal(formatPricingRate(0, { suffix: ' / 1M' }), '$0.00 / 1M');
  assert.equal(formatPricingRate(0, { zeroLabel: 'Free ($0.00)' }), 'Free ($0.00)');
  assert.equal(formatPricingRate(0.00001), '<$0.0001');
  assert.equal(formatPricingRate(0.000049, { suffix: ' / 1M' }), '<$0.0001 / 1M');
  assert.equal(formatPricingRate(0.0035), '$0.0035');
  assert.equal(formatPricingRate(0.0315), '$0.0315');
  assert.equal(formatPricingRate(0.0375), '$0.0375');
  assert.equal(formatPricingRate(0.0399), '$0.0399');
  assert.equal(formatPricingRate(0.04), '$0.04');
  assert.equal(formatPricingRate(8), '$8.00');
  assert.equal(formatPricingRate(null), 'Unavailable');
  assert.equal(formatPricingRate(undefined), 'Unavailable');
  assert.equal(formatPricingRate(Number.NaN), 'Unavailable');
  assert.equal(formatPricingRate(Number.POSITIVE_INFINITY), 'Unavailable');
  assert.equal(formatPricingRate(null, { missingLabel: 'N/A' }), 'N/A');
});

test('formatPricingUnitLabel and formatStructuredUnitSuffix return explicit USD unit labels', () => {
  assert.equal(formatPricingUnitLabel('per_1m_tokens'), 'USD / 1M tokens');
  assert.equal(formatPricingUnitLabel('per_image'), 'USD / image');
  assert.equal(formatPricingUnitLabel('per_megapixel'), 'USD / megapixel');
  assert.equal(formatPricingUnitLabel('per_1m_image_output_tokens'), 'USD / 1M image output tokens');
  assert.equal(formatPricingUnitLabel('per_second'), 'USD / sec');
  assert.equal(formatPricingUnitLabel('per_minute'), 'USD / min');
  assert.equal(formatPricingUnitLabel('per_video'), 'USD / video');
  assert.equal(formatPricingUnitLabel('per_1m_chars'), 'USD / 1M chars');
  assert.equal(formatStructuredUnitSuffix('per_second'), '/ sec');
  assert.equal(formatStructuredUnitSuffix('per_image'), '/ image');
  assert.equal(formatPricingUnitLabel(null), 'Unit unavailable');
});

test('formatPriceChangePct distinguishes decreases, increases, zero-starts, flat, clamped, and missing values', () => {
  const drop = formatPriceChangePct(2.0, 1.5);
  assert.equal(drop.kind, 'decrease');
  assert.equal(drop.label, '-25.0%');
  assert.equal(drop.clamped, false);

  const rise = formatPriceChangePct(1.0, 1.25);
  assert.equal(rise.kind, 'increase');
  assert.equal(rise.label, '+25.0%');

  const flat = formatPriceChangePct(0.5, 0.5);
  assert.equal(flat.kind, 'flat');
  assert.equal(flat.label, '0.0%');

  const zeroToZero = formatPriceChangePct(0, 0);
  assert.equal(zeroToZero.kind, 'flat');
  assert.equal(zeroToZero.label, '0.0%');

  const zeroToPaid = formatPriceChangePct(0, 0.15);
  assert.equal(zeroToPaid.kind, 'from-zero');
  assert.equal(zeroToPaid.rawPct, null);
  assert.equal(zeroToPaid.label, 'From $0 (N/A %)');

  const clampedHigh = formatPriceChangePct(0.1, 1.0, { clampMin: -100, clampMax: 300 });
  assert.equal(clampedHigh.kind, 'increase');
  assert.equal(clampedHigh.clamped, true);
  assert.equal(clampedHigh.rawPct, 900);
  assert.equal(clampedHigh.displayPct, 300);
  assert.equal(clampedHigh.label, '>+300.0%');

  const missing = formatPriceChangePct(null, 1.0);
  assert.equal(missing.kind, 'unavailable');
  assert.equal(missing.label, 'Unavailable');
});

test('classifyHistorySources, extractHostname, and formatVerificationDate behave cleanly', () => {
  const single = classifyHistorySources([{ source: 'catalog' }, { source: 'catalog' }]);
  assert.deepEqual(single.sources, ['catalog']);
  assert.deepEqual(single.labels, ['Catalog snapshot']);
  assert.equal(single.hasMixedSources, false);

  const mixed = classifyHistorySources([
    { source: 'archive' },
    { source: 'openrouter-live' },
    { source: 'catalog' },
  ]);
  assert.equal(mixed.hasMixedSources, true);
  assert.deepEqual(mixed.labels, [
    'Archive milestone',
    'OpenRouter snapshot',
    'Catalog snapshot',
  ]);

  assert.equal(extractHostname('https://www.openai.com/api/pricing/'), 'openai.com');
  assert.equal(extractHostname('https://aistudio.google.com/docs/models'), 'aistudio.google.com');
  assert.equal(extractHostname('javascript:alert(1)'), null);
  assert.equal(extractHostname(null), null);

  assert.equal(formatVerificationDate('2026-12-22T18:15:00.000Z'), '2026-12-22');
  assert.equal(formatVerificationDate('2026-12-10'), '2026-12-10');
  assert.equal(formatVerificationDate(null), null);
});
