import React from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import { MayurVantaraCrest, MirrikhGroupMark } from './BrandMarks.tsx';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';

interface HeroSectionProps {
  onExplorePlots: () => void;
  onBookVisit: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onExplorePlots,
  onBookVisit,
}) => {
  return (
    <section
      id="hero"
      className="relative min-h-[82svh] sm:min-h-[88vh] w-full flex flex-col justify-between overflow-hidden bg-[#092B1B] text-white"
    >
      {/* Prioritized responsive botanical photography from official brochure */}
      <div className="absolute inset-0 z-0">
        <ResponsiveImage
          src="/assets/editorial/hero_leaves_clean.jpg"
          alt="Sunlit botanical foliage representing Mayur Vantara by Mirrikh Group"
          sizes="100vw"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          className="w-full h-full object-cover object-center opacity-80"
          fallback={
            <div className="w-full h-full bg-gradient-to-br from-[#092B1B] via-[#173B29] to-[#234f37]" />
          }
        />
        {/* Measured scrim for crisp WCAG AA readability without muting foliage */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#092B1B]/72 via-[#092B1B]/46 to-[#092B1B]/86"
        />
      </div>

      {/* Main editorial centerpiece */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 sm:px-8 pt-20 pb-8 sm:pt-24 sm:pb-12 max-w-4xl mx-auto">
        <div className="mb-4 sm:mb-5">
          <MirrikhGroupMark tone="light" compact />
        </div>

        <MayurVantaraCrest tone="light" size="md" className="mb-4 sm:mb-6" />

        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#C4A46B] mb-3 sm:mb-4">
          Haripura · Dhandhuka · Gujarat
        </p>

        <h1 className="font-display text-[clamp(2.15rem,5vw,4rem)] leading-[1.08] tracking-tight text-white max-w-2xl mb-4 sm:mb-5">
          Where Nature Meets Luxury Living.
        </h1>

        <p className="text-[15px] sm:text-[17px] leading-relaxed text-[#F7F5EC]/90 max-w-xl mb-7 sm:mb-9 font-normal">
          Discover a thoughtfully planned residential destination designed around nature,
          community and a better way of living.
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={onExplorePlots}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold text-[#092B1B] bg-[#C4A46B] hover:bg-[#D4B67E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span>Explore Residential Plots</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onBookVisit}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-medium text-white border border-white/45 hover:border-white hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Book a Site Visit</span>
          </button>
        </div>
      </div>

      {/* Compact verified brochure reference bar */}
      <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pb-5 sm:pb-6 pt-4 border-t border-white/12 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/80">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1">
          <span className="tabular-nums font-medium text-white">852 Residential Plots</span>
          <span aria-hidden="true">·</span>
          <span>Dhandhuka–Fedra State Highway</span>
          <span aria-hidden="true">·</span>
          <span>Near Dholera Smart City</span>
        </div>
        <span className="text-[#C4A46B] font-display italic text-sm sm:text-base tracking-wide">
          Where Nature Becomes Your Neighbour
        </span>
      </div>
    </section>
  );
};
