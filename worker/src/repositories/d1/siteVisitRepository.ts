import type { CreateSiteVisitResult, SiteVisitRepository } from '../interfaces.ts';
import type { CrmSyncResult, SiteVisitRecord } from '../../types.ts';

interface SiteVisitRow {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  preferred_date: string;
  preferred_time_slot: string;
  visitors_count: number;
  plot_numbers_json: string;
  pickup_city: string | null;
  notes: string;
  is_hot_lead: number;
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled';
  crm_sync_status: 'pending' | 'synced' | 'failed' | 'not_configured';
  crm_contact_id: string | null;
  crm_last_error: string | null;
  crm_attempts: number;
  created_at: string;
  updated_at: string;
}

function mapVisitRow(row: SiteVisitRow): SiteVisitRecord {
  let plotNumbers: number[] = [];
  try {
    const parsed = JSON.parse(row.plot_numbers_json);
    if (Array.isArray(parsed)) plotNumbers = parsed as number[];
  } catch {
    plotNumbers = [];
  }
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    preferredDate: row.preferred_date,
    preferredTimeSlot: row.preferred_time_slot,
    visitorsCount: row.visitors_count,
    plotNumbers,
    pickupCity: row.pickup_city ?? undefined,
    notes: row.notes,
    isHotLead: row.is_hot_lead === 1,
    status: row.status,
    crmSyncStatus: row.crm_sync_status,
    crmContactId: row.crm_contact_id ?? undefined,
    crmLastError: row.crm_last_error ?? undefined,
    crmAttempts: row.crm_attempts,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const VISIT_COLUMNS = `
  id, full_name, phone, email, preferred_date, preferred_time_slot,
  visitors_count, plot_numbers_json, pickup_city, notes, is_hot_lead,
  status, crm_sync_status, crm_contact_id, crm_last_error, crm_attempts,
  created_at, updated_at
`;

export function createD1SiteVisitRepository(db: D1Database): SiteVisitRepository {
  return {
    async list(): Promise<SiteVisitRecord[]> {
      const res = await db
        .prepare(`SELECT ${VISIT_COLUMNS} FROM site_visits ORDER BY created_at DESC`)
        .all<SiteVisitRow>();
      return (res.results ?? []).map(mapVisitRow);
    },

    async findById(id: string): Promise<SiteVisitRecord | null> {
      const row = await db
        .prepare(`SELECT ${VISIT_COLUMNS} FROM site_visits WHERE id = ?`)
        .bind(id)
        .first<SiteVisitRow>();
      return row ? mapVisitRow(row) : null;
    },

    async findByIdempotencyKey(key: string): Promise<SiteVisitRecord | null> {
      const row = await db
        .prepare(`SELECT ${VISIT_COLUMNS} FROM site_visits WHERE idempotency_key = ?`)
        .bind(key)
        .first<SiteVisitRow>();
      return row ? mapVisitRow(row) : null;
    },

    async createIfPlotsNotSold(
      record: SiteVisitRecord,
      idempotencyKey?: string
    ): Promise<CreateSiteVisitResult> {
      if (idempotencyKey) {
        const existing = await this.findByIdempotencyKey(idempotencyKey);
        if (existing) {
          return { status: 'duplicate', visit: existing };
        }
      }

      const uniquePlots = Array.from(new Set(record.plotNumbers));
      let insertRes: D1Result;

      if (uniquePlots.length === 0) {
        insertRes = await db
          .prepare(
            `INSERT INTO site_visits (
               id, idempotency_key, full_name, phone, email, preferred_date,
               preferred_time_slot, visitors_count, plot_numbers_json, pickup_city,
               notes, is_hot_lead, status, crm_sync_status, crm_contact_id,
               crm_last_error, crm_attempts, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            record.id,
            idempotencyKey ?? null,
            record.fullName,
            record.phone,
            record.email,
            record.preferredDate,
            record.preferredTimeSlot,
            record.visitorsCount,
            JSON.stringify(uniquePlots),
            record.pickupCity ?? null,
            record.notes,
            record.isHotLead ? 1 : 0,
            record.status,
            record.crmSyncStatus,
            record.crmContactId ?? null,
            record.crmLastError ?? null,
            record.crmAttempts,
            record.createdAt,
            record.updatedAt
          )
          .run();
      } else {
        const placeholders = uniquePlots.map(() => '?').join(', ');
        insertRes = await db
          .prepare(
            `INSERT INTO site_visits (
               id, idempotency_key, full_name, phone, email, preferred_date,
               preferred_time_slot, visitors_count, plot_numbers_json, pickup_city,
               notes, is_hot_lead, status, crm_sync_status, crm_contact_id,
               crm_last_error, crm_attempts, created_at, updated_at
             )
             SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
              WHERE NOT EXISTS (
                SELECT 1 FROM plots
                 WHERE plot_number IN (${placeholders}) AND status = 'sold'
              )`
          )
          .bind(
            record.id,
            idempotencyKey ?? null,
            record.fullName,
            record.phone,
            record.email,
            record.preferredDate,
            record.preferredTimeSlot,
            record.visitorsCount,
            JSON.stringify(uniquePlots),
            record.pickupCity ?? null,
            record.notes,
            record.isHotLead ? 1 : 0,
            record.status,
            record.crmSyncStatus,
            record.crmContactId ?? null,
            record.crmLastError ?? null,
            record.crmAttempts,
            record.createdAt,
            record.updatedAt,
            ...uniquePlots
          )
          .run();
      }

      if ((insertRes.meta?.changes ?? 0) === 0) {
        const soldRows = await db
          .prepare(
            `SELECT plot_number FROM plots
              WHERE plot_number IN (${uniquePlots.map(() => '?').join(', ')}) AND status = 'sold'
              ORDER BY plot_number ASC`
          )
          .bind(...uniquePlots)
          .all<{ plot_number: number }>();
        return {
          status: 'sold_conflict',
          soldPlots: (soldRows.results ?? []).map((r) => r.plot_number),
        };
      }

      if (uniquePlots.length > 0) {
        const joinStmts = uniquePlots.map((n) =>
          db
            .prepare(
              'INSERT OR IGNORE INTO site_visit_plots (site_visit_id, plot_number) VALUES (?, ?)'
            )
            .bind(record.id, n)
        );
        await db.batch(joinStmts);
      }

      return { status: 'created', visit: { ...record, plotNumbers: uniquePlots } };
    },

    async update(id, patch, nowIso: string): Promise<SiteVisitRecord | null> {
      const current = await this.findById(id);
      if (!current) return null;
      await db
        .prepare(
          `UPDATE site_visits
              SET status = ?, notes = ?, updated_at = ?
            WHERE id = ?`
        )
        .bind(patch.status ?? current.status, patch.notes ?? current.notes, nowIso, id)
        .run();
      return this.findById(id);
    },

    async updateCrmSync(id, result: CrmSyncResult, incrementAttempt: boolean, nowIso: string) {
      await db
        .prepare(
          `UPDATE site_visits
              SET crm_sync_status = ?,
                  crm_contact_id = COALESCE(?, crm_contact_id),
                  crm_last_error = ?,
                  crm_attempts = crm_attempts + ?,
                  updated_at = ?
            WHERE id = ?`
        )
        .bind(
          result.status,
          result.contactId ?? null,
          result.error ?? null,
          incrementAttempt ? 1 : 0,
          nowIso,
          id
        )
        .run();
      return this.findById(id);
    },
  };
}
