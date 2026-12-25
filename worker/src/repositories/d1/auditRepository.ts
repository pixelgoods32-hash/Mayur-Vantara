import type { AuditRepository } from '../interfaces.ts';
import type { AuditLogEntry } from '../../types.ts';

interface AuditRow {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}

export function createD1AuditRepository(db: D1Database): AuditRepository {
  return {
    async append(entry): Promise<void> {
      await db
        .prepare(
          `INSERT INTO audit_logs (id, timestamp, actor_user_id, action, entity_type, entity_id, detail, request_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          crypto.randomUUID(),
          entry.timestamp,
          entry.actorUserId ?? null,
          entry.action,
          entry.entityType ?? null,
          entry.entityId ?? null,
          entry.detail.slice(0, 240),
          entry.requestId ?? null
        )
        .run();
    },

    async list(limit = 250): Promise<AuditLogEntry[]> {
      const safeLimit = Math.max(1, Math.min(limit, 500));
      const res = await db
        .prepare(
          `SELECT id, timestamp, action, detail
             FROM audit_logs
            ORDER BY timestamp DESC
            LIMIT ?`
        )
        .bind(safeLimit)
        .all<AuditRow>();
      return (res.results ?? []).map((r) => ({
        id: r.id,
        timestamp: r.timestamp,
        action: r.action,
        detail: r.detail,
      }));
    },
  };
}
