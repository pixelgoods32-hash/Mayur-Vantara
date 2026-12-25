import React, { Component, Suspense, lazy, useState } from 'react';
import { Box, MapPin } from 'lucide-react';
import type {
  PlotColorOption,
  PublicPlotRecord,
  PublicProjectRecord,
} from '../shared/types.ts';
import type { MasterPlanApiPlot } from '../lib/api.ts';
import { DEFAULT_PLOT_FILTER } from '../lib/plotFilter.ts';
import { SectionHeading } from './ui/SectionHeading.tsx';
import { MasterPlan2D } from './MasterPlan2D.tsx';

// Lazy-load the unified MapLibre + Three.js map-first canvas with a 1-shot retry for transient chunk failures
function importProjectMapViewWithRetry() {
  return import('./ProjectMapView.tsx')
    .then((mod) => ({ default: mod.ProjectMapView }))
    .catch((err) => {
      console.warn('[PlotDiscoverySection] Retrying ProjectMapView import after error:', err);
      return new Promise<{ default: typeof import('./ProjectMapView.tsx').ProjectMapView }>(
        (resolve, reject) => {
          window.setTimeout(() => {
            import('./ProjectMapView.tsx')
              .then((mod) => resolve({ default: mod.ProjectMapView }))
              .catch(reject);
          }, 300);
        }
      );
    });
}

const LazyProjectMapView = lazy(importProjectMapViewWithRetry);

// Lazy-load standalone 3D studio fallback ONLY if requested after WebGL error
const LazyMasterPlan3D = lazy(() =>
  import('./MasterPlan3D.tsx').then((mod) => ({ default: mod.MasterPlan3D }))
);

class MapErrorBoundary extends Component<
  { onFallback2D: () => void; onRetry: () => void; children: React.ReactNode },
  { hasError: boolean; errorMessage: string | null; errorLocation: string | null }
> {
  constructor(props: { onFallback2D: () => void; onRetry: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: null, errorLocation: null };
  }

  static getDerivedStateFromError(error: unknown): {
    hasError: boolean;
    errorMessage: string | null;
    errorLocation: string | null;
  } {
    const raw =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : null;
    const clean = raw ? raw.replace(/\s+/g, ' ').trim().slice(0, 140) : null;
    let errorLocation: string | null = null;
    if (error instanceof Error && typeof error.stack === 'string') {
      const lines = error.stack.split('\n').map((l) => l.trim()).filter(Boolean);
      const frame = lines.find((l) => l.startsWith('at ') || l.includes('://'));
      if (frame) {
        errorLocation = frame
          .replace(/https?:\/\/[^/\s]+/g, '')
          .slice(0, 140);
      }
    }
    return { hasError: true, errorMessage: clean, errorLocation };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[MapErrorBoundary] Interactive map failed:', error, info);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null, errorLocation: null });
    this.props.onRetry();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-xl border border-[#173B29]/15 h-[440px] sm:h-[540px] flex flex-col items-center justify-center p-6 text-center space-y-3">
          <Box className="w-8 h-8 text-[#85877F]" />
          <h3 className="font-display text-2xl text-[#173B29]">Interactive Map Unavailable</h3>
          <p className="text-sm text-[#85877F] max-w-sm leading-relaxed">
            Your device could not initialize the interactive satellite map. You can still inspect
            all 852 verified plots in the standalone 2D plan.
          </p>
          {(this.state.errorMessage || this.state.errorLocation) && (
            <div className="text-[11px] text-[#85877F]/90 bg-[#F7F5EC] border border-[#173B29]/10 rounded-md px-3 py-1.5 max-w-md break-words space-y-0.5">
              {this.state.errorMessage && <div>{this.state.errorMessage}</div>}
              {this.state.errorLocation && (
                <div className="text-[10px] opacity-80 font-mono">{this.state.errorLocation}</div>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="min-h-[42px] px-5 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer"
            >
              Retry Map
            </button>
            <button
              type="button"
              onClick={this.props.onFallback2D}
              className="min-h-[42px] px-5 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
            >
              Open Standalone 2D Plan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface PlotDiscoverySectionProps {
  projects: PublicProjectRecord[];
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

export const PlotDiscoverySection: React.FC<PlotDiscoverySectionProps> = ({
  projects,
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
  const [fallbackMode, setFallbackMode] = useState<'none' | '2d' | '3d'>('none');
  const [mapRetryKey, setMapRetryKey] = useState(0);

  return (
    <section
      id="plots"
      className="bg-[#ECE9D8] py-10 sm:py-16 border-b border-[#173B29]/12 overflow-x-clip"
    >
      {/* Backwards-compatible internal anchors */}
      <div id="master-plan" className="scroll-mt-20" />
      <div id="area-statement" className="scroll-mt-20" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <SectionHeading
            eyebrow="Unified Interactive Master Plan"
            title="Select a Project. Zoom Into 3D & 2D."
            description="Start on the live satellite corridor map, click any project pin to zoom straight into its 3D or 2D master plan, and open the compact drawer to filter plots, areas, or brochure plates."
          />

          {fallbackMode !== 'none' && (
            <button
              type="button"
              onClick={() => setFallbackMode('none')}
              className="self-start md:self-auto min-h-[38px] px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Back to Unified Map
            </button>
          )}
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

        {/* Primary Unified Map-First Canvas */}
        {fallbackMode === 'none' && (
          <MapErrorBoundary
            onFallback2D={() => setFallbackMode('2d')}
            onRetry={() => setMapRetryKey((k) => k + 1)}
          >
            <Suspense
              fallback={
                <div className="bg-white rounded-xl border border-[#173B29]/15 h-[520px] sm:h-[620px] lg:h-[670px] flex flex-col items-center justify-center gap-2 text-sm text-[#85877F]">
                  <MapPin className="w-6 h-6 text-[#587B3F] animate-pulse" />
                  <span>Loading unified 3D &amp; 2D satellite map…</span>
                </div>
              }
            >
              <LazyProjectMapView
                key={mapRetryKey}
                projects={projects}
                masterPlanPlots={masterPlanPlots}
                canonicalPlots={plots}
                plotColors={plotColors}
                pricingVisible={pricingVisible}
                selectedPlotNumber={selectedPlotNumber}
                onSelectPlot={(num, openModalIfNeeded) => {
                  onSelectPlotOnMap(num);
                  if (openModalIfNeeded) onOpenPlotDetailsModal(num);
                }}
                onEnquirePlot={onEnquirePlot}
                onBookVisitPlot={onBookVisitPlot}
                onRegisterInterest={(projectName) => {
                  if (onRegisterProjectInterest) {
                    onRegisterProjectInterest(projectName);
                  }
                }}
                onSwitchToFallback2D={() => setFallbackMode('2d')}
                onOpenStandalone3D={() => setFallbackMode('3d')}
                externalFocusRequest={externalFocusRequest}
                loading={loading}
              />
            </Suspense>
          </MapErrorBoundary>
        )}

        {/* Standalone WebGL-free 2D Plan fallback */}
        {fallbackMode === '2d' && (
          <MasterPlan2D
            plots={masterPlanPlots}
            plotColors={plotColors}
            selectedPlotNumber={selectedPlotNumber}
            matchingPlotSet={null}
            focusRequest={externalFocusRequest ?? null}
            onSelectPlot={(num) => {
              onSelectPlotOnMap(num);
              onOpenPlotDetailsModal(num);
            }}
            loading={loading}
          />
        )}

        {/* Standalone 3D Studio fallback */}
        {fallbackMode === '3d' && (
          <Suspense
            fallback={
              <div className="bg-white rounded-xl border border-[#173B29]/15 h-[480px] flex items-center justify-center text-sm text-[#85877F]">
                Loading standalone 3D studio view…
              </div>
            }
          >
            <div className="rounded-xl overflow-hidden border border-[#173B29]/15 bg-[#EAE6D8]">
              <LazyMasterPlan3D
                plots={masterPlanPlots}
                statusFilter={DEFAULT_PLOT_FILTER.status}
                selectedPlotNumber={selectedPlotNumber}
                onSelectPlot={(num) => {
                  if (num !== null) {
                    onSelectPlotOnMap(num);
                    onOpenPlotDetailsModal(num);
                  }
                }}
              />
            </div>
          </Suspense>
        )}
      </div>
    </section>
  );
};
