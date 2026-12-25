import { Hono } from 'hono';
import {
  generateSessionToken,
  hashPassword,
  safeEqualString,
  sha256Hex,
  verifyPassword,
} from '../auth/crypto.ts';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  extractSessionToken,
  isHttpsRequest,
} from '../auth/session.ts';
import {
  LOGIN_LOCKOUT_MS,
  MAX_ACTIVE_SESSIONS_PER_USER,
  MAX_FAILED_LOGIN_ATTEMPTS,
  PRIMARY_ADMIN_ID,
  SESSION_TTL_MS,
} from '../constants.ts';
import { isGhlConfigured } from '../crm/ghl.ts';
import type { AppContextEnv, WorkerEnv } from '../env.ts';
import { createRequireAdmin } from '../middleware/auth.ts';
import { createD1RateLimiter } from '../middleware/rateLimit.ts';
import { logEvent, readJsonBodySafe, verifyCsrfOrigin } from '../middleware/security.ts';
import { createD1Repositories } from '../repositories/d1/index.ts';
import { changePasswordSchema, passwordSchema } from '../schemas/validation.ts';

function getEnvAdminPassword(env: WorkerEnv): string | null {
  const raw = env.ADMIN_PASSWORD;
  if (typeof raw === 'string' && raw.trim().length >= 10) {
    return raw.trim();
  }
  return null;
}

function isFirstRunSetupAllowed(env: WorkerEnv): boolean {
  if (env.REQUIRE_CF_ACCESS === 'true') return false;
  if (env.ENVIRONMENT === 'production' || env.ENVIRONMENT === 'staging') return false;
  return env.ALLOW_FIRST_RUN_SETUP === 'true';
}

export function createAdminAuthRoutes(options?: { jwksFetch?: typeof fetch }) {
  const app = new Hono<AppContextEnv>();
  const requireAdmin = createRequireAdmin({ jwksFetch: options?.jwksFetch });
  const authLimiter = createD1RateLimiter({
    bucketPrefix: 'auth',
    windowMs: 15 * 60 * 1000,
    max: 12,
    message: 'Too many authentication attempts. Please try again later.',
  });

  app.get('/status', async (c) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      return c.json({
        authMode: 'cloudflare_access',
        setupRequired: false,
        envManaged: false,
      });
    }
    const repos = createD1Repositories(c.env.DB);
    const envConfigured = Boolean(getEnvAdminPassword(c.env));
    const user = await repos.admin.findUserById(PRIMARY_ADMIN_ID);
    const claimed = Boolean(user?.passwordHash);
    const setupAllowed = isFirstRunSetupAllowed(c.env);
    return c.json({
      authMode: 'password',
      setupRequired: !envConfigured && !claimed && setupAllowed,
      envManaged: envConfigured,
    });
  });

  app.get('/me', requireAdmin, async (c) => {
    const admin = c.get('admin')!;
    return c.json({
      authenticated: true,
      authMode: admin.authMode,
      email: admin.email,
      role: admin.role,
      envManaged: admin.authMode === 'password' && Boolean(getEnvAdminPassword(c.env)),
      ghlConfigured: isGhlConfigured(c.env),
      passwordVersion: admin.passwordVersion,
    });
  });

  app.post('/setup', authLimiter, verifyCsrfOrigin, async (c) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      return c.json({ error: 'Authentication is managed by Cloudflare Access.' }, 403);
    }
    if (!isFirstRunSetupAllowed(c.env)) {
      return c.json(
        { error: 'First-run setup is disabled. Configure ADMIN_PASSWORD via Worker secrets.' },
        403
      );
    }
    if (getEnvAdminPassword(c.env)) {
      return c.json(
        { error: 'Administrator password is already managed by the server environment.' },
        409
      );
    }

    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = passwordSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid password.' }, 400);
    }

    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    await repos.admin.ensurePrimaryUser(now);
    const passwordHash = await hashPassword(parsed.data.password);
    const update = await repos.admin.setPasswordHash(PRIMARY_ADMIN_ID, passwordHash, now, true);
    if (!update.ok || !update.user) {
      return c.json({ error: 'Administrator setup has already been completed.' }, 409);
    }

    const token = generateSessionToken();
    const tokenHash = await sha256Hex(token);
    await repos.admin.createSession(
      {
        tokenHash,
        adminUserId: update.user.id,
        passwordVersion: update.user.passwordVersion,
        createdAt: now,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        lastSeenAt: now,
        revokedAt: null,
      },
      MAX_ACTIVE_SESSIONS_PER_USER
    );
    await repos.audit.append({
      timestamp: now,
      actorUserId: update.user.id,
      action: 'ADMIN_SETUP',
      detail: 'First-run administrator password configured.',
      requestId: c.get('requestId'),
    });

    const secure = isHttpsRequest(c.req.raw, c.env.ENVIRONMENT);
    c.header('Set-Cookie', buildSessionCookie(token, SESSION_TTL_MS, secure));
    return c.json({ ok: true }, 201);
  });

  app.post('/login', authLimiter, verifyCsrfOrigin, async (c) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      return c.json(
        { error: 'Password sign-in is disabled. Authenticate via Cloudflare Access.' },
        409
      );
    }

    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const password =
      bodyRes.data && typeof bodyRes.data === 'object' && 'password' in bodyRes.data
        ? String((bodyRes.data as { password?: unknown }).password ?? '')
        : '';
    if (!password) {
      return c.json({ error: 'Please enter the administrator password.' }, 400);
    }

    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const user = await repos.admin.ensurePrimaryUser(now);

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      const retryAfter = Math.max(
        1,
        Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000)
      );
      c.header('Retry-After', String(retryAfter));
      logEvent('warn', 'admin_login_locked', { requestId: c.get('requestId') });
      return c.json(
        { error: 'Account temporarily locked due to repeated failed attempts. Try again later.' },
        423
      );
    }

    const envPass = getEnvAdminPassword(c.env);
    let valid = false;
    if (envPass) {
      valid = await safeEqualString(password, envPass);
    } else if (user.passwordHash) {
      valid = await verifyPassword(password, user.passwordHash);
    } else {
      return c.json(
        {
          error: 'Administrator password is not configured. Contact the site owner.',
          setupRequired: isFirstRunSetupAllowed(c.env),
        },
        409
      );
    }

    if (!valid) {
      await repos.admin.recordFailedLogin(
        user.id,
        MAX_FAILED_LOGIN_ATTEMPTS,
        LOGIN_LOCKOUT_MS,
        now
      );
      logEvent('warn', 'admin_login_failed', { requestId: c.get('requestId') });
      return c.json({ error: 'Invalid administrator password.' }, 401);
    }

    await repos.admin.recordSuccessfulLogin(user.id, now);
    await repos.admin.pruneExpiredSessions(now);

    const token = generateSessionToken();
    const tokenHash = await sha256Hex(token);
    await repos.admin.createSession(
      {
        tokenHash,
        adminUserId: user.id,
        passwordVersion: user.passwordVersion,
        createdAt: now,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        lastSeenAt: now,
        revokedAt: null,
      },
      MAX_ACTIVE_SESSIONS_PER_USER
    );
    await repos.audit.append({
      timestamp: now,
      actorUserId: user.id,
      action: 'ADMIN_LOGIN',
      detail: 'Administrator signed in.',
      requestId: c.get('requestId'),
    });

    const secure = isHttpsRequest(c.req.raw, c.env.ENVIRONMENT);
    c.header('Set-Cookie', buildSessionCookie(token, SESSION_TTL_MS, secure));
    return c.json({ ok: true });
  });

  app.post('/logout', verifyCsrfOrigin, async (c) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      return c.json({ ok: true, logoutUrl: '/cdn-cgi/access/logout' });
    }
    const token = extractSessionToken(c.req.raw.headers);
    if (token) {
      const tokenHash = await sha256Hex(token);
      const repos = createD1Repositories(c.env.DB);
      await repos.admin.revokeSession(tokenHash);
    }
    const secure = isHttpsRequest(c.req.raw, c.env.ENVIRONMENT);
    c.header('Set-Cookie', buildClearSessionCookie(secure));
    return c.json({ ok: true });
  });

  app.post('/change-password', requireAdmin, verifyCsrfOrigin, authLimiter, async (c) => {
    if (c.env.REQUIRE_CF_ACCESS === 'true') {
      return c.json({ error: 'Authentication is managed by Cloudflare Access.' }, 400);
    }
    if (getEnvAdminPassword(c.env)) {
      return c.json(
        { error: 'Password is managed via Worker secret ADMIN_PASSWORD. Update it via Wrangler.' },
        400
      );
    }

    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = changePasswordSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid password update.' }, 400);
    }

    const admin = c.get('admin')!;
    const repos = createD1Repositories(c.env.DB);
    const user = await repos.admin.findUserById(admin.userId);
    if (!user || !user.passwordHash || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
      return c.json({ error: 'Current password is incorrect.' }, 401);
    }

    const now = new Date().toISOString();
    const newHash = await hashPassword(parsed.data.newPassword);
    await repos.admin.setPasswordHash(admin.userId, newHash, now, false);
    await repos.audit.append({
      timestamp: now,
      actorUserId: admin.userId,
      action: 'PASSWORD_CHANGED',
      detail: 'Admin password updated and all active sessions revoked.',
      requestId: c.get('requestId'),
    });

    const secure = isHttpsRequest(c.req.raw, c.env.ENVIRONMENT);
    c.header('Set-Cookie', buildClearSessionCookie(secure));
    return c.json({
      ok: true,
      message: 'Password updated. All active sessions have been revoked. Please sign in again.',
    });
  });

  return app;
}
