import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, type TestContext } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { emailAlertRequest, scheduledAlertEmail, type AlertEmailEnv } from '../alertEmail.ts';
import type { TimelineEvent } from '../../src/lib/updateTimeline';
import { buildCatalogAlternativeChanges, getSuccessorAlertSlugs } from '../../src/lib/catalogAlternativeAlerts';
import type { ObservedPriceChange } from '../../src/lib/workspaceAlerts';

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

const priceEvidence: ObservedPriceChange = {
  id: 'reviewed-price-change', slug: validSlug, modelName: 'Watched Model', host: 'Router',
  before: { date: '2026-11-30', inputPer1M: 1, outputPer1M: 1, sourceUrl: evidence.sourceUrl! },
  after: { date: '2026-12-02', inputPer1M: 1.1, outputPer1M: 0.95,
    sourceUrl: evidence.sourceUrl!.replace(/a{40}$/, 'b'.repeat(40)) },
};

type AlternativeModel = Parameters<typeof buildCatalogAlternativeChanges>[0][number];
const original: AlternativeModel = {
  slug: 'qwen3-5-plus-20260420', name: 'Qwen3.5 Plus', providerSlug: 'alibaba',
  lifecycleStatus: 'Superseded', successorSlug: 'qwen3-7-plus',
  modality: 'text', modalities: ['text'], pricingUnit: 'per_1m_tokens', isNonGenerative: false,
  capabilities: { reasoning: false, toolCall: true, structuredOutput: true, vision: false, openWeight: false },
  license: 'Closed', contextWindow: '1M', maxOutputTokens: '16K',
  hostingEndpoints: [{
    host: 'OpenRouter', providerType: 'Router', evidenceStatus: 'Verified',
    sourceUrl: 'https://openrouter.ai/api/v1/models', inputPer1M: 1, outputPer1M: 1,
    cachedInputPer1M: null, cacheWritePer1M: null, batchDiscount: null,
  }],
};
const successor = {
  ...original, slug: 'qwen3-7-plus', name: 'Qwen3.7 Plus', lifecycleStatus: 'Active', successorSlug: null,
};
const successorChanges = buildCatalogAlternativeChanges([original, successor]);
const successorSlugs = new Set(getSuccessorAlertSlugs([original, successor]));

const bindings = {
  ALERT_EMAIL_ENABLED: 'true', ALERT_EMAIL_ORIGIN: origin,
  ALERT_EMAIL_RESEND_KEY: 'fake-key', ALERT_EMAIL_FROM: 'alerts@example.invalid',
  ALERT_EMAIL_SIGNING_KEY: 'f4'.repeat(32),
};

type MigrationSeed = (db: D1Database) => Promise<void>;

async function installSchema(db: D1Database, beforeMigration?: MigrationSeed, beforeBudgetMigration?: MigrationSeed) {
  const sql = await readFile('db/alert-email.sql', 'utf8');
  await db.batch(sql.split(';').filter(part => part.trim()).map(part => db.prepare(part)));
  await beforeMigration?.(db);
  await db.prepare(await readFile('db/alert-email-price-threshold.sql', 'utf8')).run();
  await beforeBudgetMigration?.(db);
  await db.prepare(await readFile('db/alert-email-budget.sql', 'utf8')).run();
}

async function fixture(t: TestContext, beforeMigration?: MigrationSeed, beforeBudgetMigration?: MigrationSeed) {
  const local = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: 'export default { fetch() { return new Response() } }',
    d1Databases: ['ALERT_EMAIL_DB'],
  }));
  t.after(() => local.dispose());
  const db = await local.getD1Database('ALERT_EMAIL_DB') as unknown as D1Database;
  await installSchema(db, beforeMigration, beforeBudgetMigration);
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
    }), env, (slug, category) => slug === validSlug || (category === 'successor' && successorSlugs.has(slug)), send, clock);
  const subscribe = (email = address, clock = starts, ip = '192.0.2.1') =>
    post({ email, slug: validSlug, consent: true }, '', clock, origin, ip);
  const token = (purpose: 'confirm' | 'manage', index = 0) =>
    mail[index].text.match(new RegExp(purpose + '#([a-f0-9.]+)'))![1];
  const run = (events = [evidence], clock = later, transport = send, deprecated = new Set([validSlug])) =>
    scheduledAlertEmail(env, { events, deprecatedSlugs: deprecated, priceChanges: [], successorChanges: [] }, clock, transport);
  const runPrices = (priceChanges = [priceEvidence], clock = later, transport = send) =>
    scheduledAlertEmail(env, { events: [evidence], deprecatedSlugs: new Set([validSlug]), priceChanges, successorChanges: [] }, clock, transport);
  const runSuccessors = (changes = successorChanges, clock = new Date('2026-12-21T00:00:00Z'), transport = send) =>
    scheduledAlertEmail(env, { events: [], deprecatedSlugs: new Set(), priceChanges: [], successorChanges: changes }, clock, transport);
  return { db, env, get, post, mail, send, subscribe, token, run, runPrices, runSuccessors };
}

test('email stays disabled without approval and enrollment requires same-origin explicit consent', async t => {
  const { env, get, post, subscribe, mail } = await fixture(t);
  env.ALERT_EMAIL_ENABLED = 'false';
  assert.deepEqual(await (await get()).json(), { available: false });
  assert.equal((await subscribe()).status, 503);
  env.ALERT_EMAIL_ENABLED = 'true';
  assert.deepEqual(await (await get()).json(), { available: true });
  assert.equal((await post({ email: address, slug: validSlug })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, consent: true, frequency: 'daily' })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, frequency: 'weekly' })).status, 400);
  assert.equal((await post({ email: address, slug: 'unknown', consent: true })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, consent: true }, '', starts, 'https://elsewhere.invalid')).status, 403);
  assert.equal((await post({ email: address + '\r\nCc: second@example.invalid', slug: validSlug, consent: true })).status, 400);
  assert.equal((await post({ email: address, slug: validSlug, consent: true, extra: 'x'.repeat(2048) })).status, 400);
  assert.equal(mail.length, 0);
});

test('weekly opt-in waits for the completed UTC week and uses one claim per recipient and week', async t => {
  const { db, post, subscribe, mail, token, run } = await fixture(t);
  const weeklyAddress = 'weekly@example.invalid';
  const closes = new Date('2026-12-07T00:00:00Z');
  await subscribe();
  await post({ email: weeklyAddress, slug: validSlug, consent: true, frequency: 'weekly' });
  assert.match(mail[0].text, /Delivery: When a deprecation is published in the catalog/);
  assert.match(mail[1].text, /Delivery: Weekly digest/);
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  assert.equal((await post({ token: token('confirm', 1), action: 'confirm' }, '/confirm')).status, 200);
  await run();
  assert.equal(mail[2].to, address);
  assert.equal(mail.length, 3);

  const sunday = { ...evidence, id: 'sunday', date: '2026-12-06', title: 'Sunday catalog revision' };
  const monday = { ...evidence, id: 'monday', date: '2026-12-07', title: 'New week catalog revision' };
  await run([sunday], new Date('2026-12-06T23:59:59Z'));
  assert.equal(mail.filter(message => message.to === weeklyAddress).length, 1);
  const runWeek = () => run([evidence, sunday, monday], closes);
  await Promise.all([runWeek(), runWeek(), runWeek()]);
  await run([evidence], new Date('2026-12-08T00:00:00Z'));
  const digests = mail.filter(message => message.subject === 'PromptBill weekly deprecation digest');
  assert.equal(digests.length, 1);
  assert.equal(digests[0].to, weeklyAddress);
  assert.match(digests[0].text, /Week of 2026-11-30 \(UTC\)/);
  assert.match(digests[0].text, /Sunday catalog revision/);
  assert.ok(digests[0].text.includes(evidence.sourceUrl!));
  assert.match(digests[0].text, /manage#/);
  assert.match(digests[0].key, /^alert-weekly-[a-f0-9]{64}$/);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_attempts WHERE event_id = ?')
    .bind('weekly-deprecations:2026-11-30').first('count(*)'), 1);
  await run([evidence, sunday, monday], new Date('2026-12-14T00:00:00Z'));
  assert.equal(mail.filter(message => message.subject === 'PromptBill weekly deprecation digest').length, 2);
  await run([evidence, sunday, monday], new Date('2026-12-21T00:00:00Z'));
  assert.equal(mail.filter(message => message.subject === 'PromptBill weekly deprecation digest').length, 2);
});

test('weekly delivery suppresses ineligible events, honors pause and unsubscribe, and does not resend failed claims', async t => {
  const { post, mail, token, run } = await fixture(t);
  await post({ email: address, slug: validSlug, consent: true, frequency: 'weekly' });
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  const manage = (action: string, clock = starts) => post({ token: token('manage'), action }, '/manage', clock);
  const closes = new Date('2026-12-07T00:00:00Z');
  await run([{ ...evidence, date: '2026-12-01' }], closes);
  await run([{ ...evidence, sourceUrl: 'https://unreviewed.invalid/' }], closes);
  await run([evidence], closes, undefined, new Set());
  assert.equal((await manage('pause')).status, 200);
  await run([evidence], closes);
  assert.equal((await manage('resume', closes)).status, 200);
  await run([evidence], closes);
  assert.equal(mail.length, 1);

  const newer = { ...evidence, date: '2026-12-08', id: 'next-deprecation' };
  const nextClose = new Date('2026-12-14T00:00:00Z');
  let attempts = 0;
  await run([newer], nextClose, async () => {
    attempts++;
    throw new Error('Fake transport timed out');
  });
  await run([newer], nextClose);
  assert.equal(attempts, 1);
  assert.equal((await manage('unsubscribe', nextClose)).status, 200);
  await run([{ ...evidence, date: '2026-12-19', id: 'after-unsubscribe' }], new Date('2026-12-21T00:00:00Z'));
  assert.equal(mail.length, 1);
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

test('price enrollment requires category-specific consent and a finite nonnegative threshold', async t => {
  const { db, post, mail, token, runPrices } = await fixture(t);
  const request = { email: address, slug: validSlug, category: 'price', consent: true };
  for (const body of [request, { ...request, consent: false, priceThresholdPercent: 0 },
    { ...request, category: 'deprecation', priceThresholdPercent: 0 },
    { ...request, frequency: 'weekly', priceThresholdPercent: 0 },
    ...[null, -1, '10', Infinity].map(priceThresholdPercent => ({ ...request, priceThresholdPercent }))]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal(mail.length, 0);
  assert.equal((await post({ ...request, priceThresholdPercent: 0 })).status, 202);
  assert.match(mail[0].text, /reviewed price-change alerts.*watched-model/);
  assert.match(mail[0].text, /by at least 0%/);
  assert.deepEqual(await db.prepare('SELECT consent_version, price_threshold_percent FROM alert_email_preferences').first(),
    { consent_version: 'price-changes-v1', price_threshold_percent: 0 });
  await runPrices([priceEvidence], new Date('2026-12-02T00:00:00Z'));
  assert.equal(mail.length, 1);
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  await runPrices([{ ...priceEvidence, after: { ...priceEvidence.after, date: '2026-12-01' } }]);
  assert.equal(mail.length, 1);
  await runPrices([{ ...priceEvidence, before: { ...priceEvidence.before, inputPer1M: 1.1, outputPer1M: 0.95 } }]);
  assert.equal(mail.length, 1);
  await runPrices();
  assert.equal(mail.length, 2);
});

test('migration preserves existing deprecation consent and exact price thresholds deduplicate concurrent claims', async t => {
  const { db, post, mail, token, runPrices } = await fixture(t, async db => {
    for (const [index, version] of ['deprecations-v1', 'deprecations-weekly-v1'].entries()) {
      const id = String(index).padStart(32, '0');
      await db.prepare(`INSERT INTO alert_email_preferences
        (id, email_key, email, model_slug, consent_version, requested_at, expires_at, verified_at, eligible_after)
        VALUES (?, ?, ?, ?, ?, 0, 86400, 0, '2026-12-01')`)
        .bind(id, id, `${version}@example.invalid`, validSlug, version).run();
    }
  });
  for (const [index, priceThresholdPercent] of [10, 10.0001].entries()) {
    await post({ email: `price${index}@example.invalid`, slug: validSlug, consent: true, category: 'price', priceThresholdPercent });
    assert.equal((await post({ token: token('confirm', index), action: 'confirm' }, '/confirm')).status, 200);
  }
  await Promise.all([runPrices(), runPrices(), runPrices()]);
  const prices = mail.filter(message => message.subject === 'PromptBill model price-change alert');
  assert.equal(prices.length, 1);
  assert.equal(prices[0].to, 'price0@example.invalid');
  assert.match(prices[0].text, /USD per 1M tokens/);
  assert.match(prices[0].text, /Before: 2026-11-30: \$1 input \/ \$1 output/);
  assert.match(prices[0].text, /After: 2026-12-02: \$1.1 input \/ \$0.95 output/);
  assert.ok(prices[0].text.includes(priceEvidence.before.sourceUrl));
  assert.ok(prices[0].text.includes(priceEvidence.after.sourceUrl));
  assert.match(prices[0].text, /manage#/);
  assert.match(prices[0].key, /^alert-price-[a-f0-9]{64}$/);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_attempts WHERE event_id = ?')
    .bind(priceEvidence.id).first('count(*)'), 1);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_preferences WHERE price_threshold_percent IS NULL')
    .first('count(*)'), 2);
  await runPrices([priceEvidence], new Date('2026-12-07T00:00:00Z'));
  assert.deepEqual(mail.filter(message => message.subject.includes('deprecation')).map(message => message.to),
    ['deprecations-v1@example.invalid', 'deprecations-weekly-v1@example.invalid']);
});

test('price delivery skips stale, future, unreviewed and irrelevant evidence and respects management controls', async t => {
  const { post, mail, token, runPrices } = await fixture(t);
  await post({ email: address, slug: validSlug, category: 'price', priceThresholdPercent: 1000, consent: true });
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  const manage = (action: string, clock = starts) => post({ token: token('manage'), action }, '/manage', clock);
  const freeToPaid = { ...priceEvidence, before: { ...priceEvidence.before, inputPer1M: 0 } };
  await runPrices([freeToPaid], new Date('2027-01-01T00:00:00Z'));
  await runPrices([{ ...freeToPaid, after: { ...freeToPaid.after, date: '2026-12-04' } }]);
  await runPrices([{ ...freeToPaid, after: { ...freeToPaid.after, sourceUrl: 'https://unreviewed.invalid/' } }]);
  await runPrices([{ ...freeToPaid, slug: 'different-model' }]);
  assert.equal((await manage('pause')).status, 200);
  await runPrices([freeToPaid]);
  assert.equal((await manage('resume', later)).status, 200);
  await runPrices([freeToPaid]);
  assert.equal(mail.length, 1);
  const newer = { ...freeToPaid, id: 'new-price-change', after: { ...freeToPaid.after, date: '2026-12-04' } };
  const nextDay = new Date('2026-12-04T00:00:00Z');
  let attempts = 0;
  await runPrices([newer], nextDay, async () => {
    attempts++;
    throw new Error('Fake transport timed out');
  });
  await runPrices([newer], nextDay);
  assert.equal(attempts, 1);
  assert.equal((await manage('unsubscribe', nextDay)).status, 200);
  await runPrices([{ ...newer, id: 'after-unsubscribe', after: { ...newer.after, date: '2026-12-05' } }],
    new Date('2026-12-05T00:00:00Z'));
  assert.equal(mail.length, 1);
});

const budgetInputs = { input: 1000, output: 0, calls: 1000, retriesPercent: 0, monthlyBudget: 30, unitsPerUsd: 1 };
const budgetRequest = { email: address, slug: validSlug, category: 'budget', consent: true, budgetInputs };

test('budget enrollment requires separate consent and accepts only comparable numeric inputs', async t => {
  const { db, post, mail, token, runPrices } = await fixture(t);
  const malformed = [
    { ...budgetInputs, name: 'Private workload' },
    { ...budgetInputs, cacheHitPercent: 10 },
    { ...budgetInputs, batchPercent: 20 },
    { ...budgetInputs, monthlyBudget: null },
    { ...budgetInputs, input: '1000' },
    { ...budgetInputs, unitsPerUsd: 0 },
    { ...budgetInputs, retriesPercent: 101 },
  ];
  for (const body of [
    { ...budgetRequest, consent: false },
    { ...budgetRequest, budgetInputs: undefined },
    { ...budgetRequest, priceThresholdPercent: 0 },
    { ...budgetRequest, frequency: 'weekly' },
    { ...budgetRequest, category: 'deprecation' },
    ...malformed.map(budgetInputs => ({ ...budgetRequest, budgetInputs })),
  ]) assert.equal((await post(body)).status, 400);
  assert.equal(mail.length, 0);
  assert.equal((await post(budgetRequest)).status, 202);
  const row = await db.prepare('SELECT consent_version, budget_inputs, price_threshold_percent FROM alert_email_preferences')
    .first<{ consent_version: string; budget_inputs: string; price_threshold_percent: number | null }>();
  assert.equal(row?.consent_version, 'budget-crossings-v1');
  assert.deepEqual(JSON.parse(row!.budget_inputs), budgetInputs);
  assert.equal(row?.price_threshold_percent, null);
  assert.match(mail[0].text, /Confirm budget-crossing alerts/);
  assert.doesNotMatch(mail[0].text, /1000|Private workload/);
  await runPrices([priceEvidence], new Date('2026-12-02T00:00:00Z'));
  assert.equal(mail.length, 1);
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 400);
});

test('budget email shares the in-app boundary, ignores incomparable or stale quotes, and deduplicates delivery', async t => {
  const { db, post, mail, token, runPrices } = await fixture(t);
  const scaled = { ...budgetInputs, retriesPercent: 50, monthlyBudget: 90, unitsPerUsd: 2 };
  await post({ ...budgetRequest, budgetInputs: scaled });
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm')).status, 200);
  const manage = (action: string, clock = starts) => post({ token: token('manage'), action }, '/manage', clock);
  const change = (alterations: Partial<ObservedPriceChange>) => [{ ...priceEvidence, ...alterations }];
  await runPrices(change({ contextWindow: '999' }));
  await runPrices(change({ longContextThresholdTokens: 999 }));
  await runPrices(change({ slug: 'unrelated-model' }));
  await runPrices(change({ after: { ...priceEvidence.after, sourceUrl: 'https://unreviewed.invalid' } }));
  await runPrices(change({ after: { ...priceEvidence.after, date: '2026-12-01' } }));
  await runPrices(change({ after: { ...priceEvidence.after, date: '2026-12-04' } }));
  await runPrices([priceEvidence], new Date('2027-01-01T00:00:00Z'));
  assert.equal(mail.length, 1);
  // This estimate moves from exactly the budget to above it.
  await Promise.all([runPrices(), runPrices(), runPrices()]);
  assert.equal(mail.length, 2);
  assert.match(mail[1].text, /moved above the subscribed budget/);
  assert.match(mail[1].text, /Before: \$45\.00 USD\/month\. After: \$49\.50 USD\/month/);
  assert.ok(mail[1].text.includes(priceEvidence.before.sourceUrl));
  assert.ok(mail[1].text.includes(priceEvidence.after.sourceUrl));
  assert.match(mail[1].key, /^alert-budget-[a-f0-9]{64}$/);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_attempts WHERE event_id = ?')
    .bind(priceEvidence.id).first('count(*)'), 1);

  const backWithin = { ...priceEvidence, id: 'budget-decrease', before: priceEvidence.after,
    after: { ...priceEvidence.before, date: '2026-12-04' } };
  const nextDay = new Date('2026-12-04T00:00:00Z');
  assert.equal((await manage('pause', later)).status, 200);
  await runPrices([backWithin], nextDay);
  assert.equal(mail.length, 2);
  assert.equal((await manage('resume', later)).status, 200);
  await runPrices([backWithin], nextDay);
  assert.equal(mail.length, 3);
  assert.match(mail[2].text, /moved back within the subscribed budget/);
  assert.equal((await manage('unsubscribe', nextDay)).status, 200);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_preferences WHERE budget_inputs IS NOT NULL').first('count(*)'), 0);
});

test('budget delivery pages past non-crossing subscriptions and keeps price consent separate', async t => {
  const { db, mail, runPrices } = await fixture(t, undefined, async db => {
    const id = 'b'.repeat(32);
    await db.prepare(`INSERT INTO alert_email_preferences
      (id, email_key, email, model_slug, consent_version, requested_at, expires_at, verified_at, eligible_after,
        price_threshold_percent)
      VALUES (?, ?, 'existing-price@example.invalid', ?, 'price-changes-v1', 0, 86400, 0, '2026-12-01', 10)`)
      .bind(id, id, validSlug).run();
  });
  await db.prepare(`WITH RECURSIVE candidates(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM candidates WHERE i<100)
    INSERT INTO alert_email_preferences
      (id, email_key, email, model_slug, consent_version, requested_at, expires_at, verified_at, eligible_after, budget_inputs)
    SELECT printf('%032x',i), printf('key%d',i), 'non-crossing@example.invalid', ?, 'budget-crossings-v1',
      0, 86400, 0, '2026-12-01', ? FROM candidates`)
    .bind(validSlug, JSON.stringify({ ...budgetInputs, monthlyBudget: 100 })).run();
  const id = 'a'.repeat(32);
  await db.prepare(`INSERT INTO alert_email_preferences
    (id, email_key, email, model_slug, consent_version, requested_at, expires_at, verified_at, eligible_after, budget_inputs)
    VALUES (?, ?, 'crossing@example.invalid', ?, 'budget-crossings-v1', 0, 86400, 0, '2026-12-01', ?)`)
    .bind(id, id, validSlug, JSON.stringify(budgetInputs)).run();
  await runPrices();
  assert.deepEqual(mail.map(({ to, subject }) => [to, subject]), [
    ['existing-price@example.invalid', 'PromptBill model price-change alert'],
    ['crossing@example.invalid', 'PromptBill workload budget alert'],
  ]);
});

test('successor email requires its own consent and a verified address', async t => {
  const { db, post, mail, token, runSuccessors } = await fixture(t);
  const request = { email: address, slug: original.slug, category: 'successor', consent: true };
  for (const body of [
    { ...request, consent: false }, { ...request, consent: undefined }, { ...request, frequency: 'weekly' },
    { ...request, category: 'deprecation' }, { ...request, category: 'budget' }, { ...request, category: 'price', priceThresholdPercent: 0 },
    { ...request, priceThresholdPercent: 0 }, { ...request, budgetInputs }, { ...request, slug: 'unknown' },
  ]) assert.equal((await post(body)).status, 400);
  assert.equal(mail.length, 0);

  const [change] = successorChanges;
  await post(request, '', new Date('2026-12-19T18:00:00Z'));
  assert.match(mail[0].text, /Confirm reviewed successor-change alerts/);
  assert.deepEqual(await db.prepare('SELECT consent_version, budget_inputs, price_threshold_percent FROM alert_email_preferences').first(),
    { consent_version: 'successor-changes-v1', budget_inputs: null, price_threshold_percent: null });
  await runSuccessors([change], new Date('2026-12-20T00:00:00Z'));
  assert.equal(mail.length, 1);
  assert.equal((await post({ token: token('confirm'), action: 'confirm' }, '/confirm', new Date('2026-12-20T00:01:00Z'))).status, 200);
  await runSuccessors();
  assert.equal(mail.length, 1);
});

test('successor dispatch suppresses ineligible evidence and deduplicates concurrent claims', async t => {
  const { db, post, mail, token, runSuccessors } = await fixture(t);
  const [change] = successorChanges;
  await post({ email: address, slug: original.slug, category: 'successor', consent: true });
  await post({ email: 'other-model@example.invalid', slug: successor.slug, category: 'successor', consent: true });
  await post({ email: 'prices@example.invalid', slug: validSlug, category: 'price', consent: true, priceThresholdPercent: 0 });
  for (const index of [0, 1, 2]) {
    assert.equal((await post({ token: token('confirm', index), action: 'confirm' }, '/confirm')).status, 200);
  }
  await runSuccessors([{ ...change, date: '2026-12-22' }]);
  await runSuccessors([{ ...change, date: '2026-12-02' }], new Date('2027-01-01T00:00:00Z'));
  await runSuccessors([{ ...change, sourceUrl: 'https://unreviewed.invalid' }]);
  await runSuccessors(buildCatalogAlternativeChanges([original, { ...successor, contextWindow: '512K' }]));
  await runSuccessors(buildCatalogAlternativeChanges([original, { ...successor, lifecycleStatus: 'Retired' }]));
  assert.equal(mail.length, 3);

  await Promise.all([runSuccessors(), runSuccessors(), runSuccessors()]);
  assert.equal(mail.length, 4);
  assert.equal(mail[3].to, address);
  assert.equal(mail[3].subject, 'PromptBill model successor alert');
  assert.ok(mail[3].text.includes(change.sourceUrl));
  assert.ok(mail[3].text.includes(`${origin}/models/${successor.slug}`));
  assert.match(mail[3].text, /Verified route: OpenRouter.*Context window: 1,000,000.*Maximum output: 16,000/);
  assert.match(mail[3].key, /^alert-successor-[a-f0-9]{64}$/);
  assert.equal(await db.prepare('SELECT count(*) FROM alert_email_attempts WHERE event_id = ?')
    .bind(change.id).first('count(*)'), 1);

  const manage = (action: string, clock: Date) => post({ token: token('manage'), action }, '/manage', clock);
  const laterDay = new Date('2026-12-22T00:00:00Z');
  const next = { ...change, id: 'another-reviewed-successor', date: '2026-12-22', maxOutput: null };
  assert.equal((await manage('pause', laterDay)).status, 200);
  await runSuccessors([next], laterDay);
  assert.equal((await manage('resume', laterDay)).status, 200);
  await runSuccessors([next], laterDay);
  assert.equal(mail.length, 4);
  const nextRun = new Date('2026-12-23T00:00:00Z');
  await runSuccessors([{ ...next, date: '2026-12-23' }], nextRun);
  assert.match(mail[4].text, /Maximum output is unconfirmed/);
  assert.equal((await manage('unsubscribe', nextRun)).status, 200);
  await runSuccessors([{ ...next, id: 'after-unsubscribe', date: '2026-12-24' }], new Date('2026-12-24T00:00:00Z'));
  assert.equal(mail.length, 5);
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
