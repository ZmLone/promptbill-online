import crypto from 'crypto';
import { cookies } from 'next/headers';

export const ADMIN_SESSION_COOKIE = 'pb_admin_session';

function getSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
  if (!secret || !secret.trim()) return null;
  return crypto.createHash('sha256').update(`promptbill-admin:${secret}`).digest('hex');
}

/**
 * Production hardening: sessions must not be signed with a secret derived
 * from the (human-chosen, potentially weak) admin password. In production
 * a dedicated ADMIN_SESSION_SECRET of at least 32 characters is required;
 * local development may keep the password-derived fallback. Startup
 * diagnostics surface this via `getAdminSecurityWarnings`.
 */
export function getAdminSecurityWarnings(): string[] {
  const warnings: string[] = [];
  const dedicated = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!dedicated) {
      warnings.push(
        'ADMIN_SESSION_SECRET is not set in production: admin sessions are signed with a secret derived from ADMIN_PASSWORD. Set a dedicated 32+ character ADMIN_SESSION_SECRET.',
      );
    } else if (dedicated.length < 32) {
      warnings.push(
        'ADMIN_SESSION_SECRET is shorter than 32 characters. Use a long random value.',
      );
    }
  }
  return warnings;
}

/**
 * True when admin sessions may be issued/verified in this environment.
 * Production requires the dedicated secret (see above); development keeps
 * the password-derived fallback so local QA works with .env.local only.
 */
export function isAdminSessionSigningConfigured(): boolean {
  if (process.env.NODE_ENV !== 'production') return getSessionSecret() !== null;
  const dedicated = (process.env.ADMIN_SESSION_SECRET || '').trim();
  return dedicated.length >= 32;
}

export function isAdminPasswordConfigured(): boolean {
  const pw = process.env.ADMIN_PASSWORD;
  return typeof pw === 'string' && pw.trim().length > 0;
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !expected.trim() || typeof candidate !== 'string') {
    return false;
  }
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(maxAgeSeconds = 60 * 60 * 12): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const secret = getSessionSecret();
  if (!secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;

  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    return parsed?.role === 'admin' && typeof parsed?.exp === 'number' && parsed.exp > now;
  } catch {
    return false;
  }
}

export async function isRequestAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(token);
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq > 0 && trimmed.slice(0, eq) === name) {
      return decodeURIComponent(trimmed.slice(eq + 1));
    }
  }
  return null;
}

/**
 * Verifies an incoming API request either by the signed admin session
 * cookie or by an `Authorization: Bearer <ADMIN_PASSWORD>` /
 * `x-admin-password` header (used by trusted scripts).
 */
export function verifyAdminRequest(request: {
  headers: { get(name: string): string | null };
}): boolean {
  const cookieToken = parseCookieValue(
    request.headers.get('cookie'),
    ADMIN_SESSION_COOKIE
  );
  if (verifyAdminSessionToken(cookieToken)) {
    // CSRF defense-in-depth for cookie-authenticated mutations: when an
    // Origin header is present it must be same-site. Header-password
    // (script) callers are unaffected.
    const origin = request.headers.get('origin');
    if (origin) {
      try {
        const url = new URL(origin);
        const host = request.headers.get('host');
        if (host && url.host !== host) return false;
        if (!host && url.protocol !== 'https:' && url.hostname !== 'localhost') return false;
      } catch {
        return false;
      }
    }
    return true;
  }
  const headerPassword = (
    request.headers.get('x-admin-password') ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    ''
  ).trim();
  return headerPassword.length > 0 && verifyAdminPassword(headerPassword);
}
