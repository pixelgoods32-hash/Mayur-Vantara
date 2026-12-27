import React, { useEffect, useState } from 'react';
import { Calendar, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import type { PublicConfig, PublicPlotRecord } from '../shared/types.ts';
import { submitEnquiry, submitSiteVisit } from '../lib/api.ts';
import { SectionHeading } from './ui/SectionHeading.tsx';

export interface EnquiryAndVisitSectionProps {
  config: PublicConfig | null;
  plots: PublicPlotRecord[];
  prefilledPlotNumber: number | null;
  prefilledMessage?: { text: string; nonce: number } | null;
  activeTabRequest: 'enquiry' | 'visit' | null;
  onTabHandled: () => void;
}

export const EnquiryAndVisitSection: React.FC<EnquiryAndVisitSectionProps> = ({
  config,
  plots,
  prefilledPlotNumber,
  prefilledMessage = null,
  activeTabRequest,
  onTabHandled,
}) => {
  const [mode, setMode] = useState<'visit' | 'enquiry'>('enquiry');

  // Shared plot selection input
  const [plotInput, setPlotInput] = useState('');

  // Enquiry state
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqContact, setEnqContact] = useState<'phone' | 'whatsapp' | 'email'>('phone');
  const [enqBudget, setEnqBudget] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqHoneypot, setEnqHoneypot] = useState('');
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);
  const [enqSuccess, setEnqSuccess] = useState<string | null>(null);

  // Site Visit state
  const [visName, setVisName] = useState('');
  const [visPhone, setVisPhone] = useState('');
  const [visEmail, setVisEmail] = useState('');
  const [visDate, setVisDate] = useState('');
  const [visSlot, setVisSlot] = useState('10:00 AM – 12:00 PM');
  const [visCount, setVisCount] = useState(2);
  const [visPickup, setVisPickup] = useState('');
  const [visNotes, setVisNotes] = useState('');
  const [visHoneypot, setVisHoneypot] = useState('');
  const [visSubmitting, setVisSubmitting] = useState(false);
  const [visError, setVisError] = useState<string | null>(null);
  const [visSuccess, setVisSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (prefilledPlotNumber) {
      setPlotInput(String(prefilledPlotNumber));
    }
  }, [prefilledPlotNumber]);

  useEffect(() => {
    if (prefilledMessage?.text) {
      setEnqMessage(prefilledMessage.text);
    }
  }, [prefilledMessage]);

  useEffect(() => {
    if (activeTabRequest) {
      setMode(activeTabRequest);
      onTabHandled();
    }
  }, [activeTabRequest, onTabHandled]);

  const parsePlots = (raw: string): number[] => {
    const nums = raw
      .split(/[,\s]+/)
      .map((s) => Number(s.trim().replace(/^#/, '')))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 852);
    return Array.from(new Set(nums)).slice(0, 15);
  };

  const getSoldConflicts = (nums: number[]) => {
    const safePlots = Array.isArray(plots) ? plots : [];
    return nums.filter((n) => safePlots.find((p) => p.plotNumber === n)?.status === 'sold');
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqError(null);
    setEnqSuccess(null);

    const nums = parsePlots(plotInput);
    const sold = getSoldConflicts(nums);
    if (sold.length > 0) {
      setEnqError(
        `Enquiries are closed for sold plot(s) #${sold.join(', #')}. Please remove them.`
      );
      return;
    }

    setEnqSubmitting(true);
    try {
      const res = await submitEnquiry({
        fullName: enqName,
        phone: enqPhone,
        email: enqEmail,
        plotNumbers: nums,
        message: enqMessage,
        budgetRange: config?.pricingVisible ? enqBudget || undefined : undefined,
        preferredContact: enqContact,
        website_url: enqHoneypot,
      });
      setEnqSuccess(res.message);
      setEnqName('');
      setEnqPhone('');
      setEnqEmail('');
      setEnqMessage('');
      setEnqBudget('');
    } catch (err) {
      setEnqError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    } finally {
      setEnqSubmitting(false);
    }
  };

  const handleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVisError(null);
    setVisSuccess(null);

    const nums = parsePlots(plotInput);
    const sold = getSoldConflicts(nums);
    if (sold.length > 0) {
      setVisError(`Selected plot(s) #${sold.join(', #')} are already sold.`);
      return;
    }

    setVisSubmitting(true);
    try {
      const res = await submitSiteVisit({
        fullName: visName,
        phone: visPhone,
        email: visEmail,
        preferredDate: visDate,
        preferredTimeSlot: visSlot,
        visitorsCount: visCount,
        plotNumbers: nums,
        pickupCity: visPickup || undefined,
        notes: visNotes,
        website_url: visHoneypot,
      });
      setVisSuccess(res.message);
      setVisName('');
      setVisPhone('');
      setVisEmail('');
      setVisDate('');
      setVisNotes('');
      setVisPickup('');
    } catch (err) {
      setVisError(err instanceof Error ? err.message : 'Unable to schedule site visit.');
    } finally {
      setVisSubmitting(false);
    }
  };

  const cleanPhone = (config?.contactPhone || '').replace(/[^+\d]/g, '');
  const telHref = cleanPhone ? `tel:${cleanPhone}` : null;

  const whatsappDigits = (config?.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        `Hello Mirrikh Group, I would like information about Mayur Vantara${
          plotInput.trim() ? ` (Plot ${plotInput.trim()})` : ''
        }.`
      )}`
    : null;

  const minDate = new Date().toISOString().split('T')[0];

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29] text-[#343A35]';

  return (
    <section id="contact" className="bg-[#092B1B] text-white py-10 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Editorial Contact Column */}
          <div className="lg:col-span-5">
            <SectionHeading
              eyebrow="Private Consultation"
              title="Plan Your Visit to Mayur Vantara"
              description="Submit your enquiry or request a guided site tour along the Dhandhuka–Fedra State Highway."
              tone="light"
              className="mb-6"
            />

            <div className="space-y-4 border-t border-white/15 pt-5 text-sm text-white/85">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#C4A46B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] uppercase tracking-[0.14em] text-[#C4A46B] mb-0.5">
                    Site Location
                  </div>
                  <div>Haripura, Dhandhuka, Gujarat · Near Dholera Smart City</div>
                </div>
              </div>

              {config?.contactEmail && (
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#C4A46B] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#C4A46B] mb-0.5">
                      Official Email
                    </div>
                    <a href={`mailto:${config.contactEmail}`} className="hover:underline">
                      {config.contactEmail}
                    </a>
                  </div>
                </div>
              )}

              {telHref && config?.contactPhone && (
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#C4A46B] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#C4A46B] mb-0.5">
                      Telephone
                    </div>
                    <a href={telHref} className="tabular-nums hover:underline">
                      {config.contactPhone}
                    </a>
                  </div>
                </div>
              )}
            </div>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#092B1B] bg-[#C4A46B] hover:bg-[#D4B67E] rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Connect on WhatsApp</span>
              </a>
            )}
          </div>

          {/* Right Form Card (Preserves exact existing API endpoints & payloads) */}
          <div className="lg:col-span-7 bg-[#F7F5EC] text-[#343A35] rounded-2xl p-5 sm:p-7 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.3)]">
            <div
              role="tablist"
              aria-label="Contact request type"
              className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#ECE9D8] rounded-xl mb-5 w-full sm:w-fit"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'enquiry'}
                onClick={() => setMode('enquiry')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'enquiry'
                    ? 'bg-[#173B29] text-white'
                    : 'text-[#343A35] hover:bg-white/60'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Plot Enquiry</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'visit'}
                onClick={() => setMode('visit')}
                className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'visit'
                    ? 'bg-[#173B29] text-white'
                    : 'text-[#343A35] hover:bg-white/60'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Site Visit</span>
              </button>
            </div>

            {mode === 'enquiry' ? (
              <form onSubmit={handleEnquirySubmit} className="space-y-4">
                {/* Honeypot anti-spam trap */}
                <input
                  type="text"
                  name="website_url"
                  tabIndex={-1}
                  autoComplete="off"
                  value={enqHoneypot}
                  onChange={(e) => setEnqHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="enq-name" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="enq-name"
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="Your full name"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="enq-phone" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Phone Number *
                    </label>
                    <input
                      id="enq-phone"
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="enq-email" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Email Address *
                    </label>
                    <input
                      id="enq-email"
                      type="email"
                      required
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="enq-plots" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Plot Number(s) (Optional)
                    </label>
                    <input
                      id="enq-plots"
                      type="text"
                      value={plotInput}
                      onChange={(e) => setPlotInput(e.target.value)}
                      placeholder="e.g. 45, 46"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="enq-contact" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Preferred Contact
                    </label>
                    <select
                      id="enq-contact"
                      value={enqContact}
                      onChange={(e) =>
                        setEnqContact(e.target.value as 'phone' | 'whatsapp' | 'email')
                      }
                      className={inputClass}
                    >
                      <option value="phone">Phone Call</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                    </select>
                  </div>
                  {config?.pricingVisible && (
                    <div>
                      <label htmlFor="enq-budget" className="block text-xs font-semibold text-[#173B29] mb-1">
                        Budget Range
                      </label>
                      <select
                        id="enq-budget"
                        value={enqBudget}
                        onChange={(e) => setEnqBudget(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select budget</option>
                        <option value="Under ₹15L">Under ₹15L</option>
                        <option value="₹15L – ₹30L">₹15L – ₹30L</option>
                        <option value="₹30L – ₹50L">₹30L – ₹50L</option>
                        <option value="₹50L+ Estate">₹50L+ Estate</option>
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="enq-message" className="block text-xs font-semibold text-[#173B29] mb-1">
                    Message
                  </label>
                  <textarea
                    id="enq-message"
                    rows={3}
                    value={enqMessage}
                    onChange={(e) => setEnqMessage(e.target.value)}
                    placeholder="Share your plot requirements or questions..."
                    className={inputClass}
                  />
                </div>

                {enqError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]"
                  >
                    {enqError}
                  </div>
                )}
                {enqSuccess && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-[#ECFDF5] border border-[#173B29]/30 text-xs text-[#173B29]"
                  >
                    {enqSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={enqSubmitting}
                  className="w-full sm:w-auto min-h-[46px] px-8 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {enqSubmitting ? 'Submitting…' : 'Submit Enquiry'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVisitSubmit} className="space-y-4">
                <input
                  type="text"
                  name="website_url"
                  tabIndex={-1}
                  autoComplete="off"
                  value={visHoneypot}
                  onChange={(e) => setVisHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="vis-name" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Full Name *
                    </label>
                    <input
                      id="vis-name"
                      type="text"
                      required
                      value={visName}
                      onChange={(e) => setVisName(e.target.value)}
                      placeholder="Your full name"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="vis-phone" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Phone Number *
                    </label>
                    <input
                      id="vis-phone"
                      type="tel"
                      required
                      value={visPhone}
                      onChange={(e) => setVisPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="vis-email" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Email Address *
                    </label>
                    <input
                      id="vis-email"
                      type="email"
                      required
                      value={visEmail}
                      onChange={(e) => setVisEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="vis-plots" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Plot Number(s) to View
                    </label>
                    <input
                      id="vis-plots"
                      type="text"
                      value={plotInput}
                      onChange={(e) => setPlotInput(e.target.value)}
                      placeholder="e.g. 91, 92"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="vis-date" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Preferred Date *
                    </label>
                    <input
                      id="vis-date"
                      type="date"
                      required
                      min={minDate}
                      value={visDate}
                      onChange={(e) => setVisDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="vis-slot" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Time Slot *
                    </label>
                    <select
                      id="vis-slot"
                      value={visSlot}
                      onChange={(e) => setVisSlot(e.target.value)}
                      className={inputClass}
                    >
                      <option>09:00 AM – 11:00 AM</option>
                      <option>10:00 AM – 12:00 PM</option>
                      <option>12:00 PM – 02:00 PM</option>
                      <option>03:00 PM – 05:00 PM</option>
                      <option>04:00 PM – 06:00 PM</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vis-count" className="block text-xs font-semibold text-[#173B29] mb-1">
                      Visitors
                    </label>
                    <input
                      id="vis-count"
                      type="number"
                      min={1}
                      max={20}
                      value={visCount}
                      onChange={(e) =>
                        setVisCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="vis-city" className="block text-xs font-semibold text-[#173B29] mb-1">
                    Departing City (Optional)
                  </label>
                  <input
                    id="vis-city"
                    type="text"
                    value={visPickup}
                    onChange={(e) => setVisPickup(e.target.value)}
                    placeholder="e.g. Ahmedabad, Surat, Rajkot, Dhandhuka"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="vis-notes" className="block text-xs font-semibold text-[#173B29] mb-1">
                    Additional Notes
                  </label>
                  <textarea
                    id="vis-notes"
                    rows={2}
                    value={visNotes}
                    onChange={(e) => setVisNotes(e.target.value)}
                    placeholder="Any specific plot preferences or assistance required..."
                    className={inputClass}
                  />
                </div>

                {visError && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]"
                  >
                    {visError}
                  </div>
                )}
                {visSuccess && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-[#ECFDF5] border border-[#173B29]/30 text-xs text-[#173B29]"
                  >
                    {visSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={visSubmitting}
                  className="w-full sm:w-auto min-h-[46px] px-8 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {visSubmitting ? 'Scheduling…' : 'Confirm Site Visit Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
