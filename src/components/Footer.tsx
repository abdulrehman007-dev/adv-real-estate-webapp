import React, { useEffect, useState } from 'react';
import { Mail, Phone, MapPin, MessageSquare, ShieldCheck, ArrowUpRight, Globe } from 'lucide-react';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { api } from '../lib/api.ts';
import type { DynamicPage } from '../types/index.ts';

interface FooterProps {
  navigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const { settings, isDemoContact, getWhatsAppChatUrl, selectedLanguage, t } = useCompany();
  const { customizer } = useCustomizer();
  const [customPages, setCustomPages] = useState<DynamicPage[]>([]);

  useEffect(() => {
    api.getPublicPages()
      .then(res => {
        setCustomPages((res.pages || []).filter(p => !p.isDefault && p.showFooter !== false));
      })
      .catch(() => {});
  }, []);

  const brandName = customizer?.brandName || settings?.companyName || 'Global Real Estate Brokerage';
  const rawLogoText = (customizer?.logoText || settings?.logoText || '').trim();
  const brandInitials =
    rawLogoText && rawLogoText.length <= 4 && !rawLogoText.includes(' ')
      ? rawLogoText.toUpperCase()
      : brandName
          .replace(/[^A-Za-z0-9\s]/g, ' ')
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map(w => w[0] || '')
          .join('')
          .toUpperCase() || 'RE';
  const logoUrl = customizer?.logoUrl || settings?.logoUrl;
  const socials = settings?.socialLinks || {};
  const fc = customizer?.footerConfig;

  if (fc?.visible === false) {
    return null;
  }

  const translateFooterLink = (link: string, fallback: string) => {
    if (selectedLanguage === 'en') return fallback;
    const map: Record<string, string> = {
      '/properties?category=all': t('common.allProperties', fallback),
      '/map': t('nav.map', fallback),
      '/about': t('nav.about', fallback),
      '/agents': t('nav.agents', fallback),
      '/blog': t('nav.blog', fallback),
      '/services': t('nav.services', fallback),
      '/submit-property': t('nav.listWithUs', fallback),
      '/privacy-policy': t('footer.privacyPolicy', fallback),
      '/terms-and-conditions': t('footer.termsConditions', fallback)
    };
    return map[link] || fallback;
  };

  const socialItems = [
    { key: 'facebook', label: 'Facebook', url: socials.facebook },
    { key: 'instagram', label: 'Instagram', url: socials.instagram },
    { key: 'linkedin', label: 'LinkedIn', url: socials.linkedin },
    { key: 'twitter', label: 'X / Twitter', url: socials.twitter },
    { key: 'youtube', label: 'YouTube', url: socials.youtube }
  ].filter(s => Boolean(s.url && s.url.trim()));

  const listWithUsEnabled = settings?.listWithUsEnabled !== false;
  const tradersEnabled = settings?.tradersEnabled !== false;

  const sectorsLinks = (
    fc?.sectorsLinks && fc.sectorsLinks.length > 0
      ? fc.sectorsLinks.filter(l => l.visible !== false)
      : [
          { id: 's1', label: 'Residential Estates', link: '/properties?category=residential' },
          { id: 's2', label: 'Luxury Properties', link: '/properties?category=luxury' },
          { id: 's3', label: 'Apartments & Flats', link: '/properties?category=apartment' },
          { id: 's4', label: 'Commercial & Offices', link: '/properties?category=commercial' },
          { id: 's5', label: 'Land & Plots', link: '/properties?category=land_plot' },
          { id: 's6', label: 'Interactive Map', link: '/map' }
        ]
  ).filter(l => (listWithUsEnabled || l.link !== '/submit-property') && (tradersEnabled || l.link !== '/services'));

  const companyLinks = (
    fc?.companyLinks && fc.companyLinks.length > 0
      ? fc.companyLinks.filter(l => l.visible !== false)
      : [
          { id: 'c1', label: 'About Us', link: '/about' },
          { id: 'c2', label: 'Advisory Team', link: '/agents' },
          { id: 'c3', label: 'Market Journal', link: '/blog' },
          { id: 'c4', label: 'Property Services', link: '/services' },
          { id: 'c5', label: 'Careers', link: '/careers' },
          { id: 'c6', label: 'List Your Property', link: '/submit-property' }
        ]
  ).filter(l => (listWithUsEnabled || l.link !== '/submit-property') && (tradersEnabled || l.link !== '/services'));

  const legalLinks = (
    fc?.legalLinks && fc.legalLinks.length > 0
      ? fc.legalLinks.filter(l => l.visible !== false)
      : [
          { id: 'l1', label: 'Privacy Policy', link: '/privacy-policy' },
          { id: 'l2', label: 'Terms & Conditions', link: '/terms-and-conditions' }
        ]
  );

  return (
    <footer
      style={{ backgroundColor: 'var(--theme-footer-bg, #0c0a09)', color: 'var(--theme-footer-text, #d6d3d1)' }}
      className="border-t border-stone-800/80 pt-16 pb-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-14">
          {/* Brand Information */}
          <div className="lg:col-span-2 space-y-5">
            <div className="flex items-center gap-3.5 min-w-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={brandName}
                  referrerPolicy="no-referrer"
                  className="h-10 w-auto max-w-[140px] object-contain object-left rounded shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-500 via-amber-600 to-amber-700 flex items-center justify-center text-stone-950 font-serif font-black text-base leading-none shadow-md border border-amber-300/40 shrink-0 select-none">
                  {brandInitials}
                </div>
              )}
              <div className="min-w-0">
                <span style={{ color: 'var(--theme-footer-text, #ffffff)' }} className="font-serif text-xl sm:text-2xl font-bold tracking-tight block truncate">
                  {brandName}
                </span>
                <span style={{ color: 'var(--theme-accent, #c18941)' }} className="text-xs uppercase tracking-[0.2em] font-medium block truncate">
                  {customizer?.tagline || settings?.brandTagline || 'Global Real Estate & Private Advisory'}
                </span>
              </div>
            </div>

            <p className="text-sm opacity-80 leading-relaxed max-w-md">
              {customizer?.footerText || settings?.companyDescription || ''}
            </p>

            {/* Regulatory Credentials */}
            {fc?.showLicenseInfo !== false && (
              <div className="space-y-1.5 pt-1 text-xs opacity-80">
                {settings?.licenseNumber && (
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('footer.license', 'License')}: <strong>{settings.licenseNumber}</strong></span>
                  </div>
                )}
                {settings?.registrationNumber && (
                  <div>
                    {t('footer.registration', 'Registration')}: <span>{settings.registrationNumber}</span>
                  </div>
                )}
              </div>
            )}

            {/* Configurable Social Links */}
            {fc?.showSocialLinks !== false && socialItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                {socialItems.map(s => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-current/20 text-xs transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Portfolio Sectors */}
          <div className="space-y-4">
            <h3 className="font-serif text-sm font-semibold tracking-wider uppercase">
              {selectedLanguage === 'en' ? (fc?.sectorsHeading || 'Property Sectors') : t('footer.sectorsHeading', fc?.sectorsHeading || 'Property Sectors')}
            </h3>
            <ul className="space-y-2.5 text-sm">
              {sectorsLinks.map(item => (
                <li key={item.id || item.link}>
                  <button
                    type="button"
                    onClick={() => navigate(item.link)}
                    className="hover:text-amber-400 transition-colors cursor-pointer flex items-center justify-between w-full text-left"
                  >
                    <span>{translateFooterLink(item.link, item.label)}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Pages */}
          <div className="space-y-4">
            <h3 className="font-serif text-sm font-semibold tracking-wider uppercase">
              {selectedLanguage === 'en' ? (fc?.companyHeading || 'Company') : t('footer.companyHeading', fc?.companyHeading || 'Company')}
            </h3>
            <ul className="space-y-2.5 text-sm">
              {companyLinks.map(item => (
                <li key={item.id || item.link}>
                  <button type="button" onClick={() => navigate(item.link)} className="hover:text-amber-400 transition-colors cursor-pointer text-left">
                    {translateFooterLink(item.link, item.label)}
                  </button>
                </li>
              ))}
              {customPages.slice(0, 4).map(pg => (
                <li key={pg.id}>
                  <button type="button" onClick={() => navigate(`/p/${pg.slug}`)} className="hover:text-amber-400 transition-colors cursor-pointer text-left">
                    {pg.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact Details */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-sm font-semibold tracking-wider uppercase">
                {selectedLanguage === 'en' ? (fc?.contactHeading || 'Contact Office') : t('footer.contactHeading', fc?.contactHeading || 'Contact Office')}
              </h3>
              {isDemoContact && (
                <span className="text-[10px] bg-amber-950 text-amber-300 px-1.5 py-0.5 rounded border border-amber-800/40">
                  Update Required
                </span>
              )}
            </div>

            <div className="space-y-3 text-sm opacity-90">
              {settings?.officeAddress && (
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <span className="text-xs leading-relaxed">{settings.officeAddress}</span>
                </div>
              )}
              {settings?.phone && (
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <a href={`tel:${settings.phone}`} className="text-xs hover:text-white transition-colors">
                    {settings.phone}
                  </a>
                </div>
              )}
              {settings?.email && (
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <a href={`mailto:${settings.email}`} className="text-xs hover:text-white transition-colors">
                    {settings.email}
                  </a>
                </div>
              )}
              {settings?.websiteUrl && (
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <a href={settings.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-xs hover:text-white transition-colors truncate">
                    {settings.websiteUrl}
                  </a>
                </div>
              )}
              {fc?.showWhatsappButton !== false && settings?.whatsappNumber && (
                <div className="pt-2">
                  <a
                    href={getWhatsAppChatUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 border border-emerald-700/60 px-3 py-1.5 rounded text-xs transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{selectedLanguage === 'en' ? (fc?.whatsappButtonLabel || 'WhatsApp Concierge') : t('footer.whatsappAdvisory', fc?.whatsappButtonLabel || 'WhatsApp Concierge')}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 mt-8 border-t border-stone-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-stone-400 gap-4">
          <p>
            {customizer?.copyrightText || `© ${new Date().getFullYear()} ${brandName}. All rights reserved.`}
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {legalLinks.map(ll => (
              <button
                key={ll.id || ll.link}
                type="button"
                onClick={() => navigate(ll.link)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                {translateFooterLink(ll.link, ll.label)}
              </button>
            ))}
            {settings?.countriesServed && settings.countriesServed.length > 0 && (
              <span className="text-stone-500">
                {settings.countriesServed.slice(0, 5).join(' · ')}
              </span>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
