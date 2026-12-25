import type { MiddlewareHandler } from 'hono';
import { MAX_REQUEST_BODY_BYTES } from '../constants.ts';
import type { AppContextEnv } from '../env.ts';

function parseAllowedOrigins(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Attach request ID, security headers, and strict origin CORS */
export const securityHeadersAndCors: MiddlewareHandler<AppContextEnv> = async (c, next) => {
  const requestId = c.req.header('cf-ray') || crypto.randomUUID();
  c.set('requestId', requestId);

  const origin = c.req.header('origin');
  const allowed = parseAllowedOrigins(c.env.ALLOWED_ORIGINS);
  const requestOrigin = (() => {
    try {
      return new URL(c.req.url).origin;
    } catch {
      return '';
    }
  })();

  const isAllowedOrigin =
    Boolean(origin) && (origin === requestOrigin || allowed.includes(origin!));

  if (c.req.method === 'OPTIONS') {
    if (!isAllowedOrigin) {
      return c.json({ error: 'Cross-origin preflight rejected.' }, 403);
    }
    const headers = new Headers();
    headers.set('Access-Control-Allow-Origin', origin!);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With, Idempotency-Key');
    headers.set('Access-Control-Max-Age', '600');
    headers.set('Vary', 'Origin');
    return new Response(null, { status: 204, headers });
  }

  await next();

  c.header('X-Request-Id', requestId);
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  c.header('X-Frame-Options', 'DENY');
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  );
  if (c.env.ENVIRONMENT === 'production') {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (isAllowedOrigin) {
    c.header('Access-Control-Allow-Origin', origin!);
    c.header('Access-Control-Allow-Credentials', 'true');
    c.header('Vary', 'Origin');
  }
};

/** Strictly enforce request body size cap (returns HTTP 413 instead of 500) */
export const bodySizeLimit: MiddlewareHandler<AppContextEnv> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    await next();
    return;
  }
  const clHeader = c.req.header('content-length');
  if (clHeader !== undefined) {
    const len = Number(clHeader);
    if (Number.isFinite(len) && len > MAX_REQUEST_BODY_BYTES) {
      return c.json({ error: 'Request payload exceeds maximum allowed size (256 KB).' }, 413);
    }
  }
  await next();
};

/** Read & parse JSON safely returning 400 (malformed) or 413 (oversized) */
export async function readJsonBodySafe(
  req: Request,
  maxBytes = MAX_REQUEST_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const raw = await req.text();
  const byteLength = new TextEncoder().encode(raw).byteLength;
  if (byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request payload exceeds maximum allowed size (${Math.round(maxBytes / 1024)} KB).`,
    };
  }
  if (!raw.trim()) {
    return { ok: true, data: {} };
  }
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: 'Malformed JSON request body.' };
  }
}

/**
 * CSRF protection on state-changing routes:
 * Strictly verifies Origin matches request host or ALLOWED_ORIGINS allowlist.
 * Never bypasses Origin verification via a spoofable custom header alone if Origin mismatches.
 */
export const verifyCsrfOrigin: MiddlewareHandler<AppContextEnv> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    await next();
    return;
  }

  const origin = c.req.header('origin');
  const allowed = parseAllowedOrigins(c.env.ALLOWED_ORIGINS);
  const requestOrigin = (() => {
    try {
      return new URL(c.req.url).origin;
    } catch {
      return '';
    }
  })();

  if (origin) {
    if (origin === requestOrigin || allowed.includes(origin)) {
      await next();
      return;
    }
    return c.json({ error: 'Cross-origin request rejected.' }, 403);
  }

  // When Origin is omitted (same-origin curl/API client), require custom header
  if (c.req.header('x-requested-with') === 'MayurVantara') {
    await next();
    return;
  }

  return c.json({ error: 'Cross-origin verification header required.' }, 403);
};

/** Safe structured logger — never logs request bodies, PII, passwords, tokens, or secrets */
export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | null | undefined>
) {
  const entry = JSON.stringify({
    level,
    event,
    ts: new Date().toISOString(),
    ...meta,
  });
  if (level === 'error') console.error(entry);
  else if (level === 'warn') console.warn(entry);
  else console.log(entry);
}
