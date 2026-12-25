import { SESSION_COOKIE_NAME } from '../constants.ts';

/**
 * Builds a strict HttpOnly session cookie for the standalone production domain.
 * Uses Secure + SameSite=Lax (no raw session token returned in JSON response).
 * Only falls back off `Secure` when explicitly running plain-HTTP localhost tests.
 */
export function buildSessionCookie(token: string, maxAgeMs: number, secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(secure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/** Extract session token strictly from HttpOnly cookie (or Authorization Bearer for API tests) */
export function extractSessionToken(headers: Headers): string | null {
  const cookieHeader = headers.get('cookie');
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const rawName = part.slice(0, idx).trim();
      if (rawName === SESSION_COOKIE_NAME) {
        try {
          const val = decodeURIComponent(part.slice(idx + 1).trim());
          if (val.length >= 32) return val;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function isHttpsRequest(req: Request, environment?: string): boolean {
  if (environment === 'production') return true;
  try {
    return new URL(req.url).protocol === 'https:';
  } catch {
    return true;
  }
}
