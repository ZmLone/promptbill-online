import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  getAdminSecurityWarnings,
  isAdminPasswordConfigured,
  isAdminSessionSigningConfigured,
  verifyAdminPassword,
} from '../../../../lib/adminAuth';
import {
  checkRateLimit,
  clientIpFromHeaders,
  rateKeyForIp,
} from '../../../../lib/rateLimitServer';

export const dynamic = 'force-dynamic';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;

export async function POST(req: NextRequest) {
  // Brute-force guard: at most 5 password attempts per 15 minutes per IP.
  // Applied before any password comparison so guesses are cheap to reject.
  const ipKey = rateKeyForIp(clientIpFromHeaders(req.headers));
  const decision = await checkRateLimit(ipKey, {
    limit: 5,
    windowSeconds: 15 * 60,
    prefix: 'admin-login:',
  });
  if (!decision.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Too many failed attempts. Try again in a few minutes.',
      },
      { status: 429, headers: { 'Retry-After': String(15 * 60) } }
    );
  }

  if (!isAdminPasswordConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        needsSetup: true,
        error: 'Admin password is not configured on the server yet.',
      },
      { status: 500 }
    );
  }

  if (!isAdminSessionSigningConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        needsSetup: true,
        error:
          'Admin session signing is not configured for production. Set ADMIN_SESSION_SECRET (32+ characters) in the server environment.',
        warnings: getAdminSecurityWarnings(),
      },
      { status: 500 }
    );
  }

  let password = '';
  try {
    const body = (await req.json()) as { password?: string };
    password = typeof body.password === 'string' ? body.password : '';
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
  }

  if (!password || !verifyAdminPassword(password.trim())) {
    return NextResponse.json({ ok: false, error: 'Invalid admin password.' }, { status: 401 });
  }

  const token = createAdminSessionToken(SESSION_MAX_AGE_SECONDS);
  if (!token) {
    return NextResponse.json(
      { ok: false, error: 'Could not create an admin session. Check server settings.' },
      { status: 500 }
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  });
  return response;
}
