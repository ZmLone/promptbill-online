import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, type TestContext } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { AlertEvidence } from '../../src/lib/workspaceAlerts';
import { scheduledAlertWebhook, type AlertWebhookEnv } from '../alertWebhook';

const clock = new Date('2026-12-03T00:00:00Z');
const revision = 'https://github.com/ZmLone/promptbill-online/commit/';
const receiver = {
  id: 'receiver-1', url: 'https://receiver.example.com/model-events', key: 'a5'.repeat(32),
  modelSlug: 'watched-model', category: 'deprecation', consentDay: '2026-12-01',
};
const events: AlertEvidence['events'] = [{
  id: 'deprecated-1', category: 'deprecation', modelSlug: receiver.modelSlug, date: '2026-12-02',
  dateLabel: 'Catalog revision', sourceUrl: revision + 'a'.repeat(40), title: 'Deprecated', detail: 'Reviewed change',
}];
const priceChanges: AlertEvidence['priceChanges'] = [{
  id: 'price-1', slug: receiver.modelSlug, modelName: 'Watched Model', host: 'OpenRouter',
  before: { date: '2026-11-30', sourceUrl: revision + 'a'.repeat(40), inputPer1M: 1, outputPer1M: 0 },
  after: { date: '2026-12-02', sourceUrl: revision + 'b'.repeat(40), inputPer1M: 1.1, outputPer1M: 0 },
}];
const successorChanges: AlertEvidence['successorChanges'] = [{
  id: 'successor-1', slug: receiver.modelSlug, modelName: 'Watched Model', successorSlug: 'active-model',
  successorName: 'Active Model', date: '2026-12-02', sourceUrl: revision + 'c'.repeat(40),
  host: 'OpenRouter', context: 128_000, maxOutput: null,
}];
const evidence: AlertEvidence = { events, priceChanges, successorChanges, deprecatedSlugs: new Set([receiver.modelSlug]) };

function hmac(key: string, purpose: string, id: string, message: string) {
  return createHmac('sha256', Buffer.from(key, 'hex')).update(`promptbill-webhook-v1:${purpose}:${id}:${message}`).digest('hex');
}

type Delivery = { body: Record<string, unknown>; signature: string };

async function fixture(t: TestContext) {
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: 'export default { fetch() { return new Response() } }',
    d1Databases: ['ALERT_WEBHOOK_DB'],
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database('ALERT_WEBHOOK_DB') as unknown as D1Database;
  const schema = await readFile('db/alert-webhook.sql', 'utf8');
  await db.batch(schema.split(';').filter(part => part.trim()).map(part => db.prepare(part)));
  const env: AlertWebhookEnv = {
    ALERT_WEBHOOK_DB: db, ALERT_WEBHOOK_ENABLED: 'true', ALERT_WEBHOOK_RECEIVERS: JSON.stringify([receiver]),
  };
  const requests: { method: string; challenge: string | null; url: string }[] = [];
  const deliveries: Delivery[] = [];
  let onGet: ((proof: string) => Response) | undefined;
  let onPost: (() => Response) | undefined;
  const fakeReceiver: typeof fetch = async (url, options) => {
    const headers = new Headers(options?.headers);
    const method = options?.method ?? '';
    const challenge = headers.get('PromptBill-Webhook-Challenge');
    const id = headers.get('PromptBill-Webhook-Receiver') ?? '';
    requests.push({ url: String(url), method, challenge });
    assert.equal(options?.redirect, 'manual');
    assert.ok(options?.signal);
    assert.equal(id, receiver.id);
    if (method === 'GET') {
      assert.ok(challenge);
      assert.equal(options?.body, undefined);
      const proof = hmac(receiver.key, 'verify', id, challenge);
      return onGet ? onGet(proof) : new Response(null, { headers: { 'PromptBill-Webhook-Proof': proof } });
    }
    assert.equal(method, 'POST');
    assert.equal(challenge, null);
    assert.equal(headers.get('Content-Type'), 'application/json');
    assert.equal(typeof options?.body, 'string');
    const body = String(options?.body);
    const signature = headers.get('PromptBill-Webhook-Signature') ?? '';
    assert.equal(signature, hmac(receiver.key, 'event', id, body));
    deliveries.push({ body: JSON.parse(body), signature });
    return onPost ? onPost() : new Response(null, { status: 204 });
  };
  return {
    env, requests, deliveries, db,
    onGet: (handler: typeof onGet) => { onGet = handler; },
    onPost: (handler: typeof onPost) => { onPost = handler; },
    run: (options: Partial<AlertWebhookEnv> = {}, input = evidence, when = clock) =>
      scheduledAlertWebhook({ ...env, ...options }, input, when, fakeReceiver),
  };
}

test('disabled or unprovisioned webhook makes no outbound requests', async t => {
  const local = await fixture(t);
  await local.run({ ALERT_WEBHOOK_ENABLED: undefined });
  await local.run({ ALERT_WEBHOOK_DB: undefined });
  await local.run({ ALERT_WEBHOOK_RECEIVERS: undefined });
  assert.equal(local.requests.length, 0);
});

test('configuration rejects destinations outside the HTTPS receiver contract and duplicate receiver IDs', async t => {
  const local = await fixture(t);
  for (const url of ['http://receiver.example.com/hook', 'https://receiver.example.com:8443/hook',
    'https://receiver.example.com/hook?test=1', 'https://receiver.example.com/hook#fragment',
    'https://192.0.2.4/hook', 'https://service.local/hook', 'https://receiver.example.com/']) {
    await local.run({ ALERT_WEBHOOK_RECEIVERS: JSON.stringify([{ ...receiver, url }]) });
  }
  await local.run({ ALERT_WEBHOOK_RECEIVERS: JSON.stringify([receiver, { ...receiver, url: 'https://other.example.com/hook' }]) });
  assert.equal(local.requests.length, 0);
});

test('a verified receiver receives only the signed public payload and concurrent runs claim it once', async t => {
  const local = await fixture(t);
  await Promise.all([local.run(), local.run()]);
  assert.deepEqual(local.deliveries.map(({ body }) => body), [{
    version: 1, id: 'deprecation:deprecated-1', type: 'deprecation', modelSlug: receiver.modelSlug,
    date: '2026-12-02', sourceUrl: revision + 'a'.repeat(40),
  }]);
  await local.run();
  assert.equal(local.deliveries.length, 1);
  assert.ok(local.requests.every(request => request.url === receiver.url));
});

test('proof failures, redirects and stale proofs leave the event available for later verification', async t => {
  const local = await fixture(t);
  let previousProof = '';
  local.onGet(proof => {
    previousProof = proof;
    return new Response(null, { status: 302, headers: { Location: 'https://other.example.com/hook' } });
  });
  await local.run();
  local.onGet(() => new Response(null, { headers: { 'PromptBill-Webhook-Proof': previousProof } }));
  await local.run();
  assert.deepEqual(local.requests.map(request => request.method), ['GET', 'GET']);
  local.onGet(undefined);
  await local.run();
  assert.equal(local.deliveries.length, 1);
});

test('stale, future, unreviewed, unrelated and pre-consent events never contact a receiver', async t => {
  const local = await fixture(t);
  for (const overrides of [
    { date: '2026-10-01' }, { date: '2026-12-04' }, { date: receiver.consentDay },
    { sourceUrl: 'https://unreviewed.example.com/post' }, { modelSlug: 'other-model' },
  ]) {
    await local.run({}, { ...evidence, events: [{ ...events[0], ...overrides }] });
  }
  await local.run({}, { ...evidence, deprecatedSlugs: new Set() });
  assert.equal(local.requests.length, 0);
});

test('reviewed prices use the selected threshold and send evidence for both standard rate quotes', async t => {
  const local = await fixture(t);
  const option = (thresholdPercent: number) => ({
    ALERT_WEBHOOK_RECEIVERS: JSON.stringify([{ ...receiver, category: 'price', thresholdPercent }]),
  });
  const [price] = priceChanges;
  await local.run(option(11));
  await local.run(option(10), { ...evidence, priceChanges: [{ ...price, after: { ...price.after, sourceUrl: price.before.sourceUrl } }] });
  assert.equal(local.requests.length, 0);
  await local.run(option(10));
  assert.deepEqual(local.deliveries[0].body.price, {
    host: 'OpenRouter', before: price.before, after: { inputPer1M: 1.1, outputPer1M: 0 },
  });
});

test('successor payload includes the original and successor slugs with the reviewed catalog citation', async t => {
  const local = await fixture(t);
  await local.run({ ALERT_WEBHOOK_RECEIVERS: JSON.stringify([{ ...receiver, category: 'successor' }]) });
  assert.deepEqual(local.deliveries[0].body, {
    version: 1, id: 'successor:successor-1', type: 'successor', modelSlug: receiver.modelSlug,
    date: '2026-12-02', sourceUrl: revision + 'c'.repeat(40), successorSlug: 'active-model',
  });
});

test('HTTP 410 persists opt-out during verification or delivery', async t => {
  for (const method of ['GET', 'POST']) {
    await t.test(method, async testContext => {
      const local = await fixture(testContext);
      const gone = () => new Response(null, { status: 410 });
      if (method === 'GET') local.onGet(gone);
      else local.onPost(gone);
      await local.run();
      const requests = local.requests.length;
      await local.run({}, { ...evidence, events: [{ ...events[0], id: 'new-event' }] });
      assert.equal(local.requests.length, requests);
      assert.ok(await local.db.prepare('SELECT 1 FROM alert_webhook_opt_outs WHERE receiver_id = ?').bind(receiver.id).first());
    });
  }
});

test('an ambiguous POST failure stays claimed and expired claims are pruned', async t => {
  const local = await fixture(t);
  local.onPost(() => { throw new Error('simulated timeout'); });
  await local.run();
  await local.run();
  assert.equal(local.deliveries.length, 1);
  await local.run({}, evidence, new Date('2027-01-01T00:00:00Z'));
  assert.equal(await local.db.prepare('SELECT 1 FROM alert_webhook_attempts').first(), null);
  assert.equal(local.deliveries.length, 1);
});

test('a scheduled run caps delivery attempts and leaves other events eligible for the next run', async t => {
  const local = await fixture(t);
  const options = {
    ALERT_WEBHOOK_RECEIVERS: JSON.stringify([{ ...receiver, category: 'price', thresholdPercent: 0 }]),
  };
  const quotes = Array.from({ length: 5 }, (_, index) => ({
    ...priceChanges[0], id: `price-${index}`, host: `Host ${index}`,
  }));
  const input = { ...evidence, priceChanges: quotes };
  await local.run(options, input);
  assert.equal(local.deliveries.length, 4);
  await local.run(options, input);
  assert.equal(local.deliveries.length, 5);
  assert.equal(new Set(local.deliveries.map(({ body }) => body.id)).size, 5);
});
