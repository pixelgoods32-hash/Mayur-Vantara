import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onExplorePlots: () => void;
}

const DESKTOP_LINKS = [
  { href: '#hero', label: 'Home' },
  { href: '#highlights', label: 'About' },
  { href: '#amenities', label: 'Amenities' },
  { href: '#connectivity', label: 'Location' },
  { href: '#contact', label: 'Contact' },
];

const MOBILE_LINKS = [
  { href: '#hero', label: 'Home' },
  { href: '#highlights', label: 'About' },
  { href: '#amenities', label: 'Amenities' },
  { href: '#plots', label: 'Explore Plots' },
  { href: '#connectivity', label: 'Location' },
  { href: '#contact', label: 'Contact' },
];

export const Navbar: React.FC<NavbarProps> = ({ onExplorePlots }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-200 ${
        scrolled || mobileOpen
          ? 'bg-[#092B1B]/95 backdrop-blur-md border-b border-white/10 shadow-[0_6px_24px_-12px_rgba(0,0,0,0.45)]'
          : 'bg-gradient-to-b from-[#092B1B]/80 to-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Brand mark & wordmark */}
        <a
          href="#hero"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B] rounded"
          aria-label="Mayur Vantara Home"
        >
          <svg
            viewBox="0 0 64 36"
            className="w-8 h-auto shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M28 31C22 29.5 19 24.5 20.5 18C21.8 12.5 26 9 31.5 8C29.5 10.8 27.8 14 28.5 18.5C29 23 32.5 26 38 26"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="28" cy="5.5" r="1.4" fill="#C4A46B" />
            <circle cx="31.5" cy="4.2" r="1.6" fill="#C4A46B" />
            <circle cx="35" cy="5.8" r="1.4" fill="#C4A46B" />
            <path d="M30 29C35 19 43 13.5 52 14.5C47.5 23.5 39.5 29.5 30 29Z" fill="#C4A46B" />
            <path d="M27.5 28.5C22.5 22 15.5 19.5 9 22C14 28.5 21 31.5 27.5 28.5Z" fill="#FFFFFF" opacity="0.92" />
          </svg>
          <span className="font-display text-lg sm:text-xl tracking-[0.04em] leading-none">
            Mayur Vantara
          </span>
        </a>

        {/* Minimal desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {DESKTOP_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-white/85 hover:text-[#C4A46B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B] rounded"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Primary CTA + Mobile menu trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExplorePlots}
            className="hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-semibold tracking-wide text-[#092B1B] bg-[#C4A46B] hover:bg-[#D4B67E] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Explore Plots
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 -mr-1.5 text-white hover:text-[#C4A46B] rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Accessible mobile menu */}
      {mobileOpen && (
        <div
          id="mobile-navigation-drawer"
          className="md:hidden bg-[#092B1B] border-t border-white/10 px-5 pt-3 pb-5 space-y-4 animate-mv-fade"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col">
            {MOBILE_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] flex items-center text-[15px] font-medium text-white/90 hover:text-[#C4A46B] transition-colors border-b border-white/8 last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B] rounded"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onExplorePlots();
            }}
            className="w-full min-h-[46px] inline-flex items-center justify-center text-sm font-semibold text-[#092B1B] bg-[#C4A46B] hover:bg-[#D4B67E] rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Explore Residential Plots
          </button>
        </div>
      )}
    </header>
  );
};
