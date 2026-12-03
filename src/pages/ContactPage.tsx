import React, { useState } from 'react';
import { Mail, Phone, MapPin, MessageSquare, Send, CheckCircle, ShieldAlert } from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';
import { api } from '../lib/api.ts';
import type { DynamicPageCustomConfig } from '../types/index.ts';

interface ContactPageProps {
  pageCustomConfig?: DynamicPageCustomConfig;
}

export const ContactPage: React.FC<ContactPageProps> = ({ pageCustomConfig }) => {
  const { settings, isDemoContact, getWhatsAppChatUrl, t, selectedLanguage } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredContact, setPreferredContact] = useState<'email' | 'phone' | 'whatsapp'>('email');
  const [message, setMessage] = useState('');
  const [consentGiven, setConsentGiven] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      await api.submitInquiry({
        name,
        email,
        phone,
        preferredContact,
        type: 'general_contact',
        message,
        consentGiven
      });
      setSubmitted(true);
    } catch (err: any) {
      setSubmitError(err.message || 'Unable to submit inquiry right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-16 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-700 dark:text-amber-400">
            {tx(pageCustomConfig?.bannerEyebrow, 'nav.contact', 'Global Advisory & Private Client Group')}
          </span>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold text-stone-900 dark:text-white">
            {tx(
              pageCustomConfig?.bannerTitle,
              'page.contactTitle',
              `Contact ${settings?.companyName || 'Private Advisory'}`
            )}
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            {tx(
              pageCustomConfig?.bannerSubtitle,
              'page.contactSubtitle',
              'Our private brokers and acquisition specialists represent discerning buyers, owners, and family offices across prime global markets.'
            )}
          </p>
        </div>

        {/* Demo Warning Banner */}
        {isDemoContact && (
          <div className="p-4 bg-amber-950/90 text-amber-300 rounded-2xl border border-amber-800 flex items-center justify-between text-xs max-w-3xl mx-auto">
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 flex-shrink-0 text-amber-400" />
              <span>
                <strong>Demo — replace before launch:</strong> The contact details displayed below are sample records. Update with verified corporate data in Admin Setup Wizard.
              </span>
            </div>
          </div>
        )}

        {/* Main Grid: Left Office Contact / Right Message Form */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* Left Column: Office details */}
          <div className="bg-stone-900 dark:bg-stone-900 text-white rounded-3xl p-8 sm:p-10 border border-stone-800 shadow-xl space-y-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div>
                <h3 className="font-serif text-2xl font-bold text-amber-300">
                  {t('footer.contactHeading', 'Global Headquarters')}
                </h3>
                <p className="text-xs text-stone-400 mt-1">
                  Private viewings, acquisitions, and confidential mandating.
                </p>
              </div>

              <div className="space-y-5 text-xs text-stone-300">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-white block mb-0.5">Corporate Address:</span>
                    <span className="text-stone-300 leading-relaxed">
                      {settings?.officeAddress || '100 Example Street, Perth WA 6000'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-amber-500 flex-shrink-0" />
                  <div>
                    <span className="font-semibold text-white block mb-0.5">Direct Line:</span>
                    <a href={`tel:${settings?.phone || '+61400000000'}`} className="hover:text-amber-400">
                      {settings?.phone || '+61 400 000 000'}
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-amber-500 flex-shrink-0" />
                  <div>
                    <span className="font-semibold text-white block mb-0.5">Electronic Inquiries:</span>
                    <a href={`mailto:${settings?.email || 'info@example.com'}`} className="hover:text-amber-400">
                      {settings?.email || 'info@example.com'}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-stone-800 space-y-3">
              <span className="text-xs text-stone-400 block font-medium">Instant Messaging Channels:</span>
              <a
                href={getWhatsAppChatUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-luxury w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-3 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{t('footer.whatsappAdvisory', 'Open Direct WhatsApp Conversation')}</span>
              </a>
            </div>
          </div>

          {/* Right Column: Inquiries Form */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 sm:p-10 shadow-sm luxury-card animate-fade-in-up">
            {submitted ? (
              <div className="text-center py-12 space-y-4 animate-in fade-in">
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                  <CheckCircle className="w-8 h-8" />
                </div>
                <h3 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Message Received</h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-sm mx-auto font-light">
                  Thank you, {name}. Your inquiry has been routed into our CRM management pipeline. A representative will contact you shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setMessage('');
                  }}
                  className="btn-luxury bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 px-6 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {submitError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 rounded-lg text-xs">
                    {submitError}
                  </div>
                )}
                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">{t('auth.fullName', 'Your Full Name')} *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Julian Vance"
                    className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">{t('auth.email', 'Email Address')} *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+61 400 000 000"
                      className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Preferred Contact Channel</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['email', 'phone', 'whatsapp'] as const).map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setPreferredContact(c)}
                        className={`py-2 px-2 rounded-lg border text-center capitalize transition-colors cursor-pointer ${
                          preferredContact === c
                            ? 'bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 border-stone-900 dark:border-amber-600 font-semibold'
                            : 'bg-stone-50 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Inquiry / Mandate Details *</label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us about the property, acquisition criteria, or services you require..."
                    className="w-full px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600 resize-none"
                  />
                </div>

                <div>
                  <label className="flex items-start gap-2 cursor-pointer text-stone-600 dark:text-stone-400 text-[11px]">
                    <input
                      type="checkbox"
                      checked={consentGiven}
                      onChange={(e) => setConsentGiven(e.target.checked)}
                      className="mt-0.5 rounded text-amber-600"
                    />
                    <span>
                      I consent to {settings?.companyName || 'this brokerage'} processing my data according to applicable privacy standards.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-luxury w-full bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-3.5 rounded-xl uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg mt-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? t('common.loading', 'Transmitting...') : t('common.submit', 'Dispatch Message')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
