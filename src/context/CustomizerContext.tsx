import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback
} from 'react';
import type { CustomizerSettings, ThemePaletteConfig, ThemeConfigurations } from '../types/index.ts';
import { api, getStoredToken } from '../lib/api.ts';
import { useAuth } from './AuthContext.tsx';
import { loadGoogleFontPair, sanitizeGoogleFontName, buildFallbackStack } from '../lib/googleFonts.ts';

export type ThemeScope = keyof ThemeConfigurations;

export interface UserFontPreferences {
  fontHeading?: string;
  fontBody?: string;
}

const THEME_MODE_OVERRIDE_KEY = 'rea_theme_mode_override';
const THEME_PERSISTENCE_KEY = 'rea_customizer_theme_state_v1';
const LIVE_PREVIEW_STORAGE_KEY = 'rea_customizer_live_preview_v1';
const PRESET_LIBRARY_STORAGE_KEY = 'rea_customizer_preset_library_v1';
const USER_FONT_PREFS_KEY = 'rea_user_font_preferences_v1';

const HARDCODED_LIGHT_PALETTE: ThemePaletteConfig = {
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

const HARDCODED_DARK_PALETTE: ThemePaletteConfig = {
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
  fontHeading: 'Playfair Display',
  fontBody: 'Plus Jakarta Sans',
  borderRadius: 'lg',
  spacingScale: 'comfortable',
  shadowLevel: 'elevated'
};

export const HARDCODED_BASE_THEMES: ThemeConfigurations = {
  public: { ...HARDCODED_LIGHT_PALETTE },
  client: { ...HARDCODED_LIGHT_PALETTE },
  agent: { ...HARDCODED_LIGHT_PALETTE },
  employee: { ...HARDCODED_LIGHT_PALETTE },
  admin: { ...HARDCODED_DARK_PALETTE },
  superadmin: { ...HARDCODED_DARK_PALETTE }
};

export const HARDCODED_BASE_BRANDING = {
  brandName: 'Real Estate Web App',
  logoText: 'Real Estate Web App',
  logoUrl: '',
  tagline: 'The Definitive Global Property Portfolio',
  primaryColor: '#171717',
  secondaryColor: '#fbf8f0',
  accentGold: '#c18941',
  fontHeading: 'Playfair Display',
  fontBody: 'Plus Jakarta Sans',
  seoTitle: 'Real Estate Web App | International Luxury Estates & Advisory'
};

interface PersistedThemeState {
  customizer: CustomizerSettings;
  savedAt: string;
}

interface PersistedLivePreviewState {
  enabled: boolean;
  scope: ThemeScope;
  settings: CustomizerSettings | null;
}

const FALLBACK_LIGHT_SURFACES: Partial<ThemePaletteConfig> = {
  mode: 'light',
  backgroundColor: '#fafaf9',
  surfaceColor: '#ffffff',
  cardBackground: '#ffffff',
  textColor: '#1c1917',
  headingColor: '#0c0a09',
  borderColor: '#e7e5e4',
  navBg: '#0c0a09',
  navText: '#f5f5f4',
  footerBg: '#0c0a09',
  footerText: '#d6d3d1'
};

const FALLBACK_DARK_SURFACES: Partial<ThemePaletteConfig> = {
  mode: 'dark',
  backgroundColor: '#0c0a09',
  surfaceColor: '#1c1917',
  cardBackground: '#1c1917',
  textColor: '#e7e5e4',
  headingColor: '#ffffff',
  borderColor: '#292524',
  navBg: '#09090b',
  navText: '#fafaf9',
  footerBg: '#09090b',
  footerText: '#a8a29e'
};

interface CustomizerContextType {
  customizer: CustomizerSettings | null;
  savedCustomizer: CustomizerSettings | null;
  previewSettings: CustomizerSettings | null;
  setPreviewSettings: (draft: CustomizerSettings | null) => void;
  livePreviewEnabled: boolean;
  setLivePreviewEnabled: (enabled: boolean) => void;
  previewScopeOverride: ThemeScope | null;
  setPreviewScopeOverride: (scope: ThemeScope | null) => void;
  activeThemeScope: ThemeScope;
  setActiveThemeScope: (scope: ThemeScope) => void;
  activePalette: ThemePaletteConfig | null;
  effectiveMode: 'light' | 'dark';
  modeOverride: 'light' | 'dark' | null;
  setModeOverride: (mode: 'light' | 'dark' | null) => void;
  toggleThemeMode: () => void;
  userFontPreferences: UserFontPreferences | null;
  setUserFontPreferences: (
    prefs: UserFontPreferences | null,
    options?: { syncToAccount?: boolean }
  ) => Promise<void>;
  resetUserFontPreferences: () => Promise<void>;
  discardPreview: () => void;
  resetToDefaults: () => Promise<CustomizerSettings | null>;
  resetAllThemeSettings: () => Promise<CustomizerSettings | null>;
  isLoading: boolean;
  refreshCustomizer: () => Promise<void>;
  publishCustomizer: (settings: Partial<CustomizerSettings>, note?: string) => Promise<void>;
}

const CustomizerContext = createContext<CustomizerContextType | undefined>(undefined);

const RADIUS_MAP: Record<ThemePaletteConfig['borderRadius'], string> = {
  none: '0px',
  sm: '4px',
  md: '8px',
  lg: '14px',
  xl: '22px'
};

const SHADOW_MAP: Record<NonNullable<ThemePaletteConfig['shadowLevel']>, string> = {
  none: 'none',
  subtle: '0 1px 3px 0 rgba(12, 10, 9, 0.08), 0 1px 2px -1px rgba(12, 10, 9, 0.05)',
  elevated: '0 14px 32px -8px rgba(12, 10, 9, 0.22), 0 4px 12px -4px rgba(12, 10, 9, 0.12)'
};

function safeReadStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}

export function applyThemeCssVariables(palette: ThemePaletteConfig | undefined) {
  if (!palette) return;
  const root = document.documentElement;
  root.style.setProperty('--theme-primary', palette.primaryColor);
  root.style.setProperty('--theme-secondary', palette.secondaryColor);
  root.style.setProperty('--theme-accent', palette.accentColor);
  root.style.setProperty('--theme-bg', palette.backgroundColor);
  root.style.setProperty('--theme-surface', palette.surfaceColor);
  root.style.setProperty('--theme-card', palette.cardBackground);
  root.style.setProperty('--theme-text', palette.textColor);
  root.style.setProperty('--theme-heading', palette.headingColor);
  root.style.setProperty('--theme-btn-bg', palette.buttonBg);
  root.style.setProperty('--theme-btn-text', palette.buttonText);
  root.style.setProperty('--theme-hover', palette.hoverColor);
  root.style.setProperty('--theme-border', palette.borderColor);
  root.style.setProperty('--theme-nav-bg', palette.navBg);
  root.style.setProperty('--theme-nav-text', palette.navText);
  root.style.setProperty('--theme-footer-bg', palette.footerBg);
  root.style.setProperty('--theme-footer-text', palette.footerText);
  const effectiveHeading = sanitizeGoogleFontName(palette.fontHeading) || 'Playfair Display';
  const effectiveBody = sanitizeGoogleFontName(palette.fontBody) || 'Plus Jakarta Sans';
  loadGoogleFontPair(effectiveHeading, effectiveBody);
  root.style.setProperty('--theme-font-heading', buildFallbackStack(effectiveHeading));
  root.style.setProperty('--theme-font-body', buildFallbackStack(effectiveBody));
  root.style.setProperty('--theme-radius', RADIUS_MAP[palette.borderRadius] || '14px');
  root.style.setProperty('--theme-shadow', SHADOW_MAP[palette.shadowLevel || 'subtle'] || SHADOW_MAP.subtle);

  if (palette.mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
}

function isValidCustomizerPayload(val: unknown): val is CustomizerSettings {
  if (!val || typeof val !== 'object') return false;
  const candidate = val as Record<string, unknown>;
  if (!candidate.themes || typeof candidate.themes !== 'object') return false;
  return true;
}

export const CustomizerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [customizer, setCustomizer] = useState<CustomizerSettings | null>(() => {
    const persisted = safeReadStorage<PersistedThemeState>(THEME_PERSISTENCE_KEY);
    return isValidCustomizerPayload(persisted?.customizer) ? persisted.customizer : null;
  });

  const [livePreviewState, setLivePreviewState] = useState<PersistedLivePreviewState>(() => {
    const stored = safeReadStorage<PersistedLivePreviewState>(LIVE_PREVIEW_STORAGE_KEY);
    if (stored && stored.enabled && isValidCustomizerPayload(stored.settings)) {
      return stored;
    }
    return { enabled: false, scope: 'public', settings: null };
  });

  const [activeThemeScope, setActiveThemeScope] = useState<ThemeScope>('public');
  const [modeOverride, setModeOverrideState] = useState<'light' | 'dark' | null>(() => {
    try {
      const saved = localStorage.getItem(THEME_MODE_OVERRIDE_KEY);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch {
      return null;
    }
  });
  const [userFontPreferences, setUserFontPreferencesState] = useState<UserFontPreferences | null>(() => {
    const saved = safeReadStorage<UserFontPreferences>(USER_FONT_PREFS_KEY);
    if (!saved) return null;
    const h = sanitizeGoogleFontName(saved.fontHeading);
    const b = sanitizeGoogleFontName(saved.fontBody);
    return h || b ? { ...(h ? { fontHeading: h } : {}), ...(b ? { fontBody: b } : {}) } : null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(!customizer);

  // Sync saved account font preferences on sign-in if local override isn't set
  useEffect(() => {
    if (!user) return;
    const accountH = sanitizeGoogleFontName(user.preferredFontHeading);
    const accountB = sanitizeGoogleFontName(user.preferredFontBody);
    if (!accountH && !accountB) return;
    setUserFontPreferencesState(prev => {
      if (prev && (prev.fontHeading || prev.fontBody)) return prev;
      const synced: UserFontPreferences = {
        ...(accountH ? { fontHeading: accountH } : {}),
        ...(accountB ? { fontBody: accountB } : {})
      };
      safeWriteStorage(USER_FONT_PREFS_KEY, synced);
      return synced;
    });
  }, [user?.id, user?.preferredFontHeading, user?.preferredFontBody]);

  const setUserFontPreferences = useCallback(
    async (prefs: UserFontPreferences | null, options?: { syncToAccount?: boolean }) => {
      const h = sanitizeGoogleFontName(prefs?.fontHeading);
      const b = sanitizeGoogleFontName(prefs?.fontBody);
      const cleaned: UserFontPreferences | null =
        h || b ? { ...(h ? { fontHeading: h } : {}), ...(b ? { fontBody: b } : {}) } : null;
      setUserFontPreferencesState(cleaned);
      safeWriteStorage(USER_FONT_PREFS_KEY, cleaned);
      if (cleaned) {
        loadGoogleFontPair(cleaned.fontHeading, cleaned.fontBody);
      }
      if (options?.syncToAccount && getStoredToken()) {
        await api.updateProfile({
          preferredFontHeading: cleaned?.fontHeading || '',
          preferredFontBody: cleaned?.fontBody || ''
        });
      }
    },
    []
  );

  const resetUserFontPreferences = useCallback(async () => {
    await setUserFontPreferences(null, { syncToAccount: Boolean(getStoredToken()) });
  }, [setUserFontPreferences]);

  const setModeOverride = useCallback((mode: 'light' | 'dark' | null) => {
    setModeOverrideState(mode);
    try {
      if (mode) {
        localStorage.setItem(THEME_MODE_OVERRIDE_KEY, mode);
      } else {
        localStorage.removeItem(THEME_MODE_OVERRIDE_KEY);
      }
    } catch {
      // Ignore storage access errors in restricted iframe contexts
    }
  }, []);

  const setPreviewSettings = useCallback((draft: CustomizerSettings | null) => {
    setLivePreviewState(prev => {
      const next: PersistedLivePreviewState = {
        ...prev,
        settings: draft
      };
      safeWriteStorage(LIVE_PREVIEW_STORAGE_KEY, next.enabled && next.settings ? next : null);
      return next;
    });
  }, []);

  const setLivePreviewEnabled = useCallback((enabled: boolean) => {
    setLivePreviewState(prev => {
      const next: PersistedLivePreviewState = {
        ...prev,
        enabled,
        settings: enabled ? prev.settings : null
      };
      safeWriteStorage(LIVE_PREVIEW_STORAGE_KEY, next.enabled && next.settings ? next : null);
      return next;
    });
  }, []);

  const setPreviewScopeOverride = useCallback((scope: ThemeScope | null) => {
    setLivePreviewState(prev => {
      const next: PersistedLivePreviewState = {
        ...prev,
        scope: scope || 'public'
      };
      safeWriteStorage(LIVE_PREVIEW_STORAGE_KEY, next.enabled && next.settings ? next : null);
      return next;
    });
  }, []);

  const discardPreview = useCallback(() => {
    setLivePreviewState({ enabled: false, scope: 'public', settings: null });
    safeWriteStorage(LIVE_PREVIEW_STORAGE_KEY, null);
  }, []);

  const refreshCustomizer = useCallback(async () => {
    try {
      const data = await api.getPublicCustomizer();
      setCustomizer(data);
      safeWriteStorage(THEME_PERSISTENCE_KEY, {
        customizer: data,
        savedAt: new Date().toISOString()
      } satisfies PersistedThemeState);
    } catch (err) {
      console.warn('Failed to load customizer settings:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCustomizer();
  }, [refreshCustomizer]);

  const effectiveSettings =
    livePreviewState.enabled && livePreviewState.settings ? livePreviewState.settings : customizer;

  const resolvedScope: ThemeScope = useMemo(() => {
    if (livePreviewState.enabled && livePreviewState.settings) {
      // When live previewing inside /admin, let admin preview the chosen target scope immediately
      // while on public pages (`public`), render the `public` preview scope if edited or chosen scope
      if (activeThemeScope === 'admin' || activeThemeScope === 'superadmin') {
        return livePreviewState.scope;
      }
    }
    return activeThemeScope;
  }, [livePreviewState.enabled, livePreviewState.settings, livePreviewState.scope, activeThemeScope]);

  const scopedPalette =
    effectiveSettings?.themes?.[resolvedScope] || effectiveSettings?.themes?.public || null;

  const activePalette = useMemo<ThemePaletteConfig | null>(() => {
    if (!scopedPalette) return null;
    let basePalette = scopedPalette;
    // In live preview mode, customizer draft choices take direct visual precedence
    if (!(livePreviewState.enabled && livePreviewState.settings) && modeOverride && scopedPalette.mode !== modeOverride) {
      const oppositeFallback =
        modeOverride === 'dark' ? FALLBACK_DARK_SURFACES : FALLBACK_LIGHT_SURFACES;
      basePalette = {
        ...scopedPalette,
        ...oppositeFallback,
        mode: modeOverride
      };
    }

    if (
      !(livePreviewState.enabled && livePreviewState.settings) &&
      userFontPreferences &&
      (userFontPreferences.fontHeading || userFontPreferences.fontBody)
    ) {
      return {
        ...basePalette,
        fontHeading: userFontPreferences.fontHeading || basePalette.fontHeading,
        fontBody: userFontPreferences.fontBody || basePalette.fontBody
      };
    }
    return basePalette;
  }, [scopedPalette, modeOverride, livePreviewState.enabled, livePreviewState.settings, userFontPreferences]);

  const effectiveMode: 'light' | 'dark' = activePalette?.mode || modeOverride || 'light';

  const toggleThemeMode = useCallback(() => {
    const nextMode: 'light' | 'dark' = effectiveMode === 'dark' ? 'light' : 'dark';
    if (livePreviewState.enabled && livePreviewState.settings) {
      const targetScope = resolvedScope;
      const basePalette =
        livePreviewState.settings.themes?.[targetScope] ||
        livePreviewState.settings.themes?.public;
      if (basePalette) {
        const surfacePatch =
          nextMode === 'dark' ? FALLBACK_DARK_SURFACES : FALLBACK_LIGHT_SURFACES;
        const updatedDraft: CustomizerSettings = {
          ...livePreviewState.settings,
          themes: {
            ...livePreviewState.settings.themes,
            [targetScope]: {
              ...basePalette,
              ...surfacePatch,
              mode: nextMode
            }
          } as ThemeConfigurations
        };
        setPreviewSettings(updatedDraft);
      }
      setModeOverride(null);
      return;
    }
    setModeOverride(nextMode);
  }, [effectiveMode, livePreviewState.enabled, livePreviewState.settings, resolvedScope, setPreviewSettings, setModeOverride]);

  // Apply CSS variables & dark class before paint to eliminate refresh flash
  useLayoutEffect(() => {
    if (activePalette) {
      applyThemeCssVariables(activePalette);
    }
    if (effectiveSettings?.seoTitle) {
      document.title = effectiveSettings.seoTitle;
    }
  }, [activePalette, effectiveSettings]);

  const publishCustomizer = useCallback(
    async (settings: Partial<CustomizerSettings>, note?: string) => {
      const res = await api.publishCustomizer(settings, note);
      setCustomizer(res.settings);
      safeWriteStorage(THEME_PERSISTENCE_KEY, {
        customizer: res.settings,
        savedAt: new Date().toISOString()
      } satisfies PersistedThemeState);
      discardPreview();
      if (settings.themes) {
        setModeOverride(null);
      }
    },
    [discardPreview, setModeOverride]
  );

  const clearThemeCssOverrides = useCallback(() => {
    const root = document.documentElement;
    [
      '--theme-primary',
      '--theme-secondary',
      '--theme-accent',
      '--theme-bg',
      '--theme-surface',
      '--theme-card',
      '--theme-text',
      '--theme-heading',
      '--theme-btn-bg',
      '--theme-btn-text',
      '--theme-hover',
      '--theme-border',
      '--theme-nav-bg',
      '--theme-nav-text',
      '--theme-footer-bg',
      '--theme-footer-text',
      '--theme-font-heading',
      '--theme-font-body',
      '--theme-radius',
      '--theme-shadow'
    ].forEach(prop => root.style.removeProperty(prop));
  }, []);

  const performReset = useCallback(async (wipePresetLibrary: boolean): Promise<CustomizerSettings | null> => {
    try {
      localStorage.removeItem(THEME_MODE_OVERRIDE_KEY);
      localStorage.removeItem(THEME_PERSISTENCE_KEY);
      localStorage.removeItem(LIVE_PREVIEW_STORAGE_KEY);
      if (wipePresetLibrary) {
        localStorage.removeItem(PRESET_LIBRARY_STORAGE_KEY);
      }
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('rea_theme_') || (wipePresetLibrary && k.startsWith('rea_customizer_'))) {
          localStorage.removeItem(k);
        }
      });
    } catch {
      // ignore storage clear failures
    }

    clearThemeCssOverrides();
    setModeOverrideState(null);
    setLivePreviewState({ enabled: false, scope: 'public', settings: null });

    let reverted: CustomizerSettings | null = null;
    try {
      if (getStoredToken()) {
        try {
          const res = await api.resetCustomizerDefaults();
          reverted = res.settings;
        } catch {
          reverted = await api.getCustomizerDefaults();
        }
      } else {
        reverted = await api.getCustomizerDefaults();
      }
    } catch (err) {
      console.warn('Failed to fetch default customizer branding:', err);
    }

    const baseFallback: CustomizerSettings = {
      ...(reverted || customizer || ({} as CustomizerSettings)),
      ...HARDCODED_BASE_BRANDING,
      themes: JSON.parse(JSON.stringify(HARDCODED_BASE_THEMES)),
      updatedAt: new Date().toISOString()
    };

    const finalSettings: CustomizerSettings = reverted
      ? {
          ...reverted,
          ...HARDCODED_BASE_BRANDING,
          themes: reverted.themes || JSON.parse(JSON.stringify(HARDCODED_BASE_THEMES))
        }
      : baseFallback;

    setCustomizer(finalSettings);
    const targetPalette = finalSettings.themes?.[activeThemeScope] || finalSettings.themes?.public || HARDCODED_BASE_THEMES.public;
    applyThemeCssVariables(targetPalette);
    if (finalSettings.seoTitle) {
      document.title = finalSettings.seoTitle;
    }

    if (wipePresetLibrary) {
      window.dispatchEvent(new CustomEvent('rea:customizer-wiped'));
    }

    return finalSettings;
  }, [activeThemeScope, clearThemeCssOverrides, customizer]);

  const resetToDefaults = useCallback(() => performReset(false), [performReset]);
  const resetAllThemeSettings = useCallback(() => performReset(true), [performReset]);

  return (
    <CustomizerContext.Provider
      value={{
        customizer: effectiveSettings,
        savedCustomizer: customizer,
        previewSettings: livePreviewState.settings,
        setPreviewSettings,
        livePreviewEnabled: livePreviewState.enabled,
        setLivePreviewEnabled,
        previewScopeOverride: livePreviewState.enabled ? livePreviewState.scope : null,
        setPreviewScopeOverride,
        activeThemeScope,
        setActiveThemeScope,
        activePalette,
        effectiveMode,
        modeOverride,
        setModeOverride,
        toggleThemeMode,
        userFontPreferences,
        setUserFontPreferences,
        resetUserFontPreferences,
        discardPreview,
        resetToDefaults,
        resetAllThemeSettings,
        isLoading,
        refreshCustomizer,
        publishCustomizer
      }}
    >
      {children}
    </CustomizerContext.Provider>
  );
};

export const useCustomizer = () => {
  const context = useContext(CustomizerContext);
  if (!context) {
    throw new Error('useCustomizer must be used within a CustomizerProvider');
  }
  return context;
};
