import React, { useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { OFFICIAL_CONNECTIVITY } from '../shared/brochureData.ts';

export const ConnectivitySection: React.FC = () => {
  const [activeId, setActiveId] = useState<string>('state-highway');
  const activeItem =
    OFFICIAL_CONNECTIVITY.find((c) => c.id === activeId) ?? OFFICIAL_CONNECTIVITY[0];

  return (
    <section id="connectivity" className="bg-[#ECE9D8] py-14 sm:py-20 border-b border-[#343A35]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left: Brochure Distance Table (Brochure Page 6) */}
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-2">
              Brochure Page 6 · Connectivities
            </p>
            <h2 className="font-display text-[clamp(1.9rem,3vw,2.75rem)] leading-[1.15] text-[#173B29] mb-4">
              Your World Just a Step Away
            </h2>
            <p className="text-sm text-[#343A35]/85 leading-relaxed mb-8">
              Located directly on the Dhandhuka–Fedra State Highway at Haripura, Dhandhuka, near
              the Ahmedabad–Dholera Expressway corridor and Dholera Smart City.
            </p>

            {/* 6 Official Brochure-Stated Distance Rows */}
            <div className="border-t border-[#173B29]/20 divide-y divide-[#173B29]/15 mb-6">
              {OFFICIAL_CONNECTIVITY.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className={`w-full py-4 px-3 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-[#F7F5EC]' : 'hover:bg-[#F7F5EC]/60'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#173B29]">{item.name}</div>
                      <div className="text-xs text-[#85877F] mt-0.5">{item.note}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-display text-2xl text-[#173B29] tabular-nums leading-none">
                        {item.brochureDistanceKm} km
                      </div>
                      <div className="text-[10px] text-[#85877F] mt-1">Brochure stated</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[#85877F] leading-relaxed mb-5">
              Note: Distances listed above are <strong>brochure-stated distances</strong> from
              official Mayur Vantara Page 6 and have not been independently verified as live
              turn-by-turn driving distances.
            </p>

            <a
              href="https://www.google.com/maps/search/?api=1&query=Haripura+Dhandhuka+Gujarat"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#173B29] hover:text-[#587B3F] underline underline-offset-4"
            >
              <span>Open Haripura, Dhandhuka on Map for live directions</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Right: Interactive Brochure Map with Pins */}
          <div className="lg:col-span-7">
            <div className="bg-white rounded-xl border border-[#173B29]/15 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#173B29]/10 flex items-center justify-between gap-4">
                <div className="text-xs font-semibold text-[#173B29]">
                  Brochure Connectivity Map · Haripura &amp; Dholera Corridor
                </div>
                <span className="text-[11px] text-[#85877F]">Select a pin to highlight</span>
              </div>

              <div className="relative bg-[#F2F2EF] overflow-hidden">
                <img
                  src="/assets/editorial/connectivity_map.jpg"
                  alt="Official Mayur Vantara brochure connectivity map showing Dhandhuka, Fedra, Pipli, DSIR Boundary, Dholera Airport, and Lothal"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block select-none"
                />

                {/* Interactive Landmark Pins */}
                {OFFICIAL_CONNECTIVITY.map((item) => {
                  const isActive = item.id === activeId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      style={{ left: `${item.mapX}%`, top: `${item.mapY}%` }}
                      aria-label={`${item.name}: ${item.brochureDistanceKm} km (brochure stated)`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
                        isActive
                          ? 'bg-[#173B29] text-white px-2.5 py-1 scale-110 z-20 shadow-md'
                          : 'bg-white/95 text-[#173B29] p-1.5 border border-[#173B29]/30 hover:scale-110 z-10 shadow-sm'
                      }`}
                    >
                      <MapPin className={isActive ? 'w-3.5 h-3.5 text-[#C4A46B]' : 'w-3.5 h-3.5'} />
                      {isActive && (
                        <span className="hidden sm:inline text-[11px] font-semibold whitespace-nowrap">
                          {item.name} · {item.brochureDistanceKm} km
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="px-5 py-3.5 bg-[#F7F5EC] border-t border-[#173B29]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-[#173B29]">{activeItem.name}</strong>
                  <span className="text-[#85877F] mx-2">·</span>
                  <span className="text-[#343A35]">{activeItem.note}</span>
                </div>
                <span className="font-semibold text-[#587B3F] shrink-0 tabular-nums">
                  {activeItem.brochureDistanceKm} km (Brochure)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
