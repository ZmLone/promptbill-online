import { createHash } from 'node:crypto';

/**
 * Server-only per-IP rate limiting backed by Upstash Redis REST
 * (KV_REST_API_URL / KV_REST_API_TOKEN, with UPSTASH_REDIS_REST_URL /
 * UPSTASH_REDIS_REST_TOKEN accepted as aliases), falling back to an
 * in-memory window when Redis is not configured or unreachable.
 * Mirrors the helper already used by /api/playground.
 */

export interface RateDecision {
  allowed: boolean;
  remaining: number;
  limit: number;
  persistent: boolean;
}

function getWriteConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ''
  ).trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function kvPipeline(
  commands: Array<Array<string | number>>,
): Promise<unknown[] | null> {
  const cfg = getWriteConfig();
  if (!cfg) return null;
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`KV pipeline failed (${res.status})`);
  const json = (await res.json()) as Array<{ result?: unknown }>;
  return json.map((entry) => entry?.result ?? null);
}

const memoryRate = new Map<string, { count: number; resetAt: number }>();

function memoryCheck(
  key: string,
  limit: number,
  windowSeconds: number,
): RateDecision {
  const now = Date.now();
  const entry = memoryRate.get(key);
  if (!entry || entry.resetAt <= now) {
    memoryRate.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: limit - 1, limit, persistent: false };
  }
  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    limit,
    persistent: false,
  };
}

export async function checkRateLimit(
  key: string,
  options: { limit: number; windowSeconds: number; prefix: string },
): Promise<RateDecision> {
  const { limit, windowSeconds, prefix } = options;
  const redisKey = `${prefix}${key}`;
  try {
    const results = await kvPipeline([
      ['INCR', redisKey],
      ['TTL', redisKey],
    ]);
    if (!results) return memoryCheck(key, limit, windowSeconds);
    const count = typeof results[0] === 'number' ? results[0] : Number(results[0] ?? 0);
    const ttl = typeof results[1] === 'number' ? results[1] : Number(results[1] ?? -1);
    if (ttl === -1) {
      await kvPipeline([['EXPIRE', redisKey, windowSeconds]]).catch(() => undefined);
    }
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      limit,
      persistent: true,
    };
  } catch {
    return memoryCheck(key, limit, windowSeconds);
  }
}

/** Stable, non-identifying per-IP key (sha256 prefix) for rate limiting. */
export function rateKeyForIp(ip: string): string {
  return createHash('sha256').update(ip || 'unknown-ip').digest('hex').slice(0, 24);
}

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for') || '';
  return (
    forwarded.split(',')[0]?.trim() ||
    headers.get('x-real-ip') ||
    headers.get('cf-connecting-ip') ||
    'unknown-ip'
  );
}
