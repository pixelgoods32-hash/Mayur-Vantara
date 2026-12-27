import React, { useEffect, useState } from 'react';
import { ExternalLink, Lock, X } from 'lucide-react';
import type { PublicConfig } from '../shared/types.ts';
import { MirrikhGroupMark } from './BrandMarks.tsx';

export interface FooterSectionProps {
  config: PublicConfig | null;
  onOpenAdmin?: () => void;
}

const FOOTER_NAV = [
  { href: '#hero', label: 'Home' },
  { href: '#highlights', label: 'About' },
  { href: '#amenities', label: 'Amenities' },
  { href: '#plots', label: 'Explore Plots' },
  { href: '#connectivity', label: 'Location' },
  { href: '#contact', label: 'Contact' },
];

/**
 * Compact public footer for Mayur Vantara 2.0 (Phase 4).
 * Admin Portal intentionally remains off the public footer and navigation.
 * Contact details and social links render strictly from verified config values.
 */
export const FooterSection: React.FC<FooterSectionProps> = ({ config, onOpenAdmin }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => {
    const targetUrl = config?.websiteUrl;
    if (!targetUrl) return;
    let cancelled = false;

    import('qrcode')
      .then((mod) =>
        mod.default.toDataURL(targetUrl, {
          width: 144,
          margin: 1,
          color: { dark: '#173B29', light: '#F7F5EC' },
        })
      )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [config?.websiteUrl]);

  useEffect(() => {
    if (!legalModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegalModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalModal]);

  const cleanBaseUrl = (config?.websiteUrl || '').replace(/\/+$/, '').toLowerCase();
  const realSocialLinks = (config?.socialLinks || []).filter((soc) => {
    const norm = soc.url.replace(/\/+$/, '').toLowerCase();
    return Boolean(norm) && norm !== cleanBaseUrl && norm !== 'https://www.mirrikh.com';
  });

  const cleanPhone = (config?.contactPhone || '').replace(/[^+\d]/g, '');

  return (
    <footer className="bg-[#ECE9D8] text-[#343A35] border-t border-[#173B29]/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#173B29]/12">
          {/* Identity */}
          <div className="md:col-span-4 space-y-3">
            <MirrikhGroupMark tone="dark" />
            <p className="text-xs leading-relaxed text-[#343A35]/85 max-w-xs">
              Mayur Vantara — a residential plotted development featuring 852 plots at Haripura,
              Dhandhuka near Dholera Smart City, by{' '}
              {config?.corporateEntity || 'Mirrikh Infratech Pvt. Ltd.'}.
            </p>
            {config?.websiteUrl && (
              <a
                href={config.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#173B29] underline underline-offset-4 hover:text-[#587B3F]"
              >
                <span>{config.websiteUrl.replace(/^https?:\/\//, '')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {/* Section Navigation */}
          <div className="md:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#173B29] mb-3">
              Explore
            </h3>
            <ul className="space-y-1.5 text-xs">
              {FOOTER_NAV.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-[#343A35]/85 hover:text-[#173B29] transition-colors"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Offices & Verified Contact Info */}
          <div className="md:col-span-4 space-y-3 text-xs">
            {(config?.offices || []).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-3">
                {config!.offices.map((office) => (
                  <div key={office.label}>
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#173B29] mb-0.5">
                      {office.label}
                    </div>
                    <p className="leading-relaxed text-[#343A35]/80">{office.address}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1 pt-1">
              {config?.contactEmail && (
                <div>
                  <span className="text-[#85877F]">Email: </span>
                  <a
                    href={`mailto:${config.contactEmail}`}
                    className="font-medium text-[#173B29] hover:underline"
                  >
                    {config.contactEmail}
                  </a>
                </div>
              )}
              {cleanPhone && config?.contactPhone && (
                <div>
                  <span className="text-[#85877F]">Phone: </span>
                  <a
                    href={`tel:${cleanPhone}`}
                    className="font-medium text-[#173B29] tabular-nums hover:underline"
                  >
                    {config.contactPhone}
                  </a>
                </div>
              )}
            </div>

            {realSocialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                {realSocialLinks.map((soc) => (
                  <a
                    key={soc.name}
                    href={soc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-[#343A35]/80 hover:text-[#173B29] underline underline-offset-4"
                  >
                    {soc.name}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Lazy QR Code */}
          <div className="md:col-span-2 flex flex-col md:items-end justify-start">
            {qrDataUrl && (
              <div className="bg-[#F7F5EC] p-2 rounded-lg border border-[#173B29]/15 inline-block">
                <img
                  src={qrDataUrl}
                  alt="Scan to visit official developer website"
                  className="w-24 h-24 block"
                />
              </div>
            )}
          </div>
        </div>

        {/* Brochure / RERA Disclaimer */}
        <div className="py-4 border-b border-[#173B29]/10 text-[11px] leading-relaxed text-[#343A35]/75">
          <strong className="text-[#173B29]">MahaRERA / GujRERA Information: </strong>
          <span className="tabular-nums">
            {config?.reraRegistrationNo || 'Subject to official verification'}.{' '}
          </span>
          {config?.reraNote ||
            'Project details, plot areas, and distances presented on this website are based on the official Mayur Vantara brochure by Mirrikh Group. Prospective buyers are advised to independently verify registration details, title documents, actual dimensions, and availability prior to any transaction.'}
        </div>

        {/* Quiet Copyright & Legal Bar */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#85877F]">
          <div>
            © {new Date().getFullYear()} Mayur Vantara · Mirrikh Group. All rights reserved.
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-[#173B29] transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-[#173B29] transition-colors cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1 hover:text-[#173B29] transition-colors cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                <span>Admin</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline Legal Modals */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 bg-[#092B1B]/80 backdrop-blur-sm flex items-center justify-center p-4 animate-mv-fade"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="bg-[#F7F5EC] text-[#343A35] max-w-lg w-full rounded-2xl p-6 shadow-xl max-h-[85dvh] overflow-auto animate-mv-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-display text-2xl text-[#173B29]">
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close legal dialog"
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#ECE9D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {legalModal === 'privacy' ? (
              <div className="space-y-3 text-sm leading-relaxed">
                <p>
                  Enquiry and site visit details submitted on this website (name, phone, email,
                  and plot preferences) are stored securely on the application server solely to
                  respond to your Mayur Vantara property request.
                </p>
                <p>
                  Information may be synchronized with Mirrikh Group’s authorized CRM platform
                  for customer follow-up when configured. We never sell personal contact details
                  to unrelated third parties.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-sm leading-relaxed">
                <p>
                  Developers, society, and associations reserve the right to modify terms,
                  conditions, rules, regulations, and layout plans as stated in the official
                  Mayur Vantara brochure.
                </p>
                <p>
                  Brochure-stated distances, plot areas (in square yards inclusive of undivided
                  proportionate share in common roads and plots), and availability indicators are
                  informational and must be verified against official legal documents prior to
                  transaction.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </footer>
  );
};
