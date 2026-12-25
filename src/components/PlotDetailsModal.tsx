import React, { useEffect } from 'react';
import { Calendar, MapPin, Send, Star, X } from 'lucide-react';
import type { PublicPlotRecord } from '../shared/types.ts';
import { formatINR } from '../lib/api.ts';

interface PlotDetailsModalProps {
  plot: PublicPlotRecord | null;
  pricingVisible: boolean;
  onClose: () => void;
  onViewOnPlan?: (plotNumber: number) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onBookVisitPlot: (plotNumber: number) => void;
  showViewOnPlan?: boolean;
}

export const PlotDetailsModal: React.FC<PlotDetailsModalProps> = ({
  plot,
  pricingVisible,
  onClose,
  onViewOnPlan,
  onEnquirePlot,
  onBookVisitPlot,
  showViewOnPlan = false,
}) => {
  // Close on Escape and lock background scroll while popup is open
  useEffect(() => {
    if (!plot) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [plot, onClose]);

  if (!plot) return null;

  const statusColor =
    plot.status === 'sold'
      ? '#B91C1C'
      : plot.status === 'reserved'
        ? '#B45309'
        : '#173B29';

  const statusBg =
    plot.status === 'sold'
      ? '#FEF2F2'
      : plot.status === 'reserved'
        ? '#FFFBEB'
        : '#ECFDF5';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#092B1B]/65 sm:p-6 animate-mv-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plot-popup-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white text-[#343A35] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-[#173B29]/15 max-h-[88dvh] flex flex-col overflow-hidden animate-mv-sheet"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile sheet drag handle visual cue */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#173B29]/20" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-[#173B29]/12 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#85877F]">
                Selected Plot
              </span>
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider"
                style={{ color: statusColor, backgroundColor: statusBg }}
              >
                {plot.status.toUpperCase()}
              </span>
            </div>
            <h3
              id="plot-popup-title"
              className="font-display text-3xl sm:text-4xl text-[#173B29] tabular-nums leading-tight mt-1"
            >
              Plot #{plot.plotNumber}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-[#85877F] mt-1">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                style={{ backgroundColor: plot.displayColor }}
              />
              <span className="truncate">{plot.displayColorLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close plot details"
            className="w-10 h-10 -mr-1.5 flex items-center justify-center rounded-full text-[#343A35] hover:bg-[#ECE9D8] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="px-5 sm:px-6 py-4 overflow-y-auto flex-1">
          {/* Primary Area Highlight Strip */}
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F7F5EC] border border-[#173B29]/10 mb-4">
            <div>
              <div className="text-[11px] text-[#85877F]">Brochure Area</div>
              <div className="font-display text-2xl text-[#173B29] tabular-nums leading-tight mt-0.5">
                {plot.areaSqYd.toFixed(2)}
                <span className="font-sans text-xs font-medium text-[#85877F] ml-1">Sq. Yds.</span>
              </div>
            </div>
            <div className="border-l border-[#173B29]/12 pl-3">
              <div className="text-[11px] text-[#85877F]">Adjoining Road</div>
              <div className="font-display text-2xl text-[#173B29] tabular-nums leading-tight mt-0.5">
                {plot.roadWidthMtr}
                <span className="font-sans text-xs font-medium text-[#85877F] ml-1">mtr</span>
              </div>
            </div>
          </div>

          <dl className="divide-y divide-[#173B29]/10 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#85877F]">Sector / Block</dt>
              <dd className="font-medium text-[#343A35] text-right">{plot.zone}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-[#85877F]">Dimensions</dt>
              <dd className="font-medium text-[#343A35] text-right">{plot.dimensionsLabel}</dd>
            </div>
            {plot.isPremium && (
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[#85877F]">Category</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-[#587B3F] text-right">
                  <Star className="w-3.5 h-3.5 shrink-0" />
                  <span>Premium Corner / Wide Access</span>
                </dd>
              </div>
            )}
            {pricingVisible && typeof plot.totalPrice === 'number' && (
              <>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-[#85877F]">Rate / Sq. Yd.</dt>
                  <dd className="font-medium text-[#343A35] tabular-nums">
                    {formatINR(plot.pricePerSqYd || 0)}
                  </dd>
                </div>
                <div className="py-3 flex items-center justify-between gap-3">
                  <dt className="text-[#85877F] font-medium">Total Plot Price</dt>
                  <dd className="font-display text-2xl text-[#173B29] tabular-nums">
                    {formatINR(plot.totalPrice)}
                  </dd>
                </div>
              </>
            )}
          </dl>

          <p className="text-[11px] text-[#85877F] leading-relaxed mt-3 pt-3 border-t border-[#173B29]/10">
            Brochure-stated area includes undivided proportionate share in common roads &amp; plots.
            Graphical presentation only.
          </p>
        </div>

        {/* Sticky Footer Actions (safe-area friendly on iOS/Android) */}
        <div className="px-5 sm:px-6 pt-3 pb-[max(1.1rem,env(safe-area-inset-bottom))] bg-[#F7F5EC]/70 border-t border-[#173B29]/12 space-y-2.5 shrink-0">
          {plot.status === 'sold' ? (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B] leading-relaxed">
              This plot is marked <strong>Sold</strong>. Enquiries are closed for sold inventory.
              Please select another available or reserved plot.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEnquirePlot(plot.plotNumber);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>Enquire Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBookVisitPlot(plot.plotNumber);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Book Site Visit</span>
              </button>
            </div>
          )}

          {showViewOnPlan && onViewOnPlan && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onViewOnPlan(plot.plotNumber);
              }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#173B29] bg-white border border-[#173B29]/20 hover:bg-[#ECE9D8]/60 rounded-lg transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Locate Plot #{plot.plotNumber} on Master Plan</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
