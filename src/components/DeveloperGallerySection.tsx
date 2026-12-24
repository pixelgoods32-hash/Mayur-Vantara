import React, { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { DEVELOPER_METRICS } from '../shared/brochureData.ts';
import { MirrikhGroupMark } from './BrandMarks.tsx';
import { SectionHeading } from './ui/SectionHeading.tsx';
import { HorizontalRail } from './ui/HorizontalRail.tsx';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';

interface GalleryItem {
  src: string;
  title: string;
  subtitle: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0001_4538420b.jpg',
    title: 'Project Cover Edition',
    subtitle: 'Official Brochure Page 1',
  },
  {
    src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0003_14b8e232.jpg',
    title: 'Amenities & Lifestyle Spread',
    subtitle: 'Official Brochure Page 3',
  },
  {
    src: '/assets/editorial/master_plan_ref.jpg',
    title: '852-Plot Master Plan',
    subtitle: 'Official Brochure Page 4',
  },
  {
    src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0005_0ebad368.jpg',
    title: 'Official Area Statement',
    subtitle: 'Plots 1–852 Schedule · Page 5',
  },
  {
    src: '/assets/aistudio/Mayur-Vantara-by-Mirrikh-Group-Web1_page-0006_564fbfc7.jpg',
    title: 'Regional Connectivity Map',
    subtitle: 'Dholera Corridor · Page 6',
  },
  {
    src: '/assets/editorial/hero_leaves_clean.jpg',
    title: 'Botanical Visual Identity',
    subtitle: 'Haripura, Dhandhuka',
  },
];

/**
 * Merged Developer Story & Visual Brochure Gallery (Phase 4).
 * Uses strictly verified brochure facts, ResponsiveImage/mediaManifest, and HorizontalRail on mobile.
 */
export const DeveloperGallerySection: React.FC = () => {
  const [activeImage, setActiveImage] = useState<GalleryItem | null>(null);

  useEffect(() => {
    if (!activeImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeImage]);

  return (
    <section
      id="developer"
      className="bg-[#F7F5EC] py-10 sm:py-16 border-b border-[#173B29]/12 overflow-hidden"
    >
      {/* Preserved anchor for any #gallery reference */}
      <div id="gallery" className="scroll-mt-20" />

      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-10 sm:space-y-14">
        {/* Developer Story Block */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="mb-4">
              <MirrikhGroupMark tone="dark" />
            </div>
            <SectionHeading
              eyebrow="About the Developer"
              title="Mirrikh Group"
              description="Operating across Real Estate, Construction, and Hospitality, Mirrikh Infratech Pvt. Ltd. serves customers across the Dholera Smart City region."
            />
            <p className="text-xs sm:text-sm font-semibold text-[#F47721] mt-3">
              Serving Customers Since 2012 in Dholera Smart City
            </p>
            <blockquote className="text-xs sm:text-sm italic text-[#173B29] border-l-2 border-[#C4A46B] pl-3.5 mt-4">
              “Customer satisfaction for value for their money is our motto.”
            </blockquote>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {DEVELOPER_METRICS.map((item) => (
                <div
                  key={item.label}
                  className="bg-white rounded-xl border border-[#173B29]/12 p-4 sm:p-5"
                >
                  <div className="font-display text-2xl sm:text-3xl text-[#173B29] tabular-nums leading-none">
                    {item.value}
                  </div>
                  <div className="text-xs font-medium text-[#85877F] mt-1.5">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#343A35]/80">
              <span>Brochure-stated group figures</span>
              <span aria-hidden="true">·</span>
              <a
                href="https://www.mirrikh.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#173B29] underline decoration-[#C4A46B] underline-offset-4 hover:text-[#587B3F]"
              >
                <span>www.mirrikh.com</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Official Brochure & Project Visual Gallery */}
        <div className="pt-8 border-t border-[#173B29]/12">
          <SectionHeading
            eyebrow="Project Gallery"
            title="Official Brochure Plates"
            description="Tap any plate to view the full official Mayur Vantara artwork."
            titleAs="h3"
            className="mb-6"
          />

          <HorizontalRail
            ariaLabel="Mayur Vantara brochure gallery"
            mobileItemWidthClassName="w-[74vw] max-w-[270px]"
            desktopGridClassName="sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-5"
          >
            {GALLERY_ITEMS.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => setActiveImage(item)}
                className="group w-full h-full text-left bg-white rounded-xl overflow-hidden border border-[#173B29]/12 hover:border-[#173B29]/35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29]"
              >
                <div className="aspect-[16/11] overflow-hidden bg-[#ECE9D8]">
                  <ResponsiveImage
                    src={item.src}
                    alt={item.title}
                    sizes="(max-width: 640px) 74vw, (max-width: 1024px) 46vw, 31vw"
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5 sm:p-4">
                  <div className="font-display text-lg text-[#173B29] leading-snug">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[#85877F] mt-0.5">{item.subtitle}</div>
                </div>
              </button>
            ))}
          </HorizontalRail>
        </div>
      </div>

      {/* Full-Resolution Responsive Lightbox */}
      {activeImage && (
        <div
          className="fixed inset-0 z-50 bg-[#092B1B]/90 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-mv-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-lightbox-title"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[90dvh] bg-[#F7F5EC] rounded-2xl overflow-hidden flex flex-col shadow-2xl animate-mv-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#173B29]/12 shrink-0">
              <div className="min-w-0">
                <div
                  id="gallery-lightbox-title"
                  className="font-display text-lg sm:text-xl text-[#173B29] truncate"
                >
                  {activeImage.title}
                </div>
                <div className="text-[11px] text-[#85877F] truncate">{activeImage.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveImage(null)}
                aria-label="Close gallery preview"
                className="w-10 h-10 flex items-center justify-center rounded-full text-[#173B29] hover:bg-[#ECE9D8] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#ECE9D8] p-3 sm:p-4 flex items-center justify-center">
              <ResponsiveImage
                src={activeImage.src}
                alt={activeImage.title}
                preferFullRes={true}
                loading="eager"
                className="max-w-full max-h-[76dvh] object-contain rounded shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
