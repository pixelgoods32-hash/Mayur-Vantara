import React, { useMemo } from 'react';
import { OFFICIAL_PLOT_AREA_RANGES } from '../shared/brochureData.ts';
import type { PublicPlotRecord } from '../shared/types.ts';

export interface AreaStatementViewProps {
  plots: PublicPlotRecord[];
  searchQuery: string;
  onSelectPlotNumber: (plotNumber: number) => void;
  loading?: boolean;
}

/**
 * Official Brochure Page 5 Plot Area Statement rendered inside the unified PlotDiscoverySection.
 * Always reads canonical OFFICIAL_PLOT_AREA_RANGES and computes live availability strictly from API plots.
 */
export const AreaStatementView: React.FC<AreaStatementViewProps> = ({
  plots,
  searchQuery,
  onSelectPlotNumber,
  loading = false,
}) => {
  const plotLookup = useMemo(() => {
    const map: Record<number, PublicPlotRecord> = {};
    if (Array.isArray(plots)) {
      for (const p of plots) map[p.plotNumber] = p;
    }
    return map;
  }, [plots]);

  const enrichedRanges = useMemo(() => {
    return OFFICIAL_PLOT_AREA_RANGES.map((r) => {
      let available = 0;
      let reserved = 0;
      let sold = 0;
      let loadedCount = 0;
      const count = r.end - r.start + 1;
      for (let n = r.start; n <= r.end; n++) {
        const p = plotLookup[n];
        if (!p) continue;
        loadedCount++;
        if (p.status === 'available') available++;
        else if (p.status === 'reserved') reserved++;
        else if (p.status === 'sold') sold++;
      }
      return { ...r, count, loadedCount, available, reserved, sold };
    });
  }, [plotLookup]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return enrichedRanges;
    const numeric = Number(q);
    return enrichedRanges.filter((r) => {
      if (r.rangeLabel.toLowerCase().includes(q)) return true;
      if (String(r.areaSqYd).includes(q)) return true;
      if (Number.isInteger(numeric) && numeric >= r.start && numeric <= r.end) return true;
      return false;
    });
  }, [enrichedRanges, searchQuery]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-[#173B29]/15 py-16 text-center text-sm text-[#85877F]">
        Loading official plot area statement…
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-[#173B29]/15 overflow-hidden">
        <div className="px-4 py-3 border-b border-[#173B29]/10 flex flex-wrap items-center justify-between gap-2 bg-[#F7F5EC]/60">
          <div className="text-xs font-semibold text-[#173B29]">
            Official Schedule · Brochure Page 5 (Plots 1–852)
          </div>
          <span className="text-[11px] text-[#85877F]">
            Tap any row to inspect &amp; locate on plan
          </span>
        </div>

        <div className="max-h-[480px] sm:max-h-[540px] overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#173B29] text-white text-[11px] sm:text-xs uppercase tracking-wider">
              <tr>
                <th className="py-3 px-3 sm:px-5 font-semibold">Plot No.</th>
                <th className="py-3 px-3 sm:px-5 font-semibold text-right">Sq. Yds.</th>
                <th className="py-3 px-3 sm:px-5 font-semibold text-center hidden sm:table-cell">
                  Plots
                </th>
                <th className="py-3 px-3 sm:px-5 font-semibold hidden md:table-cell">Dimensions</th>
                <th className="py-3 px-3 sm:px-5 font-semibold text-right">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173B29]/10 text-xs sm:text-sm">
              {filtered.map((row) => (
                <tr
                  key={row.rangeLabel}
                  onClick={() => onSelectPlotNumber(row.start)}
                  className="odd:bg-white even:bg-[#F7F5EC] hover:bg-[#ECE9D8] active:bg-[#E2DEC8] transition-colors cursor-pointer"
                >
                  <td className="py-3 px-3 sm:px-5 font-semibold text-[#173B29] tabular-nums">
                    {row.rangeLabel}
                  </td>
                  <td className="py-3 px-3 sm:px-5 text-right font-medium text-[#343A35] tabular-nums">
                    {row.areaSqYd.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 sm:px-5 text-center text-[#85877F] tabular-nums hidden sm:table-cell">
                    {row.count}
                  </td>
                  <td className="py-3 px-3 sm:px-5 text-xs text-[#85877F] hidden md:table-cell">
                    Per official layout
                  </td>
                  <td className="py-3 px-3 sm:px-5 text-right text-[11px] sm:text-xs tabular-nums whitespace-nowrap">
                    {row.loadedCount === 0 ? (
                      <span className="text-[#85877F]">—</span>
                    ) : (
                      <>
                        <span className="text-[#173B29] font-medium">{row.available} avail.</span>
                        {row.reserved > 0 && (
                          <>
                            <span className="text-[#85877F] mx-1">·</span>
                            <span className="text-[#B45309]">{row.reserved} res.</span>
                          </>
                        )}
                        {row.sold > 0 && (
                          <>
                            <span className="text-[#85877F] mx-1">·</span>
                            <span className="text-[#B91C1C]">{row.sold} sold</span>
                          </>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-[#85877F]">
                    No plot ranges match “{searchQuery}”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] sm:text-xs text-[#85877F] leading-relaxed">
        Brochure Note: Plot area mentioned are in square yards, along with area of undivided
        proportionate share/interest in the common roads &amp; common plots. Final figures are
        subject to verification against official project inventory and legal documents.
      </p>
    </div>
  );
};
