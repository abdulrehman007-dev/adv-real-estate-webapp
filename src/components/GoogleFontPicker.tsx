import React, { useState, useEffect, useMemo } from 'react';
import { Search, Type, Check, Sparkles, Plus, Loader2 } from 'lucide-react';
import {
  CURATED_GOOGLE_FONTS,
  getFullGoogleFontsCatalog,
  loadGoogleFont,
  sanitizeGoogleFontName,
  inferFontCategory,
  type GoogleFontCategory,
  type GoogleFontEntry
} from '../lib/googleFonts.ts';

interface GoogleFontPickerProps {
  label: string;
  value: string;
  onChange: (fontFamily: string) => void;
  previewText?: string;
  roleHint?: 'heading' | 'body';
  compact?: boolean;
}

const CATEGORIES: Array<{ id: 'all' | GoogleFontCategory; label: string }> = [
  { id: 'all', label: 'All Fonts' },
  { id: 'serif', label: 'Serif' },
  { id: 'sans-serif', label: 'Sans-Serif' },
  { id: 'display', label: 'Display' },
  { id: 'handwriting', label: 'Script' },
  { id: 'monospace', label: 'Monospace' }
];

export const GoogleFontPicker: React.FC<GoogleFontPickerProps> = ({
  label,
  value,
  onChange,
  previewText = 'The Azure Horizon Residence · Architectural Living Worldwide',
  roleHint = 'heading',
  compact = false
}) => {
  const [catalog, setCatalog] = useState<GoogleFontEntry[]>(CURATED_GOOGLE_FONTS);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | GoogleFontCategory>('all');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [customInput, setCustomInput] = useState('');
  const [loadingCustom, setLoadingCustom] = useState(false);
  const [customStatus, setCustomStatus] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getFullGoogleFontsCatalog().then(list => {
      if (active && list.length > 0) setCatalog(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (value) {
      void loadGoogleFont(value);
    }
  }, [value]);

  const filteredFonts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter(entry => {
      if (category !== 'all' && entry.category !== category) return false;
      if (q && !entry.family.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, category, search]);

  const visibleFonts = useMemo(
    () => filteredFonts.slice(0, visibleLimit),
    [filteredFonts, visibleLimit]
  );

  // Preload visible candidate fonts lazily so specimen previews display in their true typeface
  useEffect(() => {
    if (!isOpen) return;
    visibleFonts.slice(0, 14).forEach(f => {
      void loadGoogleFont(f.family);
    });
  }, [isOpen, visibleFonts]);

  const handleSelectFont = (family: string) => {
    const safe = sanitizeGoogleFontName(family);
    if (!safe) return;
    void loadGoogleFont(safe);
    onChange(safe);
    setCustomStatus('');
  };

  const handleLoadArbitraryFont = async (e: React.FormEvent) => {
    e.preventDefault();
    const safe = sanitizeGoogleFontName(customInput || search);
    if (!safe) {
      setCustomStatus('Enter a valid Google Font family name (letters, numbers, spaces, hyphens).');
      return;
    }
    setLoadingCustom(true);
    setCustomStatus('');
    const ok = await loadGoogleFont(safe);
    setLoadingCustom(false);
    if (ok) {
      onChange(safe);
      setCatalog(prev => {
        if (prev.some(f => f.family.toLowerCase() === safe.toLowerCase())) return prev;
        return [{ family: safe, category: inferFontCategory(safe) }, ...prev];
      });
      setCustomInput('');
      setCustomStatus(`Loaded and applied "${safe}" from Google Fonts.`);
    } else {
      setCustomStatus(`Could not load "${safe}" from Google Fonts — verify exact family spelling.`);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 uppercase tracking-wider flex items-center gap-1.5">
          <Type className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>{label}</span>
        </label>
        <span className="text-[10px] font-mono text-stone-400 tabular-nums">
          {catalog.length.toLocaleString()} Google Fonts indexed
        </span>
      </div>

      {/* Selected Font Specimen Header */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="w-full text-left px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 hover:border-amber-500 transition-colors flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="min-w-0">
          <p
            style={{ fontFamily: `"${value}", serif` }}
            className={`${roleHint === 'heading' ? 'text-base font-bold' : 'text-sm font-medium'} text-stone-900 dark:text-stone-100 truncate`}
          >
            {value || 'Select Google Font'}
          </p>
          <p
            style={{ fontFamily: `"${value}", sans-serif` }}
            className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5"
          >
            {previewText}
          </p>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-stone-200/80 dark:bg-stone-700 text-stone-800 dark:text-stone-200 shrink-0 whitespace-nowrap">
          {isOpen ? 'Close Library' : 'Browse Fonts'}
        </span>
      </button>

      {/* Expanded Searchable Google Fonts Browser */}
      {isOpen && (
        <div className="rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-lg p-3.5 space-y-3 animate-fade-in">
          {/* Search Bar & Category Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => {
                  setSearch(e.target.value);
                  setVisibleLimit(24);
                }}
                placeholder="Search any Google Font (e.g. Cormorant, Cinzel, Sora, Outfit...)"
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {CATEGORIES.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCategory(c.id);
                    setVisibleLimit(24);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    category === c.id
                      ? 'bg-stone-900 text-amber-300 dark:bg-amber-600 dark:text-stone-950'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Direct Arbitrary Google Font Loader */}
          <form onSubmit={handleLoadArbitraryFont} className="flex items-center gap-2">
            <input
              type="text"
              value={customInput}
              onChange={e => setCustomInput(e.target.value)}
              placeholder="Or type exact Google Font name to load live (e.g. Marcellus, Caudex, Jura)"
              className="flex-1 px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={loadingCustom}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-[11px] font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {loadingCustom ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
              <span>Load Font</span>
            </button>
          </form>

          {customStatus && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">{customStatus}</p>
          )}

          {/* Font List */}
          <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-2 max-h-64 overflow-y-auto pr-1`}>
            {visibleFonts.map(entry => {
              const selected = value.toLowerCase() === entry.family.toLowerCase();
              return (
                <button
                  key={entry.family}
                  type="button"
                  onMouseEnter={() => void loadGoogleFont(entry.family)}
                  onClick={() => handleSelectFont(entry.family)}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    selected
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-stone-900 dark:text-amber-200'
                      : 'bg-stone-50/70 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700/80 hover:border-amber-400 text-stone-800 dark:text-stone-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      style={{ fontFamily: `"${entry.family}", sans-serif` }}
                      className="text-sm font-semibold truncate leading-snug"
                    >
                      {entry.family}
                    </p>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400 capitalize">
                      {entry.category}
                    </p>
                  </div>
                  {selected && <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />}
                </button>
              );
            })}

            {visibleFonts.length === 0 && (
              <div className="col-span-full py-6 text-center space-y-2 text-xs text-stone-500 dark:text-stone-400">
                <p>No font matched "{search}" in cached index.</p>
                {search.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomInput(search.trim());
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Load "{search.trim()}" directly from Google Fonts</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {filteredFonts.length > visibleLimit && (
            <button
              type="button"
              onClick={() => setVisibleLimit(prev => prev + 36)}
              className="w-full py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Show more fonts ({filteredFonts.length - visibleLimit} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
