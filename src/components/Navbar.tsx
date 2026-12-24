import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onOpenAdmin: () => void;
  onBookVisit: () => void;
}

const NAV_LINKS = [
  { href: '#introduction', label: 'Overview' },
  { href: '#amenities', label: 'Amenities' },
  { href: '#master-plan', label: 'Master Plan' },
  { href: '#plots', label: 'Plots' },
  { href: '#connectivity', label: 'Location' },
];

export const Navbar: React.FC<NavbarProps> = ({ onOpenAdmin, onBookVisit }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#092B1B]/95 backdrop-blur-md border-b border-white/10'
          : 'bg-gradient-to-b from-[#092B1B]/80 to-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#hero"
          className="font-display text-xl tracking-[0.06em] text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B] rounded"
        >
          Mayur Vantara
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-white/85 hover:text-[#C4A46B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B] rounded"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBookVisit}
            className="hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-semibold tracking-wide text-[#092B1B] bg-[#C4A46B] hover:bg-[#d4b67e] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Schedule Visit
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-white hover:text-[#C4A46B] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation sheet */}
      {mobileOpen && (
        <div className="md:hidden bg-[#092B1B] border-t border-white/10 px-6 py-5 space-y-4">
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="text-base font-medium text-white/90 hover:text-[#C4A46B] py-2.5 transition-colors border-b border-white/5"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenAdmin();
              }}
              className="text-left text-sm font-medium text-white/65 hover:text-white py-2.5 transition-colors"
            >
              Admin Portal
            </button>
          </nav>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onBookVisit();
            }}
            className="w-full py-3 text-sm font-semibold text-[#092B1B] bg-[#C4A46B] hover:bg-[#d4b67e] rounded transition-colors cursor-pointer"
          >
            Schedule a Site Visit
          </button>
        </div>
      )}
    </header>
  );
};
