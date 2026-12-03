import React, { useMemo, useState, useEffect } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import type { ThemePaletteConfig } from '../../types/index.ts';

export type PaletteCssTokenKey = 'primaryColor' | 'accentColor' | 'backgroundColor';

interface ColorPaletteEditorProps {
  scopeLabel: string;
  palette: ThemePaletteConfig;
  defaultPalette: ThemePaletteConfig;
  livePreviewEnabled: boolean;
  onChangeToken: (key: PaletteCssTokenKey, value: string) => void;
  onResetTokens: () => void;
}

interface TokenDefinition {
  key: PaletteCssTokenKey;
  cssVar: '--theme-primary' | '--theme-accent' | '--theme-bg';
  title: string;
  role: string;
}

const TOKEN_DEFS: TokenDefinition[] = [
  {
    key: 'primaryColor',
    cssVar: '--theme-primary',
    title: 'Primary Brand Color',
    role: 'Core brand identity, primary headings, and structural anchors'
  },
  {
    key: 'accentColor',
    cssVar: '--theme-accent',
    title: 'Accent & Highlight Color',
    role: 'Active navigation states, interactive links, and callout highlights'
  },
  {
    key: 'backgroundColor',
    cssVar: '--theme-bg',
    title: 'Page Background Canvas',
    role: 'Root viewport background surface across pages and dashboards'
  }
];

function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex) || '#000000';
  const num = parseInt(norm.slice(1), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getReadableForeground(bgHex: string): string {
  return getRelativeLuminance(bgHex) > 0.42 ? '#0c0a09' : '#fafaf9';
}

export const ColorPaletteEditor: React.FC<ColorPaletteEditorProps> = ({
  scopeLabel,
  palette,
  defaultPalette,
  livePreviewEnabled,
  onChangeToken,
  onResetTokens
}) => {
  const [hexDrafts, setHexDrafts] = useState<Record<PaletteCssTokenKey, string>>({
    primaryColor: palette.primaryColor,
    accentColor: palette.accentColor,
    backgroundColor: palette.backgroundColor
  });

  useEffect(() => {
    setHexDrafts({
      primaryColor: palette.primaryColor,
      accentColor: palette.accentColor,
      backgroundColor: palette.backgroundColor
    });
  }, [palette.primaryColor, palette.accentColor, palette.backgroundColor]);

  const primaryFg = useMemo(() => getReadableForeground(palette.primaryColor), [palette.primaryColor]);
  const accentFg = useMemo(() => getReadableForeground(palette.accentColor), [palette.accentColor]);
  const bgFg = useMemo(() => getReadableForeground(palette.backgroundColor), [palette.backgroundColor]);
  const accentOnBgContrast = useMemo(
    () => getContrastRatio(palette.accentColor, palette.backgroundColor),
    [palette.accentColor, palette.backgroundColor]
  );

  const handleHexTextChange = (key: PaletteCssTokenKey, raw: string) => {
    setHexDrafts(prev => ({ ...prev, [key]: raw }));
    const valid = normalizeHex(raw);
    if (valid) {
      onChangeToken(key, valid);
    }
  };

  const handleHexBlur = (key: PaletteCssTokenKey) => {
    const valid = normalizeHex(hexDrafts[key]);
    if (!valid) {
      setHexDrafts(prev => ({ ...prev, [key]: palette[key] }));
    }
  };

  return (
    <section
      aria-label="Color Palette Editor"
      className="bg-white dark:bg-stone-950 p-5 sm:p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
              Color Palette Editor
            </h3>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Directly modify core CSS theme variables for {scopeLabel} with immediate live preview updates.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
            {livePreviewEnabled ? 'Live CSS Sync Active' : 'Pick a color to start Live Preview'}
          </span>
          <button
            type="button"
            onClick={onResetTokens}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Tokens</span>
          </button>
        </div>
      </div>

      {/* Core 3 CSS Variable Pickers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TOKEN_DEFS.map(token => {
          const currentValue = normalizeHex(palette[token.key]) || palette[token.key] || '#000000';
          const defaultValue = defaultPalette[token.key];
          const isModified = currentValue.toLowerCase() !== defaultValue.toLowerCase();

          return (
            <div
              key={token.key}
              className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs font-bold text-stone-900 dark:text-amber-300">
                    {token.cssVar}
                  </code>
                  {isModified && (
                    <button
                      type="button"
                      onClick={() => onChangeToken(token.key, defaultValue)}
                      className="text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Default ({defaultValue})
                    </button>
                  )}
                </div>
                <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                  {token.title}
                </p>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                  {token.role}
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <label className="relative shrink-0 cursor-pointer" title={`Pick ${token.cssVar} color`}>
                  <input
                    type="color"
                    aria-label={`${token.cssVar} color picker`}
                    value={normalizeHex(currentValue) || '#000000'}
                    onChange={e => onChangeToken(token.key, e.target.value)}
                    className="w-11 h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent cursor-pointer p-0.5"
                  />
                </label>

                <input
                  type="text"
                  aria-label={`${token.cssVar} hex code`}
                  value={hexDrafts[token.key]}
                  onChange={e => handleHexTextChange(token.key, e.target.value)}
                  onBlur={() => handleHexBlur(token.key)}
                  maxLength={7}
                  spellCheck={false}
                  className="flex-1 min-w-0 font-mono text-xs uppercase bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Immediate CSS Variable Preview Strip */}
      <div
        className="rounded-xl border p-4 transition-colors"
        style={{
          backgroundColor: 'var(--theme-bg, ' + palette.backgroundColor + ')',
          borderColor: 'var(--theme-border, ' + palette.borderColor + ')',
          color: bgFg
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors"
              style={{
                backgroundColor: 'var(--theme-primary, ' + palette.primaryColor + ')',
                color: primaryFg
              }}
            >
              --theme-primary
            </div>
            <div
              className="px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors"
              style={{
                backgroundColor: 'var(--theme-accent, ' + palette.accentColor + ')',
                color: accentFg
              }}
            >
              --theme-accent
            </div>
            <div className="text-xs font-medium opacity-90">
              Canvas: <span className="font-mono uppercase tabular-nums">{palette.backgroundColor}</span>
            </div>
          </div>

          <div className="text-[11px] font-mono tabular-nums opacity-85">
            Accent / Background Contrast: {accentOnBgContrast.toFixed(2)}:1
          </div>
        </div>
      </div>
    </section>
  );
};
