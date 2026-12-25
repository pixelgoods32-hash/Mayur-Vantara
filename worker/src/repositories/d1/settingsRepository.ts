import { DEFAULT_PLOT_COLORS } from '../../../../src/shared/brochureData.ts';
import type { SettingsRepository } from '../interfaces.ts';
import type { PlotColorOption, StoredSettings } from '../../types.ts';

interface SettingsRow {
  pricing_visible: number;
  plot_colors_json: string;
  whatsapp_number: string;
  contact_phone: string;
  contact_email: string;
  rera_registration_no: string;
  rera_note: string;
  updated_at: string;
}

function defaultSettings(nowIso: string): StoredSettings {
  return {
    pricingVisible: false,
    plotColors: DEFAULT_PLOT_COLORS,
    whatsappNumber: '',
    contactPhone: '',
    contactEmail: 'info@mirrikh.com',
    reraRegistrationNo: 'Subject to official verification',
    reraNote:
      'Project details, plot areas, and distances presented on this website are based on the official Mayur Vantara brochure by Mirrikh Group. Prospective buyers are advised to independently verify MahaRERA/GujRERA registration details, title documents, actual dimensions, and availability with Mirrikh Infratech Pvt. Ltd. prior to any transaction.',
    updatedAt: nowIso,
  };
}

function mapSettingsRow(row: SettingsRow): StoredSettings {
  let plotColors: PlotColorOption[] = DEFAULT_PLOT_COLORS;
  try {
    const parsed = JSON.parse(row.plot_colors_json);
    if (Array.isArray(parsed) && parsed.length === 10) {
      plotColors = parsed as PlotColorOption[];
    }
  } catch {
    plotColors = DEFAULT_PLOT_COLORS;
  }
  return {
    pricingVisible: row.pricing_visible === 1,
    plotColors,
    whatsappNumber: row.whatsapp_number,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    reraRegistrationNo: row.rera_registration_no,
    reraNote: row.rera_note,
    updatedAt: row.updated_at,
  };
}

export function createD1SettingsRepository(db: D1Database): SettingsRepository {
  return {
    async get(): Promise<StoredSettings> {
      const row = await db
        .prepare(
          `SELECT pricing_visible, plot_colors_json, whatsapp_number, contact_phone,
                  contact_email, rera_registration_no, rera_note, updated_at
             FROM settings
            WHERE id = 1`
        )
        .first<SettingsRow>();
      if (!row) {
        return defaultSettings(new Date().toISOString());
      }
      return mapSettingsRow(row);
    },

    async update(patch, nowIso: string): Promise<StoredSettings> {
      const current = await this.get();
      const next: StoredSettings = {
        pricingVisible: patch.pricingVisible ?? current.pricingVisible,
        plotColors: patch.plotColors ?? current.plotColors,
        whatsappNumber: patch.whatsappNumber ?? current.whatsappNumber,
        contactPhone: patch.contactPhone ?? current.contactPhone,
        contactEmail: patch.contactEmail ?? current.contactEmail,
        reraRegistrationNo: patch.reraRegistrationNo ?? current.reraRegistrationNo,
        reraNote: patch.reraNote ?? current.reraNote,
        updatedAt: nowIso,
      };

      await db
        .prepare(
          `INSERT INTO settings (
             id, pricing_visible, plot_colors_json, whatsapp_number, contact_phone,
             contact_email, rera_registration_no, rera_note, updated_at
           ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             pricing_visible = excluded.pricing_visible,
             plot_colors_json = excluded.plot_colors_json,
             whatsapp_number = excluded.whatsapp_number,
             contact_phone = excluded.contact_phone,
             contact_email = excluded.contact_email,
             rera_registration_no = excluded.rera_registration_no,
             rera_note = excluded.rera_note,
             updated_at = excluded.updated_at`
        )
        .bind(
          next.pricingVisible ? 1 : 0,
          JSON.stringify(next.plotColors),
          next.whatsappNumber,
          next.contactPhone,
          next.contactEmail,
          next.reraRegistrationNo,
          next.reraNote,
          next.updatedAt
        )
        .run();

      return next;
    },
  };
}
