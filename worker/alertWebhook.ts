import type { D1Database } from '@cloudflare/workers-types';
import { nonnegative, record } from '../src/lib/savedWorkloads';
import { isCalendarDate } from '../src/lib/updateTimeline';
import {
  hasReviewedPriceSources, largestRateChangePercent, priceThresholdTolerance,
  recentAlternativeChanges, recentDeprecations, recentPriceChanges, type AlertEvidence,
} from '../src/lib/workspaceAlerts';

export type AlertWebhookEnv = {
  ALERT_WEBHOOK_ENABLED?: string;
  ALERT_WEBHOOK_DB?: D1Database;
  ALERT_WEBHOOK_RECEIVERS?: string;
};

const categories = ['deprecation', 'price', 'successor'] as const;
type Category = typeof categories[number];
type Receiver = {
  id: string;
  url: string;
  key: string;
  modelSlug: string;
  category: Category;
  consentDay: string;
  thresholdPercent: number | null;
};
type WebhookEvent = {
  version: 1;
  id: string;
  type: Category;
  modelSlug: string;
  date: string;
  sourceUrl: string;
  price?: {
    host: string;
    before: { inputPer1M: number; outputPer1M: number; date: string; sourceUrl: string };
    after: { inputPer1M: number; outputPer1M: number };
  };
  successorSlug?: string;
};

const encoder = new TextEncoder();
const keyPattern = /^[a-f0-9]{64}$/;
const identifier = /^[a-z0-9][a-z0-9-]{0,119}$/;
const publicName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const reservedSuffix = /\.(?:localhost|local|internal|lan|corp|home|test|example|invalid|onion|arpa)$/;
const maxReceivers = 5;
const maxAttemptsPerReceiver = 4;

function receiverUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 512) return null;
  try {
    const url = new URL(value);
    return url.href === value && url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      !url.search && !url.hash && publicName.test(url.hostname) && !reservedSuffix.test(url.hostname) &&
      /^\/[a-zA-Z0-9/_-]+$/.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

function readReceivers(raw: string | undefined): Receiver[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value) || value.length > maxReceivers) throw new Error('Invalid receiver list');
    const ids = new Set<string>();
    const urls = new Set<string>();
    const keys = new Set<string>();
    return value.map((row: unknown) => {
      if (!record(row)) throw new Error('Invalid receiver');
      const { id, key, modelSlug, consentDay, thresholdPercent } = row;
      const url = receiverUrl(row.url);
      const category = categories.find(category => category === row.category);
      if (!url || !category || typeof id !== 'string' || !identifier.test(id) || ids.has(id) || urls.has(url) ||
        typeof key !== 'string' || !keyPattern.test(key) || keys.has(key) ||
        typeof modelSlug !== 'string' || !identifier.test(modelSlug) ||
        typeof consentDay !== 'string' || !isCalendarDate(consentDay) ||
        (category === 'price' ? !nonnegative(thresholdPercent) : thresholdPercent !== undefined)) {
        throw new Error('Invalid receiver');
      }
      ids.add(id);
      urls.add(url);
      keys.add(key);
      return { id, url, key, modelSlug, category, consentDay,
        thresholdPercent: nonnegative(thresholdPercent) ? thresholdPercent : null };
    });
  } catch {
    console.warn('Alert webhook configuration is invalid');
    return [];
  }
}

function* reviewedEvents(evidence: AlertEvidence, window: { start: string; today: string }): Generator<WebhookEvent> {
  for (const event of recentDeprecations(evidence.events, evidence.deprecatedSlugs, window)) {
    yield { version: 1, id: `deprecation:${event.id}`, type: 'deprecation', modelSlug: event.modelSlug,
      date: event.date, sourceUrl: event.sourceUrl };
  }
  for (const change of recentPriceChanges(evidence.priceChanges.filter(hasReviewedPriceSources), window)) {
    if (largestRateChangePercent(change) === null) continue;
    const { before, after } = change;
    yield { version: 1, id: `price:${change.id}`, type: 'price', modelSlug: change.slug,
      date: after.date, sourceUrl: after.sourceUrl, price: {
        host: change.host,
        before: { date: before.date, sourceUrl: before.sourceUrl, inputPer1M: before.inputPer1M, outputPer1M: before.outputPer1M },
        after: { inputPer1M: after.inputPer1M, outputPer1M: after.outputPer1M },
      } };
  }
  for (const change of recentAlternativeChanges(evidence.successorChanges, window)) {
    yield { version: 1, id: `successor:${change.id}`, type: 'successor', modelSlug: change.slug,
      date: change.date, sourceUrl: change.sourceUrl, successorSlug: change.successorSlug };
  }
}

function meetsThreshold(event: WebhookEvent, receiver: Receiver) {
  if (!event.price || receiver.thresholdPercent === null) return true;
  const percent = largestRateChangePercent(event.price);
  return percent !== null && (percent >= receiver.thresholdPercent ||
    receiver.thresholdPercent - percent < priceThresholdTolerance);
}

function fromHex(value: string) {
  return Uint8Array.from(value.match(/../g)!, pair => parseInt(pair, 16));
}

function signable(purpose: 'verify' | 'event', receiverId: string, value: string) {
  return encoder.encode(`promptbill-webhook-v1:${purpose}:${receiverId}:${value}`);
}

async function contact(url: string, options: RequestInit, transport: typeof fetch) {
  const response = await transport(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(5000) });
  await response.body?.cancel().catch(() => {});
  return response;
}

async function stopReceiver(db: D1Database, id: string) {
  await db.prepare('INSERT INTO alert_webhook_opt_outs (receiver_id) VALUES (?) ON CONFLICT DO NOTHING').bind(id).run();
}

async function dispatch(db: D1Database, receiver: Receiver, events: WebhookEvent[], transport: typeof fetch) {
  const { id, url } = receiver;
  const optedOut = await db.prepare('SELECT 1 FROM alert_webhook_opt_outs WHERE receiver_id = ?').bind(id).first();
  if (optedOut) return;
  const { results } = await db.prepare('SELECT event_id FROM alert_webhook_attempts WHERE receiver_id = ?')
    .bind(id).all<{ event_id: string }>();
  const attempted = new Set(results.map(row => row.event_id));
  const pending = events.filter(event => event.modelSlug === receiver.modelSlug && event.type === receiver.category &&
    event.date > receiver.consentDay && !attempted.has(event.id) && meetsThreshold(event, receiver));
  if (!pending.length) return;

  const key = await crypto.subtle.importKey('raw', fromHex(receiver.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const nonce = crypto.randomUUID();
  const proof = await contact(url, { method: 'GET', headers: {
    'Cache-Control': 'no-store', 'PromptBill-Webhook-Receiver': id, 'PromptBill-Webhook-Challenge': nonce,
  } }, transport);
  if (proof.status === 410) return stopReceiver(db, id);
  const signature = proof.headers.get('PromptBill-Webhook-Proof') ?? '';
  if (proof.status !== 200 || !keyPattern.test(signature) ||
    !await crypto.subtle.verify('HMAC', key, fromHex(signature), signable('verify', id, nonce))) return;

  let attempts = 0;
  for (const event of pending) {
    const payload = JSON.stringify(event);
    const signed = await crypto.subtle.sign('HMAC', key, signable('event', id, payload));
    const hex = Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, '0')).join('');
    const claim = await db.prepare(`INSERT INTO alert_webhook_attempts (receiver_id, event_id, event_day)
      SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM alert_webhook_opt_outs WHERE receiver_id = ?)
      ON CONFLICT DO NOTHING`).bind(id, event.id, event.date, id).run();
    if (!claim.meta.changes) continue;
    attempts++;
    try {
      const response = await contact(url, { method: 'POST', headers: { 'Content-Type': 'application/json',
        'PromptBill-Webhook-Receiver': id, 'PromptBill-Webhook-Signature': hex,
      }, body: payload }, transport);
      if (response.status === 410) return stopReceiver(db, id);
      if (!response.ok) console.warn('Alert webhook delivery returned an unsuccessful status');
    } catch {
      // A receiver may have processed a request before a timeout. Keep the claim.
      console.warn('Alert webhook delivery attempt failed');
    }
    if (attempts >= maxAttemptsPerReceiver) break;
  }
}

export async function scheduledAlertWebhook(env: AlertWebhookEnv, evidence: AlertEvidence, clock: Date,
  transport = fetch) {
  const db = env.ALERT_WEBHOOK_DB;
  if (env.ALERT_WEBHOOK_ENABLED !== 'true' || !db) return;
  const receivers = readReceivers(env.ALERT_WEBHOOK_RECEIVERS);
  if (!receivers.length) return;
  const today = clock.toISOString().slice(0, 10);
  const start = new Date(clock.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const events = [...reviewedEvents(evidence, { start, today })];
  await db.prepare('DELETE FROM alert_webhook_attempts WHERE event_day < ?').bind(start).run();
  for (const receiver of receivers) {
    try {
      await dispatch(db, receiver, events, transport);
    } catch {
      console.warn('Alert webhook receiver processing failed');
    }
  }
}
