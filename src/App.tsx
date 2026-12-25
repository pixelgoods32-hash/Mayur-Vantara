/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navbar } from './components/Navbar.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { HighlightsSection } from './components/HighlightsSection.tsx';
import { AmenitiesSection } from './components/AmenitiesSection.tsx';
import { MobileActionBar } from './components/MobileActionBar.tsx';
import { PlotDiscoverySection } from './components/PlotDiscoverySection.tsx';
import { ConnectivitySection } from './components/ConnectivitySection.tsx';
import { DeveloperGallerySection } from './components/DeveloperGallerySection.tsx';
import { EnquiryAndVisitSection } from './components/EnquiryAndVisitSection.tsx';
import { FooterSection } from './components/FooterSection.tsx';
import { PlotDetailsModal } from './components/PlotDetailsModal.tsx';
import {
  fetchMasterPlan,
  fetchPlots,
  fetchPublicConfig,
  fetchPublicProjects,
  type MasterPlanApiPlot,
} from './lib/api.ts';
import type {
  PlotColorOption,
  PublicConfig,
  PublicPlotRecord,
  PublicProjectRecord,
} from './shared/types.ts';
import { DEFAULT_PLOT_COLORS } from './shared/brochureData.ts';

// Kept completely out of the public homepage entry bundle; loaded ONLY on direct /admin visits.
const LazyAdminPortalModal = lazy(() =>
  import('./components/AdminPortalModal.tsx').then((m) => ({ default: m.AdminPortalModal }))
);

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.replace(/\/+$/, '');
  return p === '/admin';
}

export default function App() {
  const [adminRouteActive, setAdminRouteActive] = useState<boolean>(() => isAdminPath());
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [projects, setProjects] = useState<PublicProjectRecord[]>([]);
  const [plots, setPlots] = useState<PublicPlotRecord[]>([]);
  const [masterPlanPlots, setMasterPlanPlots] = useState<MasterPlanApiPlot[]>([]);
  const [plotColors, setPlotColors] = useState<PlotColorOption[]>(DEFAULT_PLOT_COLORS);
  const [summary, setSummary] = useState<
    { total: number; available: number; reserved: number; sold: number } | undefined
  >(undefined);

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [selectedPlotNumber, setSelectedPlotNumber] = useState<number | null>(null);
  const [externalFocusRequest, setExternalFocusRequest] = useState<{
    plotNumber: number;
    nonce: number;
  } | null>(null);
  const [popupPlotNumber, setPopupPlotNumber] = useState<number | null>(null);
  const [popupFromPlan, setPopupFromPlan] = useState(false);
  const [contactPlotNumber, setContactPlotNumber] = useState<number | null>(null);
  const [contactMessagePreset, setContactMessagePreset] = useState<{
    text: string;
    nonce: number;
  } | null>(null);
  const [contactTabRequest, setContactTabRequest] = useState<'enquiry' | 'visit' | null>(null);

  const loadLiveData = useCallback(async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [cfgRes, projectsRes, plotsRes, mpRes] = await Promise.all([
        fetchPublicConfig(),
        fetchPublicProjects().catch(() => ({ projects: [] as PublicProjectRecord[] })),
        fetchPlots(),
        fetchMasterPlan(),
      ]);
      setConfig(cfgRes);
      setProjects(Array.isArray(projectsRes?.projects) ? projectsRes.projects : []);
      setPlots(Array.isArray(plotsRes?.plots) ? plotsRes.plots : []);
      setSummary(plotsRes?.summary);
      setMasterPlanPlots(Array.isArray(mpRes?.plots) ? mpRes.plots : []);
      setPlotColors(
        Array.isArray(cfgRes?.plotColors) && cfgRes.plotColors.length > 0
          ? cfgRes.plotColors
          : DEFAULT_PLOT_COLORS
      );
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch live plot availability. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveData();
  }, [loadLiveData]);

  useEffect(() => {
    const onPopState = () => setAdminRouteActive(isAdminPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleCloseAdmin = useCallback(() => {
    setAdminRouteActive(false);
    if (isAdminPath()) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectPlotOnMap = useCallback((plotNumber: number) => {
    setSelectedPlotNumber(plotNumber);
  }, []);

  const handleOpenPlotDetails = useCallback((plotNumber: number) => {
    setSelectedPlotNumber(plotNumber);
    setPopupFromPlan(false);
    setPopupPlotNumber(plotNumber);
  }, []);

  const handleViewOnPlan = useCallback((plotNumber: number) => {
    setSelectedPlotNumber(plotNumber);
    setExternalFocusRequest({ plotNumber, nonce: Date.now() });
    scrollToSection('plots');
  }, []);

  const handleEnquirePlot = useCallback((plotNumber: number) => {
    setPopupPlotNumber(null);
    window.dispatchEvent(new CustomEvent('mv-exit-map-fullscreen'));
    setContactPlotNumber(plotNumber);
    setContactTabRequest('enquiry');
    scrollToSection('contact');
  }, []);

  const handleBookVisitPlot = useCallback((plotNumber?: number) => {
    setPopupPlotNumber(null);
    window.dispatchEvent(new CustomEvent('mv-exit-map-fullscreen'));
    if (plotNumber) setContactPlotNumber(plotNumber);
    setContactTabRequest('visit');
    scrollToSection('contact');
  }, []);

  const handleRegisterProjectInterest = useCallback((projectName: string) => {
    setContactPlotNumber(null);
    setContactMessagePreset({
      text: `Please keep me updated about upcoming details for ${projectName} (Coming Soon).`,
      nonce: Date.now(),
    });
    setContactTabRequest('enquiry');
    scrollToSection('contact');
  }, []);

  const popupPlot = popupPlotNumber
    ? plots.find((p) => p.plotNumber === popupPlotNumber) ?? null
    : null;

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F5EC] text-[#343A35] pb-20 md:pb-0">
      <Navbar onExplorePlots={() => scrollToSection('plots')} />

      <main>
        <HeroSection
          onExplorePlots={() => scrollToSection('plots')}
          onBookVisit={() => handleBookVisitPlot()}
        />

        <HighlightsSection liveSummary={summary} />

        <AmenitiesSection />

        <PlotDiscoverySection
          projects={projects}
          masterPlanPlots={masterPlanPlots}
          plots={plots}
          plotColors={plotColors}
          pricingVisible={config?.pricingVisible ?? false}
          selectedPlotNumber={selectedPlotNumber}
          onSelectPlotOnMap={handleSelectPlotOnMap}
          onOpenPlotDetailsModal={handleOpenPlotDetails}
          onEnquirePlot={handleEnquirePlot}
          onBookVisitPlot={handleBookVisitPlot}
          onRegisterProjectInterest={handleRegisterProjectInterest}
          externalFocusRequest={externalFocusRequest}
          loading={loading}
          error={dataError}
          onRetry={loadLiveData}
        />

        <ConnectivitySection />

        <DeveloperGallerySection />

        <EnquiryAndVisitSection
          config={config}
          plots={plots}
          prefilledPlotNumber={contactPlotNumber}
          prefilledMessage={contactMessagePreset}
          activeTabRequest={contactTabRequest}
          onTabHandled={() => setContactTabRequest(null)}
        />
      </main>

      <FooterSection config={config} />

      <PlotDetailsModal
        plot={popupPlot}
        pricingVisible={config?.pricingVisible ?? false}
        onClose={() => setPopupPlotNumber(null)}
        onViewOnPlan={handleViewOnPlan}
        onEnquirePlot={handleEnquirePlot}
        onBookVisitPlot={handleBookVisitPlot}
        showViewOnPlan={!popupFromPlan}
      />

      <MobileActionBar
        config={config}
        onBookVisit={() => handleBookVisitPlot()}
        onOpenContact={() => {
          setContactTabRequest('enquiry');
          scrollToSection('contact');
        }}
      />

      {adminRouteActive && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 text-sm text-white">
              Loading private console...
            </div>
          }
        >
          <LazyAdminPortalModal
            open={adminRouteActive}
            onClose={handleCloseAdmin}
            onDataChanged={() => {
              void loadLiveData();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
