import type { WorkerEnv } from '../env.ts';

export interface CfAccessJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty: string;
}

interface CfAccessJwksPayload {
  keys?: CfAccessJwk[];
}

interface CachedJwks {
  keys: CfAccessJwk[];
  fetchedAt: number;
}

const JWKS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CLOCK_SKEW_SECONDS = 60;
const jwksCache = new Map<string, CachedJwks>();

export type CfAccessVerifyResult =
  | { ok: true; email: string; subject: string }
  | { ok: false; status: 401 | 403 | 503; error: string };

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeJwtPart<T>(part: string): T | null {
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(part));
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function normalizeTeamDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function parseAllowedEmails(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'))
  );
}

/** Clear cached JWKS (used in unit tests) */
export function clearCfAccessJwksCache() {
  jwksCache.clear();
}

async function fetchJwksKeys(
  teamDomain: string,
  forceRefresh: boolean,
  fetchImpl: typeof fetch
): Promise<CfAccessJwk[] | null> {
  const now = Date.now();
  const cached = jwksCache.get(teamDomain);
  if (!forceRefresh && cached && now - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    return cached.keys;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as CfAccessJwksPayload;
    if (!Array.isArray(data.keys) || data.keys.length === 0) return null;
    jwksCache.set(teamDomain, { keys: data.keys, fetchedAt: now });
    return data.keys;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Cryptographically verifies a Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`).
 * - NEVER trusts unsigned tokens or raw `Cf-Access-Authenticated-User-Email`.
 * - Verifies RS256 signature via WebCrypto against team JWKS endpoint.
 * - Verifies `iss`, `aud`, `exp`, `nbf`, and explicit `ADMIN_ALLOWED_EMAILS` allowlist.
 * - Fails closed (503) if Access is enabled without complete configuration.
 */
export async function verifyCloudflareAccessJwt(
  req: Request,
  env: Pick<WorkerEnv, 'CF_ACCESS_TEAM_DOMAIN' | 'CF_ACCESS_AUD' | 'ADMIN_ALLOWED_EMAILS'>,
  fetchImpl: typeof fetch = fetch
): Promise<CfAccessVerifyResult> {
  const teamDomainRaw = env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const expectedAud = env.CF_ACCESS_AUD?.trim();
  const allowedEmails = parseAllowedEmails(env.ADMIN_ALLOWED_EMAILS);

  if (!teamDomainRaw || !expectedAud || allowedEmails.size === 0) {
    return {
      ok: false,
      status: 503,
      error: 'Cloudflare Access verification is not completely configured on the server.',
    };
  }

  const token = req.headers.get('cf-access-jwt-assertion')?.trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Cloudflare Access authentication token is required.',
    };
  }

  const segments = token.split('.');
  if (segments.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed Cloudflare Access token.' };
  }

  const [headerB64, payloadB64, signatureB64] = segments;
  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeJwtPart<{
    iss?: string;
    aud?: string | string[];
    exp?: number;
    nbf?: number;
    iat?: number;
    email?: string;
    sub?: string;
  }>(payloadB64);

  if (!header || !payload) {
    return { ok: false, status: 401, error: 'Invalid Cloudflare Access token encoding.' };
  }

  // Strictly permit RS256 only (blocks `alg: none` and algorithm confusion)
  if (header.alg !== 'RS256' || !header.kid) {
    return { ok: false, status: 401, error: 'Unsupported Cloudflare Access token algorithm.' };
  }

  const teamDomain = normalizeTeamDomain(teamDomainRaw);
  const expectedIss = `https://${teamDomain}`;

  // Fetch JWKS (refresh once if `kid` not found in cached set for key rotation)
  let keys = await fetchJwksKeys(teamDomain, false, fetchImpl);
  let jwk = keys?.find((k) => k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) {
    keys = await fetchJwksKeys(teamDomain, true, fetchImpl);
    jwk = keys?.find((k) => k.kid === header.kid && k.kty === 'RSA');
  }
  if (!jwk) {
    return { ok: false, status: 401, error: 'Cloudflare Access signing key not recognized.' };
  }

  // Cryptographic RS256 signature verification via WebCrypto
  let signatureValid = false;
  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signatureBytes = base64UrlToBytes(signatureB64);
    signatureValid = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      publicKey,
      signatureBytes,
      signingInput
    );
  } catch {
    return { ok: false, status: 401, error: 'Cloudflare Access signature verification failed.' };
  }

  if (!signatureValid) {
    return { ok: false, status: 401, error: 'Invalid Cloudflare Access token signature.' };
  }

  // Validate issuer & audience
  if (payload.iss !== expectedIss) {
    return { ok: false, status: 401, error: 'Invalid Cloudflare Access token issuer.' };
  }
  const audList = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === 'string'
      ? [payload.aud]
      : [];
  if (!audList.includes(expectedAud)) {
    return { ok: false, status: 403, error: 'Cloudflare Access token audience mismatch.' };
  }

  // Validate expiration & not-before
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SECONDS <= nowSec) {
    return { ok: false, status: 401, error: 'Cloudflare Access token has expired.' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    return { ok: false, status: 401, error: 'Cloudflare Access token is not yet valid.' };
  }

  // Strict email allowlist check
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email || !allowedEmails.has(email)) {
    return {
      ok: false,
      status: 403,
      error: 'Your account is not authorized to access the Mayur Vantara admin portal.',
    };
  }

  return {
    ok: true,
    email,
    subject: typeof payload.sub === 'string' && payload.sub ? payload.sub : email,
  };
}
