import React, { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Compass,
  Layers,
  List,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Star,
  Table2,
} from 'lucide-react';
import type { PlotColorOption, PublicPlotRecord } from '../shared/types.ts';
import { formatINR, type MasterPlanApiPlot } from '../lib/api.ts';
import {
  DEFAULT_PLOT_FILTER,
  filterAndSortPlots,
  getMatchingPlotNumberSet,
  summarizePlotAvailability,
  countActivePlotFilters,
  type PlotFilterCriteria,
} from '../lib/plotFilter.ts';
import { SectionHeading } from './ui/SectionHeading.tsx';
import { PlotFilterBar } from './PlotFilterBar.tsx';
import { MasterPlan2D } from './MasterPlan2D.tsx';
import { BrochurePlanView } from './BrochurePlanView.tsx';
import { PlotListView } from './PlotListView.tsx';
import { AreaStatementView } from './AreaStatementView.tsx';

// Lazy-load Three.js 3D view ONLY when explicitly opened
const LazyMasterPlan3D = lazy(() =>
  import('./MasterPlan3D.tsx').then((mod) => ({ default: mod.MasterPlan3D }))
);

// Lazy-load Leaflet Satellite Project Map ONLY when the visitor selects "Project Map"
const LazyProjectMapView = lazy(() =>
  import('./ProjectMapView.tsx').then((mod) => ({ default: mod.ProjectMapView }))
);

class ThreeDErrorBoundary extends Component<
  { onReturnTo2D: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onReturnTo2D: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-xl border border-[#173B29]/15 h-[420px] sm:h-[540px] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <Box className="w-8 h-8 text-[#85877F]" />
          <h3 className="font-display text-2xl text-[#173B29]">3D View Unavailable</h3>
          <p className="text-sm text-[#85877F] max-w-sm leading-relaxed">
            Your device or browser could not initialize the interactive 3D master plan. The exact
            2D plan contains the same 852 verified plots.
          </p>
          <button
            type="button"
            onClick={this.props.onReturnTo2D}
            className="min-h-[42px] px-5 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
          >
            Return to 2D Plan
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export type DiscoveryViewMode = 'map' | '2d' | 'brochure' | 'list' | 'area' | '3d';

export interface PlotDiscoverySectionProps {
  masterPlanPlots: MasterPlanApiPlot[];
  plots: PublicPlotRecord[];
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  selectedPlotNumber: number | null;
  onSelectPlotOnMap: (plotNumber: number) => void;
  onOpenPlotDetailsModal: (plotNumber: number) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onBookVisitPlot: (plotNumber: number) => void;
  onRegisterProjectInterest?: (projectName: string) => void;
  externalFocusRequest?: { plotNumber: number; nonce: number } | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const VIEW_TABS: { id: DiscoveryViewMode; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'map', label: 'Project Map', shortLabel: 'Map', icon: <MapPin className="w-3.5 h-3.5" /> },
  { id: '2d', label: '2D Plan', shortLabel: '2D Plan', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'brochure', label: 'Brochure Plan', shortLabel: 'Brochure', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'list', label: 'Plot List', shortLabel: 'Plot List', icon: <List className="w-3.5 h-3.5" /> },
  { id: 'area', label: 'Area Statement', shortLabel: 'Areas', icon: <Table2 className="w-3.5 h-3.5" /> },
  { id: '3d', label: '3D Plan', shortLabel: '3D Plan', icon: <Box className="w-3.5 h-3.5" /> },
];

export const PlotDiscoverySection: React.FC<PlotDiscoverySectionProps> = ({
  masterPlanPlots,
  plots,
  plotColors,
  pricingVisible,
  selectedPlotNumber,
  onSelectPlotOnMap,
  onOpenPlotDetailsModal,
  onEnquirePlot,
  onBookVisitPlot,
  onRegisterProjectInterest,
  externalFocusRequest,
  loading,
  error,
  onRetry,
}) => {
  const [viewMode, setViewMode] = useState<DiscoveryViewMode>('map');
  const [criteria, setCriteria] = useState<PlotFilterCriteria>(DEFAULT_PLOT_FILTER);
  const [sidePanelOpen, setSidePanelOpen] = useState(true);
  const [focusRequest, setFocusRequest] = useState<{ plotNumber: number; nonce: number } | null>(
    null
  );

  const lastExternalNonceRef = React.useRef<number | null>(null);
  useEffect(() => {
    if (
      externalFocusRequest &&
      externalFocusRequest.nonce !== lastExternalNonceRef.current
    ) {
      lastExternalNonceRef.current = externalFocusRequest.nonce;
      setViewMode('2d');
      setFocusRequest(externalFocusRequest);
    }
  }, [externalFocusRequest]);

  const safePlots = useMemo(() => (Array.isArray(plots) ? plots : []), [plots]);
  const safeMasterPlanPlots = useMemo(
    () => (Array.isArray(masterPlanPlots) ? masterPlanPlots : []),
    [masterPlanPlots]
  );
  const safePlotColors = useMemo(
    () => (Array.isArray(plotColors) ? plotColors : []),
    [plotColors]
  );

  // Single canonical plot map shared across every view mode
  const plotMap = useMemo(() => {
    const map: Record<number, PublicPlotRecord> = {};
    for (const p of safePlots) map[p.plotNumber] = p;
    return map;
  }, [safePlots]);

  const stats = useMemo(() => summarizePlotAvailability(safePlots), [safePlots]);

  const activeFilterCount = useMemo(
    () => countActivePlotFilters(criteria, pricingVisible),
    [criteria, pricingVisible]
  );

  const filteredListPlots = useMemo(
    () => filterAndSortPlots(safePlots, criteria, pricingVisible),
    [safePlots, criteria, pricingVisible]
  );

  // Used by 2D map to highlight matches and dim non-matches when any filter is active
  const matchingPlotSet = useMemo(() => {
    if (activeFilterCount === 0) return null;
    return getMatchingPlotNumberSet(safeMasterPlanPlots, criteria, pricingVisible);
  }, [activeFilterCount, safeMasterPlanPlots, criteria, pricingVisible]);

  const selectedPlot = selectedPlotNumber ? plotMap[selectedPlotNumber] ?? null : null;

  const handleLocatePlotOnMap = useCallback(
    (plotNumber: number) => {
      onSelectPlotOnMap(plotNumber);
      setViewMode('2d');
      setFocusRequest({ plotNumber, nonce: Date.now() });
    },
    [onSelectPlotOnMap]
  );

  const handleMapPlotClick = useCallback(
    (plotNumber: number) => {
      onSelectPlotOnMap(plotNumber);
      // On mobile/tablet (< lg) or if desktop side panel is hidden, open the unified bottom sheet/dialog.
      if (typeof window !== 'undefined' && (window.innerWidth < 1024 || !sidePanelOpen)) {
        onOpenPlotDetailsModal(plotNumber);
      }
    },
    [onSelectPlotOnMap, onOpenPlotDetailsModal, sidePanelOpen]
  );

  const handleResetFilters = useCallback(() => {
    setCriteria(DEFAULT_PLOT_FILTER);
  }, []);

  const showPrice =
    pricingVisible &&
    selectedPlot !== null &&
    typeof selectedPlot.totalPrice === 'number' &&
    Number.isFinite(selectedPlot.totalPrice);

  const isSpatialView = viewMode === '2d' || viewMode === '3d';

  return (
    <section
      id="plots"
      className="bg-[#ECE9D8] py-10 sm:py-16 border-b border-[#173B29]/12 overflow-x-clip"
    >
      {/* Backwards-compatible internal anchor for existing #master-plan references */}
      <div id="master-plan" className="scroll-mt-20" />
      <div id="area-statement" className="scroll-mt-20" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-5 sm:space-y-6">
        {/* Section Heading + View Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <SectionHeading
            eyebrow="Unified Plot Discovery"
            title="Interactive Master Plan & 852 Plots"
            description="Switch seamlessly between the satellite project map, interactive 2D layout, official brochure plate, searchable plot list, area statement, and 3D view."
          />

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Master plan view modes"
              className="flex items-center gap-1 p-1 bg-[#F7F5EC] border border-[#173B29]/15 rounded-xl overflow-x-auto no-scrollbar max-w-full"
            >
              {VIEW_TABS.map((tab) => {
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setViewMode(tab.id)}
                    className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
                      active
                        ? 'bg-[#173B29] text-white'
                        : 'text-[#343A35] hover:bg-[#ECE9D8]'
                    }`}
                  >
                    {tab.icon}
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {isSpatialView && (
              <button
                type="button"
                onClick={() => setSidePanelOpen((prev) => !prev)}
                aria-label={sidePanelOpen ? 'Hide desktop plot panel' : 'Show desktop plot panel'}
                title={sidePanelOpen ? 'Hide plot panel' : 'Show plot panel'}
                className="hidden lg:inline-flex items-center justify-center w-10 h-10 bg-[#F7F5EC] hover:bg-white border border-[#173B29]/15 rounded-xl text-[#173B29] transition-colors cursor-pointer shrink-0"
              >
                {sidePanelOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Live Data Error State */}
        {error && (
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-[#991B1B]">
              Live plot availability could not be loaded: {error}
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[38px] px-4 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {/* Shared Compact Search & Filter Bar (hidden on Brochure static plate and Project Map) */}
        {viewMode !== 'brochure' && viewMode !== 'map' && (
          <PlotFilterBar
            criteria={criteria}
            onChange={setCriteria}
            onReset={handleResetFilters}
            onLocatePlotNumber={handleLocatePlotOnMap}
            plotColors={safePlotColors}
            pricingVisible={pricingVisible}
            stats={stats}
            matchedCount={
              viewMode === 'area' ? safePlots.length : filteredListPlots.length
            }
            showSort={viewMode === 'list'}
          />
        )}

        {/* Active View Workspace */}
        {viewMode === 'map' && (
          <ThreeDErrorBoundary onReturnTo2D={() => setViewMode('2d')}>
            <Suspense
              fallback={
                <div className="bg-white rounded-xl border border-[#173B29]/15 h-[480px] sm:h-[580px] lg:h-[620px] flex flex-col items-center justify-center gap-2 text-sm text-[#85877F]">
                  <MapPin className="w-6 h-6 text-[#587B3F] animate-pulse" />
                  <span>Loading 3D satellite project map…</span>
                </div>
              }
            >
              <LazyProjectMapView
                masterPlanPlots={safeMasterPlanPlots}
                statusFilter={criteria.status}
                selectedPlotNumber={selectedPlotNumber}
                onSelectPlot={(num) => {
                  onSelectPlotOnMap(num);
                  onOpenPlotDetailsModal(num);
                }}
                onRegisterInterest={(projectName) => {
                  if (onRegisterProjectInterest) {
                    onRegisterProjectInterest(projectName);
                  }
                }}
                onSwitchTo2D={() => setViewMode('2d')}
                onOpenStandalone3D={() => setViewMode('3d')}
              />
            </Suspense>
          </ThreeDErrorBoundary>
        )}

        {viewMode === '2d' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className={sidePanelOpen ? 'lg:col-span-8' : 'lg:col-span-12'}>
              <MasterPlan2D
                plots={safeMasterPlanPlots}
                plotColors={safePlotColors}
                selectedPlotNumber={selectedPlotNumber}
                matchingPlotSet={matchingPlotSet}
                focusRequest={focusRequest}
                onSelectPlot={handleMapPlotClick}
                loading={loading}
              />
            </div>

            {/* Optional Desktop Side Panel */}
            {sidePanelOpen && (
              <aside className="hidden lg:flex lg:col-span-4 bg-white rounded-xl border border-[#173B29]/15 p-5 flex-col justify-between">
                {selectedPlot ? (
                  <div>
                    <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#173B29]/12">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#85877F]">
                          Selected Plot
                        </span>
                        <h3 className="font-display text-4xl text-[#173B29] tabular-nums leading-tight mt-0.5">
                          #{selectedPlot.plotNumber}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span
                          className="inline-block text-xs font-bold tracking-wider"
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
                        <div className="text-[11px] text-[#85877F] mt-1 flex items-center justify-end gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: selectedPlot.displayColor }}
                          />
                          <span>{selectedPlot.displayColorLabel}</span>
                        </div>
                      </div>
                    </div>

                    <dl className="divide-y divide-[#173B29]/10 text-sm my-3">
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Brochure Area</dt>
                        <dd className="font-semibold text-[#173B29] tabular-nums">
                          {selectedPlot.areaSqYd.toFixed(2)} Sq. Yds.
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Sector / Block</dt>
                        <dd className="font-medium text-[#343A35] text-right">
                          {selectedPlot.zone}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Adjoining Road</dt>
                        <dd className="font-medium text-[#343A35] tabular-nums">
                          {selectedPlot.roadWidthMtr} mtr
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Dimensions</dt>
                        <dd className="font-medium text-[#343A35]">
                          {selectedPlot.dimensionsLabel}
                        </dd>
                      </div>
                      {selectedPlot.isPremium && (
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <dt className="text-[#85877F]">Category</dt>
                          <dd className="inline-flex items-center gap-1 font-semibold text-[#587B3F]">
                            <Star className="w-3.5 h-3.5" />
                            <span>Premium Corner / Wide</span>
                          </dd>
                        </div>
                      )}
                      {showPrice && (
                        <>
                          <div className="py-2.5 flex items-center justify-between gap-3">
                            <dt className="text-[#85877F]">Rate / Sq. Yd.</dt>
                            <dd className="font-medium text-[#343A35] tabular-nums">
                              {formatINR(selectedPlot.pricePerSqYd || 0)}
                            </dd>
                          </div>
                          <div className="py-2.5 flex items-center justify-between gap-3">
                            <dt className="text-[#85877F]">Total Plot Price</dt>
                            <dd className="font-display text-2xl text-[#173B29] tabular-nums">
                              {formatINR(selectedPlot.totalPrice!)}
                            </dd>
                          </div>
                        </>
                      )}
                    </dl>

                    {selectedPlot.status === 'sold' ? (
                      <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B] leading-relaxed">
                        This plot is marked <strong>Sold</strong>. Enquiries are closed for sold
                        inventory. Select another plot on the master plan.
                      </div>
                    ) : (
                      <div className="space-y-2 pt-2">
                        <button
                          type="button"
                          onClick={() => onEnquirePlot(selectedPlot.plotNumber)}
                          className="w-full min-h-[44px] text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
                        >
                          Enquire About Plot #{selectedPlot.plotNumber}
                        </button>
                        <button
                          type="button"
                          onClick={() => onBookVisitPlot(selectedPlot.plotNumber)}
                          className="w-full min-h-[44px] text-sm font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer"
                        >
                          Book Site Visit for #{selectedPlot.plotNumber}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
                    <Compass className="w-9 h-9 text-[#587B3F]/60 mb-3 stroke-[1.5]" />
                    <h3 className="font-display text-2xl text-[#173B29] mb-2">Select a Plot</h3>
                    <p className="text-sm text-[#85877F] leading-relaxed max-w-xs">
                      Click any numbered parcel on the 2D master plan or search above to view its
                      brochure area, road frontage, and live status.
                    </p>
                  </div>
                )}

                <div className="pt-4 mt-4 border-t border-[#173B29]/10 text-[11px] text-[#85877F] leading-relaxed">
                  Plot areas reflect brochure-stated square yards including undivided proportionate
                  share in common roads and plots. Graphical presentation only.
                </div>
              </aside>
            )}
          </div>
        )}

        {viewMode === 'brochure' && <BrochurePlanView />}

        {viewMode === 'list' && (
          <PlotListView
            plots={filteredListPlots}
            pricingVisible={pricingVisible}
            selectedPlotNumber={selectedPlotNumber}
            onSelectPlot={onOpenPlotDetailsModal}
            onLocateOnMap={handleLocatePlotOnMap}
            onEnquirePlot={onEnquirePlot}
            onResetFilters={handleResetFilters}
            loading={loading}
          />
        )}

        {viewMode === 'area' && (
          <AreaStatementView
            plots={safePlots}
            searchQuery={criteria.search}
            onSelectPlotNumber={(num) => {
              onSelectPlotOnMap(num);
              onOpenPlotDetailsModal(num);
            }}
            loading={loading}
          />
        )}

        {viewMode === '3d' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 bg-white rounded-xl border border-[#173B29]/15 px-4 py-2.5 text-xs">
              <span className="text-[#343A35]">
                Interactive <strong>3D Master Plan</strong> (loaded on demand)
              </span>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className="font-semibold text-[#173B29] hover:text-[#587B3F] underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                Return to 2D Plan
              </button>
            </div>

            <ThreeDErrorBoundary onReturnTo2D={() => setViewMode('2d')}>
              <Suspense
                fallback={
                  <div className="bg-white rounded-xl border border-[#173B29]/15 h-[420px] sm:h-[540px] flex flex-col items-center justify-center gap-2 text-sm text-[#85877F]">
                    <Box className="w-6 h-6 text-[#587B3F] animate-pulse" />
                    <span>Loading interactive 3D master plan…</span>
                  </div>
                }
              >
                {loading ? (
                  <div className="bg-white rounded-xl border border-[#173B29]/15 h-[420px] sm:h-[540px] flex items-center justify-center text-sm text-[#85877F]">
                    Preparing 852-plot inventory…
                  </div>
                ) : (
                  <div className="rounded-xl overflow-hidden border border-[#173B29]/15 bg-[#EAE6D8]">
                    <LazyMasterPlan3D
                      plots={safeMasterPlanPlots}
                      statusFilter={criteria.status}
                      selectedPlotNumber={selectedPlotNumber}
                      onSelectPlot={(num) => {
                        if (num !== null) handleMapPlotClick(num);
                      }}
                    />
                  </div>
                )}
              </Suspense>
            </ThreeDErrorBoundary>
          </div>
        )}
      </div>
    </section>
  );
};

