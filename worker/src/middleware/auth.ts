import type { MiddlewareHandler } from 'hono';
import { verifyCloudflareAccessJwt } from '../auth/cfAccess.ts';
import { sha256Hex } from '../auth/crypto.ts';
import { extractSessionToken } from '../auth/session.ts';
import { PRIMARY_ADMIN_ID } from '../constants.ts';
import type { AppContextEnv } from '../env.ts';
import { createD1Repositories } from '../repositories/d1/index.ts';
import { logEvent } from './security.ts';

/**
 * Authoritative admin authentication middleware factory.
 *
 * 1. When `REQUIRE_CF_ACCESS === 'true'` (default on Cloudflare staging & production):
 *    Cryptographically verifies `Cf-Access-Jwt-Assertion` (RS256 JWKS, iss, aud, exp, nbf,
 *    and explicit `ADMIN_ALLOWED_EMAILS` allowlist). Fails closed on missing config or bad token.
 *    No custom password session is needed when Cloudflare Access is the entry gate.
 *
 * 2. When `REQUIRE_CF_ACCESS !== 'true'` (local dev / fallback compatibility):
 *    Falls back to D1 `admin_sessions` HttpOnly cookie authentication.
 */
export function createRequireAdmin(options?: {
  jwksFetch?: typeof fetch;
}): MiddlewareHandler<AppContextEnv> {
  return async (c, next) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      const result = await verifyCloudflareAccessJwt(
        c.req.raw,
        c.env,
        options?.jwksFetch ?? fetch
      );
      if (!result.ok) {
        logEvent('warn', 'cf_access_rejected', {
          requestId: c.get('requestId'),
          status: result.status,
        });
        return c.json({ error: result.error }, result.status);
      }
      c.set('admin', {
        userId: PRIMARY_ADMIN_ID,
        email: result.email,
        role: 'super_admin',
        sessionTokenHash: 'cf-access-jwt',
        passwordVersion: 1,
        authMode: 'cloudflare_access',
      });
      await next();
      return;
    }

    // Legacy D1 cookie-session path (only when Cloudflare Access is explicitly disabled)
    const token = extractSessionToken(c.req.raw.headers);
    if (!token) {
      return c.json({ error: 'Authentication required.' }, 401);
    }

    const tokenHash = await sha256Hex(token);
    const repos = createD1Repositories(c.env.DB);
    const session = await repos.admin.findSessionByTokenHash(tokenHash);
    if (!session || session.revokedAt) {
      return c.json({ error: 'Invalid or revoked session. Please sign in again.' }, 401);
    }
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await repos.admin.revokeSession(tokenHash);
      return c.json({ error: 'Session expired. Please sign in again.' }, 401);
    }

    const user = await repos.admin.findUserById(session.adminUserId);
    if (!user || !user.isActive) {
      await repos.admin.revokeSession(tokenHash);
      return c.json({ error: 'Account unavailable. Please sign in again.' }, 401);
    }
    if (session.passwordVersion !== user.passwordVersion) {
      await repos.admin.revokeSession(tokenHash);
      return c.json({ error: 'Session expired due to password change. Please sign in again.' }, 401);
    }

    c.set('admin', {
      userId: user.id,
      email: user.email,
      role: user.role,
      sessionTokenHash: tokenHash,
      passwordVersion: user.passwordVersion,
      authMode: 'password',
    });

    await next();
  };
}

export const requireAdmin = createRequireAdmin();
