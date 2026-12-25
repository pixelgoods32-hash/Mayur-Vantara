import type { CreateEnquiryResult, EnquiryRepository } from '../interfaces.ts';
import type { CrmSyncResult, EnquiryRecord } from '../../types.ts';

interface EnquiryRow {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  plot_numbers_json: string;
  message: string;
  budget_range: string | null;
  preferred_contact: 'phone' | 'whatsapp' | 'email';
  is_hot_lead: number;
  hot_lead_reasons: string;
  follow_up_status: 'new' | 'contacted' | 'qualified' | 'scheduled' | 'closed';
  crm_sync_status: 'pending' | 'synced' | 'failed' | 'not_configured';
  crm_contact_id: string | null;
  crm_last_error: string | null;
  crm_attempts: number;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

function parseJsonArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapEnquiryRow(row: EnquiryRow): EnquiryRecord {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    plotNumbers: parseJsonArray<number>(row.plot_numbers_json),
    message: row.message,
    budgetRange: row.budget_range ?? undefined,
    preferredContact: row.preferred_contact,
    isHotLead: row.is_hot_lead === 1,
    hotLeadReasons: parseJsonArray<string>(row.hot_lead_reasons),
    followUpStatus: row.follow_up_status,
    crmSyncStatus: row.crm_sync_status,
    crmContactId: row.crm_contact_id ?? undefined,
    crmLastError: row.crm_last_error ?? undefined,
    crmAttempts: row.crm_attempts,
    adminNotes: row.admin_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const ENQUIRY_COLUMNS = `
  id, full_name, phone, email, plot_numbers_json, message, budget_range,
  preferred_contact, is_hot_lead, hot_lead_reasons, follow_up_status,
  crm_sync_status, crm_contact_id, crm_last_error, crm_attempts, admin_notes,
  created_at, updated_at
`;

export function createD1EnquiryRepository(db: D1Database): EnquiryRepository {
  return {
    async list(): Promise<EnquiryRecord[]> {
      const res = await db
        .prepare(`SELECT ${ENQUIRY_COLUMNS} FROM enquiries ORDER BY created_at DESC`)
        .all<EnquiryRow>();
      return (res.results ?? []).map(mapEnquiryRow);
    },

    async findById(id: string): Promise<EnquiryRecord | null> {
      const row = await db
        .prepare(`SELECT ${ENQUIRY_COLUMNS} FROM enquiries WHERE id = ?`)
        .bind(id)
        .first<EnquiryRow>();
      return row ? mapEnquiryRow(row) : null;
    },

    async findByIdempotencyKey(key: string): Promise<EnquiryRecord | null> {
      const row = await db
        .prepare(`SELECT ${ENQUIRY_COLUMNS} FROM enquiries WHERE idempotency_key = ?`)
        .bind(key)
        .first<EnquiryRow>();
      return row ? mapEnquiryRow(row) : null;
    },

    async createIfPlotsNotSold(
      record: EnquiryRecord,
      idempotencyKey?: string
    ): Promise<CreateEnquiryResult> {
      if (idempotencyKey) {
        const existing = await this.findByIdempotencyKey(idempotencyKey);
        if (existing) {
          return { status: 'duplicate', enquiry: existing };
        }
      }

      const uniquePlots = Array.from(new Set(record.plotNumbers));
      let insertRes: D1Result;

      if (uniquePlots.length === 0) {
        insertRes = await db
          .prepare(
            `INSERT INTO enquiries (
               id, idempotency_key, full_name, phone, email, plot_numbers_json, message,
               budget_range, preferred_contact, is_hot_lead, hot_lead_reasons, follow_up_status,
               crm_sync_status, crm_contact_id, crm_last_error, crm_attempts, admin_notes,
               created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            record.id,
            idempotencyKey ?? null,
            record.fullName,
            record.phone,
            record.email,
            JSON.stringify(uniquePlots),
            record.message,
            record.budgetRange ?? null,
            record.preferredContact,
            record.isHotLead ? 1 : 0,
            JSON.stringify(record.hotLeadReasons),
            record.followUpStatus,
            record.crmSyncStatus,
            record.crmContactId ?? null,
            record.crmLastError ?? null,
            record.crmAttempts,
            record.adminNotes,
            record.createdAt,
            record.updatedAt
          )
          .run();
      } else {
        const placeholders = uniquePlots.map(() => '?').join(', ');
        // Atomic conditional insert prevents race against concurrent admin marking a plot 'sold'
        insertRes = await db
          .prepare(
            `INSERT INTO enquiries (
               id, idempotency_key, full_name, phone, email, plot_numbers_json, message,
               budget_range, preferred_contact, is_hot_lead, hot_lead_reasons, follow_up_status,
               crm_sync_status, crm_contact_id, crm_last_error, crm_attempts, admin_notes,
               created_at, updated_at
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
            JSON.stringify(uniquePlots),
            record.message,
            record.budgetRange ?? null,
            record.preferredContact,
            record.isHotLead ? 1 : 0,
            JSON.stringify(record.hotLeadReasons),
            record.followUpStatus,
            record.crmSyncStatus,
            record.crmContactId ?? null,
            record.crmLastError ?? null,
            record.crmAttempts,
            record.adminNotes,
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
              'INSERT OR IGNORE INTO enquiry_plots (enquiry_id, plot_number) VALUES (?, ?)'
            )
            .bind(record.id, n)
        );
        await db.batch(joinStmts);
      }

      return { status: 'created', enquiry: { ...record, plotNumbers: uniquePlots } };
    },

    async update(id, patch, nowIso: string): Promise<EnquiryRecord | null> {
      const current = await this.findById(id);
      if (!current) return null;
      await db
        .prepare(
          `UPDATE enquiries
              SET follow_up_status = ?,
                  is_hot_lead = ?,
                  admin_notes = ?,
                  updated_at = ?
            WHERE id = ?`
        )
        .bind(
          patch.followUpStatus ?? current.followUpStatus,
          (patch.isHotLead ?? current.isHotLead) ? 1 : 0,
          patch.adminNotes ?? current.adminNotes,
          nowIso,
          id
        )
        .run();
      return this.findById(id);
    },

    async updateCrmSync(id, result: CrmSyncResult, incrementAttempt: boolean, nowIso: string) {
      await db
        .prepare(
          `UPDATE enquiries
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
