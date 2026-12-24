import React, { useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { OFFICIAL_CONNECTIVITY } from '../shared/brochureData.ts';
import { SectionHeading } from './ui/SectionHeading.tsx';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';

export const ConnectivitySection: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('state-highway');
  const activeItem =
    OFFICIAL_CONNECTIVITY.find((c) => c.id === activeId) ?? OFFICIAL_CONNECTIVITY[0];

  return (
    <section
      id="connectivity"
      className="bg-[#ECE9D8] py-10 sm:py-16 border-b border-[#173B29]/12 overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Interactive Connectivity Map Card (Top on mobile for immediate visual context) */}
          <div className="lg:col-span-7 lg:order-2">
            <div className="bg-white rounded-xl border border-[#173B29]/15 overflow-hidden shadow-[0_1px_2px_rgba(9,43,27,0.04)]">
              <div className="px-4 py-3 border-b border-[#173B29]/10 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#173B29]">
                  Brochure Connectivity Map · Haripura &amp; Dholera Corridor
                </span>
                <span className="hidden sm:inline text-[11px] text-[#85877F]">
                  Tap a pin to highlight
                </span>
              </div>

              <div className="relative bg-[#F2F2EF] overflow-hidden">
                <ResponsiveImage
                  src="/assets/editorial/connectivity_map.jpg"
                  alt="Official Mayur Vantara brochure connectivity map showing Dhandhuka, Fedra, Pipli, DSIR Boundary, Dholera Airport, and Lothal"
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="w-full h-auto block select-none"
                />

                {/* Interactive Brochure Landmark Pins */}
                {OFFICIAL_CONNECTIVITY.map((item) => {
                  const isActive = item.id === activeId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      style={{ left: `${item.mapX}%`, top: `${item.mapY}%` }}
                      aria-label={`${item.name}: ${item.brochureDistanceKm} km (brochure stated)`}
                      aria-pressed={isActive}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
                        isActive
                          ? 'bg-[#173B29] text-white px-2.5 py-1 scale-105 z-20 shadow-md'
                          : 'bg-white/95 text-[#173B29] p-1.5 border border-[#173B29]/30 hover:scale-110 z-10 shadow-sm'
                      }`}
                    >
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? 'text-[#C4A46B]' : 'text-[#173B29]'
                        }`}
                      />
                      {isActive && (
                        <span className="hidden sm:inline text-[11px] font-semibold whitespace-nowrap">
                          {item.name} · {item.brochureDistanceKm} km
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="px-4 py-3 bg-[#F7F5EC] border-t border-[#173B29]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                <div className="min-w-0">
                  <strong className="text-[#173B29]">{activeItem.name}</strong>
                  <span className="text-[#85877F] mx-1.5">·</span>
                  <span className="text-[#343A35]/85">{activeItem.note}</span>
                </div>
                <span className="font-semibold text-[#587B3F] shrink-0 tabular-nums">
                  {activeItem.brochureDistanceKm} km (Brochure)
                </span>
              </div>
            </div>
          </div>

          {/* Verified Brochure Distance Rows */}
          <div className="lg:col-span-5 lg:order-1">
            <SectionHeading
              eyebrow="Location & Connectivity"
              title="Your World Just a Step Away"
              description="Positioned directly along the Dhandhuka–Fedra State Highway at Haripura, Dhandhuka near the Dholera Smart City region."
              className="mb-6"
            />

            <div className="bg-[#F7F5EC] rounded-xl border border-[#173B29]/15 divide-y divide-[#173B29]/12 overflow-hidden mb-4">
              {OFFICIAL_CONNECTIVITY.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    aria-pressed={isActive}
                    className={`w-full min-h-[56px] py-3 px-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#173B29] ${
                      isActive ? 'bg-white' : 'hover:bg-white/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#173B29] flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isActive ? 'bg-[#C4A46B]' : 'bg-[#587B3F]/45'
                          }`}
                        />
                        <span className="truncate">{item.name}</span>
                      </div>
                      <div className="text-xs text-[#85877F] mt-0.5 pl-3 line-clamp-1">
                        {item.note}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-display text-xl text-[#173B29] tabular-nums leading-none">
                        {item.brochureDistanceKm} km
                      </div>
                      <div className="text-[10px] text-[#85877F] mt-0.5">Brochure stated</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#85877F] leading-relaxed mb-4">
              Note: Distances above are <strong>brochure-stated distances</strong> from official
              Mayur Vantara Brochure Page 6 and have not been independently verified as live
              driving distances or travel times.
            </p>

            <a
              href="https://www.google.com/maps/search/?api=1&query=Haripura+Dhandhuka+Gujarat"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#173B29] bg-white hover:bg-[#173B29] hover:text-white border border-[#173B29]/25 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29]"
            >
              <span>Open Haripura, Dhandhuka on Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
