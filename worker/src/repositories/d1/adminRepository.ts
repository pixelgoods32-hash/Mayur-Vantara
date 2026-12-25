import { PRIMARY_ADMIN_ID } from '../../constants.ts';
import type { AdminRepository } from '../interfaces.ts';
import type { AdminSessionRecord, AdminUserRecord } from '../../types.ts';

interface AdminUserRow {
  id: string;
  email: string | null;
  display_name: string;
  role: 'super_admin' | 'admin' | 'viewer';
  password_hash: string | null;
  password_version: number;
  is_active: number;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

interface AdminSessionRow {
  token_hash: string;
  admin_user_id: string;
  password_version: number;
  created_at: string;
  expires_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

function mapUser(row: AdminUserRow): AdminUserRecord {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    passwordHash: row.password_hash,
    passwordVersion: row.password_version,
    isActive: row.is_active === 1,
    failedAttempts: row.failed_attempts,
    lockedUntil: row.locked_until,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSession(row: AdminSessionRow): AdminSessionRecord {
  return {
    tokenHash: row.token_hash,
    adminUserId: row.admin_user_id,
    passwordVersion: row.password_version,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at,
  };
}

export function createD1AdminRepository(db: D1Database): AdminRepository {
  return {
    async findUserById(id: string): Promise<AdminUserRecord | null> {
      const row = await db
        .prepare('SELECT * FROM admin_users WHERE id = ?')
        .bind(id)
        .first<AdminUserRow>();
      return row ? mapUser(row) : null;
    },

    async ensurePrimaryUser(nowIso: string): Promise<AdminUserRecord> {
      await db
        .prepare(
          `INSERT OR IGNORE INTO admin_users (
             id, email, display_name, role, password_hash, password_version,
             is_active, failed_attempts, locked_until, last_login_at, created_at, updated_at
           ) VALUES (?, NULL, 'Primary Administrator', 'super_admin', NULL, 1, 1, 0, NULL, NULL, ?, ?)`
        )
        .bind(PRIMARY_ADMIN_ID, nowIso, nowIso)
        .run();
      const user = await this.findUserById(PRIMARY_ADMIN_ID);
      if (!user) throw new Error('Failed to initialize primary administrator record.');
      return user;
    },

    async setPasswordHash(userId, passwordHash, nowIso, onlyIfUnset) {
      const query = onlyIfUnset
        ? `UPDATE admin_users
              SET password_hash = ?,
                  password_version = password_version + 1,
                  failed_attempts = 0,
                  locked_until = NULL,
                  updated_at = ?
            WHERE id = ? AND password_hash IS NULL`
        : `UPDATE admin_users
              SET password_hash = ?,
                  password_version = password_version + 1,
                  failed_attempts = 0,
                  locked_until = NULL,
                  updated_at = ?
            WHERE id = ?`;

      const res = await db.prepare(query).bind(passwordHash, nowIso, userId).run();
      if ((res.meta?.changes ?? 0) === 0) {
        return { ok: false, user: await this.findUserById(userId) };
      }
      await this.revokeAllUserSessions(userId);
      return { ok: true, user: await this.findUserById(userId) };
    },

    async recordFailedLogin(userId, maxAttempts, lockoutMs, nowIso) {
      const user = await this.ensurePrimaryUser(nowIso);
      const nextAttempts = user.failedAttempts + 1;
      const lockedUntil =
        nextAttempts >= maxAttempts
          ? new Date(new Date(nowIso).getTime() + lockoutMs).toISOString()
          : user.lockedUntil;
      await db
        .prepare(
          `UPDATE admin_users
              SET failed_attempts = ?, locked_until = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(nextAttempts, lockedUntil, nowIso, userId)
        .run();
      const updated = await this.findUserById(userId);
      if (!updated) throw new Error('Admin user missing after failed login update.');
      return updated;
    },

    async recordSuccessfulLogin(userId, nowIso) {
      await db
        .prepare(
          `UPDATE admin_users
              SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(nowIso, nowIso, userId)
        .run();
    },

    async createSession(session, maxActivePerUser) {
      await db
        .prepare(
          `INSERT INTO admin_sessions (
             token_hash, admin_user_id, password_version, created_at, expires_at, last_seen_at, revoked_at
           ) VALUES (?, ?, ?, ?, ?, ?, NULL)`
        )
        .bind(
          session.tokenHash,
          session.adminUserId,
          session.passwordVersion,
          session.createdAt,
          session.expiresAt,
          session.lastSeenAt
        )
        .run();

      // Enforce max concurrent active sessions per user (evict oldest beyond cap)
      const active = await db
        .prepare(
          `SELECT token_hash FROM admin_sessions
            WHERE admin_user_id = ? AND revoked_at IS NULL
            ORDER BY created_at DESC`
        )
        .bind(session.adminUserId)
        .all<{ token_hash: string }>();
      const rows = active.results ?? [];
      if (rows.length > maxActivePerUser) {
        const toDelete = rows.slice(maxActivePerUser).map((r) => r.token_hash);
        const stmts = toDelete.map((h) =>
          db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(h)
        );
        await db.batch(stmts);
      }
    },

    async findSessionByTokenHash(tokenHash) {
      const row = await db
        .prepare('SELECT * FROM admin_sessions WHERE token_hash = ?')
        .bind(tokenHash)
        .first<AdminSessionRow>();
      return row ? mapSession(row) : null;
    },

    async revokeSession(tokenHash) {
      await db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE token_hash = ?')
        .bind(new Date().toISOString(), tokenHash)
        .run();
    },

    async revokeAllUserSessions(userId) {
      await db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE admin_user_id = ? AND revoked_at IS NULL')
        .bind(new Date().toISOString(), userId)
        .run();
    },

    async pruneExpiredSessions(nowIso) {
      await db
        .prepare('DELETE FROM admin_sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL')
        .bind(nowIso)
        .run();
    },
  };
}
