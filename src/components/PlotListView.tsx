import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import type { PublicPlotRecord } from '../shared/types.ts';
import { formatINR } from '../lib/api.ts';

export interface PlotListViewProps {
  plots: PublicPlotRecord[];
  pricingVisible: boolean;
  selectedPlotNumber: number | null;
  onSelectPlot: (plotNumber: number) => void;
  onLocateOnMap: (plotNumber: number) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onResetFilters: () => void;
  loading?: boolean;
}

const PAGE_SIZE = 18;

/**
 * Accessible, searchable inventory list view synchronized with the unified PlotFilterBar
 * and 2D/3D master plan selection. Respects pricingVisible and never treats missing price as 0.
 */
export const PlotListView: React.FC<PlotListViewProps> = ({
  plots,
  pricingVisible,
  selectedPlotNumber,
  onSelectPlot,
  onLocateOnMap,
  onEnquirePlot,
  onResetFilters,
  loading = false,
}) => {
  const [page, setPage] = useState(1);

  // Reset to page 1 when the filtered dataset shrinks/changes significantly.
  useEffect(() => {
    setPage(1);
  }, [plots.length]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-[#173B29]/15 py-16 text-center text-sm text-[#85877F]">
        Loading verified 852-plot inventory…
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(plots.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = plots.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (pageItems.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-[#173B29]/15 py-14 px-4 text-center">
        <p className="text-sm text-[#85877F] mb-3">
          No plots match your current search and filter selection.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
        >
          Clear All Filters
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
        {pageItems.map((plot) => {
          const isSelected = selectedPlotNumber === plot.plotNumber;
          const showPrice =
            pricingVisible &&
            typeof plot.totalPrice === 'number' &&
            Number.isFinite(plot.totalPrice);

          return (
            <article
              key={plot.plotNumber}
              onClick={() => onSelectPlot(plot.plotNumber)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlot(plot.plotNumber);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`Plot ${plot.plotNumber}, ${plot.areaSqYd.toFixed(2)} sq yd, ${plot.status}`}
              className={`bg-white rounded-xl border p-4 flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
                isSelected
                  ? 'border-[#C4A46B] ring-1 ring-[#C4A46B]/60'
                  : 'border-[#173B29]/12 hover:border-[#173B29]/35'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="text-[11px] text-[#85877F]">{plot.zone}</div>
                    <h3 className="font-display text-2xl sm:text-3xl text-[#173B29] tabular-nums leading-none mt-1">
                      Plot #{plot.plotNumber}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className="text-[11px] font-bold tracking-wider"
                      style={{
                        color:
                          plot.status === 'sold'
                            ? '#B91C1C'
                            : plot.status === 'reserved'
                              ? '#B45309'
                              : '#173B29',
                      }}
                    >
                      {plot.status.toUpperCase()}
                    </span>
                    <div className="text-[11px] text-[#85877F] mt-0.5 flex items-center justify-end gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block border border-black/10 shrink-0"
                        style={{ backgroundColor: plot.displayColor }}
                      />
                      <span className="truncate max-w-[120px]">{plot.displayColorLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs sm:text-sm py-2.5 border-t border-b border-[#173B29]/10 tabular-nums">
                  <div>
                    <span className="text-[11px] text-[#85877F] block">Brochure Area</span>
                    <strong className="text-[#173B29]">
                      {plot.areaSqYd.toFixed(2)} Sq. Yds.
                    </strong>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-[#85877F] block">Road Width</span>
                    <strong className="text-[#343A35]">{plot.roadWidthMtr} mtr</strong>
                  </div>
                </div>

                {showPrice && (
                  <div className="pt-2.5 flex items-baseline justify-between">
                    <span className="text-xs text-[#85877F]">Total Price</span>
                    <span className="font-display text-lg text-[#173B29] tabular-nums">
                      {formatINR(plot.totalPrice!)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 mt-3.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onLocateOnMap(plot.plotNumber);
                  }}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>View on Map</span>
                </button>
                <button
                  type="button"
                  disabled={plot.status === 'sold'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEnquirePlot(plot.plotNumber);
                  }}
                  className={`flex-1 min-h-[42px] px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    plot.status === 'sold'
                      ? 'bg-[#ECE9D8] text-[#85877F] cursor-not-allowed'
                      : 'bg-[#173B29] text-white hover:bg-[#092B1B] cursor-pointer'
                  }`}
                >
                  {plot.status === 'sold' ? 'Sold Out' : 'Enquire'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[40px] inline-flex items-center gap-1 px-4 text-xs font-semibold text-[#173B29] bg-white border border-[#173B29]/20 rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="text-xs font-medium text-[#343A35] tabular-nums px-1">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[40px] inline-flex items-center gap-1 px-4 text-xs font-semibold text-[#173B29] bg-white border border-[#173B29]/20 rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
