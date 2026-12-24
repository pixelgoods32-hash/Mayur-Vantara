import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { OFFICIAL_PLOT_AREA_RANGES } from '../shared/brochureData.ts';
import type { PublicPlotRecord } from '../shared/types.ts';

interface AreaStatementSectionProps {
  plots: PublicPlotRecord[];
  pricingVisible: boolean;
  onSelectPlotNumber: (plotNumber: number) => void;
}

export const AreaStatementSection: React.FC<AreaStatementSectionProps> = ({
  plots,
  onSelectPlotNumber,
}) => {
  const [query, setQuery] = useState('');

  const plotLookup = useMemo(() => {
    const map: Record<number, PublicPlotRecord> = {};
    for (const p of plots) map[p.plotNumber] = p;
    return map;
  }, [plots]);

  const enrichedRanges = useMemo(() => {
    return OFFICIAL_PLOT_AREA_RANGES.map((r) => {
      let available = 0;
      let reserved = 0;
      let sold = 0;
      const count = r.end - r.start + 1;
      for (let n = r.start; n <= r.end; n++) {
        const p = plotLookup[n];
        if (!p || p.status === 'available') available++;
        else if (p.status === 'reserved') reserved++;
        else if (p.status === 'sold') sold++;
      }
      return { ...r, count, available, reserved, sold };
    });
  }, [plotLookup]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return enrichedRanges;
    const numeric = Number(q);
    return enrichedRanges.filter((r) => {
      if (r.rangeLabel.includes(q)) return true;
      if (String(r.areaSqYd).includes(q)) return true;
      if (Number.isInteger(numeric) && numeric >= r.start && numeric <= r.end) return true;
      return false;
    });
  }, [enrichedRanges, query]);

  return (
    <section id="area-statement" className="bg-white py-14 sm:py-20 border-b border-[#343A35]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6 mb-8 sm:mb-10">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-2">
              Official Schedule · Brochure Page 5
            </p>
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.75rem)] text-[#173B29]">
              Plot Area Statement
            </h2>
            <p className="text-sm text-[#85877F] mt-2 max-w-xl">
              Verified plot-number ranges and areas in square yards transcribed from the official
              Mayur Vantara brochure. Tap any range to view plot details.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#85877F] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find plot no. or sq. yd..."
              className="w-full pl-10 pr-4 py-2.5 text-base sm:text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#173B29]/15 overflow-hidden bg-[#F7F5EC]/50">
          <div className="max-h-[480px] sm:max-h-[540px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#173B29] text-white text-[11px] sm:text-xs uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3 sm:py-3.5 sm:px-5 font-semibold">Plot No.</th>
                  <th className="py-3 px-3 sm:py-3.5 sm:px-5 font-semibold text-right">Sq. Yds.</th>
                  <th className="py-3 px-3 sm:py-3.5 sm:px-5 font-semibold text-center hidden sm:table-cell">Plots</th>
                  <th className="py-3 px-3 sm:py-3.5 sm:px-5 font-semibold hidden md:table-cell">Dimensions</th>
                  <th className="py-3 px-3 sm:py-3.5 sm:px-5 font-semibold text-right">Availability</th>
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
                      <span className="text-[#173B29] font-medium">{row.available} avail.</span>
                      {row.reserved > 0 && (
                        <>
                          <span className="text-[#85877F] mx-1">·</span>
                          <span className="text-[#B45309]">{row.reserved} res.</span>
                        </>
                      )}
                      {row.sold > 0 && (
                        <>
                          <span className="text-[#85877F] mx-1.5">·</span>
                          <span className="text-[#B91C1C]">{row.sold} sold</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#85877F]">
                      No plot ranges match “{query}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-[#85877F] mt-4 leading-relaxed">
          Brochure Note: Plot area mentioned are in square yards, along with area of undivided
          proportionate share/interest in the common roads &amp; common plots. Final figures are
          subject to verification against official project inventory and legal documents.
        </p>
      </div>
    </section>
  );
};
