import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Lock } from 'lucide-react';
import type { PublicConfig } from '../shared/types.ts';
import { MirrikhGroupMark } from './BrandMarks.tsx';

interface FooterSectionProps {
  config: PublicConfig | null;
  onOpenAdmin: () => void;
}

export const FooterSection: React.FC<FooterSectionProps> = ({ config, onOpenAdmin }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => {
    const targetUrl = config?.websiteUrl || 'https://www.mirrikh.com';
    QRCode.toDataURL(targetUrl, {
      width: 168,
      margin: 1,
      color: { dark: '#173B29', light: '#F7F5EC' },
    })
      .then(setQrDataUrl)
      .catch(() => undefined);
  }, [config?.websiteUrl]);

  return (
    <footer className="bg-[#ECE9D8] text-[#343A35] border-t border-[#173B29]/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#173B29]/15">
          {/* Developer Identity (Brochure Page 7) */}
          <div className="md:col-span-4 space-y-4">
            <MirrikhGroupMark tone="dark" />
            <p className="text-sm font-medium text-[#F47721]">
              Serving Customers Since 2012 in Dholera Smart City
            </p>
            <p className="text-xs leading-relaxed text-[#343A35]/80 max-w-xs">
              {config?.corporateEntity || 'Mirrikh Infratech Pvt. Ltd.'} — Real Estate,
              Construction &amp; Hospitality.
            </p>
            <a
              href={config?.websiteUrl || 'https://www.mirrikh.com'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs font-semibold text-[#173B29] underline underline-offset-4"
            >
              www.mirrikh.com
            </a>
          </div>

          {/* Offices (Brochure Page 7) */}
          <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {(config?.offices || []).map((office) => (
              <div key={office.label}>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#173B29] mb-2">
                  {office.label}
                </h3>
                <p className="text-xs leading-relaxed text-[#343A35]/85">{office.address}</p>
              </div>
            ))}
            <div className="sm:col-span-2 pt-2 space-y-1 text-xs">
              <div>
                <span className="text-[#85877F]">Email: </span>
                <a
                  href={`mailto:${config?.contactEmail || 'info@mirrikh.com'}`}
                  className="font-medium text-[#173B29] hover:underline"
                >
                  {config?.contactEmail || 'info@mirrikh.com'}
                </a>
              </div>
              {config?.socialLinks && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2">
                  {config.socialLinks.map((soc) => (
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
          </div>

          {/* Scannable QR Code */}
          <div className="md:col-span-3 flex flex-col md:items-end">
            {qrDataUrl && (
              <div className="bg-[#F7F5EC] p-2.5 rounded-lg border border-[#173B29]/15 inline-block">
                <img
                  src={qrDataUrl}
                  alt="Scan to visit Mirrikh Group official website"
                  className="w-28 h-28 block"
                />
              </div>
            )}
            <span className="text-[11px] text-[#85877F] mt-2 md:text-right">
              Scan for official developer site
            </span>
          </div>
        </div>

        {/* MahaRERA / GujRERA Disclaimer Section */}
        <div className="py-6 border-b border-[#173B29]/12">
          <div className="text-[11px] leading-relaxed text-[#343A35]/75">
            <strong className="text-[#173B29]">MahaRERA / GujRERA Information: </strong>
            <span className="tabular-nums">
              {config?.reraRegistrationNo || 'Subject to official verification'}.{' '}
            </span>
            {config?.reraNote ||
              'This website and leaflet layout are for informational and graphical presentation purposes only and do not constitute a legal contract or offer. Verify all details directly with Mirrikh Infratech Pvt. Ltd. prior to booking.'}
          </div>
        </div>

        {/* Quiet Bottom Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#85877F]">
          <div>
            © {new Date().getFullYear()} Mayur Vantara · Mirrikh Group. All rights reserved.
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-[#173B29] cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-[#173B29] cursor-pointer"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 hover:text-[#173B29] cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>Admin Portal</span>
            </button>
          </div>
        </div>
      </div>

      {/* Privacy & Terms Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 bg-[#092B1B]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModal(null)}
        >
          <div
            className="bg-[#F7F5EC] text-[#343A35] max-w-lg w-full rounded-xl p-6 sm:p-8 shadow-xl max-h-[85vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-2xl text-[#173B29] mb-4">
              {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
            </h3>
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
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="mt-6 px-5 py-2 text-xs font-semibold text-white bg-[#173B29] rounded cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </footer>
  );
};
