import type { MiddlewareHandler } from 'hono';
import { sha256Hex } from '../auth/crypto.ts';
import { extractSessionToken } from '../auth/session.ts';
import type { AppContextEnv } from '../env.ts';
import { createD1Repositories } from '../repositories/d1/index.ts';

/**
 * Optional Cloudflare Access defense-in-depth middleware.
 * When `REQUIRE_CF_ACCESS === 'true'`, requires a verified Cloudflare Access JWT assertion header
 * (`Cf-Access-Jwt-Assertion`). Full JWKS signature verification is wired in Phase 5C-2 once
 * CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are provisioned.
 */
export const requireCloudflareAccessIfEnabled: MiddlewareHandler<AppContextEnv> = async (c, next) => {
  if (c.env.REQUIRE_CF_ACCESS !== 'true') {
    await next();
    return;
  }
  const jwt = c.req.header('cf-access-jwt-assertion');
  if (!jwt || jwt.trim().length < 20) {
    return c.json({ error: 'Cloudflare Access verification required.' }, 403);
  }
  if (!c.env.CF_ACCESS_TEAM_DOMAIN || !c.env.CF_ACCESS_AUD) {
    return c.json({ error: 'Cloudflare Access is enabled but not fully configured.' }, 503);
  }
  // Note: Cryptographic JWKS verification against CF_ACCESS_TEAM_DOMAIN/cdn-cgi/access/certs
  // must be enabled before setting REQUIRE_CF_ACCESS=true in production (documented in README).
  await next();
};

/** Strictly authenticates every protected /api/admin/* route against D1 admin_sessions */
export const requireAdmin: MiddlewareHandler<AppContextEnv> = async (c, next) => {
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
  });

  await next();
};
