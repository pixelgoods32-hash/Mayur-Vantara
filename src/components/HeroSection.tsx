import React, { useState } from 'react';
import { ArrowDownRight } from 'lucide-react';
import { MayurVantaraCrest, MirrikhGroupMark } from './BrandMarks.tsx';

interface HeroSectionProps {
  onExplorePlots: () => void;
  onBookVisit: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExplorePlots,
  onBookVisit,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section
      id="hero"
      className="relative min-h-[88svh] sm:min-h-[92vh] w-full flex flex-col justify-between overflow-hidden bg-[#092B1B] text-white"
    >
      {/* Cinematic botanical leaf photography backdrop (Brochure Page 1) */}
      <div className="absolute inset-0 z-0">
        {!imgFailed ? (
          <img
            src="/assets/editorial/hero_leaves_clean.jpg"
            alt="Sunlit botanical leaves representing Mayur Vantara"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center scale-105 opacity-75"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#092B1B] via-[#173B29] to-[#234f37]" />
        )}
        {/* Measured contrast scrim ensuring WCAG AA legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#092B1B]/85 via-[#092B1B]/50 to-[#092B1B]/90" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(196,164,107,0.18),transparent_52%)]" />
      </div>

      {/* Main editorial centerpiece */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 sm:px-6 pt-24 pb-10 sm:pt-28 sm:pb-16 max-w-4xl mx-auto">
        <div className="mb-5 sm:mb-7">
          <MirrikhGroupMark tone="light" compact />
        </div>

        <MayurVantaraCrest tone="light" size="lg" className="mb-5 sm:mb-7" />

        <p className="text-[11px] sm:text-sm font-medium tracking-[0.22em] text-[#C4A46B] mb-4 sm:mb-5">
          Haripura · Dhandhuka · Gujarat
        </p>

        <h1 className="font-display text-[clamp(2.25rem,5vw,4.25rem)] leading-[1.08] tracking-tight text-white max-w-2xl mb-5 sm:mb-6">
          Where Nature Meets Luxury
        </h1>

        <p className="text-[15px] sm:text-lg leading-relaxed text-[#F7F5EC]/90 max-w-xl mb-8 sm:mb-10 font-normal">
          Discover an exclusive residential plotted development by Mirrikh Group,
          thoughtfully envisioned amidst natural surroundings near Dholera Smart City.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 w-full sm:w-auto">
          <button
            type="button"
            onClick={onExplorePlots}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 text-sm font-semibold text-[#092B1B] bg-[#C4A46B] hover:bg-[#d4b67e] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>Explore Available Plots</span>
            <ArrowDownRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onBookVisit}
            className="w-full sm:w-auto inline-flex items-center justify-center px-8 py-3.5 text-sm font-medium text-white border border-white/40 hover:border-white hover:bg-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            Schedule a Site Visit
          </button>
        </div>
      </div>

      {/* Bottom brochure-style corner motto bar */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-6 sm:px-8 pb-8 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/12 pt-5 text-xs text-white/75">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
          <span className="tabular-nums text-white/90 font-medium">852 Residential Plots</span>
          <span aria-hidden="true">·</span>
          <span>Dhandhuka–Fedra State Highway</span>
          <span aria-hidden="true">·</span>
          <span>Near Dholera Smart City</span>
        </div>
        <div className="text-[#C4A46B] font-display italic text-base tracking-wide">
          where nature meets luxury
        </div>
      </div>
    </section>
  );
};
