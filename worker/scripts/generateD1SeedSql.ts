import fs from 'node:fs';
import path from 'node:path';
import { loadSanitizedExport, validateExportBundle } from './seed.ts';

function sqlString(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'NULL';
  return String(value);
}

const defaultExportDir = path.resolve(
  process.cwd(),
  '../.backups/phase-5b-2026-12-24/migration-export'
);
const exportDir = process.env.EXPORT_DIR ? path.resolve(process.env.EXPORT_DIR) : defaultExportDir;
const outFile = path.resolve(process.cwd(), 'migrations/0002_seed_staging.sql');

const bundle = loadSanitizedExport(exportDir);
const errors = validateExportBundle(bundle);
if (errors.length > 0) {
  console.error('Export validation failed:', errors);
  process.exit(1);
}

// Enforce clean staging seed: zero credentials, zero private notes when pricing is hidden
const privateNotesCount = bundle.plots.filter((p) => (p.privateNotes || '').trim().length > 0).length;
if (privateNotesCount > 0) {
  console.error(`Refusing to generate seed SQL: found ${privateNotesCount} plot(s) with privateNotes.`);
  process.exit(1);
}

const lines: string[] = [
  '-- =============================================================================',
  '-- Mayur Vantara — Idempotent Staging D1 Seed (0002_seed_staging.sql)',
  '-- Generated strictly from sanitized Phase 5B migration export',
  `-- Plots: ${bundle.plots.length} | Enquiries: ${bundle.enquiries.length} | Site Visits: ${bundle.siteVisits.length}`,
  '-- Safe for repeat execution (INSERT OR IGNORE never clobbers live staging data).',
  '-- Contains ZERO passwords, hashes, session tokens, API keys, or private notes.',
  '-- =============================================================================',
  '',
  'INSERT OR IGNORE INTO settings (',
  '  id, pricing_visible, plot_colors_json, whatsapp_number, contact_phone,',
  '  contact_email, rera_registration_no, rera_note, updated_at',
  ') VALUES (',
  `  1, ${bundle.settings.pricingVisible ? 1 : 0}, ${sqlString(JSON.stringify(bundle.settings.plotColors))}, ` +
    `${sqlString(bundle.settings.whatsappNumber || '')}, ${sqlString(bundle.settings.contactPhone || '')}, ` +
    `${sqlString(bundle.settings.contactEmail || 'info@mirrikh.com')}, ` +
    `${sqlString(bundle.settings.reraRegistrationNo || 'Subject to official verification')}, ` +
    `${sqlString(bundle.settings.reraNote || '')}, ${sqlString(bundle.settings.updatedAt || new Date().toISOString())}`,
  ');',
  '',
];

for (const p of [...bundle.plots].sort((a, b) => a.plotNumber - b.plotNumber)) {
  lines.push(
    `INSERT OR IGNORE INTO plots (plot_number, area_sq_yd, zone, road_width_mtr, is_premium, dimensions_label, status, color_key, price_per_sq_yd, total_price, private_notes, row_version, updated_at) VALUES (${p.plotNumber}, ${sqlNumber(p.areaSqYd)}, ${sqlString(p.zone)}, ${sqlNumber(p.roadWidthMtr)}, ${p.isPremium ? 1 : 0}, ${sqlString(p.dimensionsLabel || 'Per Official Layout')}, ${sqlString(p.status)}, ${sqlString(p.colorKey)}, ${sqlNumber(p.pricePerSqYd ?? null)}, ${sqlNumber(p.totalPrice ?? null)}, '', 1, ${sqlString(p.updatedAt || new Date().toISOString())});`
  );
}

lines.push('');
fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
console.log(
  JSON.stringify(
    {
      outFile,
      plotsCount: bundle.plots.length,
      pricingVisible: bundle.settings.pricingVisible,
      privateNotesCount,
      bytes: fs.statSync(outFile).size,
    },
    null,
    2
  )
);
