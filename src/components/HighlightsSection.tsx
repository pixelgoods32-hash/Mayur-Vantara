import React, { useMemo } from 'react';
import { OFFICIAL_PLOT_AREA_RANGES } from '../shared/brochureData.ts';
import { SectionHeading } from './ui/SectionHeading.tsx';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';

export interface HighlightsSectionProps {
  liveSummary?: {
    total: number;
    available: number;
    reserved: number;
    sold: number;
  };
}

/**
 * Compact verified project highlights & editorial overview section (Phase 2).
 * Never claims all 852 plots are available; availability derives strictly from live inventory data.
 */
export const HighlightsSection: React.FC<HighlightsSectionProps> = ({ liveSummary }) => {
  const areaRange = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const r of OFFICIAL_PLOT_AREA_RANGES) {
      if (r.areaSqYd < min) min = r.areaSqYd;
      if (r.areaSqYd > max) max = r.areaSqYd;
    }
    return {
      minLabel: min.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      maxLabel: max.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  }, []);

  return (
    <section
      id="highlights"
      className="relative bg-[#F7F5EC] overflow-hidden border-b border-[#173B29]/10 py-10 sm:py-16"
    >
      {/* Subtle watercolor corner wash from official brochure page 2 */}
      <ResponsiveImage
        src="/assets/editorial/watercolor_corner.jpg"
        alt=""
        aria-hidden={true}
        sizes="220px"
        className="pointer-events-none select-none hidden md:block absolute top-0 left-0 w-52 h-auto opacity-35 mix-blend-multiply"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Concise editorial intro */}
          <div className="lg:col-span-5">
            <SectionHeading
              eyebrow="Project Highlights"
              title="A Place Where Nature and Possibility Come Together"
              description="Mayur Vantara by Mirrikh Group is a residential plotted development along the 4-lane Dhandhuka–Fedra State Highway in Haripura, Dhandhuka — close to Dholera Smart City."
            />
            <p className="font-display italic text-xl sm:text-2xl text-[#587B3F] mt-4">
              Where Nature Becomes Your Neighbour
            </p>
          </div>

          {/* Compact 2×2 verified statistics cards */}
          <div className="lg:col-span-7">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* Stat 1: Total project plots + live inventory status */}
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-6 shadow-[0_1px_2px_rgba(9,43,27,0.04)]">
                <div className="font-display text-3xl sm:text-4xl text-[#173B29] tabular-nums leading-none">
                  852
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#173B29] mt-2">
                  Residential Plots
                </div>
                <div className="text-[11px] sm:text-xs text-[#85877F] mt-1 tabular-nums leading-snug">
                  {liveSummary ? (
                    <span>
                      <span className="text-[#587B3F] font-medium">
                        {liveSummary.available} available
                      </span>
                      {liveSummary.reserved > 0 && ` · ${liveSummary.reserved} reserved`}
                      {liveSummary.sold > 0 && ` · ${liveSummary.sold} sold`}
                    </span>
                  ) : (
                    <span>Live availability loading…</span>
                  )}
                </div>
              </div>

              {/* Stat 2: Verified brochure plot size range */}
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-6 shadow-[0_1px_2px_rgba(9,43,27,0.04)]">
                <div className="font-display text-[1.5rem] sm:text-3xl text-[#173B29] tabular-nums leading-tight">
                  {areaRange.minLabel}–{areaRange.maxLabel}
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#173B29] mt-2">
                  Plot Area Range (Sq. Yds.)
                </div>
                <div className="text-[11px] sm:text-xs text-[#85877F] mt-1 leading-snug">
                  Per official brochure schedule*
                </div>
              </div>

              {/* Stat 3: Verified location */}
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-6 shadow-[0_1px_2px_rgba(9,43,27,0.04)]">
                <div className="font-display text-2xl sm:text-3xl text-[#173B29] leading-tight">
                  Haripura
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#173B29] mt-2">
                  Dhandhuka, Gujarat
                </div>
                <div className="text-[11px] sm:text-xs text-[#85877F] mt-1 leading-snug">
                  Near Dholera Smart City
                </div>
              </div>

              {/* Stat 4: Brochure-stated direct highway access */}
              <div className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-6 shadow-[0_1px_2px_rgba(9,43,27,0.04)]">
                <div className="font-display text-2xl sm:text-3xl text-[#173B29] tabular-nums leading-tight">
                  0 km
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#173B29] mt-2">
                  State Highway Access
                </div>
                <div className="text-[11px] sm:text-xs text-[#85877F] mt-1 leading-snug">
                  Dhandhuka–Fedra 4-Lane (brochure)
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#85877F] mt-3 leading-relaxed">
              *Plot areas include undivided proportionate share in common roads and common plots,
              as stated on official Mayur Vantara Brochure Page 5.
            </p>
          </div>
        </div>
      </div>

      {/* Subtle compact botanical watercolor strip */}
      <div className="relative w-full h-24 sm:h-36 mt-6 sm:mt-10 overflow-hidden">
        <ResponsiveImage
          src="/assets/editorial/watercolor_trees.jpg"
          alt="Watercolor botanical trees illustration from official brochure"
          sizes="100vw"
          className="w-full h-full object-cover object-bottom mix-blend-multiply opacity-75"
        />
      </div>
    </section>
  );
};
