import type { MiddlewareHandler } from 'hono';
import type { AppContextEnv } from '../env.ts';

/**
 * Extract trusted client IP ONLY from Cloudflare's edge header (`CF-Connecting-IP`).
 * NEVER trusts user-supplied `X-Forwarded-For` headers (prevents IP spoofing bypass).
 */
export function getTrustedClientIp(req: Request, environment?: string): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  // Local dev/test fallback only — in production Cloudflare always populates CF-Connecting-IP
  if (environment !== 'production') return 'local-dev';
  return 'unknown-edge-ip';
}

export interface RateLimitOptions {
  bucketPrefix: string;
  windowMs: number;
  max: number;
  message: string;
}

/**
 * D1-backed sliding-window approximation shared across Cloudflare Workers isolates.
 * Note: For high-traffic public lead endpoints, pair this with Cloudflare WAF Rate
 * Limiting rules to avoid unnecessary D1 writes on the Free tier (100K writes/day).
 */
export function createD1RateLimiter(options: RateLimitOptions): MiddlewareHandler<AppContextEnv> {
  return async (c, next) => {
    const ip = getTrustedClientIp(c.req.raw, c.env.ENVIRONMENT);
    const now = Date.now();
    const bucketKey = `${options.bucketPrefix}:${ip}`;
    const windowEnd = now + options.windowMs;

    const existing = await c.env.DB.prepare(
      'SELECT count, window_end FROM rate_limit_buckets WHERE bucket_key = ?'
    )
      .bind(bucketKey)
      .first<{ count: number; window_end: number }>();

    if (existing && existing.window_end > now) {
      if (existing.count >= options.max) {
        const retryAfter = Math.max(1, Math.ceil((existing.window_end - now) / 1000));
        c.header('Retry-After', String(retryAfter));
        return c.json({ error: options.message, retryAfterSeconds: retryAfter }, 429);
      }
      await c.env.DB.prepare(
        'UPDATE rate_limit_buckets SET count = count + 1 WHERE bucket_key = ?'
      )
        .bind(bucketKey)
        .run();
    } else {
      await c.env.DB.prepare(
        `INSERT INTO rate_limit_buckets (bucket_key, count, window_start, window_end)
         VALUES (?, 1, ?, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start = excluded.window_start, window_end = excluded.window_end`
      )
        .bind(bucketKey, now, windowEnd)
        .run();
    }

    await next();
  };
}
