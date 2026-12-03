import React, { useState } from 'react';
import { Share2, Copy, Check, Linkedin, MessageCircle } from 'lucide-react';
import type { Property } from '../types/index.ts';

interface PropertyShareWidgetProps {
  property: Property;
  formattedPrice: string;
}

export const PropertyShareWidget: React.FC<PropertyShareWidgetProps> = ({
  property,
  formattedPrice
}) => {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/properties/${property.slug || property.id}`
      : `/properties/${property.slug || property.id}`;

  const shareLocality = property.hideExactAddress
    ? `${property.approximateLocation || property.city}, ${property.country}`
    : `${property.city}, ${property.country}`;
  const shareText = `${property.title} — ${formattedPrice} in ${shareLocality}`;

  const linkedinHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
  const xHref = `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
          <Share2 className="w-4 h-4 text-amber-700 dark:text-amber-400" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-white">
            Share This Property
          </p>
          <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
            Send a direct dossier link via LinkedIn, X, WhatsApp, or clipboard.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href={linkedinHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share on LinkedIn"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-[#0A66C2] hover:bg-[#0A66C2] hover:text-white text-stone-800 dark:text-stone-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Linkedin className="w-3.5 h-3.5" />
          <span>LinkedIn</span>
        </a>

        <a
          href={xHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share on X (Twitter)"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-stone-900 hover:bg-stone-950 hover:text-white dark:hover:bg-white dark:hover:text-stone-950 text-stone-800 dark:text-stone-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          <span>X (Twitter)</span>
        </a>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share on WhatsApp"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white text-stone-800 dark:text-stone-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>WhatsApp</span>
        </a>

        <button
          type="button"
          onClick={handleCopyLink}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            copied
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'bg-stone-900 dark:bg-amber-600 border-stone-900 dark:border-amber-600 text-amber-300 dark:text-stone-950 hover:opacity-90'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
        </button>
      </div>
    </div>
  );
};
