import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';

export const FloatingWhatsAppButton: React.FC = () => {
  const { customizer } = useCustomizer();
  const { settings } = useCompany();

  const config = customizer?.floatingWhatsApp;
  if (!config || !config.added || !config.enabled) {
    return null;
  }

  const rawPhone = config.phoneNumber?.trim() || settings?.whatsappNumber?.trim() || '';
  const digitsOnly = rawPhone.replace(/[^0-9]/g, '');
  if (digitsOnly.length < 7) {
    return null;
  }

  const message =
    config.prefilledMessage?.trim() ||
    `Hello ${settings?.companyName || 'Advisory Team'}, I would like assistance with your property portfolio.`;

  const whatsappUrl = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(message)}`;
  const isLeft = config.position === 'bottom-left';
  const isIconOnly = config.style === 'icon';
  const bgColor = /^#[0-9a-fA-F]{3,8}$/.test(config.accentColor || '') ? config.accentColor : '#16a34a';
  const label = config.buttonLabel?.trim() || 'WhatsApp Advisor';

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      style={{ backgroundColor: bgColor }}
      className={`fixed bottom-4 sm:bottom-6 ${
        isLeft ? 'left-4 sm:left-6' : 'right-4 sm:right-6'
      } z-40 inline-flex items-center justify-center gap-2.5 text-white shadow-2xl border border-white/20 transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        isIconOnly ? 'w-11 h-11 rounded-full' : 'h-11 px-4 rounded-full text-xs font-semibold tracking-wide'
      }`}
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      {!isIconOnly && <span className="whitespace-nowrap hidden sm:inline">{label}</span>}
    </a>
  );
};
