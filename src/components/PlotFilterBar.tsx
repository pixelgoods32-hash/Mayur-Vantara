import React, { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { MASTER_PLAN_ZONES } from '../shared/masterPlanLayout.ts';
import type { PlotColorOption, PlotStatus } from '../shared/types.ts';
import {
  applyQuickPlotFilter,
  countActivePlotFilters,
  type PlotAreaBucket,
  type PlotFilterCriteria,
  type PlotQuickFilterId,
  type PlotSortOption,
} from '../lib/plotFilter.ts';

export interface PlotFilterBarProps {
  criteria: PlotFilterCriteria;
  onChange: (next: PlotFilterCriteria) => void;
  onReset: () => void;
  onLocatePlotNumber?: (plotNumber: number) => void;
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  stats: {
    total: number;
    available: number;
    reserved: number;
    sold: number;
  };
  matchedCount: number;
  showSort?: boolean;
}

const QUICK_FILTERS: { id: PlotQuickFilterId; label: string }[] = [
  { id: 'all', label: 'All Plots' },
  { id: 'available', label: 'Available' },
  { id: 'premium', label: 'Premium' },
  { id: 'estate450', label: '450+ Sq. Yd.' },
  { id: 'road12m', label: '12m Road' },
];

function getActiveQuickFilter(criteria: PlotFilterCriteria): PlotQuickFilterId | null {
  if (
    criteria.status === 'all' &&
    criteria.zone === 'all' &&
    criteria.colorKey === 'all' &&
    criteria.areaBucket === 'all' &&
    criteria.roadWidthMtr === 'all' &&
    !criteria.premiumOnly &&
    !criteria.maxBudgetLakhs.trim()
  ) {
    return 'all';
  }
  if (
    criteria.status === 'available' &&
    criteria.zone === 'all' &&
    criteria.colorKey === 'all' &&
    criteria.areaBucket === 'all' &&
    criteria.roadWidthMtr === 'all' &&
    !criteria.premiumOnly &&
    !criteria.maxBudgetLakhs.trim()
  ) {
    return 'available';
  }
  if (
    criteria.premiumOnly &&
    criteria.status === 'all' &&
    criteria.zone === 'all' &&
    criteria.colorKey === 'all' &&
    criteria.areaBucket === 'all' &&
    criteria.roadWidthMtr === 'all' &&
    !criteria.maxBudgetLakhs.trim()
  ) {
    return 'premium';
  }
  if (
    criteria.areaBucket === 'over450' &&
    criteria.status === 'all' &&
    criteria.zone === 'all' &&
    criteria.colorKey === 'all' &&
    criteria.roadWidthMtr === 'all' &&
    !criteria.premiumOnly &&
    !criteria.maxBudgetLakhs.trim()
  ) {
    return 'estate450';
  }
  if (
    criteria.roadWidthMtr === 12 &&
    criteria.status === 'all' &&
    criteria.zone === 'all' &&
    criteria.colorKey === 'all' &&
    criteria.areaBucket === 'all' &&
    !criteria.premiumOnly &&
    !criteria.maxBudgetLakhs.trim()
  ) {
    return 'road12m';
  }
  return null;
}

export const PlotFilterBar: React.FC<PlotFilterBarProps> = ({
  criteria,
  onChange,
  onReset,
  onLocatePlotNumber,
  plotColors,
  pricingVisible,
  stats,
  matchedCount,
  showSort = true,
}) => {
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const activeFilterCount = countActivePlotFilters(criteria, pricingVisible);
  const activeQuick = getActiveQuickFilter(criteria);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(criteria.search.trim().replace(/^#/, ''));
    if (onLocatePlotNumber && Number.isInteger(numeric) && numeric >= 1 && numeric <= 852) {
      onLocatePlotNumber(numeric);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#173B29]/15 p-3 sm:p-4 space-y-3">
      {/* Row 1: Search at top + Locate + Mobile Filter Toggle + Result count */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#85877F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={criteria.search}
              onChange={(e) => onChange({ ...criteria, search: e.target.value })}
              placeholder="Search plot # (1–852), sector, or category..."
              aria-label="Search plots by number, sector, or category"
              className="w-full min-h-[42px] pl-9 pr-8 py-2 text-base sm:text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
            />
            {criteria.search && (
              <button
                type="button"
                onClick={() => onChange({ ...criteria, search: '' })}
                aria-label="Clear search"
                className="w-7 h-7 flex items-center justify-center rounded-full text-[#85877F] hover:text-[#173B29] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {onLocatePlotNumber && (
            <button
              type="submit"
              className="min-h-[42px] px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Locate
            </button>
          )}
        </form>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span className="text-xs text-[#85877F] tabular-nums whitespace-nowrap">
            <strong className="text-[#173B29]">{matchedCount}</strong> / {stats.total} plots
          </span>

          <button
            type="button"
            onClick={() => setFiltersExpanded((prev) => !prev)}
            aria-expanded={filtersExpanded}
            className={`lg:hidden min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filtersExpanded || activeFilterCount > 0
                ? 'bg-[#173B29] text-white border-[#173B29]'
                : 'bg-[#F7F5EC] text-[#173B29] border-[#173B29]/20'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold text-[#173B29] hover:text-[#587B3F] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Quick filter strip (touch scrollable on mobile) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {QUICK_FILTERS.map((qf) => {
          const isActive = activeQuick === qf.id;
          return (
            <button
              key={qf.id}
              type="button"
              onClick={() => onChange(applyQuickPlotFilter(criteria, qf.id))}
              className={`min-h-[34px] px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#173B29] text-white border-[#173B29]'
                  : 'bg-[#F7F5EC] text-[#343A35] border-[#173B29]/12 hover:border-[#173B29]/30'
              }`}
            >
              {qf.id === 'available' ? `Available (${stats.available})` : qf.label}
            </button>
          );
        })}
      </div>

      {/* Row 3: Detailed Filters (collapsible on < lg, always visible on lg+) */}
      <div
        className={`${
          filtersExpanded ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 sm:grid-cols-2 ${
          pricingVisible ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
        } gap-2.5 pt-2.5 border-t border-[#173B29]/10`}
      >
        <select
          aria-label="Filter by availability status"
          value={criteria.status}
          onChange={(e) => onChange({ ...criteria, status: e.target.value as 'all' | PlotStatus })}
          className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
        >
          <option value="all">All Statuses ({stats.total})</option>
          <option value="available">Available ({stats.available})</option>
          <option value="reserved">Reserved ({stats.reserved})</option>
          <option value="sold">Sold ({stats.sold})</option>
        </select>

        <select
          aria-label="Filter by plot area range"
          value={criteria.areaBucket}
          onChange={(e) => onChange({ ...criteria, areaBucket: e.target.value as PlotAreaBucket })}
          className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
        >
          <option value="all">All Areas (Sq. Yds.)</option>
          <option value="under150">Under 150 sq. yd.</option>
          <option value="150to250">150 – 250 sq. yd.</option>
          <option value="250to450">250 – 450 sq. yd.</option>
          <option value="over450">450+ sq. yd. Estate</option>
        </select>

        <select
          aria-label="Filter by sector"
          value={criteria.zone}
          onChange={(e) => onChange({ ...criteria, zone: e.target.value })}
          className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
        >
          <option value="all">All Sectors</option>
          {MASTER_PLAN_ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by plot category"
          value={criteria.colorKey}
          onChange={(e) => onChange({ ...criteria, colorKey: e.target.value })}
          className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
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
            aria-label="Maximum budget in lakhs"
            value={criteria.maxBudgetLakhs}
            onChange={(e) => onChange({ ...criteria, maxBudgetLakhs: e.target.value })}
            className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29] tabular-nums"
          />
        )}

        {showSort && (
          <select
            aria-label="Sort plots"
            value={criteria.sortBy}
            onChange={(e) => onChange({ ...criteria, sortBy: e.target.value as PlotSortOption })}
            className="min-h-[40px] px-3 text-sm sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
          >
            <option value="plot_asc">Plot # (Low → High)</option>
            <option value="plot_desc">Plot # (High → Low)</option>
            <option value="area_asc">Area (Small → Large)</option>
            <option value="area_desc">Area (Large → Small)</option>
            {pricingVisible && <option value="price_asc">Price (Low → High)</option>}
            {pricingVisible && <option value="price_desc">Price (High → Low)</option>}
          </select>
        )}
      </div>
    </div>
  );
};
