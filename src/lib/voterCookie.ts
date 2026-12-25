export const VOTER_COOKIE_NAME = 'promptbill_voter';
/** Reduced from 365 days to 90 days for data minimization while preserving vote-dedupe continuity. */
export const VOTER_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export interface VoterCookieOptions {
  httpOnly: true;
  sameSite: 'lax';
  path: '/';
  maxAge: number;
  secure: boolean;
}

/**
 * Determines whether the incoming request uses HTTPS so `Secure` is set in
 * production HTTPS environments (including behind reverse proxies / Cloudflare)
 * without breaking local HTTP development (`localhost`, `127.0.0.1`, `::1`, `*.local`).
 */
export function isHttpsRequest(req: Request, nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwardedProto === 'https') return true;
  if (forwardedProto === 'http') return false;

  try {
    const parsed = new URL(req.url);
    if (parsed.protocol === 'https:') return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local')
    ) {
      return false;
    }
  } catch {
    // Fall through to environment heuristic.
  }

  return nodeEnv === 'production';
}

export function buildVoterCookieOptions(
  req: Request,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): VoterCookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: VOTER_COOKIE_MAX_AGE_SECONDS,
    secure: isHttpsRequest(req, nodeEnv),
  };
}
