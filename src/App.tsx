/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Navbar } from './components/Navbar.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import {
  AboutDeveloperSection,
  GallerySection,
  LifestyleAmenitiesSection,
  ProjectIntroductionSection,
} from './components/EditorialSections.tsx';
import { MasterPlanSection } from './components/MasterPlanSection.tsx';
import { PlotExplorerSection } from './components/PlotExplorerSection.tsx';
import { AreaStatementSection } from './components/AreaStatementSection.tsx';
import { ConnectivitySection } from './components/ConnectivitySection.tsx';
import { EnquiryAndVisitSection } from './components/EnquiryAndVisitSection.tsx';
import { FooterSection } from './components/FooterSection.tsx';
import { AdminPortalModal } from './components/AdminPortalModal.tsx';
import {
  fetchMasterPlan,
  fetchPlots,
  fetchPublicConfig,
  type MasterPlanApiPlot,
} from './lib/api.ts';
import type { PlotColorOption, PublicConfig, PublicPlotRecord } from './shared/types.ts';
import { DEFAULT_PLOT_COLORS } from './shared/brochureData.ts';

export default function App() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [plots, setPlots] = useState<PublicPlotRecord[]>([]);
  const [masterPlanPlots, setMasterPlanPlots] = useState<MasterPlanApiPlot[]>([]);
  const [plotColors, setPlotColors] = useState<PlotColorOption[]>(DEFAULT_PLOT_COLORS);
  const [summary, setSummary] = useState<
    { total: number; available: number; reserved: number; sold: number } | undefined
  >(undefined);

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [selectedPlotNumber, setSelectedPlotNumber] = useState<number | null>(null);
  const [contactPlotNumber, setContactPlotNumber] = useState<number | null>(null);
  const [contactTabRequest, setContactTabRequest] = useState<'enquiry' | 'visit' | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);

  const loadLiveData = useCallback(async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [cfgRes, plotsRes, mpRes] = await Promise.all([
        fetchPublicConfig(),
        fetchPlots(),
        fetchMasterPlan(),
      ]);
      setConfig(cfgRes);
      setPlots(plotsRes.plots);
      setSummary(plotsRes.summary);
      setMasterPlanPlots(mpRes.plots);
      setPlotColors(cfgRes.plotColors);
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

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleViewOnPlan = (plotNumber: number) => {
    setSelectedPlotNumber(plotNumber);
    scrollToSection('master-plan');
  };

  const handleEnquirePlot = (plotNumber: number) => {
    setContactPlotNumber(plotNumber);
    setContactTabRequest('enquiry');
    scrollToSection('contact');
  };

  const handleBookVisitPlot = (plotNumber?: number) => {
    if (plotNumber) setContactPlotNumber(plotNumber);
    setContactTabRequest('visit');
    scrollToSection('contact');
  };

  return (
    <div className="min-h-screen bg-[#F7F5EC] text-[#343A35]">
      <Navbar
        onOpenAdmin={() => setAdminOpen(true)}
        onBookVisit={() => handleBookVisitPlot()}
      />

      <main>
        <HeroSection
          onExplorePlots={() => scrollToSection('plots')}
          onBookVisit={() => handleBookVisitPlot()}
        />

        <ProjectIntroductionSection liveSummary={summary} />

        <LifestyleAmenitiesSection />

        <MasterPlanSection
          plots={masterPlanPlots}
          plotColors={plotColors}
          pricingVisible={config?.pricingVisible ?? false}
          selectedPlotNumber={selectedPlotNumber}
          onSelectPlot={setSelectedPlotNumber}
          onEnquirePlot={handleEnquirePlot}
          onBookVisitPlot={handleBookVisitPlot}
          loading={loading}
          error={dataError}
          onRetry={loadLiveData}
        />

        <PlotExplorerSection
          plots={plots}
          plotColors={plotColors}
          pricingVisible={config?.pricingVisible ?? false}
          onViewOnPlan={handleViewOnPlan}
          onEnquirePlot={handleEnquirePlot}
        />

        <AreaStatementSection
          plots={plots}
          pricingVisible={config?.pricingVisible ?? false}
          onSelectPlotNumber={handleViewOnPlan}
        />

        <ConnectivitySection />

        <AboutDeveloperSection />

        <GallerySection />

        <EnquiryAndVisitSection
          config={config}
          plots={plots}
          prefilledPlotNumber={contactPlotNumber}
          activeTabRequest={contactTabRequest}
          onTabHandled={() => setContactTabRequest(null)}
        />
      </main>

      <FooterSection config={config} onOpenAdmin={() => setAdminOpen(true)} />

      <AdminPortalModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onDataChanged={loadLiveData}
      />
    </div>
  );
}
