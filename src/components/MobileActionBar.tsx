import React from 'react';
import { Calendar, MessageCircle, Phone } from 'lucide-react';
import type { PublicConfig } from '../shared/types.ts';

export interface MobileActionBarProps {
  config: PublicConfig | null;
  onBookVisit: () => void;
  onOpenContact: () => void;
}

/**
 * Fixed bottom conversion bar visible ONLY on mobile (`md:hidden`).
 * Uses verified contact numbers when configured in Admin Settings and falls back
 * honestly to the Contact section when numbers are blank — never invents phone numbers.
 */
export const MobileActionBar: React.FC<MobileActionBarProps> = ({
  config,
  onBookVisit,
  onOpenContact,
}) => {
  const cleanPhone = (config?.contactPhone || '').replace(/[^+\d]/g, '');
  const telHref = cleanPhone ? `tel:${cleanPhone}` : null;

  const whatsappDigits = (config?.whatsappNumber || '').replace(/\D/g, '');
  const whatsappHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        'Hello, I would like information about Mayur Vantara residential plots.'
      )}`
    : null;

  return (
    <nav
      aria-label="Quick contact actions"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#092B1B]/95 backdrop-blur-md border-t border-white/15 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_-8px_rgba(0,0,0,0.4)]"
    >
      <div className="grid grid-cols-3 gap-2">
        {telHref ? (
          <a
            href={telHref}
            aria-label={`Call sales office at ${config?.contactPhone}`}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            <Phone className="w-4 h-4 shrink-0 text-[#C4A46B]" />
            <span>Call</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={onOpenContact}
            aria-label="Contact sales office (view email and enquiry form)"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            <Phone className="w-4 h-4 shrink-0 text-[#C4A46B]" />
            <span>Call</span>
          </button>
        )}

        {whatsappHref ? (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Message sales team on WhatsApp"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366]/20 border border-[#25D366]/45 text-white text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            <MessageCircle className="w-4 h-4 shrink-0 text-[#4ADE80]" />
            <span>WhatsApp</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={onOpenContact}
            aria-label="Request a WhatsApp callback via enquiry form"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4A46B]"
          >
            <MessageCircle className="w-4 h-4 shrink-0 text-[#C4A46B]" />
            <span>WhatsApp</span>
          </button>
        )}

        <button
          type="button"
          onClick={onBookVisit}
          aria-label="Book a site visit"
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C4A46B] hover:bg-[#D4B67E] text-[#092B1B] text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>Site Visit</span>
        </button>
      </div>
    </nav>
  );
};
