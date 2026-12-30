import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getModelBySlug } from '../catalog';
import { getModelIntelligenceProfile } from '../modelProfileServer';
import { buildBenchmarkViews } from '../../components/models/brief/benchmarkData';
import { buildBriefWorkload } from '../../components/models/brief/workloadData';
import { textEstimate, unitEstimate, type Estimate } from '../../components/models/brief/workload';

function dollars(result: Estimate) {
  assert.ok('total' in result, 'A priced scenario should produce a total');
  return result.total;
}

function issue(result: Estimate) {
  assert.ok('error' in result, 'An invalid scenario should produce an error');
  return result.error;
}

function getPilot(slug: string) {
  const model = getModelBySlug(slug);
  const profile = getModelIntelligenceProfile(slug);
  assert.ok(model && profile);
  return { model, profile, workload: buildBriefWorkload(model, profile) };
}

test('whole-request long-context bands honor the verified threshold, batch and cached read', () => {
  const { workload } = getPilot('claude-haiku-5-5');
  assert.equal(workload?.kind, 'text');
  const offer = workload.offers[0];
  assert.equal(dollars(textEstimate(offer, 1000, 100000, 1000, 0, false)), 10.5);
  assert.equal(dollars(textEstimate(offer, 1000, 100001, 1000, 0, false)), 52.5005);
  assert.equal(dollars(textEstimate(offer, 1000, 100001, 1000, 0, true)), 26.2503);
  assert.equal(dollars(textEstimate(offer, 1000, 100000, 1000, 50, false)), 6);
  assert.match(issue(textEstimate(offer, 1000, 1, 128001, 0, false)), /limit/i);
});

test('image examples round each image before multiplying and media use the native billing basis', () => {
  const image = getPilot('flux-2-pro').workload;
  assert.equal(image?.kind, 'image');
  assert.equal(dollars(unitEstimate(image.offers[0], 1000, 1.1)), 60);

  const video = getPilot('runway-gen-4-5').workload;
  assert.equal(video?.kind, 'video');
  assert.equal(dollars(unitEstimate(video.offers[0], 20, 1)), 4.8);

  const audio = getPilot('deepgram-nova-3').workload;
  assert.equal(audio?.kind, 'audio');
  assert.ok(Math.abs((dollars(unitEstimate(audio.offers[0], 2000, 3)) ?? 0) - 28.8) < 1e-8);

  const embedding = getPilot('gemini-embedding-2').workload;
  assert.equal(embedding?.kind, 'embedding');
  assert.equal(dollars(unitEstimate(embedding.offers[0], 100000, 500)), 10);
  assert.match(issue(unitEstimate(embedding.offers[0], 1000, 8193)), /limit/i);
});

test('benchmark visualization requires peers reported in the same run', () => {
  const { model, profile } = getPilot('gemini-4-hydrogen');
  const subject = profile.evaluations?.[0];
  assert.ok(subject);
  const candidate = {
    slug: 'peer', name: 'Reported peer', provider: subject.reportedBy, value: 9,
    date: subject.date, reportedBy: subject.reportedBy, method: subject.method,
    url: subject.url, isCurrent: false,
  };
  const other = { ...candidate, slug: 'different-harness', method: 'Different harness', value: 99 };
  const [view] = buildBenchmarkViews(model, profile, [], [{
    benchmark: subject.name, unit: subject.unit, direction: subject.direction ?? 'higher',
    rows: [candidate, other],
  }]);
  assert.deepEqual(view.rows.map((row) => row.slug), ['peer', 'gemini-4-hydrogen']);
});
