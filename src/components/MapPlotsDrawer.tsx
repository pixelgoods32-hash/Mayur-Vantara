import React, { useMemo, useState } from 'react';
import {
  Compass,
  Filter,
  List,
  MapPin,
  RotateCcw,
  Search,
  Star,
  Table2,
  X,
} from 'lucide-react';
import type {
  PlotColorOption,
  PlotStatus,
  PublicPlotRecord,
  PublicProjectRecord,
} from '../shared/types.ts';
import { formatINR } from '../lib/api.ts';
import {
  countActivePlotFilters,
  filterAndSortPlots,
  summarizePlotAvailability,
  type PlotFilterCriteria,
} from '../lib/plotFilter.ts';
import { AreaStatementView } from './AreaStatementView.tsx';
import { BrochurePlanView } from './BrochurePlanView.tsx';

export type DrawerTab = 'plots' | 'areas' | 'brochure';

export interface MapPlotsDrawerProps {
  open: boolean;
  onClose: () => void;
  activeProject: PublicProjectRecord;
  isCanonical: boolean;
  plots: PublicPlotRecord[];
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  criteria: PlotFilterCriteria;
  onCriteriaChange: (next: PlotFilterCriteria) => void;
  onResetCriteria: () => void;
  selectedPlotNumber: number | null;
  onLocatePlot: (plotNumber: number) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onBookVisitPlot: (plotNumber: number) => void;
  onRegisterInterest: (projectName: string) => void;
  loading: boolean;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
}

const STATUS_OPTIONS: { value: 'all' | PlotStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'sold', label: 'Sold' },
];

export const MapPlotsDrawer: React.FC<MapPlotsDrawerProps> = ({
  open,
  onClose,
  activeProject,
  isCanonical,
  plots,
  plotColors,
  pricingVisible,
  criteria,
  onCriteriaChange,
  onResetCriteria,
  selectedPlotNumber,
  onLocatePlot,
  onEnquirePlot,
  onBookVisitPlot,
  onRegisterInterest,
  loading,
  activeTab,
  onTabChange,
}) => {
  const [showFilters, setShowFilters] = useState(false);

  const safePlots = useMemo(() => (Array.isArray(plots) ? plots : []), [plots]);
  const safePlotColors = useMemo(
    () => (Array.isArray(plotColors) ? plotColors : []),
    [plotColors]
  );

  const stats = useMemo(() => summarizePlotAvailability(safePlots), [safePlots]);
  const activeFilterCount = useMemo(
    () => countActivePlotFilters(criteria, pricingVisible),
    [criteria, pricingVisible]
  );
  const filteredPlots = useMemo(
    () => filterAndSortPlots(safePlots, criteria, pricingVisible),
    [safePlots, criteria, pricingVisible]
  );
  const selectedPlot = useMemo(
    () =>
      selectedPlotNumber !== null
        ? safePlots.find((p) => p.plotNumber === selectedPlotNumber) ?? null
        : null,
    [safePlots, selectedPlotNumber]
  );

  const zones = useMemo(() => {
    const s = new Set<string>();
    for (const p of safePlots) {
      if (p && p.zone) s.add(p.zone);
    }
    return Array.from(s).sort();
  }, [safePlots]);

  if (!open) return null;

  const showPrice =
    pricingVisible &&
    selectedPlot !== null &&
    typeof selectedPlot.totalPrice === 'number' &&
    Number.isFinite(selectedPlot.totalPrice);

  const visibleList = filteredPlots.slice(0, 120);

  return (
    <aside
      aria-label="Project plots and master plan information"
      className="
        fixed lg:absolute bottom-0 left-0 right-0 lg:left-auto lg:top-0 lg:bottom-0 lg:right-0
        z-[45] lg:z-30
        w-full lg:w-[376px] max-h-[72vh] lg:max-h-none
        bg-[#F7F5EC]/98 backdrop-blur-md
        border-t lg:border-t-0 lg:border-l border-[#173B29]/18
        shadow-2xl lg:shadow-xl
        rounded-t-2xl lg:rounded-none
        flex flex-col overflow-hidden
      "
    >
      {/* Mobile drag grabber */}
      <div className="lg:hidden flex justify-center pt-2 pb-1 shrink-0">
        <div className="w-10 h-1 rounded-full bg-[#173B29]/20" />
      </div>

      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-[#173B29]/12 bg-white/85 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#587B3F] truncate">
            {activeProject.status === 'live' ? 'Live Master Plan' : 'Upcoming Project'}
          </div>
          <h3 className="font-display text-xl text-[#173B29] leading-tight truncate">
            {activeProject.name}
          </h3>
          <div className="text-[11px] text-[#85877F] flex items-center gap-1 mt-0.5 truncate">
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="truncate">{activeProject.regionLabel}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close plots drawer"
          className="p-1.5 rounded-lg text-[#85877F] hover:text-[#173B29] hover:bg-[#ECE9D8] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Drawer Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#ECE9D8]/80 border-b border-[#173B29]/12 shrink-0">
        <button
          type="button"
          onClick={() => onTabChange('plots')}
          className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
            activeTab === 'plots'
              ? 'bg-[#173B29] text-white'
              : 'text-[#343A35] hover:bg-white/70'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span>Plots ({safePlots.length})</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('areas')}
          className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
            activeTab === 'areas'
              ? 'bg-[#173B29] text-white'
              : 'text-[#343A35] hover:bg-white/70'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>Areas</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('brochure')}
          className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
            activeTab === 'brochure'
              ? 'bg-[#173B29] text-white'
              : 'text-[#343A35] hover:bg-white/70'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>Brochure</span>
        </button>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'plots' && (
          <div className="p-3.5 space-y-3">
            {/* Compact Status Breakdown */}
            <div className="grid grid-cols-3 gap-2 text-center bg-white rounded-lg border border-[#173B29]/12 p-2.5">
              <div>
                <div className="text-[10px] font-semibold text-[#587B3F] uppercase tracking-wider">
                  Available
                </div>
                <div className="font-display text-lg text-[#173B29] tabular-nums leading-tight">
                  {stats.available}
                </div>
              </div>
              <div className="border-x border-[#173B29]/10">
                <div className="text-[10px] font-semibold text-[#B45309] uppercase tracking-wider">
                  Reserved
                </div>
                <div className="font-display text-lg text-[#B45309] tabular-nums leading-tight">
                  {stats.reserved}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-[#B91C1C] uppercase tracking-wider">
                  Sold
                </div>
                <div className="font-display text-lg text-[#B91C1C] tabular-nums leading-tight">
                  {stats.sold}
                </div>
              </div>
            </div>

            {/* Selected Plot Quick Card */}
            {selectedPlot && (
              <div className="bg-white rounded-xl border border-[#C4A46B] shadow-sm p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#85877F]">
                      Selected Plot
                    </span>
                    <div className="font-display text-2xl text-[#173B29] tabular-nums leading-none mt-0.5">
                      #{selectedPlot.plotNumber}
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className="text-[11px] font-bold tracking-wider"
                      style={{
                        color:
                          selectedPlot.status === 'sold'
                            ? '#B91C1C'
                            : selectedPlot.status === 'reserved'
                              ? '#B45309'
                              : '#173B29',
                      }}
                    >
                      {selectedPlot.status.toUpperCase()}
                    </span>
                    <div className="text-[10px] text-[#85877F] flex items-center justify-end gap-1 mt-0.5">
                      <span
                        className="w-2 h-2 rounded-full border border-black/15"
                        style={{ backgroundColor: selectedPlot.displayColor }}
                      />
                      <span>{selectedPlot.displayColorLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-1 border-t border-[#173B29]/10">
                  <div className="text-[#85877F]">Area</div>
                  <div className="text-right font-semibold text-[#173B29] tabular-nums">
                    {selectedPlot.areaSqYd.toFixed(2)} Sq. Yds.
                  </div>
                  <div className="text-[#85877F]">Zone / Block</div>
                  <div className="text-right font-medium text-[#343A35] truncate">
                    {selectedPlot.zone}
                  </div>
                  <div className="text-[#85877F]">Road Frontage</div>
                  <div className="text-right font-medium text-[#343A35] tabular-nums">
                    {selectedPlot.roadWidthMtr} mtr
                  </div>
                  {showPrice && (
                    <>
                      <div className="text-[#85877F]">Total Price</div>
                      <div className="text-right font-semibold text-[#173B29] tabular-nums">
                        {formatINR(selectedPlot.totalPrice!)}
                      </div>
                    </>
                  )}
                </div>

                {selectedPlot.status === 'sold' ? (
                  <div className="text-[11px] text-[#991B1B] bg-[#FEF2F2] border border-[#DC2626]/20 rounded-md px-2.5 py-2">
                    This plot is sold. Choose an available plot to enquire.
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onEnquirePlot(selectedPlot.plotNumber)}
                      className="flex-1 min-h-[36px] text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer transition-colors"
                    >
                      Enquire
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookVisitPlot(selectedPlot.plotNumber)}
                      className="flex-1 min-h-[36px] text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg cursor-pointer transition-colors"
                    >
                      Book Visit
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Search & Filter Toggle */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#85877F] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={criteria.search}
                    onChange={(e) =>
                      onCriteriaChange({ ...criteria, search: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const n = Number(criteria.search.replace(/[^0-9]/g, ''));
                        if (Number.isInteger(n) && n > 0 && safePlots.some((p) => p.plotNumber === n)) {
                          onLocatePlot(n);
                        }
                      }
                    }}
                    placeholder="Search plot # or zone..."
                    className="w-full min-h-[36px] pl-8 pr-2.5 text-xs bg-white border border-[#173B29]/20 rounded-lg text-[#173B29] placeholder:text-[#85877F] focus:outline-none focus:ring-2 focus:ring-[#173B29]/30"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  aria-expanded={showFilters}
                  className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    showFilters || activeFilterCount > 0
                      ? 'bg-[#173B29] text-white border-[#173B29]'
                      : 'bg-white text-[#173B29] border-[#173B29]/20 hover:bg-[#ECE9D8]'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  {activeFilterCount > 0 && <span className="tabular-nums">{activeFilterCount}</span>}
                </button>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetCriteria}
                    title="Reset filters"
                    className="min-h-[36px] px-2 text-xs text-[#85877F] hover:text-[#173B29] bg-white border border-[#173B29]/15 rounded-lg cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Quick status chips */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onCriteriaChange({ ...criteria, status: opt.value })}
                    className={`min-h-[28px] px-2.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      criteria.status === opt.value
                        ? 'bg-[#173B29] text-white border-[#173B29]'
                        : 'bg-white text-[#343A35] border-[#173B29]/15 hover:bg-[#ECE9D8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {showFilters && (
                <div className="p-2.5 bg-white rounded-lg border border-[#173B29]/15 space-y-2.5 text-xs">
                  {zones.length > 0 && (
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#85877F]">
                        Sector / Zone
                      </span>
                      <select
                        value={criteria.zone}
                        onChange={(e) => onCriteriaChange({ ...criteria, zone: e.target.value })}
                        className="mt-1 w-full min-h-[34px] px-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-md text-[#173B29]"
                      >
                        <option value="all">All zones</option>
                        {zones.map((z) => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#85877F]">
                      Plot Category Color
                    </span>
                    <select
                      value={criteria.colorKey}
                      onChange={(e) => onCriteriaChange({ ...criteria, colorKey: e.target.value })}
                      className="mt-1 w-full min-h-[34px] px-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded-md text-[#173B29]"
                    >
                      <option value="all">All categories</option>
                      {safePlotColors.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs text-[#343A35] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={criteria.premiumOnly}
                      onChange={(e) =>
                        onCriteriaChange({ ...criteria, premiumOnly: e.target.checked })
                      }
                      className="rounded border-[#173B29]/30 text-[#173B29]"
                    />
                    <span>Premium / Corner plots only</span>
                  </label>
                </div>
              )}
            </div>

            {/* Plot Results List */}
            {loading ? (
              <div className="py-8 text-center text-xs text-[#85877F]">Loading plot inventory…</div>
            ) : safePlots.length === 0 ? (
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 text-center space-y-2.5">
                <p className="text-xs text-[#343A35]/85 leading-relaxed">
                  Plot inventory for <strong>{activeProject.name}</strong> has not been published yet.
                </p>
                <button
                  type="button"
                  onClick={() => onRegisterInterest(activeProject.name)}
                  className="min-h-[36px] px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer"
                >
                  Register Interest
                </button>
              </div>
            ) : filteredPlots.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#85877F] space-y-2">
                <p>No plots match your current filter.</p>
                <button
                  type="button"
                  onClick={onResetCriteria}
                  className="text-[#173B29] font-semibold underline cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#85877F] flex items-center justify-between px-0.5">
                  <span>
                    Showing <strong className="text-[#173B29] tabular-nums">{visibleList.length}</strong> of{' '}
                    <span className="tabular-nums">{filteredPlots.length}</span> matches
                  </span>
                  {isCanonical && <span>Tap to zoom</span>}
                </div>

                <div className="space-y-1.5">
                  {visibleList.map((plot) => {
                    const isSelected = selectedPlotNumber === plot.plotNumber;
                    return (
                      <button
                        key={plot.plotNumber}
                        type="button"
                        onClick={() => onLocatePlot(plot.plotNumber)}
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-[#173B29] text-white border-[#C4A46B]'
                            : 'bg-white text-[#343A35] border-[#173B29]/12 hover:border-[#173B29]/40 hover:bg-[#ECE9D8]/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: plot.displayColor }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold tabular-nums flex items-center gap-1">
                              <span>Plot #{plot.plotNumber}</span>
                              {plot.isPremium && (
                                <Star
                                  className={`w-3 h-3 shrink-0 ${
                                    isSelected ? 'text-[#C4A46B]' : 'text-[#587B3F]'
                                  }`}
                                />
                              )}
                            </div>
                            <div
                              className={`text-[10px] truncate ${
                                isSelected ? 'text-white/75' : 'text-[#85877F]'
                              }`}
                            >
                              {plot.zone} · {plot.roadWidthMtr}m road
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-semibold tabular-nums">
                            {plot.areaSqYd.toFixed(0)} sq.yd
                          </div>
                          <div
                            className={`text-[10px] font-semibold uppercase tracking-wider ${
                              isSelected
                                ? 'text-[#C4A46B]'
                                : plot.status === 'sold'
                                  ? 'text-[#B91C1C]'
                                  : plot.status === 'reserved'
                                    ? 'text-[#B45309]'
                                    : 'text-[#587B3F]'
                            }`}
                          >
                            {plot.status}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {filteredPlots.length > visibleList.length && (
                    <p className="text-[10px] text-center text-[#85877F] py-1">
                      Refine search or filters to view the remaining{' '}
                      {filteredPlots.length - visibleList.length} plots.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'areas' && (
          <div className="p-3">
            {isCanonical ? (
              <AreaStatementView
                plots={safePlots}
                searchQuery={criteria.search}
                onSelectPlotNumber={(num) => {
                  onLocatePlot(num);
                  onTabChange('plots');
                }}
                loading={loading}
              />
            ) : (
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 space-y-2 text-xs">
                <h4 className="font-display text-lg text-[#173B29]">Area Statement</h4>
                {safePlots.length === 0 ? (
                  <p className="text-[#85877F]">
                    No plot area schedule has been added for {activeProject.name} yet.
                  </p>
                ) : (
                  <p className="text-[#343A35]">
                    {safePlots.length} plots registered totaling{' '}
                    <strong className="tabular-nums">
                      {safePlots.reduce((sum, p) => sum + p.areaSqYd, 0).toFixed(0)} Sq. Yds.
                    </strong>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'brochure' && (
          <div className="p-3">
            {isCanonical ? (
              <BrochurePlanView />
            ) : activeProject.planImageUrl ? (
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-3 space-y-2">
                <h4 className="font-display text-lg text-[#173B29]">Uploaded 2D Master Plan</h4>
                <img
                  src={activeProject.planImageUrl}
                  alt={`${activeProject.name} 2D master plan`}
                  className="w-full rounded-lg border border-[#173B29]/10 object-contain bg-[#F7F5EC]"
                />
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 text-xs text-[#85877F]">
                No brochure plate has been uploaded for {activeProject.name} yet.
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
