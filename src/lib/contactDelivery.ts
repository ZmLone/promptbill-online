import { createHash } from 'node:crypto';

export type ContactDeliveryStatus =
  | 'accepted'
  | 'delivered'
  | 'partial'
  | 'failed'
  | 'unconfigured'
  | 'rate_limited'
  | 'invalid';

export interface ContactSubmissionResult {
  status: number;
  body: {
    ok: boolean;
    id?: string;
    error?: string;
    deliveryStatus: ContactDeliveryStatus;
    partialDelivery?: boolean;
    deliveredTo?: Array<'email' | 'webhook'>;
    failedChannels?: Array<'email' | 'webhook'>;
  };
}

export interface ContactEnv {
  RESEND_API_KEY?: string;
  CONTACT_WEBHOOK_URL?: string;
  CONTACT_NOTIFY_EMAIL?: string;
  ADVERTISE_NOTIFY_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  KV_REST_API_URL?: string;
  KV_REST_API_TOKEN?: string;
}

export interface ContactLogger {
  info: (message: string, meta: Record<string, unknown>) => void;
  error: (message: string, meta: Record<string, unknown>) => void;
}

export interface ContactRateBucket {
  count: number;
  resetAt: number;
}

export interface ProcessContactOptions {
  body: unknown;
  referer?: string | null;
  clientIp?: string | null;
  env?: ContactEnv;
  fetchImpl?: typeof fetch;
  logger?: ContactLogger;
  now?: () => number;
  rateStore?: Map<string, ContactRateBucket>;
  timeoutMs?: number;
}

export const CONTACT_RATE_LIMIT_MAX = 5;
export const CONTACT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const DEFAULT_CONTACT_EMAIL = 'contact@promptbill.online';
export const DEFAULT_ADVERTISE_EMAIL = 'advertise@promptbill.online';
export const DEFAULT_FROM_EMAIL = 'PromptBill <noreply@promptbill.online>';

const defaultRateStore = new Map<string, ContactRateBucket>();

const defaultLogger: ContactLogger = {
  info: (message, meta) => console.info(message, JSON.stringify(meta)),
  error: (message, meta) => console.error(message, JSON.stringify(meta)),
};

interface ContactPayload {
  formType?: unknown;
  accountType?: unknown;
  name?: unknown;
  email?: unknown;
  company?: unknown;
  topic?: unknown;
  budget?: unknown;
  placement?: unknown;
  message?: unknown;
  website?: unknown;
}

function stripHeaderControls(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashRateKey(ip: string): string {
  return createHash('sha256').update(`contact-rl:${ip}`).digest('hex').slice(0, 16);
}

function checkRateLimit(
  store: Map<string, ContactRateBucket>,
  ipKey: string,
  nowMs: number,
): boolean {
  const existing = store.get(ipKey);
  if (!existing || existing.resetAt <= nowMs) {
    store.set(ipKey, { count: 1, resetAt: nowMs + CONTACT_RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= CONTACT_RATE_LIMIT_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

async function checkDistributedRateLimit(opts: {
  env: ContactEnv;
  ipHash: string;
  rateStore: Map<string, ContactRateBucket>;
  nowMs: number;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<boolean> {
  const baseUrl = (opts.env.KV_REST_API_URL || '').trim().replace(/\/+$/, '');
  const token = (opts.env.KV_REST_API_TOKEN || '').trim();
  if (!baseUrl || !token) {
    return checkRateLimit(opts.rateStore, opts.ipHash, opts.nowMs);
  }
  const key = `promptbill:contact:rl:${opts.ipHash}`;
  try {
    const res = await fetchWithTimeout(
      opts.fetchImpl,
      `${baseUrl}/pipeline`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['PEXPIRE', key, String(CONTACT_RATE_LIMIT_WINDOW_MS), 'NX'],
        ]),
      },
      Math.min(opts.timeoutMs, 2500),
    );
    if (!res.ok) {
      return checkRateLimit(opts.rateStore, opts.ipHash, opts.nowMs);
    }
    const payload = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(payload?.[0]?.result);
    if (!Number.isFinite(count) || count <= 0) {
      return checkRateLimit(opts.rateStore, opts.ipHash, opts.nowMs);
    }
    return count <= CONTACT_RATE_LIMIT_MAX;
  } catch {
    return checkRateLimit(opts.rateStore, opts.ipHash, opts.nowMs);
  }
}

function safeRefererUrl(referer: string | null | undefined, formType: 'contact' | 'enquiry'): string {
  const fallback = `https://promptbill.online/${formType}`;
  if (!referer) return fallback;
  try {
    const parsed = new URL(referer);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    return `${parsed.origin}${parsed.pathname}`.slice(0, 200);
  } catch {
    return fallback;
  }
}

function buildEmailHtml(record: {
  id: string;
  formType: 'contact' | 'enquiry';
  accountType: string;
  submittedAt: string;
  name: string;
  email: string;
  company: string;
  topic: string;
  budget: string;
  placement: string;
  message: string;
  pageUrl: string;
}): string {
  const isEnquiry = record.formType === 'enquiry';
  const badgeLabel = isEnquiry ? 'ENQUIRY &amp; ADVERTISING' : 'DIRECT CONTACT';
  const accentColor = isEnquiry ? '#10b981' : '#0d9488';
  const replySubject = encodeURIComponent(`Re: ${record.topic} — PromptBill`);

  const rows: Array<[string, string]> = [
    [
      'From',
      `${escapeHtml(record.name)} &lt;<a href="mailto:${escapeHtml(record.email)}" style="color:#0f766e;text-decoration:none;font-weight:600;">${escapeHtml(record.email)}</a>&gt;`,
    ],
    ['Topic / Reason', escapeHtml(record.topic)],
    [
      'Reference ID',
      `<code style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:#f1f5f9;padding:2px 6px;border-radius:4px;">${escapeHtml(record.id)}</code>`,
    ],
    ['Submitted', escapeHtml(record.submittedAt)],
  ];

  if (isEnquiry) {
    rows.splice(
      1,
      0,
      ['Category', escapeHtml(record.accountType)],
      ['Company / Brand', escapeHtml(record.company)],
      ['Budget Tier', escapeHtml(record.budget)],
      ['Placement', escapeHtml(record.placement)],
    );
  }

  const tableRowsHtml = rows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;width:140px;font-size:12px;font-weight:600;color:#64748b;vertical-align:top;">
            ${label}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;vertical-align:top;">
            ${val}
          </td>
        </tr>`,
    )
    .join('');

  const formattedMessage = escapeHtml(record.message).replace(/\n/g, '<br />');

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>PromptBill Notification</title>
  </head>
  <body style="margin:0;padding:24px 12px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="background-color:#0f172a;padding:20px 24px;">
          <div style="display:inline-block;background-color:${accentColor};color:#ffffff;font-size:10px;font-weight:700;letter-spacing:0.08em;padding:4px 9px;border-radius:999px;margin-bottom:8px;">
            ${badgeLabel}
          </div>
          <h1 style="margin:0;font-size:18px;line-height:1.35;color:#f8fafc;font-weight:700;">
            ${escapeHtml(record.topic)}
          </h1>
          <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">
            promptbill.online &middot; Submitted via ${isEnquiry ? 'Enquiry Form' : 'Contact Form'}
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px 8px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;overflow:hidden;">
            ${tableRowsHtml}
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px 20px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;margin-bottom:8px;">
            Message
          </div>
          <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid ${accentColor};border-radius:8px;padding:14px 16px;font-size:14px;line-height:1.6;color:#1e293b;word-break:break-word;">
            ${formattedMessage}
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:0 24px 22px;">
          <a
            href="mailto:${escapeHtml(record.email)}?subject=${replySubject}"
            style="display:inline-block;background-color:#0f172a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:10px 18px;border-radius:8px;"
          >
            Reply to ${escapeHtml(record.name)}
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;line-height:1.55;color:#64748b;text-align:center;">
          <div style="font-weight:700;color:#334155;font-size:12px;margin-bottom:4px;">
            PromptBill &middot; LLM API Pricing &amp; Token Calculator
          </div>
          <div style="margin-bottom:8px;">
            Direct contact: <a href="mailto:${DEFAULT_CONTACT_EMAIL}" style="color:#0f766e;text-decoration:underline;">${DEFAULT_CONTACT_EMAIL}</a>.
          </div>
          <div style="margin-bottom:10px;">
            <a href="https://promptbill.online/about" style="color:#475569;text-decoration:underline;margin:0 6px;">About</a> &middot;
            <a href="https://promptbill.online/privacy-policy" style="color:#475569;text-decoration:underline;margin:0 6px;">Privacy Policy</a> &middot;
            <a href="https://promptbill.online/contact" style="color:#475569;text-decoration:underline;margin:0 6px;">Contact</a>
          </div>
          <div style="font-size:10px;color:#94a3b8;">
            Source page: ${escapeHtml(record.pageUrl)}
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function processContactSubmission(
  opts: ProcessContactOptions,
): Promise<ContactSubmissionResult> {
  const env = opts.env ?? {};
  const fetchImpl = opts.fetchImpl ?? fetch;
  const logger = opts.logger ?? defaultLogger;
  const nowFn = opts.now ?? (() => Date.now());
  const rateStore = opts.rateStore ?? defaultRateStore;
  const timeoutMs = opts.timeoutMs ?? 8000;

  if (!opts.body || typeof opts.body !== 'object') {
    return {
      status: 400,
      body: { ok: false, error: 'Invalid request body.', deliveryStatus: 'invalid' },
    };
  }

  const body = opts.body as ContactPayload;

  // Honeypot: return silent success without invoking delivery channels or logging PII.
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return {
      status: 200,
      body: { ok: true, id: 'accepted', deliveryStatus: 'accepted' },
    };
  }

  const rawIp = (opts.clientIp ?? '').split(',')[0]?.trim() || 'unknown';
  const ipHash = hashRateKey(rawIp);
  const allowed = await checkDistributedRateLimit({
    env,
    ipHash,
    rateStore,
    nowMs: nowFn(),
    fetchImpl,
    timeoutMs,
  });
  if (!allowed) {
    logger.info('[Contact API]', { event: 'contact_rate_limited', ipHash });
    return {
      status: 429,
      body: {
        ok: false,
        error: `Too many submissions in a short period. Please wait a few minutes or email ${DEFAULT_CONTACT_EMAIL} directly.`,
        deliveryStatus: 'rate_limited',
      },
    };
  }

  const rawFormType =
    typeof body.formType === 'string' ? body.formType.trim().toLowerCase() : 'contact';
  const formType: 'contact' | 'enquiry' = rawFormType === 'enquiry' ? 'enquiry' : 'contact';

  const accountType =
    typeof body.accountType === 'string' && body.accountType.trim().length > 0
      ? stripHeaderControls(body.accountType).slice(0, 40)
      : 'Individual';
  const name = typeof body.name === 'string' ? stripHeaderControls(body.name) : '';
  const email = typeof body.email === 'string' ? stripHeaderControls(body.email) : '';
  const company =
    typeof body.company === 'string' ? stripHeaderControls(body.company).slice(0, 120) : '';
  const topic =
    typeof body.topic === 'string' && body.topic.trim().length > 0
      ? stripHeaderControls(body.topic).slice(0, 120)
      : formType === 'enquiry'
        ? 'Advertise & Sponsorship'
        : 'Pricing Update or Correction';
  const budget =
    typeof body.budget === 'string' && body.budget.trim().length > 0
      ? stripHeaderControls(body.budget).slice(0, 60)
      : 'Not specified';
  const placement =
    typeof body.placement === 'string' && body.placement.trim().length > 0
      ? stripHeaderControls(body.placement).slice(0, 80)
      : 'Not specified';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 1 || name.length > 120) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Please enter your name (up to 120 characters).',
        deliveryStatus: 'invalid',
      },
    };
  }
  if (!isValidEmail(email) || email.length > 160) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Please enter a valid email address so we can reply.',
        deliveryStatus: 'invalid',
      },
    };
  }
  if (message.length < 10 || message.length > 5000) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Please write a message between 10 and 5,000 characters.',
        deliveryStatus: 'invalid',
      },
    };
  }

  const webhookUrl = (env.CONTACT_WEBHOOK_URL || '').trim();
  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const contactNotifyEmail = (env.CONTACT_NOTIFY_EMAIL || DEFAULT_CONTACT_EMAIL).trim();
  const advertiseNotifyEmail = (env.ADVERTISE_NOTIFY_EMAIL || DEFAULT_ADVERTISE_EMAIL).trim();
  const notifyTo = formType === 'enquiry' ? advertiseNotifyEmail : contactNotifyEmail;
  const notifyFrom = (env.CONTACT_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim();

  const hasWebhook = Boolean(webhookUrl);
  const hasEmail = Boolean(resendApiKey && notifyTo);

  if (!hasWebhook && !hasEmail) {
    logger.error('[Contact API]', {
      event: 'contact_unconfigured',
      formType,
      topic,
    });
    return {
      status: 503,
      body: {
        ok: false,
        error: `The contact form is temporarily unavailable. Please email ${DEFAULT_CONTACT_EMAIL} directly.`,
        deliveryStatus: 'unconfigured',
      },
    };
  }

  const nowMs = nowFn();
  const submittedAt = new Date(nowMs).toISOString();
  const prefix = formType === 'enquiry' ? 'enq' : 'msg';
  const submissionId = `${prefix}_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const record = {
    id: submissionId,
    formType,
    accountType,
    submittedAt,
    name,
    email,
    company: company || 'Not provided',
    topic,
    budget,
    placement,
    message,
    pageUrl: safeRefererUrl(opts.referer, formType),
  };

  const succeeded: Array<'email' | 'webhook'> = [];
  const failed: Array<'email' | 'webhook'> = [];

  if (hasWebhook) {
    try {
      const label =
        formType === 'enquiry' ? 'PromptBill Enquiry / Advertise' : 'PromptBill Contact';
      const textSummary =
        `New ${label} (${record.id})\n` +
        `From: ${record.name} <${record.email}> (${record.accountType})\n` +
        `Company: ${record.company} | Topic: ${record.topic}\n` +
        `Budget: ${record.budget} | Placement: ${record.placement}\n` +
        `Time: ${record.submittedAt}\n` +
        `Message:\n${record.message}`;
      const whRes = await fetchWithTimeout(
        fetchImpl,
        webhookUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textSummary, content: textSummary, ...record }),
        },
        timeoutMs,
      );
      if (whRes.ok) {
        succeeded.push('webhook');
      } else {
        failed.push('webhook');
        logger.error('[Contact API]', {
          event: 'contact_channel_error',
          id: submissionId,
          channel: 'webhook',
          status: whRes.status,
        });
      }
    } catch {
      failed.push('webhook');
      logger.error('[Contact API]', {
        event: 'contact_channel_error',
        id: submissionId,
        channel: 'webhook',
        reason: 'network_or_timeout',
      });
    }
  }

  if (hasEmail) {
    const subjectTag =
      formType === 'enquiry' ? 'PromptBill Enquiry / Advertise' : 'PromptBill Contact';
    const plainTextLines =
      formType === 'enquiry'
        ? [
            `Submission ID: ${record.id}`,
            `Type: Enquiry & Advertising (${record.accountType})`,
            `Submitted At: ${record.submittedAt}`,
            `Name: ${record.name}`,
            `Email: ${record.email}`,
            `Company / Brand: ${record.company}`,
            `Reason: ${record.topic}`,
            `Budget Tier: ${record.budget}`,
            `Placement: ${record.placement}`,
            `Source: ${record.pageUrl}`,
            '',
            'Message:',
            record.message,
            '',
            '---',
            'PromptBill — LLM API Pricing & Token Calculator (promptbill.online)',
            'About: https://promptbill.online/about | Privacy Policy: https://promptbill.online/privacy-policy | Contact: https://promptbill.online/contact',
          ]
        : [
            `Submission ID: ${record.id}`,
            `Type: Direct Contact`,
            `Submitted At: ${record.submittedAt}`,
            `Name: ${record.name}`,
            `Email: ${record.email}`,
            `Topic: ${record.topic}`,
            `Source: ${record.pageUrl}`,
            '',
            'Message:',
            record.message,
            '',
            '---',
            'PromptBill — LLM API Pricing & Token Calculator (promptbill.online)',
            'About: https://promptbill.online/about | Privacy Policy: https://promptbill.online/privacy-policy | Contact: https://promptbill.online/contact',
          ];

    try {
      const mailRes = await fetchWithTimeout(
        fetchImpl,
        'https://api.resend.com/emails',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: notifyFrom,
            to: [notifyTo],
            reply_to: record.email,
            subject: `[${subjectTag}] ${record.topic} — from ${record.name}`,
            html: buildEmailHtml(record),
            text: plainTextLines.join('\n'),
          }),
        },
        timeoutMs,
      );
      if (mailRes.ok) {
        succeeded.push('email');
      } else {
        failed.push('email');
        logger.error('[Contact API]', {
          event: 'contact_channel_error',
          id: submissionId,
          channel: 'email',
          status: mailRes.status,
        });
      }
    } catch {
      failed.push('email');
      logger.error('[Contact API]', {
        event: 'contact_channel_error',
        id: submissionId,
        channel: 'email',
        reason: 'network_or_timeout',
      });
    }
  }

  // Operational metadata ONLY — never log name, email, company, message, UA, raw IP, or API keys.
  if (succeeded.length === 0) {
    logger.error('[Contact API]', {
      event: 'contact_failed',
      id: submissionId,
      formType,
      topic,
      failedChannels: failed,
    });
    return {
      status: 502,
      body: {
        ok: false,
        id: submissionId,
        error: `We could not deliver your message right now. Please try again or email ${DEFAULT_CONTACT_EMAIL} directly.`,
        deliveryStatus: 'failed',
        failedChannels: failed,
      },
    };
  }

  const partialDelivery = failed.length > 0;
  logger.info('[Contact API]', {
    event: partialDelivery ? 'contact_partial' : 'contact_delivered',
    id: submissionId,
    formType,
    topic,
    deliveryStatus: partialDelivery ? 'partial' : 'delivered',
    deliveredTo: succeeded,
    failedChannels: failed,
    messageLength: message.length,
  });

  return {
    status: 200,
    body: {
      ok: true,
      id: submissionId,
      deliveryStatus: partialDelivery ? 'partial' : 'delivered',
      partialDelivery,
      deliveredTo: succeeded,
      ...(partialDelivery ? { failedChannels: failed } : {}),
    },
  };
}
