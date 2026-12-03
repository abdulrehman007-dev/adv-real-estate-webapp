import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Type, X, RotateCcw, Sparkles, Check, BookmarkCheck } from 'lucide-react';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { GoogleFontPicker } from './GoogleFontPicker.tsx';
import { GOOGLE_FONT_PAIRINGS, loadGoogleFontPair } from '../lib/googleFonts.ts';

interface UserFontStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UserFontStudioModal: React.FC<UserFontStudioModalProps> = ({ isOpen, onClose }) => {
  const {
    activePalette,
    userFontPreferences,
    setUserFontPreferences,
    resetUserFontPreferences
  } = useCustomizer();
  const { user, refreshUser } = useAuth();
  const [savingToProfile, setSavingToProfile] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState('');

  if (!isOpen) return null;

  const currentHeading = userFontPreferences?.fontHeading || activePalette?.fontHeading || 'Playfair Display';
  const currentBody = userFontPreferences?.fontBody || activePalette?.fontBody || 'Plus Jakarta Sans';
  const hasCustomOverride = Boolean(userFontPreferences?.fontHeading || userFontPreferences?.fontBody);

  const handleApplyPairing = (heading: string, body: string) => {
    loadGoogleFontPair(heading, body);
    setUserFontPreferences({ fontHeading: heading, fontBody: body });
    setSavedFeedback('');
  };

  const handleSyncAccount = async () => {
    if (!user) return;
    setSavingToProfile(true);
    setSavedFeedback('');
    try {
      await setUserFontPreferences(
        { fontHeading: currentHeading, fontBody: currentBody },
        { syncToAccount: true }
      );
      await refreshUser();
      setSavedFeedback('Saved font preferences to your account profile.');
    } catch {
      setSavedFeedback('Preferences applied locally on this device.');
    } finally {
      setSavingToProfile(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Personal Google Fonts Studio"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl text-stone-900 dark:text-stone-100 animate-scale-in"
      >
        <div className="px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-4 sticky top-0 bg-white dark:bg-stone-900 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Type className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-bold truncate">Personal Typography &amp; Google Fonts Studio</h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                Customize display headings and body text across every page with any Google Font.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close font studio"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Live Typography Preview Banner */}
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/70 p-5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
              <span className="uppercase tracking-wider font-semibold">Live Site Typography Preview</span>
              <span className="font-mono">
                {currentHeading} · {currentBody}
              </span>
            </div>
            <h3
              style={{ fontFamily: `"${currentHeading}", Georgia, serif` }}
              className="text-2xl font-bold text-stone-900 dark:text-white leading-snug"
            >
              The Azure Horizon Coastal Residence
            </h3>
            <p
              style={{ fontFamily: `"${currentBody}", system-ui, sans-serif` }}
              className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed"
            >
              Floor-to-ceiling architectural glass framing panoramic ocean vistas, private travertine pavilions, and bespoke multi-currency advisory.
            </p>
          </div>

          {/* Curated Architectural Font Pairings */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>One-Click Editorial Pairings</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GOOGLE_FONT_PAIRINGS.map(pair => {
                const isActive =
                  currentHeading.toLowerCase() === pair.heading.toLowerCase() &&
                  currentBody.toLowerCase() === pair.body.toLowerCase();
                return (
                  <button
                    key={pair.id}
                    type="button"
                    onClick={() => handleApplyPairing(pair.heading, pair.body)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500'
                        : 'bg-stone-50/70 dark:bg-stone-800/50 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        style={{ fontFamily: `"${pair.heading}", serif` }}
                        className="text-sm font-bold text-stone-900 dark:text-white"
                      >
                        {pair.name}
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-1">
                      {pair.heading} + {pair.body}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual Heading & Body Pickers (All Google Fonts) */}
          <div className="space-y-4">
            <GoogleFontPicker
              label="Display & Heading Font"
              value={currentHeading}
              roleHint="heading"
              onChange={(fontHeading) => {
                setUserFontPreferences({ fontHeading, fontBody: currentBody });
                setSavedFeedback('');
              }}
            />

            <GoogleFontPicker
              label="Body & Reading Font"
              value={currentBody}
              roleHint="body"
              onChange={(fontBody) => {
                setUserFontPreferences({ fontHeading: currentHeading, fontBody });
                setSavedFeedback('');
              }}
            />
          </div>

          {savedFeedback && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
              {savedFeedback}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={!hasCustomOverride}
              onClick={() => {
                resetUserFontPreferences();
                setSavedFeedback('Restored brokerage default typography.');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:border-amber-500 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Brokerage Default</span>
            </button>

            <div className="flex items-center gap-2">
              {user && (
                <button
                  type="button"
                  disabled={savingToProfile}
                  onClick={handleSyncAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  <span>{savingToProfile ? 'Saving...' : 'Save to Account'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
