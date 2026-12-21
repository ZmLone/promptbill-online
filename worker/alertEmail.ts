import type { D1Database } from '@cloudflare/workers-types';
import type { TimelineEvent } from '../src/lib/updateTimeline';
import {
  deprecationAlerts, defaultPriceThresholdPercent, hasReviewedPriceSources, largestRateChangePercent,
  priceThresholdTolerance, recentAlternativeChanges, recentPriceChanges, standardWorkloadImpact,
  type ObservedAlternativeChange, type ObservedPriceChange,
} from '../src/lib/workspaceAlerts';
import { nonnegative, parseBudgetAlertInputs, type BudgetAlertInputs } from '../src/lib/savedWorkloads';
import { formatCurrency } from '../src/lib/pricingEngine';

export type AlertEmailEnv = {
  ALERT_EMAIL_DB?: D1Database;
  ALERT_EMAIL_ENABLED?: string;
  ALERT_EMAIL_SIGNING_KEY?: string;
  ALERT_EMAIL_RESEND_KEY?: string;
  ALERT_EMAIL_FROM?: string;
  ALERT_EMAIL_ORIGIN?: string;
};

type Email = {
  to: string;
  subject: string;
  text: string;
};

type SendEmail = (mail: Email, idempotencyKey: string) => Promise<void>;
const emailConsent = {
  'as-published': 'deprecations-v1',
  weekly: 'deprecations-weekly-v1',
  price: 'price-changes-v1',
  budget: 'budget-crossings-v1',
  successor: 'successor-changes-v1',
} as const;
type EmailConsent = typeof emailConsent[keyof typeof emailConsent];
type EmailCategory = 'deprecation' | 'price' | 'budget' | 'successor';
const day = 86400;
const tokenPattern = /^[a-f0-9]{32}\.[a-f0-9]{64}$/;
const encoder = new TextEncoder();

function database(env: AlertEmailEnv) {
  if (!env.ALERT_EMAIL_DB || !/^[a-f0-9]{64}$/.test(env.ALERT_EMAIL_SIGNING_KEY ?? '')) return null;
  return env.ALERT_EMAIL_DB;
}

function sendingOrigin(env: AlertEmailEnv) {
  if (env.ALERT_EMAIL_ENABLED !== 'true' || !env.ALERT_EMAIL_RESEND_KEY || !env.ALERT_EMAIL_FROM) return null;
  const origin = env.ALERT_EMAIL_ORIGIN;
  return origin && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(origin) ? origin : null;
}

function json(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function requestBody(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  try {
    const bytes = new Uint8Array(2048);
    let length = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
    return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function canonicalEmail(value: unknown) {
  if (typeof value !== 'string') return null;
  const address = value.trim();
  if (address.length > 254) return null;
  const match = /^([\w!#$%&'*+\/=?^`{|}~.-]{1,64})@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/i.exec(address);
  if (!match || match[1].startsWith('.') || match[1].endsWith('.') || match[1].includes('..')) return null;
  // Keep the original mailbox spelling for delivery. Use a case-insensitive abuse and duplicate key.
  return address;
}

async function signingKey(env: AlertEmailEnv) {
  const bytes = Uint8Array.from(env.ALERT_EMAIL_SIGNING_KEY!.match(/../g)!, part => parseInt(part, 16));
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function digest(key: CryptoKey, purpose: string, value: string) {
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(purpose + ':' + value));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function actionUrl(origin: string, key: CryptoKey, purpose: 'confirm' | 'manage', id: string) {
  return `${origin}/api/alert-email/${purpose}#${id}.${await digest(key, purpose, id)}`;
}

async function mailWithResend(env: AlertEmailEnv, mail: Email, idempotencyKey: string) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization: `Bearer ${env.ALERT_EMAIL_RESEND_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ from: env.ALERT_EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text }),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error('Alert email provider failed');
}

async function enroll(db: D1Database, key: CryptoKey, origin: string, address: string, slug: string,
  consent: EmailConsent, preferences: { threshold: number | null; budget: BudgetAlertInputs | null },
  network: string, now: number, send: SendEmail) {
  const { threshold, budget } = preferences;
  const id = crypto.randomUUID().replaceAll('-', '');
  const emailKey = await digest(key, 'recipient', address.toLowerCase());
  const networkKey = await digest(key, 'network', network);
  const [, attempt] = await db.batch([
    db.prepare('DELETE FROM alert_email_preferences WHERE email_key = ? AND verified_at IS NULL AND expires_at <= ?').bind(emailKey, now),
    db.prepare(`INSERT INTO alert_email_requests (id, email_key, network_key, requested_at)
      SELECT ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM alert_email_preferences WHERE email_key = ?)
        AND NOT EXISTS (SELECT 1 FROM alert_email_requests WHERE requested_at > ? AND email_key = ?)
        AND (SELECT count(*) FROM alert_email_requests WHERE requested_at > ? AND network_key = ?) < 3
        AND (SELECT count(*) FROM alert_email_requests WHERE requested_at > ?) < 20`)
      .bind(id, emailKey, networkKey, now, emailKey, now - day, emailKey, now - day, networkKey, now - 3600),
    db.prepare(`INSERT INTO alert_email_preferences
        (id, email_key, email, model_slug, consent_version, price_threshold_percent, budget_inputs, requested_at, expires_at)
      SELECT id, email_key, ?, ?, ?, ?, ?, requested_at, ? FROM alert_email_requests WHERE id = ?`)
      .bind(address, slug, consent, threshold, budget ? JSON.stringify(budget) : null, now + day, id),
  ]);
  if (!attempt.meta.changes) return;
  const descriptions = {
    [emailConsent.price]: ['reviewed price-change', `When either standard input or output rate changes by at least ${threshold}%.`],
    [emailConsent.budget]: ['budget-crossing', 'When a reviewed rate change moves the workload estimate above or within its monthly budget.'],
    [emailConsent.successor]: ['reviewed successor-change', 'When a reviewed catalog update changes the qualifying successor.'],
    [emailConsent.weekly]: ['deprecation', 'Weekly digest'],
    [emailConsent['as-published']]: ['deprecation', 'When a deprecation is published in the catalog'],
  };
  const [alert, delivery] = descriptions[consent];
  const summary = `Confirm ${alert} alerts for ${slug} within 24 hours.\nDelivery: ${delivery}\n`;
  try {
    await send({
      to: address,
      subject: 'Confirm your PromptBill email alerts',
      text: summary
        + `${await actionUrl(origin, key, 'confirm', id)}\n\n`
        + `To cancel this request, open ${await actionUrl(origin, key, 'manage', id)}\n\n`
        + 'If you did not request this email, you can ignore it.',
    }, `alert-confirm-${id}`);
  } catch {
    // The provider may have accepted the message before a timeout. Preserve the reservation.
    console.warn('Alert email confirmation attempt failed');
  }
}

function actionPage(purpose: 'confirm' | 'manage') {
  const nonce = crypto.randomUUID();
  const confirm = purpose === 'confirm';
  const title = confirm ? 'Confirm email alerts' : 'Manage email alerts';
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | PromptBill</title>
<main><h1>${title}</h1><p>${confirm
    ? 'Confirm that you want PromptBill to send the alerts described in your confirmation email for your selected model.'
    : 'Pause, resume or cancel email alerts for your selected model.'}</p>
<form hidden>
${confirm ? '<button value="confirm">Confirm email alerts</button>' : '<button value="pause">Pause email alerts</button> <button value="resume">Resume email alerts</button> <button value="unsubscribe">Unsubscribe</button>'}
</form><p role="status">Open the link from your email to continue.</p>
<a href="/alerts">Back to alerts</a></main>
<script nonce="${nonce}">
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const form = document.querySelector('form');
const status = document.querySelector('[role=status]');
if (/^[a-f0-9]{32}\\.[a-f0-9]{64}$/.test(token)) {
  form.hidden = false;
  status.textContent = '';
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const action = event.submitter.value;
    for (const button of form.elements) button.disabled = true;
    try {
      const response = await fetch(location.pathname, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, action }),
      });
      if (!response.ok) {
        status.textContent = response.status === 400
          ? 'This link has expired or is unavailable.'
          : 'Unable to save your choice. Please try again.';
        return;
      }
      status.textContent = {
        confirm: 'Email alerts confirmed.',
        pause: 'Email alerts paused.',
        resume: 'Email alerts resumed.',
        unsubscribe: 'Email alerts unsubscribed.',
      }[action];
      if (action === 'confirm' || action === 'unsubscribe') form.hidden = true;
    } catch {
      status.textContent = 'Unable to save your choice. Please try again.';
    } finally {
      for (const button of form.elements) button.disabled = false;
    }
  });
}
</script></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    },
  });
}

export async function emailAlertRequest(request: Request, env: AlertEmailEnv, eligibleModel: (slug: string, category: EmailCategory) => boolean,
  send: SendEmail = (mail, key) => mailWithResend(env, mail, key), clock = new Date(), defer?: (task: Promise<void>) => void): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '').split('/').pop();
  const landing = path === 'confirm' || path === 'manage';
  const db = database(env);
  const origin = sendingOrigin(env);
  if (request.method === 'GET') {
    if (path === 'alert-email') return json({ available: Boolean(db && origin === url.origin) });
    if (landing) return actionPage(path);
  }
  if (request.method !== 'POST') return json({}, 405);
  if (!landing && path !== 'alert-email') return json({}, 404);
  const expectedOrigin = env.ALERT_EMAIL_ORIGIN;
  if (!expectedOrigin || request.headers.get('Origin') !== expectedOrigin ||
      url.origin !== expectedOrigin) return json({}, 403);
  if (!db || (!origin && path !== 'manage')) return json({}, 503);
  const body = await requestBody(request);
  if (!body) return json({}, 400);
  const now = Math.floor(clock.getTime() / 1000);
  const today = clock.toISOString().slice(0, 10);
  try {
    const key = await signingKey(env);
    if (path === 'alert-email') {
      const email = canonicalEmail(body.email);
      const slug = body.slug;
      const frequency = Object.hasOwn(body, 'frequency') ? body.frequency : 'as-published';
      const category = Object.hasOwn(body, 'category') ? body.category : 'deprecation';
      const threshold = body.priceThresholdPercent;
      const network = request.headers.get('CF-Connecting-IP');
      if (category !== 'price' && category !== 'deprecation' && category !== 'budget' && category !== 'successor') {
        return json({}, 400);
      }
      if (!email || typeof slug !== 'string' || slug.length > 160 || !eligibleModel(slug, category) ||
        (frequency !== 'as-published' && frequency !== 'weekly') ||
        body.consent !== true || !network || network.length > 45) return json({}, 400);
      if (category !== 'deprecation' && frequency !== 'as-published') return json({}, 400);
      if (category === 'price' && !nonnegative(threshold)) return json({}, 400);
      if (category !== 'price' && Object.hasOwn(body, 'priceThresholdPercent')) return json({}, 400);
      const budget = category === 'budget' ? parseBudgetAlertInputs(body.budgetInputs) : null;
      if (category === 'budget' ? !budget : Object.hasOwn(body, 'budgetInputs')) {
        return json({}, 400);
      }
      const consent = category === 'deprecation' ? emailConsent[frequency] : emailConsent[category];
      const attempt = enroll(db, key, origin!, email, slug, consent, { threshold: nonnegative(threshold) ? threshold : null, budget },
        network, now, send).catch(() => {
        console.warn('Alert email enrollment failed');
      });
      if (defer) defer(attempt);
      else await attempt;
      return json({ accepted: true }, 202);
    }

    const { token, action } = body;
    if (typeof token !== 'string' || !tokenPattern.test(token)) return json({}, 400);
    const [id, mac] = token.split('.');
    const signature = Uint8Array.from(mac.match(/../g)!, part => parseInt(part, 16));
    if (!await crypto.subtle.verify('HMAC', key, signature, encoder.encode(path + ':' + id))) return json({}, 400);
    if (path === 'confirm' && action === 'confirm') {
      const result = await db.prepare(`UPDATE alert_email_preferences
        SET verified_at = ?, eligible_after = ?
        WHERE id = ? AND verified_at IS NULL AND expires_at > ?
          AND (consent_version IN (?, ?, ?) OR (consent_version = ? AND price_threshold_percent IS NOT NULL)
            OR (consent_version = ? AND budget_inputs IS NOT NULL))`)
        .bind(now, today, id, now, emailConsent['as-published'], emailConsent.weekly, emailConsent.successor,
          emailConsent.price, emailConsent.budget).run();
      return json({}, result.meta.changes ? 200 : 400);
    }
    if (path === 'manage' && action === 'unsubscribe') {
      await db.prepare('DELETE FROM alert_email_preferences WHERE id = ?').bind(id).run();
      return json({});
    }
    if (path === 'manage' && (action === 'pause' || action === 'resume')) {
      const row = await db.prepare(`UPDATE alert_email_preferences
        SET paused = ?, eligible_after = CASE WHEN paused = 1 AND ? = 0 THEN ? ELSE eligible_after END
        WHERE id = ? AND verified_at IS NOT NULL RETURNING id`)
        .bind(action === 'pause' ? 1 : 0, action === 'pause' ? 1 : 0, today, id).first();
      return json({}, row ? 200 : 400);
    }
    return json({}, 400);
  } catch {
    console.warn('Alert email request failed');
    return json({}, 503);
  }
}

type AlertEvidence = {
  events: TimelineEvent[];
  deprecatedSlugs: ReadonlySet<string>;
  priceChanges: ObservedPriceChange[];
  successorChanges: ObservedAlternativeChange[];
};

export async function scheduledAlertEmail(env: AlertEmailEnv, evidence: AlertEvidence, clock: Date,
  send: SendEmail = (mail, key) => mailWithResend(env, mail, key)) {
  const db = database(env);
  if (!db) return;
  const now = Math.floor(clock.getTime() / 1000);
  const oldest = new Date(clock.getTime() - 29 * day * 1000).toISOString().slice(0, 10);
  await db.batch([
    db.prepare('DELETE FROM alert_email_requests WHERE requested_at <= ?').bind(now - day),
    db.prepare('DELETE FROM alert_email_preferences WHERE verified_at IS NULL AND expires_at <= ?').bind(now),
    db.prepare('DELETE FROM alert_email_attempts WHERE event_day < ?').bind(oldest),
  ]);
  const origin = sendingOrigin(env);
  if (!origin) return;
  const key = await signingKey(env);
  let remaining = 25;
  for (const delivery of eligibleDeliveries(evidence, clock, oldest, origin)) {
    const { slug, date, claimId, consent, percent } = delivery;
    const eligible = `p.model_slug = ? AND p.verified_at IS NOT NULL AND p.paused = 0
      AND p.consent_version = ? AND p.eligible_after < ?`;
    const withThreshold = percent === null ? eligible : `${eligible}
      AND (p.price_threshold_percent <= ? OR p.price_threshold_percent - ? < ?)`;
    const match = percent === null ? [slug, consent, date]
      : [slug, consent, date, percent, percent, priceThresholdTolerance];
    // Budget crossings are calculated with the shared pricing engine. Page past
    // non-crossing subscriptions so they cannot hide eligible recipients.
    const pageSize = delivery.change ? 100 : remaining;
    let cursor = '';
    while (true) {
      const { results } = await db.prepare(`SELECT p.id, p.budget_inputs FROM alert_email_preferences p
        WHERE ${withThreshold} AND p.id > ?
          AND NOT EXISTS (SELECT 1 FROM alert_email_attempts a WHERE a.email_key = p.email_key AND a.event_id = ?)
        ORDER BY p.id LIMIT ?`).bind(...match, cursor, claimId, pageSize).all<{ id: string; budget_inputs: string | null }>();
      for (const { id, budget_inputs } of results) {
        let text = delivery.text;
        if (delivery.change) {
          const impact = budgetImpact(delivery.change, budget_inputs);
          if (!impact?.crossing) continue;
          const direction = impact.crossing === 'above' ? 'above' : 'back within';
          text = `Your estimated monthly cost moved ${direction} the subscribed budget.\n`
            + `Before: ${formatCurrency(impact.before)} USD/month. After: ${formatCurrency(impact.after)} USD/month.\n\n`
            + text;
        }
        const manageUrl = await actionUrl(origin, key, 'manage', id);
        const deliveryKey = await digest(key, 'delivery', JSON.stringify([id, claimId]));
        const claim = await db.prepare(`INSERT INTO alert_email_attempts (email_key, event_id, event_day)
          SELECT p.email_key, ?, ? FROM alert_email_preferences p WHERE p.id = ? AND ${withThreshold}
          ON CONFLICT (email_key, event_id) DO NOTHING`)
          .bind(claimId, date, id, ...match).run();
        if (!claim.meta.changes) continue;
        remaining--;
        const preference = await db.prepare(`SELECT p.email FROM alert_email_preferences p
          WHERE p.id = ? AND ${withThreshold}`).bind(id, ...match).first<{ email: string }>();
        if (preference) {
          try {
            await send({
              to: preference.email,
              subject: delivery.subject,
              text: text + `\n\nManage or unsubscribe from email alerts: ${manageUrl}`,
            }, `alert-${delivery.kind}-${deliveryKey}`);
          } catch {
            console.warn('Alert email delivery attempt failed');
          }
        }
        if (remaining === 0) return;
      }
      if (!delivery.change || results.length < pageSize) break;
      cursor = results[results.length - 1].id;
    }
  }
}

function budgetImpact(change: ObservedPriceChange, stored: string | null) {
  if (stored === null) return null;
  try {
    const inputs = parseBudgetAlertInputs(JSON.parse(stored));
    return inputs ? standardWorkloadImpact(change, inputs) : null;
  } catch {
    return null;
  }
}

function* eligibleDeliveries({ events, deprecatedSlugs, priceChanges, successorChanges }: AlertEvidence,
  clock: Date, oldest: string, origin: string) {
  // Digest windows and the consent floor use UTC, independent of the run time.
  const monday = new Date(clock);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const weekEnd = monday.toISOString().slice(0, 10);
  monday.setUTCDate(monday.getUTCDate() - 7);
  const weekStart = monday.toISOString().slice(0, 10);

  for (const frequency of ['weekly', 'as-published'] as const) {
    const weekly = frequency === 'weekly';
    const evidence = weekly ? events.filter(event => event.date >= weekStart && event.date < weekEnd) : events;
    const eligible = deprecationAlerts(evidence, deprecatedSlugs, deprecatedSlugs, {
      status: 'active', dismissed: [], priceThresholdPercent: defaultPriceThresholdPercent,
    }, clock);
    for (const event of eligible) {
      yield {
        slug: event.modelSlug!,
        date: event.date,
        claimId: weekly ? `weekly-deprecations:${weekStart}` : event.id,
        consent: emailConsent[frequency],
        percent: null,
        change: null,
        kind: weekly ? 'weekly' : 'deprecation',
        subject: weekly ? 'PromptBill weekly deprecation digest' : 'PromptBill model deprecation alert',
        text: (weekly ? `Week of ${weekStart} (UTC)\n\n` : '')
          + `${event.title}\n${event.detail}\nCatalog publication date: ${event.date}\n${event.sourceUrl}`,
      };
    }
  }

  const today = clock.toISOString().slice(0, 10);
  for (const change of recentPriceChanges(priceChanges, { start: oldest, today })) {
    if (!hasReviewedPriceSources(change)) continue;
    const percent = largestRateChangePercent(change);
    if (percent === null) continue;
    const quote = ({ inputPer1M, outputPer1M, date, sourceUrl }: ObservedPriceChange['before']) =>
      `${date}: $${inputPer1M} input / $${outputPer1M} output\n${sourceUrl}`;
    const notice = {
      slug: change.slug,
      date: change.after.date,
      claimId: change.id,
      text: `Reviewed ${change.host} quotes for ${change.modelName} (USD per 1M tokens)\n`
        + `Before: ${quote(change.before)}\nAfter: ${quote(change.after)}`,
    };
    yield {
      ...notice,
      consent: emailConsent.price,
      // D1 bindings must be finite. An increase from zero qualifies at every finite threshold.
      percent: Math.min(percent, Number.MAX_VALUE),
      change: null,
      kind: 'price',
      subject: 'PromptBill model price-change alert',
    };
    yield {
      ...notice,
      consent: emailConsent.budget,
      percent: null,
      change,
      kind: 'budget',
      subject: 'PromptBill workload budget alert',
    };
  }

  for (const change of recentAlternativeChanges(successorChanges, { start: oldest, today })) {
    const output = change.maxOutput === null ? 'Maximum output is unconfirmed.'
      : `Maximum output: ${change.maxOutput.toLocaleString('en-US')} tokens.`;
    yield {
      slug: change.slug,
      date: change.date,
      claimId: change.id,
      consent: emailConsent.successor,
      percent: null,
      change: null,
      kind: 'successor',
      subject: 'PromptBill model successor alert',
      text: `The reviewed catalog successor for ${change.modelName} changed to ${change.successorName}.\n`
        + `Verified route: ${change.host}. Context window: ${change.context.toLocaleString('en-US')} tokens. ${output}\n`
        + 'Check endpoint access and request requirements before switching.\n\n'
        + `Successor listing: ${origin}/models/${encodeURIComponent(change.successorSlug)}\n`
        + `Catalog revision (${change.date}): ${change.sourceUrl}`,
    };
  }
}
