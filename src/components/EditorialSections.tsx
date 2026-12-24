import React, { useState } from 'react';
import {
  BrickWall,
  Droplets,
  Home,
  Route,
  ShieldCheck,
  Trees,
  Zap,
  DoorOpen,
} from 'lucide-react';
import {
  DEVELOPER_METRICS,
  LIFESTYLE_HIGHLIGHTS,
  VERIFIED_AMENITIES,
} from '../shared/brochureData.ts';
import { MayurVantaraCrest, MirrikhGroupMark } from './BrandMarks.tsx';

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  'gated-entry': <DoorOpen className="w-6 h-6 stroke-[1.5]" />,
  'club-house': <Home className="w-6 h-6 stroke-[1.5]" />,
  'security-cabin': <ShieldCheck className="w-6 h-6 stroke-[1.5]" />,
  'tree-plantation': <Trees className="w-6 h-6 stroke-[1.5]" />,
  'boundary-wall': <BrickWall className="w-6 h-6 stroke-[1.5]" />,
  'electricity-supply': <Zap className="w-6 h-6 stroke-[1.5]" />,
  'inside-road-cc-block': <Route className="w-6 h-6 stroke-[1.5]" />,
  'water-supply': <Droplets className="w-6 h-6 stroke-[1.5]" />,
};

interface EditorialSectionsProps {
  liveSummary?: {
    total: number;
    available: number;
    reserved: number;
    sold: number;
  };
}

export const ProjectIntroductionSection: React.FC<EditorialSectionsProps> = ({ liveSummary }) => {
  return (
    <section
      id="introduction"
      className="relative bg-[#F7F5EC] overflow-hidden border-b border-[#343A35]/10"
    >
      {/* Subtle watercolor corner wash from Brochure Page 2 */}
      <img
        src="/assets/editorial/watercolor_corner.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none select-none hidden md:block absolute top-0 left-0 w-64 opacity-45 mix-blend-multiply"
      />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 pt-16 sm:pt-24 pb-12 sm:pb-16 text-center">
        <MayurVantaraCrest tone="dark" size="md" className="mb-10" />

        <h2 className="font-display text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.15] text-[#173B29] mb-8">
          A Place Where Nature and Possibility Come Together
        </h2>

        <div className="space-y-5 text-[15px] sm:text-base leading-[1.78] text-[#343A35] max-w-2xl mx-auto">
          <p>
            Mayur Vantara by Mirrikh Group is an exclusive residential plotting project
            featuring 852 residential plots, strategically located along a 4-lane State Highway,
            with convenient access via the adjoining village road.
          </p>
          <p>
            Inspired by nature and greenery, the project offers an opportunity to embrace a
            peaceful lifestyle surrounded by natural landscapes in Haripura, Dhandhuka near
            Dholera Smart City.
          </p>
          <p>
            Enjoy direct highway connectivity linking everyday travel across Dhandhuka, Fedra,
            and the emerging Dholera Special Investment Region.
          </p>
        </div>

        <p className="font-display text-2xl sm:text-3xl text-[#587B3F] mt-12">
          Where Nature Becomes Your Neighbour
        </p>
      </div>

      {/* Verified Project Statistics Row (No invented land area or open-space percentages) */}
      <div className="relative z-10 max-w-6xl mx-auto px-6 sm:px-8 pb-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-b border-[#173B29]/15 bg-[#F7F5EC]/90 backdrop-blur-sm">
          <div className="py-7 px-5 sm:border-r border-b sm:border-b-0 lg:border-b-0 border-[#173B29]/12 text-center">
            <div className="font-display text-3xl text-[#173B29] tabular-nums">852</div>
            <div className="text-xs font-medium tracking-wide text-[#85877F] mt-1.5">
              Residential Plots
            </div>
            {liveSummary && (
              <div className="text-xs text-[#587B3F] mt-1 tabular-nums">
                {liveSummary.available} available
              </div>
            )}
          </div>
          <div className="py-7 px-5 lg:border-r border-b sm:border-b-0 border-[#173B29]/12 text-center">
            <div className="font-display text-2xl text-[#173B29]">Haripura</div>
            <div className="text-xs font-medium tracking-wide text-[#85877F] mt-2">
              Dhandhuka, Gujarat
            </div>
          </div>
          <div className="py-7 px-5 sm:border-r border-b sm:border-b-0 border-[#173B29]/12 text-center">
            <div className="font-display text-2xl text-[#173B29]">State Highway</div>
            <div className="text-xs font-medium tracking-wide text-[#85877F] mt-2">
              Dhandhuka–Fedra 4-Lane
            </div>
          </div>
          <div className="py-7 px-5 text-center">
            <div className="font-display text-2xl text-[#173B29]">Dholera Region</div>
            <div className="text-xs font-medium tracking-wide text-[#85877F] mt-2">
              Near Dholera Smart City
            </div>
          </div>
        </div>
      </div>

      {/* Bottom watercolor botanical landscape matching Brochure Page 2 */}
      <div className="relative w-full h-40 sm:h-56 overflow-hidden">
        <img
          src="/assets/editorial/watercolor_trees.jpg"
          alt="Watercolor botanical landscape illustration"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-bottom mix-blend-multiply opacity-85"
        />
      </div>
    </section>
  );
};

export const LifestyleAmenitiesSection: React.FC = () => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <section
      id="amenities"
      className="relative bg-white overflow-hidden py-14 sm:py-24 border-b border-[#343A35]/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* Top split header with curved family lawn image (Brochure Page 3) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center mb-16">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-3">
              Lifestyle &amp; Infrastructure
            </p>
            <h2 className="font-display text-[clamp(2rem,3.4vw,3rem)] leading-[1.15] text-[#173B29] mb-5">
              Amenities That Enhance Everyday Living
            </h2>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#343A35]/90 max-w-lg">
              Comfort, convenience, and thoughtful residential infrastructure come together
              across Mayur Vantara — showcasing the lifestyle amenities featured in the official
              project brochure.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden mask-lawn-curve h-64 sm:h-80 bg-[#ECE9D8]">
              {!failedImages['family'] ? (
                <img
                  src="/assets/editorial/amenity_family.jpg"
                  alt="Children enjoying the green lawn community lifestyle"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() => setFailedImages((p) => ({ ...p, family: true }))}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#173B29] font-display text-xl">
                  Community Lawn Living
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4 Organic Curved Lifestyle Cards (Indoor Games, Fitness Zone, Club House, Kids Play Area) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-20">
          {LIFESTYLE_HIGHLIGHTS.map((item, idx) => (
            <figure key={item.id} className="group flex flex-col">
              <div
                className={`overflow-hidden h-72 bg-[#F7F5EC] mb-4 ${
                  idx % 2 === 0 ? 'mask-leaf-arch-left' : 'mask-leaf-arch-right'
                }`}
              >
                {!failedImages[item.id] ? (
                  <img
                    src={item.image}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    onError={() => setFailedImages((p) => ({ ...p, [item.id]: true }))}
                    className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#ECE9D8] text-[#173B29] font-display text-lg">
                    {item.title}
                  </div>
                )}
              </div>
              <figcaption>
                <h3 className="font-display text-2xl text-[#173B29]">{item.title}</h3>
                <p className="text-sm text-[#85877F] mt-1 leading-relaxed">{item.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>

        {/* Official Verified Infrastructure & Amenities Panel (Brochure Page 3 Box) */}
        <div className="rounded-xl border border-[#587B3F]/40 bg-[#F7F5EC] p-6 sm:p-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 pb-6 border-b border-[#173B29]/12">
            <div>
              <h3 className="font-display text-2xl sm:text-3xl text-[#173B29]">
                Verified Project Amenities
              </h3>
              <p className="text-sm text-[#85877F] mt-1">
                Core infrastructure and facilities referenced in the Mayur Vantara brochure.
              </p>
            </div>
            <span className="text-xs text-[#587B3F] font-medium">
              8 Brochure-Confirmed Features
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
            {VERIFIED_AMENITIES.map((amenity) => (
              <div key={amenity.id} className="flex flex-col items-start">
                <div className="w-11 h-11 rounded-full bg-white border border-[#587B3F]/25 flex items-center justify-center text-[#173B29] mb-3">
                  {AMENITY_ICONS[amenity.id]}
                </div>
                <h4 className="text-sm font-semibold tracking-wide text-[#173B29]">
                  {amenity.title}
                </h4>
                <p className="text-xs leading-relaxed text-[#343A35]/80 mt-1.5">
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

export const AboutDeveloperSection: React.FC = () => {
  return (
    <section
      id="developer"
      className="bg-[#ECE9D8] py-14 sm:py-20 border-b border-[#343A35]/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="mb-6">
              <MirrikhGroupMark tone="dark" />
            </div>
            <h2 className="font-display text-[clamp(2rem,3vw,2.75rem)] leading-[1.15] text-[#173B29] mb-4">
              Invest in New India with Mirrikh Group
            </h2>
            <p className="text-sm font-semibold tracking-wide text-[#F47721] mb-4">
              Serving Customers Since 2012 in Dholera Smart City
            </p>
            <p className="text-[15px] leading-relaxed text-[#343A35]/90 mb-5">
              Operating across Real Estate, Construction, and Hospitality, Mirrikh Infratech
              Pvt. Ltd. delivers a complete ecosystem covering Buy, Build, Rent, and Sell.
            </p>
            <blockquote className="text-sm italic text-[#173B29] border-t border-b border-[#173B29]/15 py-3.5">
              “Customer satisfaction for value for their money is our motto.”
            </blockquote>
          </div>

          <div className="lg:col-span-7">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-10">
              {DEVELOPER_METRICS.map((item) => (
                <div key={item.label} className="bg-[#F7F5EC] p-6 rounded-lg border border-[#173B29]/10">
                  <div className="font-display text-3xl text-[#173B29] tabular-nums">
                    {item.value}
                  </div>
                  <div className="text-xs font-medium text-[#85877F] mt-1.5">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#343A35]/80">
              <span className="font-semibold text-[#173B29]">Real Estate</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#173B29]">Construction</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#173B29]">Hospitality</span>
              <span aria-hidden="true">·</span>
              <a
                href="https://www.mirrikh.com"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[#C4A46B] underline-offset-4 hover:text-[#173B29]"
              >
                www.mirrikh.com
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const GallerySection: React.FC = () => {
  const [activeImage, setActiveImage] = useState<{ src: string; title: string; subtitle: string } | null>(null);

  const items = [
    {
      src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b.jpg',
      title: 'Project Cover Edition',
      subtitle: 'Botanical Identity · Official Brochure Page 1',
    },
    {
      src: '/assets/editorial/hero_leaves_clean.jpg',
      title: 'Botanical Atmosphere',
      subtitle: 'Nature-First Vision · Haripura, Dhandhuka',
    },
    {
      src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232.jpg',
      title: 'Amenities & Lifestyle Spread',
      subtitle: 'Verified Community Facilities · Brochure Page 3',
    },
    {
      src: '/assets/editorial/master_plan_ref.jpg',
      title: 'Official 852-Plot Master Plan',
      subtitle: 'Dhandhuka–Fedra State Highway · Brochure Page 4',
    },
    {
      src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7.jpg',
      title: 'Regional Connectivity Map',
      subtitle: 'Dholera Corridor · Brochure Page 6',
    },
    {
      src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368.jpg',
      title: 'Official Area Statement',
      subtitle: 'Plots 1–852 Schedule · Brochure Page 5',
    },
  ];

  return (
    <section id="gallery" className="bg-[#F7F5EC] py-14 sm:py-20 border-b border-[#343A35]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-2">
              Official Brochure Gallery
            </p>
            <h2 className="font-display text-[clamp(1.9rem,3vw,2.75rem)] text-[#173B29]">
              Visual Archive &amp; Plates
            </h2>
          </div>
          <p className="text-xs text-[#85877F] max-w-sm">
            Select any plate to inspect the full official Mayur Vantara brochure artwork.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => setActiveImage(item)}
              className="group text-left bg-white rounded-lg overflow-hidden border border-[#173B29]/10 hover:border-[#173B29]/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29]"
            >
              <div className="h-56 overflow-hidden bg-[#ECE9D8]">
                <img
                  src={item.src}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-4">
                <h3 className="font-display text-lg text-[#173B29]">{item.title}</h3>
                <p className="text-xs text-[#85877F] mt-0.5">{item.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Lightbox modal */}
      {activeImage && (
        <div
          className="fixed inset-0 z-50 bg-[#092B1B]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[90vh] bg-[#F7F5EC] rounded-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#173B29]/12">
              <div>
                <div className="font-display text-lg text-[#173B29]">{activeImage.title}</div>
                <div className="text-xs text-[#85877F]">{activeImage.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveImage(null)}
                className="px-3 py-1.5 text-xs font-semibold text-[#173B29] hover:bg-[#ECE9D8] rounded transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#ECE9D8] p-4 flex items-center justify-center">
              <img
                src={activeImage.src}
                alt={activeImage.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[75vh] object-contain rounded shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
