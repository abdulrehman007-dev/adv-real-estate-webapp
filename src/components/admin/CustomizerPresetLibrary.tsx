import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Bookmark, Check, Copy, Plus, RotateCcw, Search, Trash2, RefreshCw, Upload } from 'lucide-react';
import { getReadableForeground } from './ColorPaletteEditor.tsx';
import type { CustomizerSettings, ThemeConfigurations, ThemePaletteConfig } from '../../types/index.ts';

const PRESET_LIBRARY_STORAGE_KEY = 'rea_customizer_preset_library_v1';
const MAX_PRESET_JSON_BYTES = 512 * 1024;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type PresetCategory = 'Modern' | 'Classic' | 'Minimalist' | 'Luxury' | 'Corporate';

export const PRESET_CATEGORIES: PresetCategory[] = [
  'Modern',
  'Classic',
  'Minimalist',
  'Luxury',
  'Corporate'
];

export interface SavedBrandingPreset {
  id: string;
  name: string;
  categories: PresetCategory[];
  description: string;
  savedAt: string;
  updatedAt: string;
  isBuiltIn?: boolean;
  branding: {
    brandName: string;
    logoText: string;
    logoUrl: string;
    tagline: string;
    primaryColor: string;
    secondaryColor: string;
    accentGold: string;
    fontHeading: string;
    fontBody: string;
  };
  themes: ThemeConfigurations;
}

interface StoredPresetLibrary {
  initialized: boolean;
  presets: SavedBrandingPreset[];
}

interface CustomizerPresetLibraryProps {
  customizerDraft: CustomizerSettings;
  defaultLightPalette: ThemePaletteConfig;
  defaultDarkPalette: ThemePaletteConfig;
  onApplyPreset: (preset: SavedBrandingPreset) => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

function buildStarterPresets(
  baseDraft: CustomizerSettings,
  defaultLight: ThemePaletteConfig,
  defaultDark: ThemePaletteConfig
): SavedBrandingPreset[] {
  const now = new Date().toISOString();

  const obsidianPublic: ThemePaletteConfig = {
    ...defaultDark,
    primaryColor: '#f59e0b',
    secondaryColor: '#1c1917',
    accentColor: '#d97706',
    backgroundColor: '#0c0a09',
    fontHeading: 'Playfair Display',
    fontBody: 'Plus Jakarta Sans'
  };

  const rivieraPublic: ThemePaletteConfig = {
    ...defaultLight,
    primaryColor: '#1c1917',
    secondaryColor: '#fbf8f0',
    accentColor: '#c18941',
    backgroundColor: '#fafaf9',
    fontHeading: 'Cormorant Garamond',
    fontBody: 'Plus Jakarta Sans'
  };

  const emeraldPublic: ThemePaletteConfig = {
    ...defaultLight,
    primaryColor: '#064e3b',
    secondaryColor: '#ecfdf5',
    accentColor: '#059669',
    backgroundColor: '#f8faf9',
    surfaceColor: '#ffffff',
    cardBackground: '#ffffff',
    headingColor: '#064e3b',
    buttonBg: '#064e3b',
    buttonText: '#d1fae5',
    hoverColor: '#047857',
    navBg: '#022c22',
    navText: '#ecfdf5',
    footerBg: '#022c22',
    footerText: '#a7f3d0',
    fontHeading: 'Cinzel',
    fontBody: 'DM Sans'
  };

  const alabasterMinimalPublic: ThemePaletteConfig = {
    ...defaultLight,
    primaryColor: '#18181b',
    secondaryColor: '#f4f4f5',
    accentColor: '#52525b',
    backgroundColor: '#ffffff',
    surfaceColor: '#fafafa',
    cardBackground: '#ffffff',
    textColor: '#27272a',
    headingColor: '#09090b',
    buttonBg: '#18181b',
    buttonText: '#fafafa',
    hoverColor: '#3f3f46',
    borderColor: '#e4e4e7',
    navBg: '#18181b',
    navText: '#fafafa',
    footerBg: '#18181b',
    footerText: '#a1a1aa',
    fontHeading: 'Plus Jakarta Sans',
    fontBody: 'Plus Jakarta Sans',
    borderRadius: 'sm',
    shadowLevel: 'none'
  };

  const makeScopeMap = (pub: ThemePaletteConfig, adminBase: ThemePaletteConfig): ThemeConfigurations => ({
    public: { ...pub },
    client: { ...pub },
    agent: { ...pub },
    employee: { ...pub },
    admin: { ...adminBase, primaryColor: pub.primaryColor, accentColor: pub.accentColor },
    superadmin: { ...adminBase, primaryColor: pub.primaryColor, accentColor: pub.accentColor }
  });

  return [
    {
      id: 'starter-sovereign-obsidian',
      name: 'Sovereign Obsidian & Gold',
      categories: ['Modern', 'Luxury'],
      description: 'High-contrast dark luxury aesthetic paired with warm amber gold accents.',
      savedAt: now,
      updatedAt: now,
      isBuiltIn: true,
      branding: {
        brandName: baseDraft.brandName || 'Global Real Estate',
        logoText: baseDraft.logoText || 'GLOBAL ESTATES',
        logoUrl: baseDraft.logoUrl || '',
        tagline: baseDraft.tagline || 'Private Wealth & Architectural Residences',
        primaryColor: obsidianPublic.primaryColor,
        secondaryColor: obsidianPublic.secondaryColor,
        accentGold: obsidianPublic.accentColor,
        fontHeading: obsidianPublic.fontHeading,
        fontBody: obsidianPublic.fontBody
      },
      themes: makeScopeMap(obsidianPublic, defaultDark)
    },
    {
      id: 'starter-riviera-ivory',
      name: 'Riviera Ivory & Brass',
      categories: ['Classic', 'Luxury'],
      description: 'Editorial alabaster surfaces with warm architectural brass highlights.',
      savedAt: now,
      updatedAt: now,
      isBuiltIn: true,
      branding: {
        brandName: baseDraft.brandName || 'Global Real Estate',
        logoText: baseDraft.logoText || 'GLOBAL ESTATES',
        logoUrl: baseDraft.logoUrl || '',
        tagline: baseDraft.tagline || 'Coastal Villas & Penthouse Advisory',
        primaryColor: rivieraPublic.primaryColor,
        secondaryColor: rivieraPublic.secondaryColor,
        accentGold: rivieraPublic.accentColor,
        fontHeading: rivieraPublic.fontHeading,
        fontBody: rivieraPublic.fontBody
      },
      themes: makeScopeMap(rivieraPublic, defaultDark)
    },
    {
      id: 'starter-alabaster-minimal',
      name: 'Alabaster Architectural Minimal',
      categories: ['Minimalist', 'Modern'],
      description: 'Crisp monochromatic canvas with restrained charcoal structure and sharp geometry.',
      savedAt: now,
      updatedAt: now,
      isBuiltIn: true,
      branding: {
        brandName: baseDraft.brandName || 'Global Real Estate',
        logoText: baseDraft.logoText || 'GLOBAL ESTATES',
        logoUrl: baseDraft.logoUrl || '',
        tagline: baseDraft.tagline || 'Minimalist Urban Residences',
        primaryColor: alabasterMinimalPublic.primaryColor,
        secondaryColor: alabasterMinimalPublic.secondaryColor,
        accentGold: alabasterMinimalPublic.accentColor,
        fontHeading: alabasterMinimalPublic.fontHeading,
        fontBody: alabasterMinimalPublic.fontBody
      },
      themes: makeScopeMap(alabasterMinimalPublic, defaultDark)
    },
    {
      id: 'starter-emerald-wealth',
      name: 'Emerald Private Wealth',
      categories: ['Classic', 'Corporate', 'Luxury'],
      description: 'Institutional sovereign green palette designed for international portfolios.',
      savedAt: now,
      updatedAt: now,
      isBuiltIn: true,
      branding: {
        brandName: baseDraft.brandName || 'Global Real Estate',
        logoText: baseDraft.logoText || 'GLOBAL ESTATES',
        logoUrl: baseDraft.logoUrl || '',
        tagline: baseDraft.tagline || 'Institutional Real Estate Mandates',
        primaryColor: emeraldPublic.primaryColor,
        secondaryColor: emeraldPublic.secondaryColor,
        accentGold: emeraldPublic.accentColor,
        fontHeading: emeraldPublic.fontHeading,
        fontBody: emeraldPublic.fontBody
      },
      themes: makeScopeMap(emeraldPublic, {
        ...defaultDark,
        backgroundColor: '#021a14',
        surfaceColor: '#042f24',
        cardBackground: '#042f24',
        borderColor: '#064e3b'
      })
    }
  ];
}

function normalizeCategory(raw: unknown): PresetCategory | null {
  if (typeof raw === 'string') {
    const match = PRESET_CATEGORIES.find(c => c.toLowerCase() === raw.trim().toLowerCase());
    if (match) return match;
  }
  return null;
}

function normalizeCategoryArray(rawCategories: unknown, rawLegacyCategory?: unknown, fallback: PresetCategory = 'Modern'): PresetCategory[] {
  const collected: PresetCategory[] = [];
  if (Array.isArray(rawCategories)) {
    for (const item of rawCategories) {
      const normalized = normalizeCategory(item);
      if (normalized && !collected.includes(normalized)) {
        collected.push(normalized);
      }
    }
  }
  const legacyNorm = normalizeCategory(rawLegacyCategory);
  if (legacyNorm && !collected.includes(legacyNorm)) {
    collected.push(legacyNorm);
  }
  return collected.length > 0 ? collected : [fallback];
}

function normalizeStoredPresets(list: unknown[]): SavedBrandingPreset[] {
  return list
    .filter((item): item is SavedBrandingPreset => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
    .map(item => {
      const legacyFallback: PresetCategory =
        item.id === 'starter-riviera-ivory'
          ? 'Classic'
          : item.id === 'starter-alabaster-minimal'
            ? 'Minimalist'
            : item.id === 'starter-emerald-wealth'
              ? 'Luxury'
              : 'Modern';
      return {
        ...item,
        categories: normalizeCategoryArray((item as any).categories, (item as any).category, legacyFallback)
      };
    });
}

function readLibraryFromStorage(
  fallbackDraft: CustomizerSettings,
  defaultLight: ThemePaletteConfig,
  defaultDark: ThemePaletteConfig
): SavedBrandingPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_LIBRARY_STORAGE_KEY);
    if (!raw) {
      const seeded = buildStarterPresets(fallbackDraft, defaultLight, defaultDark);
      localStorage.setItem(
        PRESET_LIBRARY_STORAGE_KEY,
        JSON.stringify({ initialized: true, presets: seeded } satisfies StoredPresetLibrary)
      );
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return normalizeStoredPresets(parsed);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.presets)) {
      return normalizeStoredPresets(parsed.presets);
    }
  } catch {
    // Fallback cleanly if storage is blocked or malformed
  }
  return buildStarterPresets(fallbackDraft, defaultLight, defaultDark);
}

function writeLibraryToStorage(presets: SavedBrandingPreset[]): boolean {
  try {
    localStorage.setItem(
      PRESET_LIBRARY_STORAGE_KEY,
      JSON.stringify({ initialized: true, presets } satisfies StoredPresetLibrary)
    );
    return true;
  } catch {
    return false;
  }
}

export const CustomizerPresetLibrary: React.FC<CustomizerPresetLibraryProps> = ({
  customizerDraft,
  defaultLightPalette,
  defaultDarkPalette,
  onApplyPreset,
  onNotify
}) => {
  const [presets, setPresets] = useState<SavedBrandingPreset[]>(() =>
    readLibraryFromStorage(customizerDraft, defaultLightPalette, defaultDarkPalette)
  );
  const [presetName, setPresetName] = useState('');
  const [selectedSaveCategories, setSelectedSaveCategories] = useState<PresetCategory[]>(['Modern']);
  const [presetDescription, setPresetDescription] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'All' | PresetCategory>('All');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const importPresetInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    writeLibraryToStorage(presets);
  }, [presets]);

  useEffect(() => {
    const handleWipe = () => {
      setActivePresetId(null);
      setConfirmDeleteId(null);
      setSearchQuery('');
      setPresets(readLibraryFromStorage(customizerDraft, defaultLightPalette, defaultDarkPalette));
    };
    window.addEventListener('rea:customizer-wiped', handleWipe);
    return () => window.removeEventListener('rea:customizer-wiped', handleWipe);
  }, [customizerDraft, defaultLightPalette, defaultDarkPalette]);

  const buildSnapshotThemes = (): ThemeConfigurations => ({
    public: { ...(customizerDraft.themes?.public || defaultLightPalette) },
    client: { ...(customizerDraft.themes?.client || defaultLightPalette) },
    agent: { ...(customizerDraft.themes?.agent || defaultLightPalette) },
    employee: { ...(customizerDraft.themes?.employee || defaultLightPalette) },
    admin: { ...(customizerDraft.themes?.admin || defaultDarkPalette) },
    superadmin: { ...(customizerDraft.themes?.superadmin || defaultDarkPalette) }
  });

  const buildSnapshotBranding = (): SavedBrandingPreset['branding'] => ({
    brandName: customizerDraft.brandName || '',
    logoText: customizerDraft.logoText || '',
    logoUrl: customizerDraft.logoUrl || '',
    tagline: customizerDraft.tagline || '',
    primaryColor: customizerDraft.primaryColor || customizerDraft.themes?.public?.primaryColor || defaultLightPalette.primaryColor,
    secondaryColor: customizerDraft.secondaryColor || customizerDraft.themes?.public?.secondaryColor || defaultLightPalette.secondaryColor,
    accentGold: customizerDraft.accentGold || customizerDraft.themes?.public?.accentColor || defaultLightPalette.accentColor,
    fontHeading: customizerDraft.fontHeading || customizerDraft.themes?.public?.fontHeading || defaultLightPalette.fontHeading,
    fontBody: customizerDraft.fontBody || customizerDraft.themes?.public?.fontBody || defaultLightPalette.fontBody
  });

  const toggleSaveCategory = (cat: PresetCategory) => {
    setSelectedSaveCategories(prev => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter(c => c !== cat) : prev;
      }
      return [...prev, cat];
    });
  };

  const handleSaveNewPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = presetName.trim().replace(/[<>]/g, '').slice(0, 60);
    if (!cleanName) {
      onNotify('error', 'Please enter a preset name before saving.');
      return;
    }

    const categories: PresetCategory[] =
      selectedSaveCategories.length > 0 ? [...selectedSaveCategories] : ['Modern'];
    const cleanDesc = presetDescription.trim().replace(/[<>]/g, '').slice(0, 140);
    const now = new Date().toISOString();
    const newPreset: SavedBrandingPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      categories,
      description: cleanDesc || `${customizerDraft.brandName || 'Custom'} branding set across all 6 scopes.`,
      savedAt: now,
      updatedAt: now,
      branding: buildSnapshotBranding(),
      themes: buildSnapshotThemes()
    };

    const next = [newPreset, ...presets];
    setPresets(next);
    setActivePresetId(newPreset.id);
    setSelectedCategoryFilter('All');
    setPresetName('');
    setPresetDescription('');
    onNotify('success', `Saved "${cleanName}" (${categories.join(', ')}) to Preset Library.`);
  };

  const handleImportPresetJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);

    if (file.size > MAX_PRESET_JSON_BYTES) {
      const msg = 'Preset JSON file exceeds the 512 KB size limit.';
      setImportError(msg);
      onNotify('error', msg);
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const msg = 'Invalid preset JSON: expected a JSON configuration object.';
        setImportError(msg);
        onNotify('error', msg);
        return;
      }

      const hasForbiddenKey = (obj: unknown): boolean => {
        if (!obj || typeof obj !== 'object') return false;
        for (const key of Object.keys(obj)) {
          if (FORBIDDEN_JSON_KEYS.has(key)) return true;
        }
        return false;
      };

      if (hasForbiddenKey(parsed) || hasForbiddenKey(parsed.branding) || hasForbiddenKey(parsed.themes)) {
        const msg = 'Invalid preset JSON: disallowed property key detected.';
        setImportError(msg);
        onNotify('error', msg);
        return;
      }

      const isHexColor = (val: unknown): val is string =>
        typeof val === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(val.trim());

      const validHex = (val: unknown, fallback: string) => (isHexColor(val) ? val.trim() : fallback);
      const validStr = (val: unknown, fallback: string, max = 120) =>
        typeof val === 'string' && val.trim() ? val.trim().replace(/[<>]/g, '').slice(0, max) : fallback;
      const validRadius = (val: unknown, fallback: ThemePaletteConfig['borderRadius']) =>
        val === 'none' || val === 'sm' || val === 'md' || val === 'lg' || val === 'xl' ? val : fallback;
      const validSpacing = (val: unknown, fallback: ThemePaletteConfig['spacingScale']) =>
        val === 'compact' || val === 'comfortable' || val === 'spacious' ? val : fallback;
      const validShadow = (val: unknown, fallback: ThemePaletteConfig['shadowLevel']) =>
        val === 'none' || val === 'subtle' || val === 'elevated' ? val : fallback;

      const hasThemes = Boolean(parsed.themes && typeof parsed.themes === 'object' && !Array.isArray(parsed.themes));
      const hasPalette = Boolean(parsed.palette && typeof parsed.palette === 'object' && !Array.isArray(parsed.palette));
      const hasBranding = Boolean(parsed.branding && typeof parsed.branding === 'object' && !Array.isArray(parsed.branding));
      const hasDirectColors =
        isHexColor(parsed.primaryColor) || isHexColor(parsed.accentColor) || isHexColor(parsed.backgroundColor);

      if (!hasThemes && !hasPalette && !hasBranding && !hasDirectColors) {
        const msg = 'Schema validation failed: JSON must include "themes", "branding", or valid palette color tokens.';
        setImportError(msg);
        onNotify('error', msg);
        return;
      }

      // Reject explicitly malformed hex color tokens inside branding or public palette
      if (hasBranding) {
        const b = parsed.branding as Record<string, unknown>;
        for (const colorField of ['primaryColor', 'secondaryColor', 'accentGold']) {
          if (b[colorField] !== undefined && b[colorField] !== '' && !isHexColor(b[colorField])) {
            const msg = `Schema validation failed: branding.${colorField} must be a valid hex color (e.g. #c18941).`;
            setImportError(msg);
            onNotify('error', msg);
            return;
          }
        }
      }

      if (hasThemes) {
        const t = parsed.themes as Record<string, unknown>;
        const pubObj = t.public as Record<string, unknown> | undefined;
        if (!pubObj || typeof pubObj !== 'object' || Array.isArray(pubObj)) {
          const msg = 'Schema validation failed: "themes.public" palette object is required when providing themes.';
          setImportError(msg);
          onNotify('error', msg);
          return;
        }
        for (const reqColor of ['primaryColor', 'accentColor', 'backgroundColor']) {
          if (pubObj[reqColor] !== undefined && !isHexColor(pubObj[reqColor])) {
            const msg = `Schema validation failed: themes.public.${reqColor} must be a valid hex color.`;
            setImportError(msg);
            onNotify('error', msg);
            return;
          }
        }
      }

      const sanitizePalette = (raw: unknown, fallback: ThemePaletteConfig): ThemePaletteConfig => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
        const obj = raw as Record<string, unknown>;
        const mode: 'light' | 'dark' = obj.mode === 'dark' ? 'dark' : obj.mode === 'light' ? 'light' : fallback.mode;
        return {
          mode,
          primaryColor: validHex(obj.primaryColor, fallback.primaryColor),
          secondaryColor: validHex(obj.secondaryColor, fallback.secondaryColor),
          accentColor: validHex(obj.accentColor, fallback.accentColor),
          backgroundColor: validHex(obj.backgroundColor, fallback.backgroundColor),
          surfaceColor: validHex(obj.surfaceColor, fallback.surfaceColor),
          cardBackground: validHex(obj.cardBackground, fallback.cardBackground),
          textColor: validHex(obj.textColor, fallback.textColor),
          headingColor: validHex(obj.headingColor, fallback.headingColor),
          buttonBg: validHex(obj.buttonBg, fallback.buttonBg),
          buttonText: validHex(obj.buttonText, fallback.buttonText),
          hoverColor: validHex(obj.hoverColor, fallback.hoverColor),
          borderColor: validHex(obj.borderColor, fallback.borderColor),
          navBg: validHex(obj.navBg, fallback.navBg),
          navText: validHex(obj.navText, fallback.navText),
          footerBg: validHex(obj.footerBg, fallback.footerBg),
          footerText: validHex(obj.footerText, fallback.footerText),
          fontHeading: validStr(obj.fontHeading, fallback.fontHeading, 64),
          fontBody: validStr(obj.fontBody, fallback.fontBody, 64),
          borderRadius: validRadius(obj.borderRadius, fallback.borderRadius),
          spacingScale: validSpacing(obj.spacingScale, fallback.spacingScale),
          shadowLevel: validShadow(obj.shadowLevel, fallback.shadowLevel)
        };
      };

      const rawThemes = hasThemes ? (parsed.themes as Record<string, unknown>) : null;
      const singlePalette = hasPalette ? parsed.palette : hasDirectColors ? parsed : null;

      const themes: ThemeConfigurations = rawThemes
        ? {
            public: sanitizePalette(rawThemes.public, defaultLightPalette),
            client: sanitizePalette(rawThemes.client, defaultLightPalette),
            agent: sanitizePalette(rawThemes.agent, defaultLightPalette),
            employee: sanitizePalette(rawThemes.employee, defaultLightPalette),
            admin: sanitizePalette(rawThemes.admin, defaultDarkPalette),
            superadmin: sanitizePalette(rawThemes.superadmin, defaultDarkPalette)
          }
        : {
            public: sanitizePalette(singlePalette, defaultLightPalette),
            client: sanitizePalette(singlePalette, defaultLightPalette),
            agent: sanitizePalette(singlePalette, defaultLightPalette),
            employee: sanitizePalette(singlePalette, defaultLightPalette),
            admin: sanitizePalette(singlePalette, defaultDarkPalette),
            superadmin: sanitizePalette(singlePalette, defaultDarkPalette)
          };

      const rawBranding = hasBranding ? (parsed.branding as Record<string, unknown>) : (parsed as Record<string, unknown>);
      const pub = themes.public;
      const fileBaseName = file.name.replace(/\.json$/i, '').replace(/[-_]+/g, ' ').trim();
      const importedName = validStr(
        parsed.name || parsed.templateName || rawBranding.brandName || fileBaseName,
        'Imported Theme Preset',
        60
      );
      const importedCategories = normalizeCategoryArray(
        parsed.categories,
        parsed.category,
        pub.mode === 'dark' ? 'Modern' : 'Classic'
      );
      const now = new Date().toISOString();

      const importedPreset: SavedBrandingPreset = {
        id: `preset-import-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: importedName,
        categories: importedCategories,
        description: validStr(
          parsed.description,
          `Imported from ${file.name.replace(/[<>]/g, '')} across all 6 scopes.`,
          140
        ),
        savedAt: now,
        updatedAt: now,
        isBuiltIn: false,
        branding: {
          brandName: validStr(rawBranding.brandName, customizerDraft.brandName || 'Global Real Estate', 100),
          logoText: validStr(rawBranding.logoText, customizerDraft.logoText || 'GLOBAL ESTATES', 100),
          logoUrl:
            typeof rawBranding.logoUrl === 'string' && /^https?:\/\//i.test(rawBranding.logoUrl.trim())
              ? rawBranding.logoUrl.trim().slice(0, 300)
              : customizerDraft.logoUrl || '',
          tagline: validStr(rawBranding.tagline, customizerDraft.tagline || '', 160),
          primaryColor: validHex(rawBranding.primaryColor, pub.primaryColor),
          secondaryColor: validHex(rawBranding.secondaryColor, pub.secondaryColor),
          accentGold: validHex(rawBranding.accentGold, pub.accentColor),
          fontHeading: validStr(rawBranding.fontHeading, pub.fontHeading, 64),
          fontBody: validStr(rawBranding.fontBody, pub.fontBody, 64)
        },
        themes
      };

      setPresets(prev => [importedPreset, ...prev]);
      setActivePresetId(importedPreset.id);
      setSelectedCategoryFilter('All');
      setSearchQuery('');
      onNotify('success', `Validated and imported "${importedPreset.name}" into Preset Library.`);
    } catch {
      const msg = 'Failed to parse file: please upload a valid JSON theme preset.';
      setImportError(msg);
      onNotify('error', msg);
    }
  };

  const handleOverwritePreset = (targetId: string) => {
    const now = new Date().toISOString();
    const target = presets.find(p => p.id === targetId);
    if (!target) return;
    const next = presets.map(p =>
      p.id === targetId
        ? {
            ...p,
            updatedAt: now,
            branding: buildSnapshotBranding(),
            themes: buildSnapshotThemes()
          }
        : p
    );
    setPresets(next);
    setActivePresetId(targetId);
    onNotify('success', `Updated "${target.name}" with current theme settings.`);
  };

  const handleDuplicatePreset = (preset: SavedBrandingPreset) => {
    const now = new Date().toISOString();
    const copy: SavedBrandingPreset = {
      ...JSON.parse(JSON.stringify(preset)),
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${preset.name} (Copy)`.slice(0, 60),
      savedAt: now,
      updatedAt: now,
      isBuiltIn: false
    };
    setPresets(prev => [copy, ...prev]);
    onNotify('success', `Duplicated "${preset.name}".`);
  };

  const handleDeletePreset = (id: string) => {
    const target = presets.find(p => p.id === id);
    setPresets(prev => prev.filter(p => p.id !== id));
    if (activePresetId === id) setActivePresetId(null);
    setConfirmDeleteId(null);
    if (target) {
      onNotify('success', `Removed "${target.name}" from Preset Library.`);
    }
  };

  const handleRestoreStarters = () => {
    const starters = buildStarterPresets(customizerDraft, defaultLightPalette, defaultDarkPalette);
    const existingIds = new Set(presets.map(p => p.id));
    const missing = starters.filter(s => !existingIds.has(s.id));
    if (missing.length === 0) {
      onNotify('success', 'All starter branding presets are already in your library.');
      return;
    }
    setPresets(prev => [...prev, ...missing]);
    onNotify('success', `Restored ${missing.length} starter branding preset${missing.length > 1 ? 's' : ''}.`);
  };

  const handleLoadPreset = (preset: SavedBrandingPreset) => {
    setActivePresetId(preset.id);
    onApplyPreset(preset);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<'All' | PresetCategory, number> = {
      All: presets.length,
      Modern: 0,
      Classic: 0,
      Minimalist: 0,
      Luxury: 0,
      Corporate: 0
    };
    presets.forEach(p => {
      const cats = normalizeCategoryArray(p.categories, (p as any).category, 'Modern');
      cats.forEach(cat => {
        counts[cat] = (counts[cat] || 0) + 1;
      });
    });
    return counts;
  }, [presets]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presets.filter(p => {
      const cats = normalizeCategoryArray(p.categories, (p as any).category, 'Modern');
      const matchesCat =
        selectedCategoryFilter === 'All' || cats.includes(selectedCategoryFilter);
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        cats.some(c => c.toLowerCase().includes(q)) ||
        p.branding.brandName.toLowerCase().includes(q)
      );
    });
  }, [presets, searchQuery, selectedCategoryFilter]);

  return (
    <div className="space-y-6 text-xs">
      {/* Save Current Configuration + Import Preset Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveNewPreset}
          className="xl:col-span-8 bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                  Save Current Branding Set
                </h3>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Snapshot your brand identity, typography, style categories, and 6 scope themes to local storage.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRestoreStarters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Starters</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="preset-name-input" className="block text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                Preset Name
              </label>
              <input
                id="preset-name-input"
                type="text"
                value={presetName}
                onChange={e => setPresetName(e.target.value)}
                placeholder="e.g. Dubai Waterfront Luxury"
                maxLength={60}
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="md:col-span-7 space-y-1.5">
              <label htmlFor="preset-desc-input" className="block text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                Description (Optional)
              </label>
              <input
                id="preset-desc-input"
                type="text"
                value={presetDescription}
                onChange={e => setPresetDescription(e.target.value)}
                placeholder="Seasonal campaign palette, light public + dark ops"
                maxLength={140}
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-2 text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preset category labels">
              <span className="text-[11px] font-semibold text-stone-600 dark:text-stone-400 mr-1">
                Categories:
              </span>
              {PRESET_CATEGORIES.map(cat => {
                const selected = selectedSaveCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSaveCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      selected
                        ? 'bg-amber-600 border-amber-600 text-stone-950'
                        : 'bg-stone-50 dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-amber-500'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Save to Preset Library</span>
            </button>
          </div>
        </form>

        {/* Import Preset JSON Panel */}
        <section
          aria-label="Import Preset"
          className="xl:col-span-4 bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                Import Preset
              </h3>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              Upload a theme template <span className="font-mono">.json</span> file. Colors, branding fields, and scope palettes are validated before adding to local storage.
            </p>
          </div>

          <div className="space-y-2.5">
            <label
              htmlFor="import-preset-file-input"
              className="block p-3.5 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900/60 hover:border-amber-500 transition-colors cursor-pointer"
            >
              <span className="block text-[11px] font-semibold text-stone-800 dark:text-stone-200 mb-1.5">
                Select Preset JSON File
              </span>
              <input
                ref={importPresetInputRef}
                id="import-preset-file-input"
                type="file"
                accept=".json,application/json"
                onChange={handleImportPresetJson}
                className="block w-full text-[11px] text-stone-600 dark:text-stone-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-600 file:text-stone-950 hover:file:bg-amber-500 file:cursor-pointer cursor-pointer"
              />
            </label>

            {importError && (
              <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                {importError}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Saved Presets Directory */}
      <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
              Saved Branding Presets
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Showing <span className="font-mono tabular-nums">{filteredPresets.length}</span> of{' '}
              <span className="font-mono tabular-nums">{presets.length}</span> stored configurations
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search presets..."
                aria-label="Search saved presets"
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg pl-8 pr-3 py-2 text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {/* Category Segmented Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter presets by category"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-stone-100 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 w-fit max-w-full"
        >
          {(['All', ...PRESET_CATEGORIES] as Array<'All' | PresetCategory>).map(cat => {
            const isSelected = selectedCategoryFilter === cat;
            const count = categoryCounts[cat] || 0;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCategoryFilter(cat)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-white dark:bg-stone-950 text-stone-950 dark:text-amber-400 shadow-xs border border-stone-200 dark:border-stone-700'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <span>{cat}</span>
                <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        {filteredPresets.length === 0 ? (
          <div className="py-10 px-4 text-center border border-dashed border-stone-300 dark:border-stone-700 rounded-xl space-y-3">
            <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
              {presets.length === 0 ? 'No branding presets saved yet' : 'No presets match the active category or search'}
            </p>
            <p className="text-xs text-stone-600 dark:text-stone-400 max-w-md mx-auto">
              {presets.length === 0
                ? 'Save your active branding configuration above, import a JSON preset file, or restore the starter luxury sets.'
                : 'Switch back to All categories or clear your search query to view all saved theme sets.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {selectedCategoryFilter !== 'All' || searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryFilter('All');
                    setSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>Clear Filters</span>
                </button>
              ) : null}
              {presets.length === 0 && (
                <button
                  type="button"
                  onClick={handleRestoreStarters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Starter Presets</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredPresets.map(preset => {
              const pub = preset.themes.public;
              const adm = preset.themes.admin;
              const isActive = activePresetId === preset.id;
              const isConfirmingDelete = confirmDeleteId === preset.id;

              return (
                <article
                  key={preset.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                    isActive
                      ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/50'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Miniature CSS Grid UI Thumbnail Preview */}
                    <div className="space-y-2">
                      <div
                        className="rounded-lg border overflow-hidden p-2 grid grid-cols-12 grid-rows-[auto_1fr] gap-1.5 h-28"
                        style={{
                          backgroundColor: pub.backgroundColor,
                          borderColor: pub.borderColor || 'rgba(120, 113, 108, 0.35)'
                        }}
                        aria-label={`Visual color thumbnail for ${preset.name}`}
                      >
                        {/* Top Header Bar: Primary Color + Accent Highlight */}
                        <div
                          className="col-span-12 rounded px-2 py-1 grid grid-cols-[1fr_auto] items-center gap-2"
                          style={{
                            backgroundColor: pub.primaryColor,
                            color: getReadableForeground(pub.primaryColor)
                          }}
                        >
                          <span
                            className="text-[9px] font-bold tracking-wide truncate"
                            style={{ fontFamily: pub.fontHeading }}
                          >
                            {preset.branding.brandName || 'Estate'}
                          </span>
                          <span
                            className="w-4 h-1.5 rounded-xs"
                            style={{ backgroundColor: pub.accentColor }}
                          />
                        </div>

                        {/* Sidebar Rail (Primary Structural Block) */}
                        <div
                          className="col-span-4 rounded p-1.5 grid grid-rows-3 gap-1"
                          style={{
                            backgroundColor: pub.surfaceColor || pub.backgroundColor,
                            border: `1px solid ${pub.borderColor || 'rgba(120, 113, 108, 0.25)'}`
                          }}
                        >
                          <div
                            className="rounded-xs h-full"
                            style={{ backgroundColor: pub.accentColor }}
                          />
                          <div
                            className="rounded-xs h-full opacity-75"
                            style={{ backgroundColor: pub.primaryColor }}
                          />
                          <div
                            className="rounded-xs h-full opacity-40"
                            style={{ backgroundColor: pub.primaryColor }}
                          />
                        </div>

                        {/* Main Canvas Preview: Background + Primary Typography + Accent CTA */}
                        <div
                          className="col-span-8 rounded p-1.5 grid grid-rows-[1fr_auto] gap-1.5"
                          style={{
                            backgroundColor: pub.backgroundColor,
                            border: `1px solid ${pub.borderColor || 'rgba(120, 113, 108, 0.2)'}`
                          }}
                        >
                          <div className="grid gap-1 content-start">
                            <div
                              className="h-2 w-4/5 rounded-xs"
                              style={{ backgroundColor: pub.primaryColor }}
                            />
                            <div
                              className="h-1.5 w-3/5 rounded-xs opacity-45"
                              style={{ backgroundColor: pub.textColor || pub.primaryColor }}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 items-center">
                            <div
                              className="h-4 rounded-xs flex items-center justify-center text-[8px] font-bold"
                              style={{
                                backgroundColor: pub.accentColor,
                                color: getReadableForeground(pub.accentColor)
                              }}
                            >
                              CTA
                            </div>
                            <div
                              className="h-4 rounded-xs border"
                              style={{
                                borderColor: pub.primaryColor,
                                backgroundColor: pub.backgroundColor
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* 3-Token CSS Grid Color Legend */}
                      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
                            style={{ backgroundColor: pub.primaryColor }}
                          />
                          <span className="font-mono uppercase truncate text-stone-700 dark:text-stone-300 tabular-nums">
                            {pub.primaryColor}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/10"
                            style={{ backgroundColor: pub.accentColor }}
                          />
                          <span className="font-mono uppercase truncate text-stone-700 dark:text-stone-300 tabular-nums">
                            {pub.accentColor}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15"
                            style={{ backgroundColor: pub.backgroundColor }}
                          />
                          <span className="font-mono uppercase truncate text-stone-700 dark:text-stone-300 tabular-nums">
                            {pub.backgroundColor}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white leading-snug">
                          {preset.name}
                        </h4>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            <Check className="w-3.5 h-3.5" />
                            <span>Loaded</span>
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2">
                        {preset.description}
                      </p>

                      {/* Unboxed Metadata with middot separators */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[11px] text-stone-500 dark:text-stone-400">
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {normalizeCategoryArray(preset.categories, (preset as any).category, 'Modern').join(' · ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{preset.branding.brandName || 'Global Real Estate'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Public {pub.mode}</span>
                        <span aria-hidden="true">·</span>
                        <span>Admin {adm.mode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{preset.updatedAt.slice(0, 10)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                    <button
                      type="button"
                      onClick={() => handleLoadPreset(preset)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Load Preset</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOverwritePreset(preset.id)}
                        title="Overwrite preset with current Customizer settings"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 font-medium cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Update</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicatePreset(preset)}
                        title="Duplicate preset"
                        aria-label={`Duplicate ${preset.name}`}
                        className="p-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(preset.id)}
                          title="Delete preset"
                          aria-label={`Delete ${preset.name}`}
                          className="p-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
