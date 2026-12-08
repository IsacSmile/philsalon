import crypto from 'node:crypto';
import type { Context } from 'hono';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { authAttempts } from '../db/schema';
import { AppError } from './errors';

export const RATE_LIMIT_MAX_ATTEMPTS = 5;
export const RATE_LIMIT_WINDOW_SECONDS = 900;

function parseLastHeaderHop(value: string | null | undefined): string | null {
  if (!value) return null;
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts[parts.length - 1]! : null;
}

/**
 * Extracts client IP in Vercel / proxy environments without trusting spoofed XFF first hops.
 * Precedence: x-vercel-forwarded-for -> x-real-ip -> LAST x-forwarded-for hop -> socket IP.
 * In production without any IP source, never collapses all requests into a constant like "local".
 */
export function resolveClientIpFromRequest(options: {
  vercelForwardedFor?: string | null;
  realIp?: string | null;
  forwardedFor?: string | null;
  socketRemoteAddress?: string | null;
  userAgent?: string | null;
  nodeEnv?: string;
}): string {
  const vercelIp = parseLastHeaderHop(options.vercelForwardedFor);
  if (vercelIp) return vercelIp;

  const realIp = options.realIp?.trim();
  if (realIp) return realIp;

  const lastXffHop = parseLastHeaderHop(options.forwardedFor);
  if (lastXffHop) return lastXffHop;

  const socketIp = options.socketRemoteAddress?.trim();
  if (socketIp) return socketIp;

  if (options.nodeEnv === 'production') {
    const fingerprintSource = options.userAgent?.trim();
    if (fingerprintSource) {
      const digest = crypto.createHash('sha256').update(fingerprintSource).digest('hex').slice(0, 12);
      return `unattributed-ua:${digest}`;
    }
    return `unattributed:${crypto.randomUUID()}`;
  }

  return 'local';
}

export function extractClientIp(c: Context): string {
  const envSocketIp =
    (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming?.socket
      ?.remoteAddress ?? null;

  return resolveClientIpFromRequest({
    vercelForwardedFor: c.req.header('x-vercel-forwarded-for'),
    realIp: c.req.header('x-real-ip'),
    forwardedFor: c.req.header('x-forwarded-for'),
    socketRemoteAddress: envSocketIp,
    userAgent: c.req.header('user-agent'),
    nodeEnv: process.env.NODE_ENV,
  });
}

export function buildRateLimitKey(c: Context, routeTag: string): string {
  return `${extractClientIp(c)}:${routeTag}`;
}

export async function assertNotRateLimited(key: string): Promise<void> {
  const db = getDb();
  const res = await db.execute<{ count: number; retry_after: number }>(sql`
    SELECT
      count,
      GREATEST(
        1,
        CEIL(EXTRACT(EPOCH FROM (window_start + interval '15 minutes' - now())))
      )::int AS retry_after
    FROM auth_attempts
    WHERE key = ${key}
      AND window_start = to_timestamp(floor(extract(epoch from now()) / ${RATE_LIMIT_WINDOW_SECONDS}) * ${RATE_LIMIT_WINDOW_SECONDS})
    LIMIT 1
  `);

  const row = res.rows[0];
  if (row && row.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    throw new AppError(
      429,
      'RATE_LIMITED',
      'Too many failed attempts. Please try again later.',
      undefined,
      { 'Retry-After': String(row.retry_after) },
    );
  }
}

export async function recordFailedAttempt(key: string): Promise<void> {
  const db = getDb();
  await db.execute(sql`
    INSERT INTO auth_attempts (key, window_start, count)
    VALUES (
      ${key},
      to_timestamp(floor(extract(epoch from now()) / ${RATE_LIMIT_WINDOW_SECONDS}) * ${RATE_LIMIT_WINDOW_SECONDS}),
      1
    )
    ON CONFLICT (key, window_start)
    DO UPDATE SET count = auth_attempts.count + 1
  `);
}

export async function resetRateLimit(key: string): Promise<void> {
  const db = getDb();
  await db.delete(authAttempts).where(eq(authAttempts.key, key));
}
