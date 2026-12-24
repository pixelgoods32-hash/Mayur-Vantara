import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { MASTER_PLAN_ZONES } from '../shared/masterPlanLayout.ts';
import type { PlotColorOption, PlotStatus, PublicPlotRecord } from '../shared/types.ts';
import { formatINR } from '../lib/api.ts';

interface PlotExplorerSectionProps {
  plots: PublicPlotRecord[];
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  onViewOnPlan: (plotNumber: number) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onSelectPlot: (plotNumber: number) => void;
}

const PAGE_SIZE = 18;

export const PlotExplorerSection: React.FC<PlotExplorerSectionProps> = ({
  plots,
  plotColors,
  pricingVisible,
  onViewOnPlan,
  onEnquirePlot,
  onSelectPlot,
}) => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | PlotStatus>('all');
  const [zone, setZone] = useState('all');
  const [colorKey, setColorKey] = useState('all');
  const [areaBucket, setAreaBucket] = useState<'all' | 'under150' | '150to250' | '250to450' | 'over450'>('all');
  const [maxBudgetLakhs, setMaxBudgetLakhs] = useState('');
  const [sortBy, setSortBy] = useState<'plot_asc' | 'plot_desc' | 'area_asc' | 'area_desc' | 'price_asc' | 'price_desc'>('plot_asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    let list = [...plots];
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (q) {
      list = list.filter(
        (p) =>
          String(p.plotNumber).includes(q) ||
          p.zone.toLowerCase().includes(q) ||
          p.displayColorLabel.toLowerCase().includes(q)
      );
    }
    if (status !== 'all') list = list.filter((p) => p.status === status);
    if (zone !== 'all') list = list.filter((p) => p.zone === zone);
    if (colorKey !== 'all') list = list.filter((p) => p.colorKey === colorKey && p.status === 'available');

    if (areaBucket === 'under150') list = list.filter((p) => p.areaSqYd < 150);
    else if (areaBucket === '150to250') list = list.filter((p) => p.areaSqYd >= 150 && p.areaSqYd <= 250);
    else if (areaBucket === '250to450') list = list.filter((p) => p.areaSqYd > 250 && p.areaSqYd <= 450);
    else if (areaBucket === 'over450') list = list.filter((p) => p.areaSqYd > 450);

    if (pricingVisible && maxBudgetLakhs) {
      const cap = Number(maxBudgetLakhs) * 100_000;
      if (Number.isFinite(cap) && cap > 0) {
        list = list.filter((p) => typeof p.totalPrice === 'number' && p.totalPrice <= cap);
      }
    }

    switch (sortBy) {
      case 'plot_desc':
        list.sort((a, b) => b.plotNumber - a.plotNumber);
        break;
      case 'area_asc':
        list.sort((a, b) => a.areaSqYd - b.areaSqYd || a.plotNumber - b.plotNumber);
        break;
      case 'area_desc':
        list.sort((a, b) => b.areaSqYd - a.areaSqYd || a.plotNumber - b.plotNumber);
        break;
      case 'price_asc':
        if (pricingVisible) list.sort((a, b) => (a.totalPrice ?? Infinity) - (b.totalPrice ?? Infinity));
        else list.sort((a, b) => a.plotNumber - b.plotNumber);
        break;
      case 'price_desc':
        if (pricingVisible) list.sort((a, b) => (b.totalPrice ?? -1) - (a.totalPrice ?? -1));
        else list.sort((a, b) => a.plotNumber - b.plotNumber);
        break;
      default:
        list.sort((a, b) => a.plotNumber - b.plotNumber);
    }

    return list;
  }, [plots, search, status, zone, colorKey, areaBucket, maxBudgetLakhs, sortBy, pricingVisible]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetFilters = () => {
    setSearch('');
    setStatus('all');
    setZone('all');
    setColorKey('all');
    setAreaBucket('all');
    setMaxBudgetLakhs('');
    setSortBy('plot_asc');
    setPage(1);
  };

  return (
    <section id="plots" className="bg-[#F7F5EC] py-14 sm:py-20 border-b border-[#343A35]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 mb-8 sm:mb-10">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-2">
              Plot Inventory Discovery
            </p>
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.75rem)] text-[#173B29]">
              Explore 852 Residential Plots
            </h2>
          </div>
          <div className="text-xs sm:text-sm text-[#85877F] tabular-nums">
            Showing <strong className="text-[#173B29]">{filtered.length}</strong> of {plots.length}{' '}
            verified plots
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-[#173B29]/15 p-4 sm:p-5 mb-6 sm:mb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-3.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-[#85877F] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search plot number or sector..."
                className="w-full pl-10 pr-3 py-2.5 text-base sm:text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
              />
            </div>

            <select
              aria-label="Filter by availability"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'all' | PlotStatus);
                setPage(1);
              }}
              className="py-2.5 px-3 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            >
              <option value="all">All Statuses</option>
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="sold">Sold</option>
            </select>

            <select
              aria-label="Filter by area"
              value={areaBucket}
              onChange={(e) => {
                setAreaBucket(e.target.value as typeof areaBucket);
                setPage(1);
              }}
              className="py-2.5 px-3 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            >
              <option value="all">All Areas (Sq. Yd.)</option>
              <option value="under150">Under 150 sq. yd.</option>
              <option value="150to250">150 – 250 sq. yd.</option>
              <option value="250to450">250 – 450 sq. yd.</option>
              <option value="over450">450+ sq. yd. Estate</option>
            </select>

            <select
              aria-label="Filter by sector"
              value={zone}
              onChange={(e) => {
                setZone(e.target.value);
                setPage(1);
              }}
              className="py-2.5 px-3 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            >
              <option value="all">All Sectors</option>
              {MASTER_PLAN_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort plots"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="py-2.5 px-3 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            >
              <option value="plot_asc">Plot No. (Low → High)</option>
              <option value="plot_desc">Plot No. (High → Low)</option>
              <option value="area_asc">Area (Small → Large)</option>
              <option value="area_desc">Area (Large → Small)</option>
              {pricingVisible && <option value="price_asc">Price (Low → High)</option>}
              {pricingVisible && <option value="price_desc">Price (High → Low)</option>}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3.5 border-t border-[#173B29]/10">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#85877F]">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Category:</span>
              </div>
              <select
                aria-label="Filter by plot category color"
                value={colorKey}
                onChange={(e) => {
                  setColorKey(e.target.value);
                  setPage(1);
                }}
                className="py-1.5 px-2.5 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
              >
                <option value="all">All Categories</option>
                {plotColors.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>

              {pricingVisible && (
                <input
                  type="number"
                  min={1}
                  placeholder="Max budget (₹ Lakhs)"
                  value={maxBudgetLakhs}
                  onChange={(e) => {
                    setMaxBudgetLakhs(e.target.value);
                    setPage(1);
                  }}
                  className="w-40 py-1.5 px-2.5 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                />
              )}
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#173B29] hover:text-[#587B3F] underline underline-offset-4 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        </div>

        {/* Plot Grid */}
        {pageItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {pageItems.map((plot) => (
              <article
                key={plot.plotNumber}
                onClick={() => onSelectPlot(plot.plotNumber)}
                className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-5 flex flex-col justify-between hover:border-[#173B29]/40 transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="text-xs text-[#85877F]">{plot.zone}</div>
                      <h3 className="font-display text-3xl text-[#173B29] tabular-nums leading-none mt-1">
                        Plot #{plot.plotNumber}
                      </h3>
                    </div>
                    <div className="text-right">
                      <span
                        className="text-xs font-bold tracking-wide"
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
                          className="w-2 h-2 rounded-full inline-block"
                          style={{ backgroundColor: plot.displayColor }}
                        />
                        <span>{plot.displayColorLabel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-sm py-3 border-t border-b border-[#173B29]/10 tabular-nums">
                    <div>
                      <span className="text-xs text-[#85877F] block">Brochure Area</span>
                      <strong className="text-[#173B29]">{plot.areaSqYd.toFixed(2)} Sq. Yds.</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#85877F] block">Road Width</span>
                      <strong className="text-[#343A35]">{plot.roadWidthMtr} mtr</strong>
                    </div>
                  </div>

                  {pricingVisible && typeof plot.totalPrice === 'number' && (
                    <div className="pt-3 flex items-baseline justify-between">
                      <span className="text-xs text-[#85877F]">Price</span>
                      <span className="font-display text-xl text-[#173B29] tabular-nums">
                        {formatINR(plot.totalPrice)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 mt-4 sm:mt-5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewOnPlan(plot.plotNumber);
                    }}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>View on Plan</span>
                  </button>
                  <button
                    type="button"
                    disabled={plot.status === 'sold'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEnquirePlot(plot.plotNumber);
                    }}
                    className={`flex-1 min-h-[42px] py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      plot.status === 'sold'
                        ? 'bg-[#ECE9D8] text-[#85877F] cursor-not-allowed'
                        : 'bg-[#173B29] text-white hover:bg-[#092B1B] cursor-pointer'
                    }`}
                  >
                    {plot.status === 'sold' ? 'Sold Out' : 'Enquire'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-[#173B29]/12 py-14 text-center">
            <p className="text-sm text-[#85877F] mb-3">
              No plots match your selected filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#173B29] rounded cursor-pointer"
            >
              Clear All Filters
            </button>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-10 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-[#173B29] bg-white border border-[#173B29]/20 rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <span className="text-xs font-medium text-[#343A35] tabular-nums px-2">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-[#173B29] bg-white border border-[#173B29]/20 rounded-lg disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
