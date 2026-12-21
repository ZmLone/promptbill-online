import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, type TestContext } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { emailAlertRequest, scheduledAlertEmail, type AlertEmailEnv } from '../alertEmail.ts';
import type { TimelineEvent } from '../../src/lib/updateTimeline';

const origin = 'https://alerts.example.invalid';
const address = 'reader@example.invalid';
const starts = new Date('2026-12-01T12:00:00Z');
const later = new Date('2026-12-03T12:00:00Z');
const validSlug = 'watched-model';
const evidence: TimelineEvent = {
  id: 'reviewed-deprecation', date: '2026-12-02', category: 'deprecation', modelSlug: validSlug,
  title: 'Watched model deprecated', detail: 'Reviewed deprecation', dateLabel: 'Catalog revision',
  sourceUrl: 'https://github.com/ZmLone/promptbill-online/commit/' + 'a'.repeat(40),
};

const bindings = {
  ALERT_EMAIL_ENABLED: 'true', ALERT_EMAIL_ORIGIN: origin,
  ALERT_EMAIL_RESEND_KEY: 'fake-key', ALERT_EMAIL_FROM: 'alerts@example.invalid',
  ALERT_EMAIL_SIGNING_KEY: 'f4'.repeat(32),
};

async function installSchema(db: D1Database) {
  const sql = await readFile('db/alert-email.sql', 'utf8');
  await db.batch(sql.split(';').filter(part => part.trim()).map(part => db.prepare(part)));
}

async function fixture(t: TestContext) {
  const local = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: 'export default { fetch() { return new Response() } }',
    d1Databases: ['ALERT_EMAIL_DB'],
  }));
  t.after(() => local.dispose());
  const db = await local.getD1Database('ALERT_EMAIL_DB') as unknown as D1Database;
  await installSchema(db);
  const env: AlertEmailEnv = { ...bindings, ALERT_EMAIL_DB: db };
  const mail: { to: string; text: string; subject: string; key: string }[] = [];
  const send: NonNullable<Parameters<typeof emailAlertRequest>[3]> = async (message, key) => {
    mail.push({ ...message, key });
  };
  const get = (path = '', hash = '') => emailAlertRequest(new Request(origin + '/api/alert-email' + path + hash),
    env, () => true, send, starts);
  const post = (body: object, path = '', clock = starts, from = origin, ip = '192.0.2.1') =>
    emailAlertRequest(new Request(origin + '/api/alert-email' + path, {
      method: 'POST',
      headers: { Origin: from, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify(body),
    }), env, slug => slug === validSlug, send, clock);
  const subscribe = (email = address, clock = starts, ip = '192.0.2.1') =>
    post({ email, slug: validSlug, consent: true }, '', clock, origin, ip);
  const token = (purpose: 'confirm' | 'manage', index = 0) =>
    mail[index].text.match(new RegExp(purpose + '#([a-f0-9.]+)'))![1];
  const run = (events = [evidence], clock = later, transport = send, deprecated = new Set([validSlug])) =>
    scheduledAlertEmail(env, events, deprecated, clock, transport);
  return { db, env, get, post, mail, send, subscribe, token, run };
}

test('email stays disabled without approval and enrollment requires same-origin explicit consent', async t => {
  const { env, get, post, subscribe, mail } = await fixture(t);
  env.ALERT_EMAIL_ENABLED = 'false';
  assert.deepEqual(await (await get()).json(), { available: false });
  assert.equal((await subscribe()).status, 503);
  env.ALERT_EMAIL_ENABLED = 'true';
  assert.deepEqual(await (await get()).json(), { available: true });
  assert.equal((await post({ email: address, slug: validSlug })).status, 400);
  assert.equal((await post({ email: address, slug: 'unknown', consent: true })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, consent: true }, '', starts, 'https://elsewhere.invalid')).status, 403);
  assert.equal((await post({ email: address + '\r\nCc: second@example.invalid', slug: validSlug, consent: true })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, consent: true, extra: 'x'.repeat(2048) })).status, 400);
  assert.equal(mail.length, 0);
});

test('confirmation uses an isolated click, concurrent enrollment is capped and no stale alert is sent', async t => {
  const { db, get, post, subscribe, mail, token, run } = await fixture(t);
  const results = await Promise.all([subscribe(), subscribe(address.toUpperCase()), subscribe()]);
  for (const response of results) assert.deepEqual(await response.json(), { accepted: true });
  assert.equal(mail.length, 1);
  await run([evidence], new Date('2026-12-02T08:00:00Z'));
  assert.equal(mail.length, 1);
  const verify = token('confirm');
  const page = await get('/confirm', '#' + verify);
  assert.equal(page.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(page.headers.get('Content-Security-Policy')!, /frame-ancestors 'none'/);
  assert.equal((await page.text()).includes(verify), false);
  assert.equal(await db.prepare('SELECT verified_at FROM alert_email_preferences').first('verified_at'), null);
  assert.equal((await post({ action: 'confirm', token: token('manage') }, '/confirm')).status, 400);
  assert.equal((await post({ action: 'confirm', token: verify }, '/confirm')).status, 200);
  assert.equal((await post({ action: 'confirm', token: verify }, '/confirm')).status, 400);
  await run([{ ...evidence, date: '2026-12-01' }]);
  await run([{ ...evidence, date: '2026-10-30' }]);
  await run([{ ...evidence, date: '2026-12-04' }]);
  await run([{ ...evidence, sourceUrl: 'https://unreviewed.invalid/' }]);
  await run([evidence], later, undefined, new Set());
  assert.equal(mail.length, 1);
  await Promise.all([run(), run(), run()]);
  assert.equal(mail.length, 2);
  assert.equal(mail[1].to.toLowerCase(), address);
  assert.match(mail[1].key, /^alert-deprecation-[a-f0-9]{64}$/);
  assert.match(mail[1].text, /manage#/);
  assert.equal(mail[1].text.includes(address), false);
});

test('expired verification, pause, resume and unsubscribe suppress delivery and clear addresses', async t => {
  const { db, env, get, post, subscribe, mail, token, run } = await fixture(t);
  await subscribe('expired@example.invalid');
  assert.equal((await post({ action: 'confirm', token: token('confirm') }, '/confirm', later)).status, 400);
  await subscribe();
  const confirm = token('confirm', 1);
  const manage = token('manage', 1);
  assert.equal((await post({ action: 'confirm', token: confirm }, '/confirm')).status, 200);
  assert.equal((await post({ action: 'pause', token: manage }, '/manage')).status, 200);
  await run();
  assert.equal(mail.length, 2);
  assert.equal((await post({ action: 'resume', token: manage }, '/manage', later)).status, 200);
  await run();
  assert.equal(mail.length, 2);
  const newer = { ...evidence, date: '2026-12-04', id: 'new-deprecation' };
  const nextDay = new Date('2026-12-04T12:00:00Z');
  assert.equal((await get('/manage', '#' + manage)).status, 200);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_preferences').first('count(*)'), 1);
  env.ALERT_EMAIL_ENABLED = 'false';
  assert.equal((await post({ action: 'unsubscribe', token: manage }, '/manage')).status, 200);
  assert.equal((await post({ action: 'unsubscribe', token: manage }, '/manage')).status, 200);
  env.ALERT_EMAIL_ENABLED = 'true';
  await run([newer], nextDay);
  assert.equal(mail.length, 2);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_preferences').first('count(*)'), 0);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_requests').first('count(*)'), 0);
});

test('bounds verification traffic and never retries an ambiguous provider failure', async t => {
  const { db, post, subscribe, mail, token, run } = await fixture(t);
  for (let i = 0; i < 25; i++) {
    await subscribe(`reader${i}@example.invalid`, starts, `192.0.2.${1 + Math.floor(i / 4)}`);
  }
  assert.equal(mail.length, 19);
  await subscribe('reader25@example.invalid', starts, '192.0.2.250');
  await subscribe('reader26@example.invalid', starts, '192.0.2.251');
  assert.equal(mail.length, 20);
  assert.equal((await post({ action: 'confirm', token: token('confirm') }, '/confirm')).status, 200);
  let attempts = 0;
  await run([evidence], later, async () => {
    attempts++;
    throw new Error('Fake transport timed out');
  });
  await run();
  assert.equal(attempts, 1);
  assert.equal(mail.length, 20);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_attempts').first('count(*)'), 1);
});

test('the Worker mail adapter sends one fixed verification request and refuses provider redirects', async t => {
  const bundle = await build({
    stdin: {
      contents: `import { emailAlertRequest } from './worker/alertEmail';
        export default { fetch: (request, env) => emailAlertRequest(request, env, () => true) };`,
      resolveDir: process.cwd(),
    },
    bundle: true, format: 'esm', write: false,
  });
  const outbound: { url: string; key: string | null; body: unknown }[] = [];
  const local = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2026-04-01',
    d1Databases: ['ALERT_EMAIL_DB'], bindings,
    outboundService: async request => {
      outbound.push({ url: request.url, key: request.headers.get('Idempotency-Key'), body: await request.json() });
      return new Response(null, { status: 307, headers: { Location: 'https://redirect.example.invalid' } });
    },
  }));
  t.after(() => local.dispose());
  const db = await local.getD1Database('ALERT_EMAIL_DB') as unknown as D1Database;
  await installSchema(db);
  const response = await local.dispatchFetch(origin + '/api/alert-email', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
    body: JSON.stringify({ email: address, slug: validSlug, consent: true, subject: 'ignored input' }),
  });
  assert.equal(response.status, 202);
  assert.equal(outbound.length, 1);
  assert.equal(outbound[0].url, 'https://api.resend.com/emails');
  assert.match(outbound[0].key ?? '', /^alert-confirm-[a-f0-9]{32}$/);
  assert.deepEqual((outbound[0].body as { to: string[] }).to, [address]);
  assert.equal((outbound[0].body as { subject: string }).subject, 'Confirm your PromptBill email alerts');
});
