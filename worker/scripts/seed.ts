import fs from 'node:fs';
import path from 'node:path';
import { TOTAL_PLOTS } from '../src/constants.ts';
import { OFFICIAL_PLOT_AREA_MAP } from '../../src/shared/brochureData.ts';
import type { EnquiryRecord, PlotRecord, SiteVisitRecord, StoredSettings } from '../src/types.ts';

export interface SeedReport {
  inserted: Record<string, number>;
  updated: Record<string, number>;
  skipped: Record<string, number>;
  failed: Record<string, number>;
  errors: string[];
}

export interface ExportBundle {
  plots: PlotRecord[];
  settings: StoredSettings;
  enquiries: EnquiryRecord[];
  siteVisits: SiteVisitRecord[];
  auditLog: { id: string; timestamp: string; action: string; detail: string }[];
}

export function loadSanitizedExport(exportDir: string): ExportBundle {
  const readJson = <T>(file: string): T =>
    JSON.parse(fs.readFileSync(path.join(exportDir, file), 'utf8')) as T;

  return {
    plots: readJson<PlotRecord[]>('plots.json'),
    settings: readJson<StoredSettings>('settings.json'),
    enquiries: readJson<EnquiryRecord[]>('enquiries.json'),
    siteVisits: readJson<SiteVisitRecord[]>('site_visits.json'),
    auditLog: readJson<{ id: string; timestamp: string; action: string; detail: string }[]>('audit_log.json'),
  };
}

/** Validates export strictly before any DB writes occur */
export function validateExportBundle(bundle: ExportBundle): string[] {
  const errors: string[] = [];

  if (!Array.isArray(bundle.plots) || bundle.plots.length !== TOTAL_PLOTS) {
    errors.push(`Expected exactly ${TOTAL_PLOTS} plots, got ${bundle.plots?.length ?? 0}`);
  }

  const seen = new Set<number>();
  for (const p of bundle.plots) {
    if (!Number.isInteger(p.plotNumber) || p.plotNumber < 1 || p.plotNumber > TOTAL_PLOTS) {
      errors.push(`Invalid plotNumber: ${String(p.plotNumber)}`);
      continue;
    }
    if (seen.has(p.plotNumber)) {
      errors.push(`Duplicate plotNumber detected: ${p.plotNumber}`);
    }
    seen.add(p.plotNumber);
    const canon = OFFICIAL_PLOT_AREA_MAP[p.plotNumber];
    if (canon !== undefined && Math.abs(p.areaSqYd - canon) > 0.001) {
      errors.push(`Canonical area mismatch for plot #${p.plotNumber}: ${p.areaSqYd} vs ${canon}`);
    }
  }

  for (let n = 1; n <= TOTAL_PLOTS; n++) {
    if (!seen.has(n)) errors.push(`Missing plotNumber: ${n}`);
  }

  if (!bundle.settings || !Array.isArray(bundle.settings.plotColors) || bundle.settings.plotColors.length !== 10) {
    errors.push('Settings must include exactly 10 plotColors entries.');
  }

  return errors;
}

/**
 * Idempotent seed importer into any D1-compatible database.
 * - Safe for repeated execution (tracks inserted / updated / skipped / failed).
 * - Never touches admin credentials or session tokens.
 */
export async function seedDatabase(db: D1Database, bundle: ExportBundle): Promise<SeedReport> {
  const validationErrors = validateExportBundle(bundle);
  if (validationErrors.length > 0) {
    return {
      inserted: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
      updated: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
      skipped: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
      failed: { plots: validationErrors.length, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
      errors: validationErrors,
    };
  }

  const report: SeedReport = {
    inserted: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
    updated: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
    skipped: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
    failed: { plots: 0, settings: 0, enquiries: 0, siteVisits: 0, auditLog: 0 },
    errors: [],
  };

  const now = new Date().toISOString();

  // 1. Plots (INSERT OR IGNORE for existing records so re-running never clobbers live status)
  for (const p of bundle.plots) {
    try {
      const existing = await db
        .prepare('SELECT plot_number, status, color_key, price_per_sq_yd, private_notes FROM plots WHERE plot_number = ?')
        .bind(p.plotNumber)
        .first<{ plot_number: number; status: string; color_key: string; price_per_sq_yd: number | null; private_notes: string }>();

      if (!existing) {
        await db
          .prepare(
            `INSERT INTO plots (
               plot_number, area_sq_yd, zone, road_width_mtr, is_premium, dimensions_label,
               status, color_key, price_per_sq_yd, total_price, private_notes, row_version, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          )
          .bind(
            p.plotNumber,
            p.areaSqYd,
            p.zone,
            p.roadWidthMtr,
            p.isPremium ? 1 : 0,
            p.dimensionsLabel || 'Per Official Layout',
            p.status,
            p.colorKey,
            p.pricePerSqYd ?? null,
            p.totalPrice ?? null,
            p.privateNotes ?? '',
            p.updatedAt ?? now
          )
          .run();
        report.inserted.plots++;
      } else {
        report.skipped.plots++;
      }
    } catch (err) {
      report.failed.plots++;
      report.errors.push(`Plot #${p.plotNumber}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 2. Settings (singleton id=1)
  const existingSettings = await db.prepare('SELECT id FROM settings WHERE id = 1').first<{ id: number }>();
  if (!existingSettings) {
    await db
      .prepare(
        `INSERT INTO settings (
           id, pricing_visible, plot_colors_json, whatsapp_number, contact_phone,
           contact_email, rera_registration_no, rera_note, updated_at
         ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        bundle.settings.pricingVisible ? 1 : 0,
        JSON.stringify(bundle.settings.plotColors),
        bundle.settings.whatsappNumber || '',
        bundle.settings.contactPhone || '',
        bundle.settings.contactEmail || 'info@mirrikh.com',
        bundle.settings.reraRegistrationNo || 'Subject to official verification',
        bundle.settings.reraNote || '',
        bundle.settings.updatedAt ?? now
      )
      .run();
    report.inserted.settings++;
  } else {
    report.skipped.settings++;
  }

  // 3. Enquiries (INSERT OR IGNORE by UUID primary key)
  for (const e of bundle.enquiries) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO enquiries (
           id, full_name, phone, email, plot_numbers_json, message, budget_range,
           preferred_contact, is_hot_lead, hot_lead_reasons, follow_up_status,
           crm_sync_status, crm_contact_id, crm_last_error, crm_attempts, admin_notes,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        e.id, e.fullName, e.phone, e.email, JSON.stringify(e.plotNumbers || []), e.message || '',
        e.budgetRange ?? null, e.preferredContact, e.isHotLead ? 1 : 0,
        JSON.stringify(e.hotLeadReasons || []), e.followUpStatus, e.crmSyncStatus,
        e.crmContactId ?? null, e.crmLastError ?? null, e.crmAttempts || 0,
        e.adminNotes || '', e.createdAt, e.updatedAt
      )
      .run();
    if ((res.meta?.changes ?? 0) > 0) report.inserted.enquiries++;
    else report.skipped.enquiries++;

    for (const n of e.plotNumbers || []) {
      await db
        .prepare('INSERT OR IGNORE INTO enquiry_plots (enquiry_id, plot_number) VALUES (?, ?)')
        .bind(e.id, n)
        .run();
    }
  }

  // 4. Site visits (INSERT OR IGNORE by UUID primary key)
  for (const v of bundle.siteVisits) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO site_visits (
           id, full_name, phone, email, preferred_date, preferred_time_slot,
           visitors_count, plot_numbers_json, pickup_city, notes, is_hot_lead,
           status, crm_sync_status, crm_contact_id, crm_last_error, crm_attempts,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        v.id, v.fullName, v.phone, v.email, v.preferredDate, v.preferredTimeSlot,
        v.visitorsCount, JSON.stringify(v.plotNumbers || []), v.pickupCity ?? null,
        v.notes || '', v.isHotLead ? 1 : 0, v.status, v.crmSyncStatus,
        v.crmContactId ?? null, v.crmLastError ?? null, v.crmAttempts || 0,
        v.createdAt, v.updatedAt
      )
      .run();
    if ((res.meta?.changes ?? 0) > 0) report.inserted.siteVisits++;
    else report.skipped.siteVisits++;

    for (const n of v.plotNumbers || []) {
      await db
        .prepare('INSERT OR IGNORE INTO site_visit_plots (site_visit_id, plot_number) VALUES (?, ?)')
        .bind(v.id, n)
        .run();
    }
  }

  // 5. Audit log entries
  for (const a of bundle.auditLog) {
    const res = await db
      .prepare(
        'INSERT OR IGNORE INTO audit_logs (id, timestamp, action, detail) VALUES (?, ?, ?, ?)'
      )
      .bind(a.id, a.timestamp, a.action, a.detail.slice(0, 240))
      .run();
    if ((res.meta?.changes ?? 0) > 0) report.inserted.auditLog++;
    else report.skipped.auditLog++;
  }

  return report;
}

// CLI dry-run entrypoint (never writes to production D1)
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const defaultExport = path.resolve(process.cwd(), '../.backups/phase-5b-2026-12-24/migration-export');
  const exportDir = process.env.EXPORT_DIR ? path.resolve(process.env.EXPORT_DIR) : defaultExport;
  const bundle = loadSanitizedExport(exportDir);
  const errors = validateExportBundle(bundle);
  console.log(
    JSON.stringify(
      {
        mode: process.argv.includes('--dry-run') ? 'dry-run' : 'validation-only',
        exportDir,
        counts: {
          plots: bundle.plots.length,
          enquiries: bundle.enquiries.length,
          siteVisits: bundle.siteVisits.length,
          auditLog: bundle.auditLog.length,
          plotColors: bundle.settings.plotColors.length,
        },
        valid: errors.length === 0,
        errors,
      },
      null,
      2
    )
  );
  if (errors.length > 0) process.exit(1);
}
