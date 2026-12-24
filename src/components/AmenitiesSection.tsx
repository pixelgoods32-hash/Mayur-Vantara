import React from 'react';
import {
  BrickWall,
  DoorOpen,
  Droplets,
  Home,
  Route,
  ShieldCheck,
  Trees,
  Zap,
} from 'lucide-react';
import { LIFESTYLE_HIGHLIGHTS, VERIFIED_AMENITIES } from '../shared/brochureData.ts';
import { HorizontalRail } from './ui/HorizontalRail.tsx';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';
import { SectionHeading } from './ui/SectionHeading.tsx';

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  'gated-entry': <DoorOpen className="w-5 h-5 stroke-[1.6]" />,
  'club-house': <Home className="w-5 h-5 stroke-[1.6]" />,
  'security-cabin': <ShieldCheck className="w-5 h-5 stroke-[1.6]" />,
  'tree-plantation': <Trees className="w-5 h-5 stroke-[1.6]" />,
  'boundary-wall': <BrickWall className="w-5 h-5 stroke-[1.6]" />,
  'electricity-supply': <Zap className="w-5 h-5 stroke-[1.6]" />,
  'inside-road-cc-block': <Route className="w-5 h-5 stroke-[1.6]" />,
  'water-supply': <Droplets className="w-5 h-5 stroke-[1.6]" />,
};

/**
 * Compact, mobile-first Lifestyle & Verified Amenities section (Phase 2).
 * Uses HorizontalRail on mobile and responsive grid on tablet/desktop.
 * Displays strictly brochure-verified amenities and original project images.
 */
export const AmenitiesSection: React.FC = () => {
  return (
    <section
      id="amenities"
      className="bg-white py-10 sm:py-16 border-b border-[#173B29]/10 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* Compact split header with curved community lawn image */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center mb-8 sm:mb-12">
          <div className="lg:col-span-6">
            <SectionHeading
              eyebrow="Lifestyle & Infrastructure"
              title="Amenities That Enhance Everyday Living"
              description="Thoughtful community spaces and core residential infrastructure featured in the official Mayur Vantara brochure."
            />
          </div>
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden mask-lawn-curve aspect-[16/10] sm:aspect-[16/9] max-h-64 w-full bg-[#ECE9D8]">
              <ResponsiveImage
                src="/assets/editorial/amenity_family.jpg"
                alt="Community lawn lifestyle featured in the Mayur Vantara brochure"
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="w-full h-full object-cover object-center"
                fallback={
                  <div className="w-full h-full flex items-center justify-center text-[#173B29] font-display text-lg">
                    Community Lawn Living
                  </div>
                }
              />
            </div>
          </div>
        </div>

        {/* 4 Lifestyle Photo Cards — swipeable rail on mobile, 4-col grid on desktop */}
        <HorizontalRail
          ariaLabel="Lifestyle highlights"
          mobileItemWidthClassName="w-[74vw] max-w-[260px]"
          desktopGridClassName="sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-5"
          className="mb-8 sm:mb-12"
        >
          {LIFESTYLE_HIGHLIGHTS.map((item, idx) => (
            <figure key={item.id} className="group flex flex-col h-full">
              <div
                className={`overflow-hidden aspect-[4/5] bg-[#F7F5EC] mb-3 ${
                  idx % 2 === 0 ? 'mask-leaf-arch-left' : 'mask-leaf-arch-right'
                }`}
              >
                <ResponsiveImage
                  src={item.image}
                  alt={item.title}
                  sizes="(max-width: 640px) 74vw, (max-width: 1024px) 46vw, 24vw"
                  className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  fallback={
                    <div className="w-full h-full flex items-center justify-center bg-[#ECE9D8] text-[#173B29] font-display text-base">
                      {item.title}
                    </div>
                  }
                />
              </div>
              <figcaption>
                <h3 className="font-display text-xl text-[#173B29] leading-snug">{item.title}</h3>
                <p className="text-xs sm:text-[13px] text-[#85877F] mt-1 leading-relaxed">
                  {item.caption}
                </p>
              </figcaption>
            </figure>
          ))}
        </HorizontalRail>

        {/* Compact 8 Verified Brochure Infrastructure Amenities */}
        <div className="rounded-xl border border-[#587B3F]/30 bg-[#F7F5EC] p-5 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6 pb-4 border-b border-[#173B29]/12">
            <div>
              <h3 className="font-display text-xl sm:text-2xl text-[#173B29]">
                Verified Project Amenities
              </h3>
              <p className="text-xs sm:text-sm text-[#85877F] mt-0.5">
                Core infrastructure referenced in the official Mayur Vantara brochure.
              </p>
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#587B3F]">
              8 Brochure-Confirmed Features
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-5 sm:gap-x-6 sm:gap-y-6">
            {VERIFIED_AMENITIES.map((amenity) => (
              <div key={amenity.id} className="flex flex-col items-start">
                <div className="w-10 h-10 rounded-full bg-white border border-[#587B3F]/25 flex items-center justify-center text-[#173B29] mb-2.5">
                  {AMENITY_ICONS[amenity.id]}
                </div>
                <h4 className="text-xs sm:text-sm font-semibold text-[#173B29] leading-snug">
                  {amenity.title}
                </h4>
                <p className="text-[11px] sm:text-xs leading-relaxed text-[#343A35]/80 mt-1">
                  {amenity.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
