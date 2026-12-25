import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTACT_RATE_LIMIT_MAX,
  processContactSubmission,
  type ContactLogger,
  type ContactRateBucket,
} from '../contactDelivery.ts';

function makeLogger() {
  const entries: Array<{ level: 'info' | 'error'; message: string; meta: Record<string, unknown> }> = [];
  const logger: ContactLogger = {
    info: (message, meta) => entries.push({ level: 'info', message, meta }),
    error: (message, meta) => entries.push({ level: 'error', message, meta }),
  };
  return { logger, entries };
}

const SAMPLE_BODY = {
  formType: 'contact',
  name: 'Alice Example',
  email: 'alice@example-private.org',
  company: 'SecretCorp Inc',
  topic: 'Pricing Update or Correction',
  message: 'Confidential message body containing private project details.',
};
const SAMPLE_IP = '198.51.100.42';
const SAMPLE_SECRET = 're_live_SUPER_SECRET_KEY_12345';

function assertNoPiiOrSecrets(entries: Array<{ meta: Record<string, unknown> }>) {
  const serialized = JSON.stringify(entries);
  for (const forbidden of [
    SAMPLE_BODY.name,
    SAMPLE_BODY.email,
    SAMPLE_BODY.company,
    SAMPLE_BODY.message,
    SAMPLE_IP,
    SAMPLE_SECRET,
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `Log output leaked sensitive value: ${forbidden}`,
    );
  }
}

describe('contactDelivery', () => {
  it('delivers via mocked Resend and logs zero PII or secrets', async () => {
    const { logger, entries } = makeLogger();
    let capturedAuth = '';
    const res = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: { RESEND_API_KEY: SAMPLE_SECRET },
      logger,
      rateStore: new Map<string, ContactRateBucket>(),
      fetchImpl: async (_url, init) => {
        capturedAuth = String((init?.headers as Record<string, string>)?.Authorization ?? '');
        return new Response(JSON.stringify({ id: 'resend_1' }), { status: 200 });
      },
    });
    assert.equal(capturedAuth, `Bearer ${SAMPLE_SECRET}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.deliveryStatus, 'delivered');
    assert.equal(res.body.partialDelivery, false);
    assert.deepEqual(res.body.deliveredTo, ['email']);
    assertNoPiiOrSecrets(entries);
  });

  it('returns 503 when no delivery channel is configured (never fake ok:true)', async () => {
    const { logger, entries } = makeLogger();
    const res = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: {},
      logger,
      rateStore: new Map(),
      fetchImpl: async () => {
        throw new Error('should not call fetch');
      },
    });
    assert.equal(res.status, 503);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.deliveryStatus, 'unconfigured');
    assertNoPiiOrSecrets(entries);
  });

  it('returns 502 on complete delivery failure without logging raw provider errors or PII', async () => {
    const { logger, entries } = makeLogger();
    const res = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: { RESEND_API_KEY: SAMPLE_SECRET, CONTACT_WEBHOOK_URL: 'https://hooks.example.test/c' },
      logger,
      rateStore: new Map(),
      fetchImpl: async () =>
        new Response(`Provider error echoing ${SAMPLE_BODY.email} ${SAMPLE_SECRET}`, { status: 500 }),
    });
    assert.equal(res.status, 502);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.deliveryStatus, 'failed');
    assert.deepEqual(res.body.failedChannels, ['webhook', 'email']);
    assertNoPiiOrSecrets(entries);
  });

  it('handles partial delivery when email succeeds and webhook fails (and vice versa)', async () => {
    const { logger, entries } = makeLogger();
    const resA = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: { RESEND_API_KEY: SAMPLE_SECRET, CONTACT_WEBHOOK_URL: 'https://hooks.example.test/c' },
      logger,
      rateStore: new Map(),
      fetchImpl: async (url) =>
        String(url).includes('resend')
          ? new Response('{}', { status: 200 })
          : new Response('err', { status: 500 }),
    });
    assert.equal(resA.status, 200);
    assert.equal(resA.body.ok, true);
    assert.equal(resA.body.deliveryStatus, 'partial');
    assert.equal(resA.body.partialDelivery, true);
    assert.deepEqual(resA.body.deliveredTo, ['email']);
    assert.deepEqual(resA.body.failedChannels, ['webhook']);

    const resB = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: { RESEND_API_KEY: SAMPLE_SECRET, CONTACT_WEBHOOK_URL: 'https://hooks.example.test/c' },
      logger,
      rateStore: new Map(),
      fetchImpl: async (url) =>
        String(url).includes('resend')
          ? new Response('err', { status: 502 })
          : new Response('{}', { status: 200 }),
    });
    assert.equal(resB.status, 200);
    assert.equal(resB.body.deliveryStatus, 'partial');
    assert.deepEqual(resB.body.deliveredTo, ['webhook']);
    assert.deepEqual(resB.body.failedChannels, ['email']);
    assertNoPiiOrSecrets(entries);
  });

  it('silently accepts honeypot, sanitizes CRLF headers, and enforces rate limit', async () => {
    let called = 0;
    const hp = await processContactSubmission({
      body: { ...SAMPLE_BODY, website: 'https://spam.example' },
      env: { RESEND_API_KEY: SAMPLE_SECRET },
      logger: makeLogger().logger,
      rateStore: new Map(),
      fetchImpl: async () => {
        called++;
        return new Response('{}', { status: 200 });
      },
    });
    assert.equal(hp.status, 200);
    assert.equal(hp.body.deliveryStatus, 'accepted');
    assert.equal(called, 0);

    let sentSubject = '';
    const store = new Map<string, ContactRateBucket>();
    for (let i = 0; i < CONTACT_RATE_LIMIT_MAX; i++) {
      const ok = await processContactSubmission({
        body: { ...SAMPLE_BODY, name: 'Alice\r\nBcc: evil@example.com' },
        clientIp: SAMPLE_IP,
        env: { RESEND_API_KEY: SAMPLE_SECRET },
        logger: makeLogger().logger,
        rateStore: store,
        fetchImpl: async (_url, init) => {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as { subject?: string };
          sentSubject = parsed.subject ?? '';
          return new Response('{}', { status: 200 });
        },
      });
      assert.equal(ok.status, 200);
    }
    assert.equal(/[\r\n]/.test(sentSubject), false);

    const rlLogger = makeLogger();
    const limited = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: { RESEND_API_KEY: SAMPLE_SECRET },
      logger: rlLogger.logger,
      rateStore: store,
      fetchImpl: async () => new Response('{}', { status: 200 }),
    });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.ok, false);
    assert.equal(limited.body.deliveryStatus, 'rate_limited');
    assert.equal(rlLogger.entries.length, 1);
    assert.equal(rlLogger.entries[0].meta.event, 'contact_rate_limited');
    assert.equal('ipHash' in rlLogger.entries[0].meta, false);
    assertNoPiiOrSecrets(rlLogger.entries);
  });

  it('uses Upstash Redis pipeline for cross-instance rate limiting and falls back on Redis error', async () => {
    let redisCount = 0;
    const redisRes = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: {
        RESEND_API_KEY: SAMPLE_SECRET,
        KV_REST_API_URL: 'https://redis.example.test',
        KV_REST_API_TOKEN: 'tok_test_123',
      },
      logger: makeLogger().logger,
      rateStore: new Map(),
      fetchImpl: async (url) => {
        if (String(url).includes('/pipeline')) {
          redisCount = CONTACT_RATE_LIMIT_MAX + 1;
          return new Response(JSON.stringify([{ result: redisCount }, { result: 1 }]), { status: 200 });
        }
        return new Response('{}', { status: 200 });
      },
    });
    assert.equal(redisRes.status, 429);
    assert.equal(redisRes.body.deliveryStatus, 'rate_limited');

    const fallbackRes = await processContactSubmission({
      body: SAMPLE_BODY,
      clientIp: SAMPLE_IP,
      env: {
        RESEND_API_KEY: SAMPLE_SECRET,
        KV_REST_API_URL: 'https://redis.example.test',
        KV_REST_API_TOKEN: 'tok_test_123',
      },
      logger: makeLogger().logger,
      rateStore: new Map(),
      fetchImpl: async (url) => {
        if (String(url).includes('/pipeline')) {
          throw new Error('Redis unreachable');
        }
        return new Response('{}', { status: 200 });
      },
    });
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.body.deliveryStatus, 'delivered');
  });
});
