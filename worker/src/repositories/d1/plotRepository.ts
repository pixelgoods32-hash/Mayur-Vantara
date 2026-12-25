import type { PlotRepository, BulkPlotInput, PlotPatchInput } from '../interfaces.ts';
import type { PlotColorKey, PlotStatus, VersionedPlotRecord } from '../../types.ts';

interface PlotRow {
  plot_number: number;
  area_sq_yd: number;
  zone: string;
  road_width_mtr: number;
  is_premium: number;
  dimensions_label: string;
  status: PlotStatus;
  color_key: PlotColorKey;
  price_per_sq_yd: number | null;
  total_price: number | null;
  private_notes: string;
  row_version: number;
  updated_at: string;
}

function mapPlotRow(row: PlotRow): VersionedPlotRecord {
  return {
    plotNumber: row.plot_number,
    areaSqYd: row.area_sq_yd,
    zone: row.zone,
    roadWidthMtr: row.road_width_mtr,
    isPremium: row.is_premium === 1,
    dimensionsLabel: row.dimensions_label,
    status: row.status,
    colorKey: row.color_key,
    pricePerSqYd: row.price_per_sq_yd,
    totalPrice: row.total_price,
    privateNotes: row.private_notes,
    rowVersion: row.row_version,
    updatedAt: row.updated_at,
  };
}

const PLOT_COLUMNS = `
  plot_number, area_sq_yd, zone, road_width_mtr, is_premium,
  dimensions_label, status, color_key, price_per_sq_yd, total_price,
  private_notes, row_version, updated_at
`;

export function createD1PlotRepository(db: D1Database): PlotRepository {
  return {
    async getAll(): Promise<VersionedPlotRecord[]> {
      const res = await db
        .prepare(`SELECT ${PLOT_COLUMNS} FROM plots ORDER BY plot_number ASC`)
        .all<PlotRow>();
      return (res.results ?? []).map(mapPlotRow);
    },

    async getByNumber(plotNumber: number): Promise<VersionedPlotRecord | null> {
      const row = await db
        .prepare(`SELECT ${PLOT_COLUMNS} FROM plots WHERE plot_number = ?`)
        .bind(plotNumber)
        .first<PlotRow>();
      return row ? mapPlotRow(row) : null;
    },

    async getByNumbers(plotNumbers: number[]): Promise<VersionedPlotRecord[]> {
      if (plotNumbers.length === 0) return [];
      const unique = Array.from(new Set(plotNumbers));
      const placeholders = unique.map(() => '?').join(', ');
      const res = await db
        .prepare(`SELECT ${PLOT_COLUMNS} FROM plots WHERE plot_number IN (${placeholders})`)
        .bind(...unique)
        .all<PlotRow>();
      return (res.results ?? []).map(mapPlotRow);
    },

    async count(): Promise<number> {
      const row = await db.prepare('SELECT COUNT(*) AS cnt FROM plots').first<{ cnt: number }>();
      return Number(row?.cnt ?? 0);
    },

    async updatePlot(plotNumber: number, patch: PlotPatchInput, nowIso: string) {
      const current = await this.getByNumber(plotNumber);
      if (!current) {
        return { ok: false as const, reason: 'not_found' as const };
      }

      const nextStatus = patch.status ?? current.status;
      const nextColor = patch.colorKey ?? current.colorKey;
      const nextDims = patch.dimensionsLabel ?? current.dimensionsLabel;
      const nextPremium = patch.isPremium ?? current.isPremium;
      const nextNotes = patch.privateNotes ?? current.privateNotes ?? '';

      let nextPricePerSqYd = current.pricePerSqYd ?? null;
      let nextTotalPrice = current.totalPrice ?? null;
      if (patch.pricePerSqYd !== undefined) {
        nextPricePerSqYd = patch.pricePerSqYd && patch.pricePerSqYd > 0 ? patch.pricePerSqYd : null;
        nextTotalPrice =
          nextPricePerSqYd && nextPricePerSqYd > 0
            ? Math.round(nextPricePerSqYd * current.areaSqYd)
            : null;
      }

      const expectedVersion = patch.expectedRowVersion ?? current.rowVersion;

      // Conditional optimistic lock UPDATE prevents concurrent admin updates from overwriting newer data
      const res = await db
        .prepare(
          `UPDATE plots
              SET status = ?,
                  color_key = ?,
                  dimensions_label = ?,
                  is_premium = ?,
                  private_notes = ?,
                  price_per_sq_yd = ?,
                  total_price = ?,
                  row_version = row_version + 1,
                  updated_at = ?
            WHERE plot_number = ? AND row_version = ?`
        )
        .bind(
          nextStatus,
          nextColor,
          nextDims,
          nextPremium ? 1 : 0,
          nextNotes,
          nextPricePerSqYd,
          nextTotalPrice,
          nowIso,
          plotNumber,
          expectedVersion
        )
        .run();

      if ((res.meta?.changes ?? 0) === 0) {
        return { ok: false as const, reason: 'version_conflict' as const };
      }

      const updated = await this.getByNumber(plotNumber);
      if (!updated) {
        return { ok: false as const, reason: 'not_found' as const };
      }
      return { ok: true as const, plot: updated };
    },

    async bulkUpdate(input: BulkPlotInput, nowIso: string): Promise<number> {
      const unique = Array.from(new Set(input.plotNumbers));
      if (unique.length === 0) return 0;

      const existing = await this.getByNumbers(unique);
      if (existing.length === 0) return 0;

      const statements: D1PreparedStatement[] = [];
      for (const plot of existing) {
        const nextStatus = input.status ?? plot.status;
        const nextColor = input.colorKey ?? plot.colorKey;
        let nextPricePerSqYd = plot.pricePerSqYd ?? null;
        let nextTotalPrice = plot.totalPrice ?? null;
        if (input.pricePerSqYd !== undefined) {
          nextPricePerSqYd = input.pricePerSqYd && input.pricePerSqYd > 0 ? input.pricePerSqYd : null;
          nextTotalPrice =
            nextPricePerSqYd && nextPricePerSqYd > 0
              ? Math.round(nextPricePerSqYd * plot.areaSqYd)
              : null;
        }
        statements.push(
          db
            .prepare(
              `UPDATE plots
                  SET status = ?,
                      color_key = ?,
                      price_per_sq_yd = ?,
                      total_price = ?,
                      row_version = row_version + 1,
                      updated_at = ?
                WHERE plot_number = ? AND row_version = ?`
            )
            .bind(
              nextStatus,
              nextColor,
              nextPricePerSqYd,
              nextTotalPrice,
              nowIso,
              plot.plotNumber,
              plot.rowVersion
            )
        );
      }

      const results = await db.batch(statements);
      return results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
    },
  };
}
