import React, { useState, useEffect, useCallback } from 'react';
import {
  Palette,
  Layout,
  Image,
  Navigation,
  Layers,
  RotateCcw,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Eye,
  Sun,
  Moon,
  GripVertical,
  BarChart3,
  MousePointerClick,
  Clock,
  RefreshCw,
  Globe,
  Coins,
  Quote,
  MessageCircle,
  Plus,
  Download,
  Upload,
  Bookmark,
  AlertTriangle,
  X
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCustomizer, applyThemeCssVariables } from '../../context/CustomizerContext.tsx';
import { ColorPaletteEditor, PaletteCssTokenKey, getReadableForeground } from './ColorPaletteEditor.tsx';
import { CustomizerPresetLibrary, SavedBrandingPreset } from './CustomizerPresetLibrary.tsx';
import { GoogleFontPicker } from '../GoogleFontPicker.tsx';
import type {
  CustomizerSettings,
  CustomizerRevision,
  ThemeConfigurations,
  ThemePaletteConfig,
  CustomizerSectionItem,
  HeroSlide,
  TestimonialItem,
  FloatingWhatsAppConfig,
  CustomizerHeaderConfig,
  CustomizerFooterConfig,
  CustomizerFooterLink
} from '../../types/index.ts';

interface AdminCustomizerManagerProps {
  customizerDraft: CustomizerSettings;
  setCustomizerDraft: React.Dispatch<React.SetStateAction<CustomizerSettings>>;
  revisions: CustomizerRevision[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const DEFAULT_LIGHT: ThemePaletteConfig = {
  mode: 'light',
  primaryColor: '#171717',
  secondaryColor: '#fbf8f0',
  accentColor: '#c18941',
  backgroundColor: '#fafaf9',
  surfaceColor: '#ffffff',
  cardBackground: '#ffffff',
  textColor: '#1c1917',
  headingColor: '#0c0a09',
  buttonBg: '#1c1917',
  buttonText: '#fcd34d',
  hoverColor: '#d97706',
  borderColor: '#e7e5e4',
  navBg: '#0c0a09',
  navText: '#f5f5f4',
  footerBg: '#0c0a09',
  footerText: '#d6d3d1',
  fontHeading: 'Playfair Display',
  fontBody: 'Plus Jakarta Sans',
  borderRadius: 'lg',
  spacingScale: 'comfortable',
  shadowLevel: 'subtle'
};

const DEFAULT_DARK: ThemePaletteConfig = {
  ...DEFAULT_LIGHT,
  mode: 'dark',
  primaryColor: '#f59e0b',
  secondaryColor: '#1c1917',
  accentColor: '#d97706',
  backgroundColor: '#0c0a09',
  surfaceColor: '#1c1917',
  cardBackground: '#1c1917',
  textColor: '#e7e5e4',
  headingColor: '#ffffff',
  buttonBg: '#d97706',
  buttonText: '#0c0a09',
  hoverColor: '#f59e0b',
  borderColor: '#292524',
  navBg: '#09090b',
  navText: '#fafaf9',
  footerBg: '#09090b',
  footerText: '#a8a29e',
  shadowLevel: 'elevated'
};

const THEME_PRESETS: Array<{ id: string; name: string; palette: Partial<ThemePaletteConfig> }> = [
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold (Luxury Dark)',
    palette: { ...DEFAULT_DARK }
  },
  {
    id: 'ivory_classic',
    name: 'Ivory Classic (Editorial Light)',
    palette: { ...DEFAULT_LIGHT }
  },
  {
    id: 'midnight_sapphire',
    name: 'Midnight Sapphire',
    palette: {
      mode: 'dark',
      primaryColor: '#38bdf8',
      secondaryColor: '#0f172a',
      accentColor: '#0ea5e9',
      backgroundColor: '#020617',
      surfaceColor: '#0f172a',
      cardBackground: '#0f172a',
      textColor: '#e2e8f0',
      headingColor: '#ffffff',
      buttonBg: '#0284c7',
      buttonText: '#ffffff',
      hoverColor: '#38bdf8',
      borderColor: '#1e293b',
      navBg: '#020617',
      navText: '#f8fafc',
      footerBg: '#020617',
      footerText: '#94a3b8'
    }
  },
  {
    id: 'emerald_sovereign',
    name: 'Emerald Sovereign',
    palette: {
      mode: 'light',
      primaryColor: '#064e3b',
      secondaryColor: '#ecfdf5',
      accentColor: '#059669',
      backgroundColor: '#fafaf9',
      surfaceColor: '#ffffff',
      cardBackground: '#ffffff',
      textColor: '#1c1917',
      headingColor: '#064e3b',
      buttonBg: '#064e3b',
      buttonText: '#d1fae5',
      hoverColor: '#047857',
      borderColor: '#d6d3d1',
      navBg: '#064e3b',
      navText: '#ecfdf5',
      footerBg: '#022c22',
      footerText: '#a7f3d0'
    }
  }
];

const SCOPES: Array<{ id: keyof ThemeConfigurations; label: string }> = [
  { id: 'public', label: 'Public Website' },
  { id: 'client', label: 'Client Dashboard' },
  { id: 'agent', label: 'Agent Dashboard' },
  { id: 'employee', label: 'Employee Dashboard' },
  { id: 'admin', label: 'Admin Dashboard' },
  { id: 'superadmin', label: 'Superadmin Dashboard' }
];

export const AdminCustomizerManager: React.FC<AdminCustomizerManagerProps> = ({
  customizerDraft,
  setCustomizerDraft,
  revisions,
  onRefresh,
  onNotify
}) => {
  const {
    savedCustomizer,
    publishCustomizer,
    refreshCustomizer,
    livePreviewEnabled,
    setLivePreviewEnabled,
    setPreviewSettings,
    setPreviewScopeOverride,
    discardPreview,
    resetAllThemeSettings
  } = useCustomizer();

  const [subTab, setSubTab] = useState<'themes' | 'presets' | 'sections' | 'hero' | 'testimonials' | 'whatsapp' | 'navigation' | 'categories' | 'revisions'>('themes');
  const [selectedScope, setSelectedScope] = useState<keyof ThemeConfigurations>('public');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showResetAllModal, setShowResetAllModal] = useState(false);
  const importFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [heroAnalytics, setHeroAnalytics] = useState<Awaited<ReturnType<typeof api.getHeroAnalytics>> | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [confirmResetAnalytics, setConfirmResetAnalytics] = useState(false);

  const loadHeroAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const res = await api.getHeroAnalytics();
      setHeroAnalytics(res);
    } catch {
      // ignore if user lacks customizer read or endpoint unavailable
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'hero') {
      loadHeroAnalytics();
    }
  }, [subTab, loadHeroAnalytics]);

  const handleResetHeroAnalytics = async () => {
    if (!confirmResetAnalytics) {
      setConfirmResetAnalytics(true);
      return;
    }
    try {
      await api.resetHeroAnalytics();
      setConfirmResetAnalytics(false);
      await loadHeroAnalytics();
      onNotify('success', 'Hero slider analytics reset.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to reset hero analytics');
    }
  };

  useEffect(() => {
    if (livePreviewEnabled) {
      setPreviewScopeOverride(selectedScope);
      setPreviewSettings(customizerDraft);
    }
  }, [livePreviewEnabled, customizerDraft, selectedScope, setPreviewSettings, setPreviewScopeOverride]);

  const currentPalette: ThemePaletteConfig =
    customizerDraft?.themes?.[selectedScope] ||
    (selectedScope === 'admin' || selectedScope === 'superadmin' ? DEFAULT_DARK : DEFAULT_LIGHT);

  const defaultScopePalette: ThemePaletteConfig =
    selectedScope === 'admin' || selectedScope === 'superadmin' ? DEFAULT_DARK : DEFAULT_LIGHT;

  const buildUpdatedDraftWithPalette = (
    prev: CustomizerSettings,
    patch: Partial<ThemePaletteConfig>
  ): CustomizerSettings => {
    const updatedScopePalette: ThemePaletteConfig = {
      ...(prev.themes?.[selectedScope] || defaultScopePalette),
      ...patch
    };
    return {
      ...prev,
      ...(selectedScope === 'public' && patch.primaryColor ? { primaryColor: patch.primaryColor } : {}),
      ...(selectedScope === 'public' && patch.accentColor ? { accentGold: patch.accentColor } : {}),
      ...(selectedScope === 'public' && patch.secondaryColor ? { secondaryColor: patch.secondaryColor } : {}),
      themes: {
        public: prev.themes?.public || DEFAULT_LIGHT,
        client: prev.themes?.client || DEFAULT_LIGHT,
        agent: prev.themes?.agent || DEFAULT_LIGHT,
        employee: prev.themes?.employee || DEFAULT_LIGHT,
        admin: prev.themes?.admin || DEFAULT_DARK,
        superadmin: prev.themes?.superadmin || DEFAULT_DARK,
        ...prev.themes,
        [selectedScope]: updatedScopePalette
      }
    };
  };

  const updatePalette = (patch: Partial<ThemePaletteConfig>) => {
    setCustomizerDraft(prev => buildUpdatedDraftWithPalette(prev, patch));
  };

  const handleColorTokenChange = (key: PaletteCssTokenKey, value: string) => {
    const nextDraft = buildUpdatedDraftWithPalette(customizerDraft, { [key]: value });
    const nextPalette = nextDraft.themes?.[selectedScope] || currentPalette;
    setCustomizerDraft(nextDraft);
    applyThemeCssVariables(nextPalette);
    setPreviewScopeOverride(selectedScope);
    setPreviewSettings(nextDraft);
    if (!livePreviewEnabled) {
      setLivePreviewEnabled(true);
    }
  };

  const handleResetCoreTokens = () => {
    const patch: Partial<ThemePaletteConfig> = {
      primaryColor: defaultScopePalette.primaryColor,
      accentColor: defaultScopePalette.accentColor,
      backgroundColor: defaultScopePalette.backgroundColor
    };
    const nextDraft = buildUpdatedDraftWithPalette(customizerDraft, patch);
    const nextPalette = nextDraft.themes?.[selectedScope] || defaultScopePalette;
    setCustomizerDraft(nextDraft);
    applyThemeCssVariables(nextPalette);
    setPreviewScopeOverride(selectedScope);
    setPreviewSettings(nextDraft);
    if (!livePreviewEnabled) {
      setLivePreviewEnabled(true);
    }
    onNotify('success', 'Reset --theme-primary, --theme-accent, and --theme-bg to scope defaults.');
  };

  const handleApplyLibraryPreset = (preset: SavedBrandingPreset) => {
    const nextDraft: CustomizerSettings = {
      ...customizerDraft,
      brandName: preset.branding.brandName || customizerDraft.brandName,
      logoText: preset.branding.logoText || customizerDraft.logoText,
      logoUrl: preset.branding.logoUrl ?? customizerDraft.logoUrl,
      tagline: preset.branding.tagline || customizerDraft.tagline,
      primaryColor: preset.branding.primaryColor || customizerDraft.primaryColor,
      secondaryColor: preset.branding.secondaryColor || customizerDraft.secondaryColor,
      accentGold: preset.branding.accentGold || customizerDraft.accentGold,
      fontHeading: preset.branding.fontHeading || customizerDraft.fontHeading,
      fontBody: preset.branding.fontBody || customizerDraft.fontBody,
      themes: JSON.parse(JSON.stringify(preset.themes))
    };

    setCustomizerDraft(nextDraft);
    const targetPalette = nextDraft.themes?.[selectedScope] || nextDraft.themes?.public;
    if (targetPalette) {
      applyThemeCssVariables(targetPalette);
    }
    setPreviewScopeOverride(selectedScope);
    setPreviewSettings(nextDraft);
    if (!livePreviewEnabled) {
      setLivePreviewEnabled(true);
    }
    onNotify('success', `Loaded "${preset.name}" into Live Preview. Publish to save globally.`);
  };

  const applyModePreset = (mode: 'light' | 'dark', autoActivatePreview = false) => {
    const base = mode === 'dark' ? DEFAULT_DARK : DEFAULT_LIGHT;
    updatePalette({
      ...base,
      fontHeading: currentPalette.fontHeading || base.fontHeading,
      fontBody: currentPalette.fontBody || base.fontBody,
      borderRadius: currentPalette.borderRadius || base.borderRadius,
      spacingScale: currentPalette.spacingScale || base.spacingScale
    });
    if (autoActivatePreview && !livePreviewEnabled) {
      setLivePreviewEnabled(true);
    }
  };

  const handleToggleLivePreview = () => {
    if (livePreviewEnabled) {
      discardPreview();
    } else {
      setPreviewScopeOverride(selectedScope);
      setPreviewSettings(customizerDraft);
      setLivePreviewEnabled(true);
    }
  };

  const handleDiscardPreview = () => {
    discardPreview();
    if (savedCustomizer) {
      setCustomizerDraft(savedCustomizer);
    }
    onNotify('success', 'Unsaved live preview discarded.');
  };

  useEffect(() => {
    if (!showResetAllModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !resetting) {
        setShowResetAllModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showResetAllModal, resetting]);

  const handleConfirmResetAllThemeSettings = async () => {
    setResetting(true);
    try {
      const defaults = await resetAllThemeSettings();
      if (defaults) {
        setCustomizerDraft(defaults);
      }
      await refreshCustomizer();
      await onRefresh();
      setShowResetAllModal(false);
      onNotify('success', 'All custom branding variables wiped from localStorage and reverted to hard-coded base defaults.');
    } catch (err: any) {
      onNotify('error', err?.message || 'Unable to reset theme settings');
    } finally {
      setResetting(false);
    }
  };

  const buildCompleteThemesSnapshot = (): ThemeConfigurations => ({
    public: customizerDraft.themes?.public || DEFAULT_LIGHT,
    client: customizerDraft.themes?.client || DEFAULT_LIGHT,
    agent: customizerDraft.themes?.agent || DEFAULT_LIGHT,
    employee: customizerDraft.themes?.employee || DEFAULT_LIGHT,
    admin: customizerDraft.themes?.admin || DEFAULT_DARK,
    superadmin: customizerDraft.themes?.superadmin || DEFAULT_DARK
  });

  const handleExportThemeJson = () => {
    const completeThemes = buildCompleteThemesSnapshot();
    const safeBrandSlug = (customizerDraft.brandName || 'luxury-theme')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40) || 'luxury-theme';

    const templatePayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      templateName: `${customizerDraft.brandName || 'Real Estate'} Theme Preset`,
      activeScope: selectedScope,
      branding: {
        brandName: customizerDraft.brandName || '',
        logoText: customizerDraft.logoText || '',
        logoUrl: customizerDraft.logoUrl || '',
        tagline: customizerDraft.tagline || '',
        primaryColor: customizerDraft.primaryColor || currentPalette.primaryColor,
        secondaryColor: customizerDraft.secondaryColor || currentPalette.secondaryColor,
        accentGold: customizerDraft.accentGold || currentPalette.accentColor,
        fontHeading: customizerDraft.fontHeading || currentPalette.fontHeading,
        fontBody: customizerDraft.fontBody || currentPalette.fontBody
      },
      themes: completeThemes
    };

    const jsonStr = JSON.stringify(templatePayload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `${safeBrandSlug}-theme-preset-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify('success', `Exported ${safeBrandSlug}-theme-preset-${dateStamp}.json`);
  };

  const handleImportThemeJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        onNotify('error', 'Invalid theme template JSON format.');
        return;
      }

      const validColor = (val: unknown, fallback: string) =>
        typeof val === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(val.trim()) ? val.trim() : fallback;
      const validStr = (val: unknown, fallback: string, max = 120) =>
        typeof val === 'string' && val.trim() ? val.trim().replace(/[<>]/g, '').slice(0, max) : fallback;
      const validRadius = (val: unknown, fallback: ThemePaletteConfig['borderRadius']) =>
        val === 'none' || val === 'sm' || val === 'md' || val === 'lg' || val === 'xl' ? val : fallback;
      const validSpacing = (val: unknown, fallback: ThemePaletteConfig['spacingScale']) =>
        val === 'compact' || val === 'comfortable' || val === 'spacious' ? val : fallback;
      const validShadow = (val: unknown, fallback: ThemePaletteConfig['shadowLevel']) =>
        val === 'none' || val === 'subtle' || val === 'elevated' ? val : fallback;

      const sanitizePalette = (raw: any, fallback: ThemePaletteConfig): ThemePaletteConfig => {
        if (!raw || typeof raw !== 'object') return fallback;
        const mode: 'light' | 'dark' = raw.mode === 'dark' ? 'dark' : raw.mode === 'light' ? 'light' : fallback.mode;
        return {
          mode,
          primaryColor: validColor(raw.primaryColor, fallback.primaryColor),
          secondaryColor: validColor(raw.secondaryColor, fallback.secondaryColor),
          accentColor: validColor(raw.accentColor, fallback.accentColor),
          backgroundColor: validColor(raw.backgroundColor, fallback.backgroundColor),
          surfaceColor: validColor(raw.surfaceColor, fallback.surfaceColor),
          cardBackground: validColor(raw.cardBackground, fallback.cardBackground),
          textColor: validColor(raw.textColor, fallback.textColor),
          headingColor: validColor(raw.headingColor, fallback.headingColor),
          buttonBg: validColor(raw.buttonBg, fallback.buttonBg),
          buttonText: validColor(raw.buttonText, fallback.buttonText),
          hoverColor: validColor(raw.hoverColor, fallback.hoverColor),
          borderColor: validColor(raw.borderColor, fallback.borderColor),
          navBg: validColor(raw.navBg, fallback.navBg),
          navText: validColor(raw.navText, fallback.navText),
          footerBg: validColor(raw.footerBg, fallback.footerBg),
          footerText: validColor(raw.footerText, fallback.footerText),
          fontHeading: validStr(raw.fontHeading, fallback.fontHeading, 64),
          fontBody: validStr(raw.fontBody, fallback.fontBody, 64),
          borderRadius: validRadius(raw.borderRadius, fallback.borderRadius),
          spacingScale: validSpacing(raw.spacingScale, fallback.spacingScale),
          shadowLevel: validShadow(raw.shadowLevel, fallback.shadowLevel)
        };
      };

      const rawThemes = parsed.themes && typeof parsed.themes === 'object' ? parsed.themes : null;
      const currentThemes = buildCompleteThemesSnapshot();
      const importedThemes: ThemeConfigurations = rawThemes
        ? {
            public: sanitizePalette(rawThemes.public, currentThemes.public),
            client: sanitizePalette(rawThemes.client, currentThemes.client),
            agent: sanitizePalette(rawThemes.agent, currentThemes.agent),
            employee: sanitizePalette(rawThemes.employee, currentThemes.employee),
            admin: sanitizePalette(rawThemes.admin, currentThemes.admin),
            superadmin: sanitizePalette(rawThemes.superadmin, currentThemes.superadmin)
          }
        : {
            ...currentThemes,
            [selectedScope]: sanitizePalette(parsed.palette || parsed, currentPalette)
          };

      const branding = parsed.branding && typeof parsed.branding === 'object' ? parsed.branding : {};

      setCustomizerDraft(prev => ({
        ...prev,
        brandName: validStr(branding.brandName, prev.brandName, 100),
        logoText: validStr(branding.logoText, prev.logoText, 100),
        tagline: validStr(branding.tagline, prev.tagline, 160),
        primaryColor: validColor(branding.primaryColor, prev.primaryColor),
        secondaryColor: validColor(branding.secondaryColor, prev.secondaryColor),
        accentGold: validColor(branding.accentGold, prev.accentGold),
        fontHeading: validStr(branding.fontHeading, prev.fontHeading, 64),
        fontBody: validStr(branding.fontBody, prev.fontBody, 64),
        themes: importedThemes
      }));

      if (!livePreviewEnabled) {
        setLivePreviewEnabled(true);
      }
      onNotify('success', 'Theme preset JSON loaded into Live Preview. Click Publish to save live.');
    } catch {
      onNotify('error', 'Could not parse the selected JSON theme preset file.');
    }
  };

  const handlePublish = async () => {
    setSaving(true);
    try {
      await publishCustomizer(customizerDraft, `Published ${subTab} updates`);
      await refreshCustomizer();
      onNotify('success', 'Website customization & themes published live.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Publish failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (revId: string) => {
    try {
      const res = await api.rollbackCustomizer(revId);
      setCustomizerDraft(res.settings);
      await refreshCustomizer();
      onNotify('success', 'Website restored to selected revision.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Rollback failed');
    }
  };

  const sections: CustomizerSectionItem[] = [...(customizerDraft.sectionsOrder || [])].sort(
    (a, b) => a.order - b.order
  );

  const moveSection = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sections.length) return;
    const copy = [...sections];
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    const reordered = copy.map((s, idx) => ({ ...s, order: idx }));
    setCustomizerDraft(prev => ({ ...prev, sectionsOrder: reordered }));
  };

  const updateSectionField = (id: string, patch: Partial<CustomizerSectionItem>) => {
    setCustomizerDraft(prev => ({
      ...prev,
      sectionsOrder: (prev.sectionsOrder || []).map(s => (s.id === id ? { ...s, ...patch } : s))
    }));
  };

  const addCustomSection = () => {
    const newSec: CustomizerSectionItem = {
      id: `custom-${Date.now()}`,
      label: 'Custom Editorial Section',
      visible: true,
      order: sections.length,
      heading: 'Bespoke Global Advisory',
      subheading: 'PRIVATE CLIENT MANDATES',
      bodyText: 'Customize this section copy, call-to-action button, image, and styling in real time.',
      buttonText: 'Explore Portfolio',
      buttonLink: '/properties'
    };
    setCustomizerDraft(prev => ({ ...prev, sectionsOrder: [...sections, newSec] }));
  };

  const duplicateSection = (sec: CustomizerSectionItem) => {
    const clone: CustomizerSectionItem = {
      ...sec,
      id: `${sec.id}-copy-${Date.now()}`,
      label: `${sec.label} (Copy)`,
      order: sections.length
    };
    setCustomizerDraft(prev => ({ ...prev, sectionsOrder: [...sections, clone] }));
  };

  const removeSection = (id: string) => {
    setCustomizerDraft(prev => ({
      ...prev,
      sectionsOrder: sections.filter(s => s.id !== id).map((s, i) => ({ ...s, order: i }))
    }));
  };

  const slides: HeroSlide[] = [...(customizerDraft.heroSlider || [])];

  const moveSlide = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= slides.length) return;
    const copy = [...slides];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setCustomizerDraft(prev => ({
      ...prev,
      heroSlider: copy.map((s, idx) => ({ ...s, order: idx + 1 }))
    }));
  };

  const moveNavItem = (fromIdx: number, toIdx: number) => {
    const list = [...(customizerDraft.navMenuItems || [])];
    if (toIdx < 0 || toIdx >= list.length) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setCustomizerDraft(prev => ({ ...prev, navMenuItems: list }));
  };

  const hc: CustomizerHeaderConfig = customizerDraft.headerConfig || {
    showLogoImage: true,
    showBrandText: true,
    logoHeightPx: 40,
    showListPropertyButton: true,
    listPropertyLabel: 'List Property',
    listPropertyLink: '/submit-property',
    showSignInButton: true,
    signInLabel: 'Sign In',
    announcementLinkLabel: 'Explore Properties'
  };

  const patchHeaderConfig = (patch: Partial<CustomizerHeaderConfig>) => {
    setCustomizerDraft(prev => ({
      ...prev,
      headerConfig: {
        ...hc,
        ...patch
      }
    }));
  };

  const fc: CustomizerFooterConfig = customizerDraft.footerConfig || {
    visible: true,
    sectorsHeading: 'Global Sectors',
    sectorsLinks: [],
    companyHeading: 'Company & Advisory',
    companyLinks: [],
    contactHeading: 'Global Headquarters',
    showLicenseInfo: true,
    showSocialLinks: true,
    showWhatsappButton: true,
    whatsappButtonLabel: 'WhatsApp Advisory Desk',
    legalLinks: []
  };

  const patchFooterConfig = (patch: Partial<CustomizerFooterConfig>) => {
    setCustomizerDraft(prev => ({
      ...prev,
      footerConfig: {
        ...fc,
        ...patch
      }
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header & Publish Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Website Customizer & Visual Theme Builder</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Configure themes across all 6 scopes, drag-and-drop homepage sections, edit hero slides, menus, categories, and footer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportThemeJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Export Theme JSON</span>
          </button>

          <button
            type="button"
            onClick={() => importFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Import JSON</span>
          </button>
          <input
            ref={importFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportThemeJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleToggleLivePreview}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
              livePreviewEnabled
                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{livePreviewEnabled ? 'Live Preview Active' : 'Enable Live Preview'}</span>
          </button>

          {livePreviewEnabled && (
            <button
              type="button"
              onClick={handleDiscardPreview}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePublish}
            disabled={saving}
            style={
              livePreviewEnabled
                ? {
                    backgroundColor: 'var(--theme-primary)',
                    color: getReadableForeground(currentPalette.primaryColor)
                  }
                : undefined
            }
            className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-6 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer shadow-lg transition-colors whitespace-nowrap shrink-0"
          >
            {saving ? 'Publishing...' : 'Publish to Live Site'}
          </button>
        </div>
      </div>

      {/* Live Preview Mode Control Strip */}
      <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
        livePreviewEnabled
          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400/60 dark:border-emerald-700/60'
          : 'bg-white dark:bg-stone-950 border-stone-200 dark:border-stone-800'
      }`}>
        <div className="flex items-start sm:items-center gap-2.5">
          <Eye className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${livePreviewEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`} />
          <div>
            <p className="font-bold text-stone-900 dark:text-white">
              Live Preview Mode · {SCOPES.find(s => s.id === selectedScope)?.label}
            </p>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              {livePreviewEnabled
                ? 'Visual changes and Light/Dark switches apply across UI components immediately and stay active while you browse before saving.'
                : 'Switch between Light and Dark themes below to test an instant live preview across the UI prior to publishing.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-stone-300 dark:border-stone-700 overflow-hidden bg-stone-100 dark:bg-stone-900 p-0.5">
            <button
              type="button"
              onClick={() => applyModePreset('light', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                currentPalette.mode === 'light'
                  ? 'bg-white text-stone-950 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Light Preview</span>
            </button>
            <button
              type="button"
              onClick={() => applyModePreset('dark', true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors ${
                currentPalette.mode === 'dark'
                  ? 'bg-stone-950 text-amber-400 shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-amber-400" />
              <span>Dark Preview</span>
            </button>
          </div>

          <button
            type="button"
            disabled={resetting}
            onClick={() => setShowResetAllModal(true)}
            title="Wipe all custom branding variables in localStorage and restore hard-coded base defaults"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800/80 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Theme Settings</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-stone-950 p-2 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        {[
          { id: 'themes', label: 'Theme Builder & Palette Editor', icon: Palette },
          { id: 'presets', label: 'Preset Library', icon: Bookmark },
          { id: 'sections', label: 'Homepage Sections & Drag-Drop', icon: Layout },
          { id: 'hero', label: 'Hero Slider & Banners', icon: Image },
          { id: 'testimonials', label: 'Testimonials', icon: Quote },
          { id: 'whatsapp', label: 'WhatsApp Button', icon: MessageCircle },
          { id: 'navigation', label: 'Navigation & Announcement', icon: Navigation },
          { id: 'categories', label: 'Categories, Footer & SEO', icon: Layers },
          { id: 'revisions', label: `Revisions (${revisions.length})`, icon: RotateCcw }
        ].map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              style={
                subTab === t.id && livePreviewEnabled
                  ? {
                      backgroundColor: 'var(--theme-accent)',
                      color: getReadableForeground(currentPalette.accentColor)
                    }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                subTab === t.id ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. THEME BUILDER & COLOR PALETTE EDITOR */}
      {subTab === 'themes' && (
        <div className="space-y-6 text-xs">
          <ColorPaletteEditor
            scopeLabel={SCOPES.find(s => s.id === selectedScope)?.label || 'Public Website'}
            palette={currentPalette}
            defaultPalette={defaultScopePalette}
            livePreviewEnabled={livePreviewEnabled}
            onChangeToken={handleColorTokenChange}
            onResetTokens={handleResetCoreTokens}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
            <div className="lg:col-span-2 bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
              <div className="flex flex-wrap gap-1.5">
                {SCOPES.map(s => (
                  <button
                    key={s.id}
                    onClick={() => setSelectedScope(s.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      selectedScope === s.id ? 'bg-amber-600 text-stone-950' : 'bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => applyModePreset('light')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border cursor-pointer ${
                    currentPalette.mode === 'light' ? 'border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950' : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
                <button
                  onClick={() => applyModePreset('dark')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border cursor-pointer ${
                    currentPalette.mode === 'dark' ? 'border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950' : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
              </div>
            </div>

            {/* 1-Click Luxury Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-wider text-stone-600 dark:text-stone-400 font-semibold mr-1">Presets:</span>
              {THEME_PRESETS.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updatePalette(preset.palette)}
                  className="px-2.5 py-1 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 hover:border-amber-500/60 text-[11px] text-stone-800 dark:text-stone-200 cursor-pointer"
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {(
                [
                  ['primaryColor', 'Primary Color'],
                  ['secondaryColor', 'Secondary Color'],
                  ['accentColor', 'Accent Color'],
                  ['backgroundColor', 'Page Background'],
                  ['surfaceColor', 'Surface Color'],
                  ['cardBackground', 'Card Background'],
                  ['textColor', 'Body Text'],
                  ['headingColor', 'Headings Color'],
                  ['buttonBg', 'Button Bg'],
                  ['buttonText', 'Button Text'],
                  ['hoverColor', 'Hover State'],
                  ['borderColor', 'Border Color'],
                  ['navBg', 'Navbar Bg'],
                  ['navText', 'Navbar Text'],
                  ['footerBg', 'Footer Bg'],
                  ['footerText', 'Footer Text']
                ] as Array<[keyof ThemePaletteConfig, string]>
              ).map(([key, label]) => (
                <div key={key} className="bg-stone-50 dark:bg-stone-900 p-2.5 rounded-xl border border-stone-200 dark:border-stone-800">
                  <label className="block text-[10px] text-stone-600 dark:text-stone-400 mb-1.5">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={String(currentPalette[key] || '#000000')}
                      onChange={(e) => updatePalette({ [key]: e.target.value } as any)}
                      className="w-7 h-7 rounded bg-transparent cursor-pointer border-0"
                    />
                    <span className="font-mono text-[10px] text-stone-700 dark:text-stone-300 uppercase">{String(currentPalette[key])}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4 border-t border-stone-200 dark:border-stone-800 pt-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <GoogleFontPicker
                  label="Heading Font (All Google Fonts)"
                  value={currentPalette.fontHeading}
                  roleHint="heading"
                  onChange={(fontHeading) => updatePalette({ fontHeading })}
                />
                <GoogleFontPicker
                  label="Body Font (All Google Fonts)"
                  value={currentPalette.fontBody}
                  roleHint="body"
                  onChange={(fontBody) => updatePalette({ fontBody })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Corner Radius</label>
                  <select
                    value={currentPalette.borderRadius}
                    onChange={(e) => updatePalette({ borderRadius: e.target.value as any })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    <option value="none">Sharp (0px)</option>
                    <option value="sm">Subtle (4px)</option>
                    <option value="md">Medium (8px)</option>
                    <option value="lg">Luxury (14px)</option>
                    <option value="xl">Rounded (22px)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Spacing Scale</label>
                  <select
                    value={currentPalette.spacingScale || 'comfortable'}
                    onChange={(e) => updatePalette({ spacingScale: e.target.value as any })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    <option value="compact">Compact</option>
                    <option value="comfortable">Comfortable</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Shadow Elevation</label>
                  <select
                    value={currentPalette.shadowLevel || 'subtle'}
                    onChange={(e) => updatePalette({ shadowLevel: e.target.value as any })}
                    className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                  >
                    <option value="none">Flat (None)</option>
                    <option value="subtle">Subtle</option>
                    <option value="elevated">Elevated</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Live Theme Card Specimen */}
          <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <h4 className="font-serif text-sm font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              {SCOPES.find(s => s.id === selectedScope)?.label} Preview
            </h4>
            <div
              className="rounded-2xl overflow-hidden border shadow-xl transition-colors"
              style={{
                backgroundColor: currentPalette.backgroundColor,
                color: currentPalette.textColor,
                borderColor: currentPalette.borderColor,
                fontFamily: currentPalette.fontBody
              }}
            >
              <div
                className="px-4 py-3 flex items-center justify-between"
                style={{ backgroundColor: currentPalette.primaryColor, color: getReadableForeground(currentPalette.primaryColor) }}
              >
                <span className="font-bold" style={{ fontFamily: currentPalette.fontHeading }}>
                  {customizerDraft.brandName || 'Global Real Estate'}
                </span>
                <span className="text-[10px] font-semibold" style={{ color: currentPalette.accentColor }}>
                  Properties · Agents
                </span>
              </div>
              <div className="p-4 space-y-3">
                <div
                  className="p-4 border"
                  style={{
                    backgroundColor: currentPalette.cardBackground,
                    borderColor: currentPalette.borderColor,
                    borderRadius: currentPalette.borderRadius === 'none' ? '0px' : '12px'
                  }}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: currentPalette.accentColor }}>
                    Featured Mandate
                  </p>
                  <h5 className="font-bold text-sm mb-1" style={{ color: currentPalette.headingColor, fontFamily: currentPalette.fontHeading }}>
                    Waterfront Penthouse
                  </h5>
                  <p className="text-[11px] opacity-80 mb-3">
                    --theme-primary, --theme-accent, and --theme-bg update immediately across surfaces and live preview components.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="px-3.5 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: currentPalette.accentColor,
                        color: getReadableForeground(currentPalette.accentColor),
                        borderRadius: currentPalette.borderRadius === 'none' ? '0px' : '8px'
                      }}
                    >
                      Explore Residence
                    </button>
                    <button
                      type="button"
                      className="px-3 py-1.5 text-[11px] font-semibold border"
                      style={{
                        borderColor: currentPalette.primaryColor,
                        color: currentPalette.primaryColor,
                        borderRadius: currentPalette.borderRadius === 'none' ? '0px' : '8px'
                      }}
                    >
                      Primary Action
                    </button>
                  </div>
                </div>
              </div>
              <div className="px-4 py-2.5 text-[10px]" style={{ backgroundColor: currentPalette.footerBg, color: currentPalette.footerText }}>
                {customizerDraft.copyrightText || 'Global Real Estate Advisory'}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* 1B. PRESET LIBRARY */}
      {subTab === 'presets' && (
        <CustomizerPresetLibrary
          customizerDraft={customizerDraft}
          defaultLightPalette={DEFAULT_LIGHT}
          defaultDarkPalette={DEFAULT_DARK}
          onApplyPreset={handleApplyLibraryPreset}
          onNotify={onNotify}
        />
      )}

      {/* 2. DRAG & DROP HOMEPAGE SECTIONS */}
      {subTab === 'sections' && (
        <div className="space-y-4 text-xs">
          <div className="flex justify-between items-center">
            <p className="text-stone-600 dark:text-stone-400">Drag rows or use Up/Down arrows to reorder homepage sections. Edit headings, paragraphs, buttons, and colors.</p>
            <button
              onClick={addCustomSection}
              className="px-4 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
            >
              + Add Custom Section
            </button>
          </div>

          <div className="space-y-3">
            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) moveSection(dragIndex, idx);
                  setDragIndex(null);
                }}
                className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GripVertical className="w-4 h-4 text-stone-500 cursor-grab" />
                    <span className="font-bold text-stone-900 dark:text-white text-sm">{sec.label}</span>
                    <span className="text-[10px] font-mono text-stone-500">({sec.id})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-300">
                      <input
                        type="checkbox"
                        checked={sec.visible}
                        onChange={(e) => updateSectionField(sec.id, { visible: e.target.checked })}
                      />
                      <span>Visible</span>
                    </label>
                    <button onClick={() => moveSection(idx, idx - 1)} className="p-1.5 bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 rounded hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button onClick={() => moveSection(idx, idx + 1)} className="p-1.5 bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 rounded hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button onClick={() => duplicateSection(sec)} className="p-1.5 bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 rounded hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer" title="Duplicate"><Copy className="w-3.5 h-3.5" /></button>
                    {sections.length > 1 && (
                      <button onClick={() => removeSection(sec.id)} className="p-1.5 bg-stone-50 dark:bg-stone-900 rounded text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950 cursor-pointer" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  <input value={sec.eyebrowText || ''} onChange={(e) => updateSectionField(sec.id, { eyebrowText: e.target.value })} placeholder="Eyebrow Badge Text (optional)" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.subheading || ''} onChange={(e) => updateSectionField(sec.id, { subheading: e.target.value })} placeholder="Subheading" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.heading || ''} onChange={(e) => updateSectionField(sec.id, { heading: e.target.value })} placeholder="Section Heading" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.label} onChange={(e) => updateSectionField(sec.id, { label: e.target.value })} placeholder="Admin Section Label" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.buttonText || ''} onChange={(e) => updateSectionField(sec.id, { buttonText: e.target.value })} placeholder="Primary CTA Label" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.buttonLink || ''} onChange={(e) => updateSectionField(sec.id, { buttonLink: e.target.value })} placeholder="Primary CTA Route (/properties)" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.secondaryButtonText || ''} onChange={(e) => updateSectionField(sec.id, { secondaryButtonText: e.target.value })} placeholder="Secondary CTA Label (optional)" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.secondaryButtonLink || ''} onChange={(e) => updateSectionField(sec.id, { secondaryButtonLink: e.target.value })} placeholder="Secondary CTA Route" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                  <input value={sec.imageUrl || ''} onChange={(e) => updateSectionField(sec.id, { imageUrl: e.target.value })} placeholder="Optional Image URL" className="bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-center">
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] text-stone-600 dark:text-stone-400">Bg Color:</span>
                    <input
                      type="color"
                      value={sec.backgroundColor || '#ffffff'}
                      onChange={(e) => updateSectionField(sec.id, { backgroundColor: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-stone-700 dark:text-stone-300 flex-1">{sec.backgroundColor || 'Theme Default'}</span>
                    {sec.backgroundColor && (
                      <button type="button" onClick={() => updateSectionField(sec.id, { backgroundColor: '' })} className="text-[10px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] text-stone-600 dark:text-stone-400">Text Color:</span>
                    <input
                      type="color"
                      value={sec.textColor || '#1c1917'}
                      onChange={(e) => updateSectionField(sec.id, { textColor: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-stone-700 dark:text-stone-300 flex-1">{sec.textColor || 'Theme Default'}</span>
                    {sec.textColor && (
                      <button type="button" onClick={() => updateSectionField(sec.id, { textColor: '' })} className="text-[10px] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                        Reset
                      </button>
                    )}
                  </div>
                  <textarea rows={2} value={sec.bodyText || ''} onChange={(e) => updateSectionField(sec.id, { bodyText: e.target.value })} placeholder="Section body paragraph..." className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg p-2 text-stone-900 dark:text-white resize-none" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. HERO SLIDER & ANALYTICS */}
      {subTab === 'hero' && (
        <div className="space-y-4 text-xs">
          {/* Hero Showcase Analytics Dashboard */}
          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" />
                  <span>Hero Showcase Performance & Dwell Analytics</span>
                </h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Real-time slide impressions, primary/secondary CTA click-through rates, and active visitor dwell time.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadHeroAnalytics}
                  disabled={loadingAnalytics}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-stone-200 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                {confirmResetAnalytics ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleResetHeroAnalytics}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetAnalytics(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetAnalytics(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-red-100 dark:hover:bg-red-950 text-red-600 dark:text-red-400 border border-stone-200 dark:border-stone-800 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reset Stats</span>
                  </button>
                )}
              </div>
            </div>

            {heroAnalytics ? (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-stone-50 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
                    <div className="flex items-center justify-between text-stone-600 dark:text-stone-400 text-[10px] uppercase tracking-wider">
                      <span>Slide Impressions</span>
                      <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <p className="text-xl font-serif font-bold text-stone-900 dark:text-white mt-1 tabular-nums">
                      {heroAnalytics.totals.impressions.toLocaleString()}
                    </p>
                  </div>

                  <div className="bg-stone-50 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
                    <div className="flex items-center justify-between text-stone-600 dark:text-stone-400 text-[10px] uppercase tracking-wider">
                      <span>Total CTA Clicks</span>
                      <MousePointerClick className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <p className="text-xl font-serif font-bold text-stone-900 dark:text-white mt-1 tabular-nums">
                      {heroAnalytics.totals.clicks.toLocaleString()}
                    </p>
                  </div>

                  <div className="bg-stone-50 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
                    <div className="flex items-center justify-between text-stone-600 dark:text-stone-400 text-[10px] uppercase tracking-wider">
                      <span>Overall CTR</span>
                      <BarChart3 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    </div>
                    <p className="text-xl font-serif font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                      {heroAnalytics.totals.ctrPercent.toFixed(2)}%
                    </p>
                  </div>

                  <div className="bg-stone-50 dark:bg-stone-900/90 border border-stone-200 dark:border-stone-800 rounded-xl p-3.5">
                    <div className="flex items-center justify-between text-stone-600 dark:text-stone-400 text-[10px] uppercase tracking-wider">
                      <span>Avg. Dwell Time</span>
                      <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <p className="text-xl font-serif font-bold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                      {heroAnalytics.totals.avgDwellSeconds.toFixed(1)}s
                    </p>
                  </div>
                </div>

                {heroAnalytics.slides.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {heroAnalytics.slides.map((item) => (
                      <div
                        key={item.slideId}
                        className="bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-10 rounded-lg object-cover bg-white dark:bg-stone-950 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-10 rounded-lg bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 flex items-center justify-center text-stone-500 shrink-0">
                              <Image className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-stone-900 dark:text-white truncate">{item.title}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                  item.active ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-800/50' : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                                }`}
                              >
                                {item.active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="text-[10px] text-stone-600 dark:text-stone-400 mt-0.5">
                              Primary CTA: {item.primaryClicks} · Secondary CTA: {item.secondaryClicks} · Total Dwell: {item.totalDwellSeconds}s
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-3 md:w-[340px] shrink-0 text-right tabular-nums">
                          <div>
                            <span className="block text-[10px] text-stone-600 dark:text-stone-400">Views</span>
                            <span className="font-bold text-stone-900 dark:text-white">{item.impressions}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-stone-600 dark:text-stone-400">Clicks</span>
                            <span className="font-bold text-stone-900 dark:text-white">{item.clicks}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-stone-600 dark:text-stone-400">CTR</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">{item.ctrPercent}%</span>
                          </div>
                          <div>
                            <span className="block text-[10px] text-stone-600 dark:text-stone-400">Avg Dwell</span>
                            <span className="font-bold text-amber-700 dark:text-amber-300">{item.avgDwellSeconds}s</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-stone-600 dark:text-stone-400 text-xs">Loading hero interaction metrics...</p>
            )}
          </div>

          <div className="bg-white dark:bg-stone-950 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Slide Interval (Seconds)</label>
              <input type="number" value={customizerDraft.sliderSpeed || 6} onChange={(e) => setCustomizerDraft({ ...customizerDraft, sliderSpeed: Number(e.target.value) })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Transition</label>
              <select value={customizerDraft.sliderTransition || 'fade'} onChange={(e) => setCustomizerDraft({ ...customizerDraft, sliderTransition: e.target.value as any })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                <option value="fade">Editorial Crossfade</option>
                <option value="slide">Horizontal Slide</option>
              </select>
            </div>
            <button
              onClick={() =>
                setCustomizerDraft(prev => ({
                  ...prev,
                  heroSlider: [
                    ...(prev.heroSlider || []),
                    {
                      id: `slide-${Date.now()}`,
                      imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
                      title: 'Extraordinary Global Estates',
                      subtitle: 'Curated international acquisitions across prime waterfront and urban enclaves.',
                      buttonText: 'View Properties',
                      buttonLink: '/properties',
                      order: (prev.heroSlider || []).length + 1,
                      active: true
                    }
                  ]
                }))
              }
              className="px-4 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
            >
              + Add Hero Slide
            </button>
          </div>

          {slides.map((sl, idx) => (
            <div key={sl.id} className="bg-white dark:bg-stone-950 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 grid grid-cols-1 md:grid-cols-3 gap-3">
              <img src={sl.imageUrl} alt={sl.title} referrerPolicy="no-referrer" className="w-full h-40 object-cover rounded-xl bg-stone-50 dark:bg-stone-900" />
              <div className="md:col-span-2 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-amber-600 dark:text-amber-400">Slide #{idx + 1}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(idx, idx - 1)}
                      className="p-1 bg-stone-50 dark:bg-stone-900 rounded border border-stone-200 dark:border-stone-800 disabled:opacity-30 cursor-pointer"
                      title="Move Slide Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => moveSlide(idx, idx + 1)}
                      className="p-1 bg-stone-50 dark:bg-stone-900 rounded border border-stone-200 dark:border-stone-800 disabled:opacity-30 cursor-pointer"
                      title="Move Slide Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <label className="flex items-center gap-1 cursor-pointer ml-1">
                      <input
                        type="checkbox"
                        checked={sl.active}
                        onChange={(e) =>
                          setCustomizerDraft(prev => ({
                            ...prev,
                            heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, active: e.target.checked } : s))
                          }))
                        }
                      />
                      <span>Active</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomizerDraft(prev => ({
                          ...prev,
                          heroSlider: prev.heroSlider.filter(s => s.id !== sl.id)
                        }))
                      }
                      className="text-red-600 dark:text-red-400 hover:underline cursor-pointer ml-1"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <input
                  value={sl.title}
                  onChange={(e) =>
                    setCustomizerDraft(prev => ({
                      ...prev,
                      heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, title: e.target.value } : s))
                    }))
                  }
                  placeholder="Headline"
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
                <input
                  value={sl.subtitle}
                  onChange={(e) =>
                    setCustomizerDraft(prev => ({
                      ...prev,
                      heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, subtitle: e.target.value } : s))
                    }))
                  }
                  placeholder="Subtitle"
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={sl.imageUrl}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, imageUrl: e.target.value } : s))
                      }))
                    }
                    placeholder="Image URL"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={sl.buttonText}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, buttonText: e.target.value } : s))
                      }))
                    }
                    placeholder="Primary CTA Text"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={sl.buttonLink}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, buttonLink: e.target.value } : s))
                      }))
                    }
                    placeholder="Primary CTA Link"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={sl.secondaryButtonText || ''}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, secondaryButtonText: e.target.value } : s))
                      }))
                    }
                    placeholder="Secondary CTA Text (optional)"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={sl.secondaryButtonLink || ''}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        heroSlider: prev.heroSlider.map(s => (s.id === sl.id ? { ...s, secondaryButtonLink: e.target.value } : s))
                      }))
                    }
                    placeholder="Secondary CTA Link (optional)"
                    className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3b. TESTIMONIALS MANAGER */}
      {subTab === 'testimonials' && (() => {
        const testimonialsList: TestimonialItem[] = [...(customizerDraft.testimonials || [])].sort(
          (a, b) => (a.order ?? 0) - (b.order ?? 0)
        );

        const moveTestimonial = (fromIdx: number, toIdx: number) => {
          if (toIdx < 0 || toIdx >= testimonialsList.length) return;
          const copy = [...testimonialsList];
          const [moved] = copy.splice(fromIdx, 1);
          copy.splice(toIdx, 0, moved);
          setCustomizerDraft(prev => ({
            ...prev,
            testimonials: copy.map((item, i) => ({ ...item, order: i + 1 }))
          }));
        };

        const addTestimonial = () => {
          const nextItem: TestimonialItem = {
            id: `test-${Date.now()}`,
            quote: 'Add your client testimonial quote here describing their acquisition or advisory experience.',
            author: 'Private Client Name',
            role: 'Principal / Investor',
            location: 'London & Geneva',
            active: true,
            order: testimonialsList.length + 1
          };
          setCustomizerDraft(prev => ({
            ...prev,
            testimonials: [...testimonialsList, nextItem]
          }));
        };

        const updateTestimonial = (id: string, patch: Partial<TestimonialItem>) => {
          setCustomizerDraft(prev => ({
            ...prev,
            testimonials: (prev.testimonials || []).map(item =>
              item.id === id ? { ...item, ...patch } : item
            )
          }));
        };

        const removeTestimonial = (id: string) => {
          const remaining = testimonialsList
            .filter(item => item.id !== id)
            .map((item, idx) => ({ ...item, order: idx + 1 }));
          setCustomizerDraft(prev => ({
            ...prev,
            testimonials: remaining
          }));
        };

        return (
          <div className="space-y-4 text-xs">
            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Client Advisory Testimonials</h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Add, edit, reorder, toggle visibility, or remove homepage testimonials. Click &ldquo;Publish to Live Site&rdquo; above to save changes.
                </p>
              </div>
              <button
                type="button"
                onClick={addTestimonial}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Testimonial</span>
              </button>
            </div>

            {testimonialsList.length === 0 ? (
              <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-10 text-center space-y-3">
                <Quote className="w-8 h-8 text-stone-600 mx-auto" />
                <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white">No Testimonials Configured</h4>
                <p className="text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                  The homepage testimonials grid is hidden while empty. Add your first client accolade below.
                </p>
                <button
                  type="button"
                  onClick={addTestimonial}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase tracking-wider cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Testimonial</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {testimonialsList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-2.5">
                      <span className="font-serif font-bold text-amber-600 dark:text-amber-400">
                        Testimonial #{idx + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => moveTestimonial(idx, idx - 1)}
                          disabled={idx === 0}
                          className="p-1.5 bg-stone-50 dark:bg-stone-900 rounded border border-stone-200 dark:border-stone-800 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTestimonial(idx, idx + 1)}
                          disabled={idx === testimonialsList.length - 1}
                          className="p-1.5 bg-stone-50 dark:bg-stone-900 rounded border border-stone-200 dark:border-stone-800 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <label className="flex items-center gap-1.5 cursor-pointer text-stone-700 dark:text-stone-300">
                          <input
                            type="checkbox"
                            checked={item.active !== false}
                            onChange={(e) => updateTestimonial(item.id, { active: e.target.checked })}
                            className="accent-amber-500"
                          />
                          <span>Visible</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeTestimonial(item.id)}
                          className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">Client Quote</label>
                      <textarea
                        rows={2}
                        value={item.quote}
                        onChange={(e) => updateTestimonial(item.id, { quote: e.target.value })}
                        placeholder="Enter client quote..."
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1">Client / Author Name</label>
                        <input
                          value={item.author}
                          onChange={(e) => updateTestimonial(item.id, { author: e.target.value })}
                          placeholder="e.g., Henrik Lindqvist"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1">Role / Organization</label>
                        <input
                          value={item.role || ''}
                          onChange={(e) => updateTestimonial(item.id, { role: e.target.value })}
                          placeholder="e.g., Private Family Office"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-stone-600 dark:text-stone-400 mb-1">Market / Location</label>
                        <input
                          value={item.location}
                          onChange={(e) => updateTestimonial(item.id, { location: e.target.value })}
                          placeholder="e.g., Zurich & London"
                          className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* 3c. FLOATING WHATSAPP BUTTON STUDIO */}
      {subTab === 'whatsapp' && (() => {
        const wa: FloatingWhatsAppConfig = customizerDraft.floatingWhatsApp || {
          added: false,
          enabled: true,
          phoneNumber: '',
          buttonLabel: 'WhatsApp Advisor',
          prefilledMessage: 'Hello, I would like private advisory regarding your property portfolio.',
          position: 'bottom-right',
          style: 'pill',
          accentColor: '#16a34a'
        };

        const patchWa = (patch: Partial<FloatingWhatsAppConfig>) => {
          setCustomizerDraft(prev => ({
            ...prev,
            floatingWhatsApp: {
              ...wa,
              ...patch
            }
          }));
        };

        return (
          <div className="space-y-4 text-xs">
            {!wa.added ? (
              <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950 border border-emerald-700/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">Floating WhatsApp Button Not Added</h3>
                  <p className="text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                    The floating concierge button remains hidden on the public website until you explicitly add and publish it here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patchWa({
                      added: true,
                      enabled: true
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl uppercase tracking-wider cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Floating WhatsApp Button</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
                    <div>
                      <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Floating WhatsApp Concierge Button</h3>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400">
                        Edit contact number, greeting message, placement, style, or remove the widget completely.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => patchWa({ added: false, enabled: false })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-50 dark:bg-stone-900 hover:bg-red-100 dark:hover:bg-red-950 text-red-600 dark:text-red-400 border border-stone-200 dark:border-stone-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Button</span>
                    </button>
                  </div>

                  <label className="flex items-center justify-between p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 cursor-pointer">
                    <div>
                      <span className="font-semibold text-stone-900 dark:text-white block">Show Floating Button on Live Site</span>
                      <span className="text-[10px] text-stone-600 dark:text-stone-400">Temporarily pause visibility without deleting your configuration</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={wa.enabled}
                      onChange={(e) => patchWa({ enabled: e.target.checked })}
                      className="w-4 h-4 accent-emerald-500 cursor-pointer"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">WhatsApp Number (with country code)</label>
                      <input
                        value={wa.phoneNumber}
                        onChange={(e) => patchWa({ phoneNumber: e.target.value })}
                        placeholder="Leave blank to use Company Settings number"
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">Button Label</label>
                      <input
                        value={wa.buttonLabel}
                        onChange={(e) => patchWa({ buttonLabel: e.target.value })}
                        placeholder="WhatsApp Advisor"
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-stone-600 dark:text-stone-400 mb-1">Pre-filled Greeting Message</label>
                    <textarea
                      rows={2}
                      value={wa.prefilledMessage}
                      onChange={(e) => patchWa({ prefilledMessage: e.target.value })}
                      placeholder="Hello, I would like private advisory regarding your property portfolio."
                      className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">Corner Placement</label>
                      <select
                        value={wa.position}
                        onChange={(e) => patchWa({ position: e.target.value as 'bottom-right' | 'bottom-left' })}
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                      >
                        <option value="bottom-right">Bottom Right</option>
                        <option value="bottom-left">Bottom Left</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">Widget Style</label>
                      <select
                        value={wa.style}
                        onChange={(e) => patchWa({ style: e.target.value as 'pill' | 'icon' })}
                        className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                      >
                        <option value="pill">Pill with Label</option>
                        <option value="icon">Compact Circular Icon</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-stone-600 dark:text-stone-400 mb-1">Accent Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={wa.accentColor || '#16a34a'}
                          onChange={(e) => patchWa({ accentColor: e.target.value })}
                          className="w-10 h-10 rounded border border-stone-300 dark:border-stone-700 bg-transparent cursor-pointer"
                        />
                        <input
                          value={wa.accentColor || '#16a34a'}
                          onChange={(e) => patchWa({ accentColor: e.target.value })}
                          className="flex-1 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white">Widget Preview</h4>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400">
                      Click &ldquo;Publish to Live Site&rdquo; or enable Instant Preview to apply live.
                    </p>
                  </div>

                  <div className="relative h-48 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 overflow-hidden p-4 flex items-end">
                    <div
                      className={`w-full flex ${wa.position === 'bottom-left' ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        style={{ backgroundColor: wa.accentColor || '#16a34a' }}
                        className={`inline-flex items-center justify-center gap-2 text-stone-900 dark:text-white shadow-xl border border-white/20 ${
                          wa.style === 'icon' ? 'w-11 h-11 rounded-full' : 'h-11 px-4 rounded-full text-xs font-semibold'
                        } ${wa.enabled ? 'opacity-100' : 'opacity-40'}`}
                      >
                        <MessageCircle className="w-5 h-5" />
                        {wa.style !== 'icon' && <span>{wa.buttonLabel || 'WhatsApp Advisor'}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-stone-600 dark:text-stone-400 space-y-1 border-t border-stone-200 dark:border-stone-800 pt-3">
                    <div>Status: <span className="text-stone-900 dark:text-white font-semibold">{wa.enabled ? 'Active when published' : 'Paused'}</span></div>
                    <div>Placement: <span className="text-stone-900 dark:text-white font-semibold capitalize">{wa.position.replace('-', ' ')}</span></div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 4. NAVIGATION & ANNOUNCEMENT BAR */}
      {subTab === 'navigation' && (
        <div className="space-y-4 text-xs">
          {/* Header Utility Buttons Toggle */}
          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
            <div>
              <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Header Utility Controls</h3>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                Show or hide the global Currency Switcher and Language Selector buttons across both desktop navigation and mobile drawers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center justify-between gap-3 p-3.5 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 cursor-pointer hover:border-amber-500/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-stone-900 dark:text-white block">Currency Switcher Button</span>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400">Allow visitors to switch display currencies</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={customizerDraft.showCurrencySelector !== false}
                  onChange={(e) =>
                    setCustomizerDraft(prev => ({
                      ...prev,
                      showCurrencySelector: e.target.checked
                    }))
                  }
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 cursor-pointer hover:border-amber-500/40 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-stone-900 dark:text-white block">Language Selector Button</span>
                    <span className="text-[10px] text-stone-600 dark:text-stone-400">Show globe language & area unit selector</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={customizerDraft.showLanguageSelector !== false}
                  onChange={(e) =>
                    setCustomizerDraft(prev => ({
                      ...prev,
                      showLanguageSelector: e.target.checked
                    }))
                  }
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <div>
              <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Header Branding, Buttons & Sizing</h3>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                Customize header logo visibility, logo height, navigation CTA buttons, and announcement links.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hc.showLogoImage !== false}
                  onChange={(e) => patchHeaderConfig({ showLogoImage: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show Header Logo Image</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hc.showBrandText !== false}
                  onChange={(e) => patchHeaderConfig({ showBrandText: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show Brand Title Text</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hc.showListPropertyButton !== false}
                  onChange={(e) => patchHeaderConfig({ showListPropertyButton: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show List Property CTA</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hc.showSignInButton !== false}
                  onChange={(e) => patchHeaderConfig({ showSignInButton: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show Sign In Button</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Logo Height (24–72 px)</label>
                <input
                  type="number"
                  min={24}
                  max={72}
                  value={hc.logoHeightPx || 40}
                  onChange={(e) => patchHeaderConfig({ logoHeightPx: Number(e.target.value) || 40 })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Primary Header CTA Label</label>
                <input
                  value={hc.listPropertyLabel || 'List Property'}
                  onChange={(e) => patchHeaderConfig({ listPropertyLabel: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Primary Header CTA Route</label>
                <input
                  value={hc.listPropertyLink || '/submit-property'}
                  onChange={(e) => patchHeaderConfig({ listPropertyLink: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Sign In Button Label</label>
                <input
                  value={hc.signInLabel || 'Sign In'}
                  onChange={(e) => patchHeaderConfig({ signInLabel: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Announcement CTA Label</label>
                <input
                  value={hc.announcementLinkLabel || 'Explore Properties'}
                  onChange={(e) => patchHeaderConfig({ announcementLinkLabel: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
            <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Announcement Bar</h3>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={customizerDraft.announcementBar?.enabled ?? true}
                onChange={(e) =>
                  setCustomizerDraft({
                    ...customizerDraft,
                    announcementBar: { ...customizerDraft.announcementBar, enabled: e.target.checked }
                  })
                }
              />
              <span>Display top announcement banner</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={customizerDraft.announcementBar?.text || ''}
                onChange={(e) =>
                  setCustomizerDraft({
                    ...customizerDraft,
                    announcementBar: { ...customizerDraft.announcementBar, text: e.target.value }
                  })
                }
                placeholder="Announcement text..."
                className="sm:col-span-2 w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
              />
              <input
                value={customizerDraft.announcementBar?.linkUrl || ''}
                onChange={(e) =>
                  setCustomizerDraft({
                    ...customizerDraft,
                    announcementBar: { ...customizerDraft.announcementBar, linkUrl: e.target.value }
                  })
                }
                placeholder="Link Route (/properties)"
                className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Navigation Menu & Dropdown Items</h3>
              <button
                type="button"
                onClick={() =>
                  setCustomizerDraft(prev => ({
                    ...prev,
                    navMenuItems: [
                      ...(prev.navMenuItems || []),
                      { id: `nav-${Date.now()}`, label: 'New Menu Link', link: '/properties', visible: true, children: [] }
                    ]
                  }))
                }
                className="px-3 py-1.5 bg-amber-600 text-stone-950 font-bold rounded-lg cursor-pointer"
              >
                + Add Nav Link
              </button>
            </div>

            {(customizerDraft.navMenuItems || []).map((item, navIdx, navArr) => (
              <div key={item.id} className="p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    value={item.label}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        navMenuItems: prev.navMenuItems.map(n => (n.id === item.id ? { ...n, label: e.target.value } : n))
                      }))
                    }
                    placeholder="Label"
                    className="sm:col-span-4 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={item.link}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        navMenuItems: prev.navMenuItems.map(n => (n.id === item.id ? { ...n, link: e.target.value } : n))
                      }))
                    }
                    placeholder="Route (/properties)"
                    className="sm:col-span-3 bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white font-mono"
                  />
                  <label className="sm:col-span-2 flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.visible !== false}
                      onChange={(e) =>
                        setCustomizerDraft(prev => ({
                          ...prev,
                          navMenuItems: prev.navMenuItems.map(n => (n.id === item.id ? { ...n, visible: e.target.checked } : n))
                        }))
                      }
                    />
                    <span>Visible</span>
                  </label>
                  <div className="sm:col-span-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={navIdx === 0}
                      onClick={() => moveNavItem(navIdx, navIdx - 1)}
                      className="p-1 bg-white dark:bg-stone-950 rounded border border-stone-300 dark:border-stone-700 disabled:opacity-30 cursor-pointer"
                      title="Move Left / Up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={navIdx === navArr.length - 1}
                      onClick={() => moveNavItem(navIdx, navIdx + 1)}
                      className="p-1 bg-white dark:bg-stone-950 rounded border border-stone-300 dark:border-stone-700 disabled:opacity-30 cursor-pointer"
                      title="Move Right / Down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomizerDraft(prev => ({
                          ...prev,
                          navMenuItems: prev.navMenuItems.map(n =>
                            n.id === item.id
                              ? { ...n, children: [...(n.children || []), { label: 'Sub-item', link: '/properties' }] }
                              : n
                          )
                        }))
                      }
                      className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      + Sub
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomizerDraft(prev => ({
                          ...prev,
                          navMenuItems: prev.navMenuItems.filter(n => n.id !== item.id)
                        }))
                      }
                      className="text-red-600 dark:text-red-400 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {(item.children || []).length > 0 && (
                  <div className="pl-4 border-l border-stone-300 dark:border-stone-700 space-y-1.5">
                    {item.children!.map((child, cIdx) => (
                      <div key={cIdx} className="grid grid-cols-3 gap-2">
                        <input
                          value={child.label}
                          onChange={(e) =>
                            setCustomizerDraft(prev => ({
                              ...prev,
                              navMenuItems: prev.navMenuItems.map(n =>
                                n.id === item.id
                                  ? {
                                      ...n,
                                      children: n.children!.map((c, idx) => (idx === cIdx ? { ...c, label: e.target.value } : c))
                                    }
                                  : n
                              )
                            }))
                          }
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-1.5 text-stone-900 dark:text-white"
                        />
                        <input
                          value={child.link}
                          onChange={(e) =>
                            setCustomizerDraft(prev => ({
                              ...prev,
                              navMenuItems: prev.navMenuItems.map(n =>
                                n.id === item.id
                                  ? {
                                      ...n,
                                      children: n.children!.map((c, idx) => (idx === cIdx ? { ...c, link: e.target.value } : c))
                                    }
                                  : n
                              )
                            }))
                          }
                          className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-1.5 text-stone-900 dark:text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustomizerDraft(prev => ({
                              ...prev,
                              navMenuItems: prev.navMenuItems.map(n =>
                                n.id === item.id ? { ...n, children: n.children!.filter((_, idx) => idx !== cIdx) } : n
                              )
                            }))
                          }
                          className="text-red-600 dark:text-red-400 text-left cursor-pointer"
                        >
                          Delete Sub-link
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. CATEGORIES, FOOTER BUILDER & SEO */}
      {subTab === 'categories' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
              <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Brand Identity & Global SEO</h3>
              <input value={customizerDraft.brandName || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, brandName: e.target.value })} placeholder="Brand Display Name" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <input value={customizerDraft.logoUrl || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, logoUrl: e.target.value })} placeholder="Header Logo URL (optional)" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <input value={customizerDraft.tagline || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, tagline: e.target.value })} placeholder="Tagline" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <textarea rows={2} value={customizerDraft.footerText || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, footerText: e.target.value })} placeholder="Footer Editorial Copy" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
              <input value={customizerDraft.copyrightText || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, copyrightText: e.target.value })} placeholder="Copyright Text" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <input value={customizerDraft.seoTitle || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, seoTitle: e.target.value })} placeholder="Global SEO Title" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <textarea rows={2} value={customizerDraft.seoDescription || ''} onChange={(e) => setCustomizerDraft({ ...customizerDraft, seoDescription: e.target.value })} placeholder="Global SEO Description" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
            </div>

            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3 max-h-[560px] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Homepage Category Showcase Cards</h3>
                <button
                  type="button"
                  onClick={() =>
                    setCustomizerDraft(prev => ({
                      ...prev,
                      propertyCategories: [
                        ...(prev.propertyCategories || []),
                        {
                          id: `cat-${Date.now()}`,
                          label: 'New Showcase Sector',
                          description: 'Curated international estates and investment mandates.',
                          visible: true
                        }
                      ]
                    }))
                  }
                  className="px-3 py-1.5 bg-amber-600 text-stone-950 font-bold rounded-lg cursor-pointer"
                >
                  + Add Card
                </button>
              </div>
              {(customizerDraft.propertyCategories || []).map(cat => (
                <div key={cat.id} className="p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">{cat.id}</span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cat.visible}
                          onChange={(e) =>
                            setCustomizerDraft(prev => ({
                              ...prev,
                              propertyCategories: (prev.propertyCategories || []).map(c =>
                                c.id === cat.id ? { ...c, visible: e.target.checked } : c
                              )
                            }))
                          }
                        />
                        <span>Show</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomizerDraft(prev => ({
                            ...prev,
                            propertyCategories: (prev.propertyCategories || []).filter(c => c.id !== cat.id)
                          }))
                        }
                        className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <input
                    value={cat.label}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        propertyCategories: (prev.propertyCategories || []).map(c =>
                          c.id === cat.id ? { ...c, label: e.target.value } : c
                        )
                      }))
                    }
                    className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    value={cat.description}
                    onChange={(e) =>
                      setCustomizerDraft(prev => ({
                        ...prev,
                        propertyCategories: (prev.propertyCategories || []).map(c =>
                          c.id === cat.id ? { ...c, description: e.target.value } : c
                        )
                      }))
                    }
                    className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-700 dark:text-stone-300"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Complete Footer Builder */}
          <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Complete Footer Layout & Links Builder</h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Control footer visibility, column headings, navigation links, WhatsApp CTA, social icons, and legal links.
                </p>
              </div>
              <label className="flex items-center gap-2 bg-stone-50 dark:bg-stone-900 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fc.visible !== false}
                  onChange={(e) => patchFooterConfig({ visible: e.target.checked })}
                  className="accent-amber-500"
                />
                <span className="font-semibold text-stone-900 dark:text-white">Display Site Footer</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Column 2 Heading (Sectors)</label>
                <input
                  value={fc.sectorsHeading || ''}
                  onChange={(e) => patchFooterConfig({ sectorsHeading: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Column 3 Heading (Company)</label>
                <input
                  value={fc.companyHeading || ''}
                  onChange={(e) => patchFooterConfig({ companyHeading: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Column 4 Heading (Contact)</label>
                <input
                  value={fc.contactHeading || ''}
                  onChange={(e) => patchFooterConfig({ contactHeading: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">WhatsApp Button Label</label>
                <input
                  value={fc.whatsappButtonLabel || ''}
                  onChange={(e) => patchFooterConfig({ whatsappButtonLabel: e.target.value })}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fc.showLicenseInfo !== false}
                  onChange={(e) => patchFooterConfig({ showLicenseInfo: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show License Badge</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fc.showSocialLinks !== false}
                  onChange={(e) => patchFooterConfig({ showSocialLinks: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show Social Icons</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fc.showWhatsappButton !== false}
                  onChange={(e) => patchFooterConfig({ showWhatsappButton: e.target.checked })}
                  className="accent-amber-500"
                />
                <span>Show Footer WhatsApp CTA</span>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {(
                [
                  { key: 'sectorsLinks', title: 'Sectors Column Links' },
                  { key: 'companyLinks', title: 'Company Column Links' },
                  { key: 'legalLinks', title: 'Bottom Legal Links' }
                ] as Array<{ key: 'sectorsLinks' | 'companyLinks' | 'legalLinks'; title: string }>
              ).map(({ key, title }) => {
                const links: CustomizerFooterLink[] = fc[key] || [];
                return (
                  <div key={key} className="bg-stone-50 dark:bg-stone-900 p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-900 dark:text-white">{title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          patchFooterConfig({
                            [key]: [...links, { id: `fl-${Date.now()}`, label: 'New Link', link: '/', visible: true }]
                          })
                        }
                        className="text-amber-600 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
                      >
                        + Add Link
                      </button>
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {links.map((ln, idx) => (
                        <div key={ln.id || idx} className="space-y-1.5 bg-white dark:bg-stone-950 p-2 rounded-lg border border-stone-200 dark:border-stone-800">
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              value={ln.label}
                              onChange={(e) =>
                                patchFooterConfig({
                                  [key]: links.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                                })
                              }
                              placeholder="Label"
                              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-1.5 text-stone-900 dark:text-white"
                            />
                            <input
                              value={ln.link}
                              onChange={(e) =>
                                patchFooterConfig({
                                  [key]: links.map((x, i) => (i === idx ? { ...x, link: e.target.value } : x))
                                })
                              }
                              placeholder="/route"
                              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-1.5 text-stone-900 dark:text-white font-mono"
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <label className="flex items-center gap-1 cursor-pointer text-stone-700 dark:text-stone-300">
                              <input
                                type="checkbox"
                                checked={ln.visible !== false}
                                onChange={(e) =>
                                  patchFooterConfig({
                                    [key]: links.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x))
                                  })
                                }
                              />
                              <span>Show</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                patchFooterConfig({
                                  [key]: links.filter((_, i) => i !== idx)
                                })
                              }
                              className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 6. REVISION HISTORY */}
      {subTab === 'revisions' && (
        <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3 text-xs">
          <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300">Published Snapshots & Instant Rollback</h3>
          {revisions.length === 0 ? (
            <p className="text-stone-500">No historical customizer snapshots saved yet.</p>
          ) : (
            revisions.map(rev => (
              <div key={rev.id} className="p-3.5 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-stone-900 dark:text-white block">{rev.note || 'Customizer Snapshot'}</span>
                  <span className="text-[11px] text-stone-600 dark:text-stone-400">
                    {new Date(rev.publishedAt).toLocaleString()} by {rev.publishedByName}
                  </span>
                </div>
                <button
                  onClick={() => handleRollback(rev.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded-lg font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Snapshot</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* RESET ALL THEME SETTINGS CONFIRMATION MODAL */}
      {showResetAllModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-all-theme-settings-title"
          onClick={() => {
            if (!resetting) setShowResetAllModal(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 p-6 shadow-2xl space-y-5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center shrink-0 text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3
                    id="reset-all-theme-settings-title"
                    className="font-serif text-lg font-bold text-stone-900 dark:text-white"
                  >
                    Reset All Theme Settings
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    This action wipes all local theme customizations and restores hard-coded base defaults.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={resetting}
                onClick={() => setShowResetAllModal(false)}
                aria-label="Close reset confirmation modal"
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-900 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/70 space-y-2 text-xs text-stone-700 dark:text-stone-300">
              <p className="font-semibold text-stone-900 dark:text-white">What will be reset:</p>
              <ul className="space-y-1.5 text-[11px] text-stone-600 dark:text-stone-400 list-disc pl-4">
                <li>Clears persisted customizer theme state, live preview drafts, and mode overrides in <span className="font-mono">localStorage</span>.</li>
                <li>Wipes saved branding presets in the browser Preset Library and removes custom <span className="font-mono">--theme-*</span> CSS overrides.</li>
                <li>Restores factory base branding, typography, and Light/Dark scope palettes across the website and dashboards.</li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-stone-200 dark:border-stone-800">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setShowResetAllModal(false)}
                className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-900 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmResetAllThemeSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{resetting ? 'Resetting All Settings...' : 'Confirm Full Reset'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
