import React, { createContext, useContext, useState, useEffect } from 'react';
import type {
  CompanySettings,
  UnitSystem,
  CurrencyDefinition,
  TranslationDictionary,
  DynamicPropertyCategory,
  DynamicMeasurementUnit,
  ExpenseCategoryDef
} from '../types/index.ts';
import { api } from '../lib/api.ts';
import { useAuth } from './AuthContext.tsx';
import { PROPERTY_CATEGORIES, UNIT_SYSTEMS } from '../lib/propertyConstants.ts';
import { DEFAULT_TRANSLATIONS, resolveTranslationValue } from '../lib/i18n.ts';

const GUEST_CURRENCY_KEY = 'rea_display_currency';
const GUEST_LANGUAGE_KEY = 'rea_display_language';
const GUEST_UNIT_KEY = 'rea_display_unit';

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage access/quota errors in restricted iframe contexts
  }
}

const FALLBACK_CURRENCIES: CurrencyDefinition[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US', enabled: true },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB', enabled: true },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'de-DE', enabled: true },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', locale: 'en-AE', enabled: true },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR ', locale: 'en-SA', enabled: true },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'PKR ', locale: 'en-PK', enabled: true },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', locale: 'en-CA', enabled: true },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU', enabled: true }
];

const FALLBACK_RATES: Record<string, number> = {
  USD: 1, GBP: 0.79, EUR: 0.92, AED: 3.6725, SAR: 3.75, PKR: 278.5, CAD: 1.38, AUD: 1.53
};

interface ExchangeRateInfo {
  baseCurrency: string;
  rates: Record<string, number>;
  lastUpdated: string;
  provider: string;
  status: 'live' | 'cached_fallback' | 'manual';
  errorMessage?: string;
}

interface CompanyContextType {
  settings: CompanySettings | null;
  isLoading: boolean;
  refreshSettings: () => Promise<void>;
  updateSettings: (newSettings: Partial<CompanySettings>) => Promise<void>;

  // Global Currency Switcher
  currencies: CurrencyDefinition[];
  selectedCurrency: string;
  setSelectedCurrency: (code: string) => Promise<void>;
  exchangeInfo: ExchangeRateInfo;
  refreshExchangeRates: () => Promise<void>;
  convertPrice: (originalAmount: number, originalCurrency?: string, targetCurrency?: string) => number;
  formatPrice: (originalAmount: number, rentPeriod?: string, originalCurrency?: string) => string;
  formatOriginalPrice: (amount: number, currencyCode?: string, rentPeriod?: string) => string;

  // Global Measurement Units & Categories & Language / RTL
  selectedUnit: UnitSystem;
  setSelectedUnit: (unit: UnitSystem) => Promise<void>;
  formatArea: (amount: number, sourceUnit?: UnitSystem) => string;
  propertyCategories: DynamicPropertyCategory[];
  measurementUnits: DynamicMeasurementUnit[];
  expenseCategories: ExpenseCategoryDef[];

  selectedLanguage: string;
  setSelectedLanguage: (code: string) => Promise<void>;
  translations: TranslationDictionary[];
  isRtl: boolean;
  t: (key: string, fallback: string) => string;

  getWhatsAppChatUrl: (customMessage?: string) => string;
  isDemoContact: boolean;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export const CompanyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currencies, setCurrencies] = useState<CurrencyDefinition[]>(FALLBACK_CURRENCIES);
  const [selectedCurrency, setSelectedCurrencyState] = useState<string>(() => safeGetStorage(GUEST_CURRENCY_KEY) || 'USD');
  const [selectedUnit, setSelectedUnitState] = useState<UnitSystem>(() => (safeGetStorage(GUEST_UNIT_KEY) as UnitSystem) || 'sqm');
  const [selectedLanguage, setSelectedLanguageState] = useState<string>(() => safeGetStorage(GUEST_LANGUAGE_KEY) || 'en');
  const [translations, setTranslations] = useState<TranslationDictionary[]>(DEFAULT_TRANSLATIONS);
  const [exchangeInfo, setExchangeInfo] = useState<ExchangeRateInfo>({
    baseCurrency: 'USD',
    rates: FALLBACK_RATES,
    lastUpdated: new Date().toISOString(),
    provider: 'open-er-api',
    status: 'cached_fallback'
  });

  const refreshExchangeRates = async (force = false) => {
    try {
      const res = await api.getCurrencyRates(force);
      setExchangeInfo({
        baseCurrency: res.baseCurrency,
        rates: res.rates,
        lastUpdated: res.lastUpdated,
        provider: res.provider,
        status: res.status,
        errorMessage: res.errorMessage
      });
      if (res.currencies && res.currencies.length > 0) {
        setCurrencies(res.currencies);
      }
    } catch (err) {
      console.warn('Exchange rate fetch fallback active:', err);
    }
  };

  const refreshSettings = async () => {
    try {
      const [data, transRes] = await Promise.all([
        api.getPublicCompany(),
        api.getPublicTranslations().catch(() => ({ translations: [] }))
      ]);
      setSettings(data);
      if (transRes.translations?.length) {
        setTranslations(transRes.translations);
      }

      if (!safeGetStorage(GUEST_CURRENCY_KEY) && data.defaultCurrency) {
        setSelectedCurrencyState(data.defaultCurrency);
      }
      if (!safeGetStorage(GUEST_UNIT_KEY) && data.measurementUnit) {
        setSelectedUnitState(data.measurementUnit);
      }
      if (!safeGetStorage(GUEST_LANGUAGE_KEY) && data.language) {
        setSelectedLanguageState(data.language);
      }
    } catch (err) {
      console.warn('Failed to load company settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshSettings();
    refreshExchangeRates(false);
  }, []);

  // Sync user preferences from DB when authenticated
  useEffect(() => {
    if (user) {
      if (user.preferredCurrency) {
        setSelectedCurrencyState(user.preferredCurrency);
        safeSetStorage(GUEST_CURRENCY_KEY, user.preferredCurrency);
      }
      if (user.preferredUnit) {
        setSelectedUnitState(user.preferredUnit);
        safeSetStorage(GUEST_UNIT_KEY, user.preferredUnit);
      }
      if (user.preferredLanguage) {
        setSelectedLanguageState(user.preferredLanguage);
        safeSetStorage(GUEST_LANGUAGE_KEY, user.preferredLanguage);
      }
    }
  }, [user?.id]);

  // Apply RTL / LTR direction on <html> whenever selectedLanguage or translations update
  const activeDict = translations.find(tr => tr.code === selectedLanguage);
  const isRtl = !!activeDict?.rtl || selectedLanguage === 'ar' || selectedLanguage === 'ur';

  useEffect(() => {
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = selectedLanguage || 'en';
  }, [isRtl, selectedLanguage]);

  const setSelectedCurrency = async (code: string) => {
    const normalized = code.toUpperCase();
    setSelectedCurrencyState(normalized);
    safeSetStorage(GUEST_CURRENCY_KEY, normalized);
    if (user) {
      try {
        await api.updateProfile({ preferredCurrency: normalized });
      } catch {
        // non-blocking
      }
    }
  };

  const setSelectedUnit = async (unit: UnitSystem) => {
    setSelectedUnitState(unit);
    safeSetStorage(GUEST_UNIT_KEY, unit);
    if (user) {
      try {
        await api.updateProfile({ preferredUnit: unit });
      } catch {
        // non-blocking
      }
    }
  };

  const setSelectedLanguage = async (code: string) => {
    const norm = code.toLowerCase();
    setSelectedLanguageState(norm);
    safeSetStorage(GUEST_LANGUAGE_KEY, norm);
    if (user) {
      try {
        await api.updateProfile({ preferredLanguage: norm });
      } catch {
        // non-blocking
      }
    }
  };

  const updateSettings = async (newSettings: Partial<CompanySettings>) => {
    const res = await api.updateCompany(newSettings);
    setSettings(res.companySettings);
    await refreshExchangeRates(false);
  };

  // Formula: Converted Price = Original Price × (Target Currency Rate / Original Currency Rate)
  // Prevents double conversion by always converting from the property's stored originalCurrency.
  const convertPrice = (originalAmount: number, originalCurrency?: string, targetCurrency?: string): number => {
    const safeAmount = Number(originalAmount);
    if (!Number.isFinite(safeAmount)) return 0;
    const baseCode = (exchangeInfo.baseCurrency || 'USD').toUpperCase();
    const target = (targetCurrency || selectedCurrency || baseCode).toUpperCase();
    const source = (originalCurrency || baseCode).toUpperCase();
    if (source === target) return safeAmount;

    const rates = exchangeInfo.rates || FALLBACK_RATES;
    const sourceRate = source === baseCode ? 1 : (rates[source] || FALLBACK_RATES[source] || 1);
    const targetRate = target === baseCode ? 1 : (rates[target] || FALLBACK_RATES[target] || 1);

    return safeAmount * (targetRate / sourceRate);
  };

  const formatWithCurrency = (amount: number, currencyCode: string, rentPeriod?: string): string => {
    const safeAmount = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    const isNegative = safeAmount < 0;
    const absAmount = Math.abs(safeAmount);
    const code = (currencyCode || exchangeInfo.baseCurrency || 'USD').toUpperCase();
    const def = currencies.find(c => c.code === code) || FALLBACK_CURRENCIES.find(c => c.code === code);
    const symbol = def?.symbol || `${code} `;
    const locale = def?.locale || 'en-US';
    const decimals = def?.decimals ?? (absAmount < 1000 && Math.abs(absAmount % 1) > 0.001 ? 2 : 0);

    const formattedNum = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(absAmount);

    let result = `${isNegative ? '-' : ''}${symbol}${formattedNum}`;
    if (rentPeriod) {
      const periodMap: Record<string, string> = {
        weekly: '/week',
        monthly: '/mo',
        yearly: '/yr'
      };
      result += ` ${periodMap[rentPeriod] || `/${rentPeriod}`}`;
    }
    return result;
  };

  // Display converted price in the visitor's active selectedCurrency
  const formatPrice = (originalAmount: number, rentPeriod?: string, originalCurrency?: string): string => {
    const sourceCurrency = originalCurrency || exchangeInfo.baseCurrency || 'USD';
    const converted = convertPrice(originalAmount, sourceCurrency, selectedCurrency);
    return formatWithCurrency(converted, selectedCurrency, rentPeriod);
  };

  // Strictly display an un-converted original transaction currency (e.g. financial deals, commissions, property original tag)
  const formatOriginalPrice = (amount: number, currencyCode?: string, rentPeriod?: string): string => {
    return formatWithCurrency(amount, currencyCode || exchangeInfo.baseCurrency || 'USD', rentPeriod);
  };

  const propertyCategories: DynamicPropertyCategory[] =
    settings?.propertyCategories && settings.propertyCategories.length > 0
      ? settings.propertyCategories
      : PROPERTY_CATEGORIES.filter(c => c.id !== 'all').map(c => ({
          id: c.id,
          label: c.label,
          shortLabel: c.shortLabel,
          description: c.description
        }));

  const measurementUnits: DynamicMeasurementUnit[] =
    settings?.measurementUnits && settings.measurementUnits.length > 0
      ? settings.measurementUnits
      : UNIT_SYSTEMS;

  const expenseCategories: ExpenseCategoryDef[] =
    settings?.expenseCategories && settings.expenseCategories.length > 0
      ? settings.expenseCategories
      : [
          { id: 'marketing', label: 'Marketing & Promotion', color: '#d97706' },
          { id: 'office', label: 'Office & Operations', color: '#2563eb' },
          { id: 'payroll', label: 'Payroll & Commissions', color: '#059669' },
          { id: 'maintenance', label: 'Property Maintenance', color: '#7c3aed' },
          { id: 'legal', label: 'Legal & Compliance', color: '#dc2626' },
          { id: 'other', label: 'Miscellaneous', color: '#57534e' }
        ];

  // Dynamic area unit conversion without altering original DB measurements
  const formatArea = (amount: number, sourceUnit: UnitSystem = 'sqm'): string => {
    const activeUnitDef = measurementUnits.find(u => u.id === selectedUnit) || measurementUnits[0];
    const sourceUnitDef = measurementUnits.find(u => u.id === sourceUnit);
    const activeLabel = activeUnitDef?.short || selectedUnit;
    if (!amount) return `0 ${activeLabel}`;

    const builtinFactors: Record<string, number> = {
      sqm: 1,
      sqft: 0.092903,
      acres: 4046.86,
      hectares: 10000
    };
    const sourceFactor = sourceUnitDef?.toSqmFactor || builtinFactors[sourceUnit] || 1;
    const targetFactor = activeUnitDef?.toSqmFactor || builtinFactors[selectedUnit] || 1;
    const sqmVal = amount * sourceFactor;
    const converted = sqmVal / targetFactor;
    const decimals = targetFactor >= 100 ? 2 : 0;
    const formattedNum = new Intl.NumberFormat(selectedLanguage || 'en-US', {
      maximumFractionDigits: decimals
    }).format(converted);

    return `${formattedNum} ${activeLabel}`;
  };

  const t = (key: string, fallback: string): string => {
    return resolveTranslationValue(translations, selectedLanguage, key, fallback);
  };

  const getWhatsAppChatUrl = (customMessage?: string): string => {
    const phone = settings?.whatsappNumber?.replace(/[^0-9]/g, '') || '61400000000';
    const text = encodeURIComponent(
      customMessage ||
      `Hello ${settings?.companyName || 'Private Advisory'}, I am inquiring regarding your property portfolio.`
    );
    return `https://wa.me/${phone}?text=${text}`;
  };

  const isDemoContact = settings?.isDemoContact ?? false;

  return (
    <CompanyContext.Provider
      value={{
        settings,
        isLoading,
        refreshSettings,
        updateSettings,
        currencies,
        selectedCurrency,
        setSelectedCurrency,
        exchangeInfo,
        refreshExchangeRates: () => refreshExchangeRates(true),
        convertPrice,
        formatPrice,
        formatOriginalPrice,
        selectedUnit,
        setSelectedUnit,
        formatArea,
        propertyCategories,
        measurementUnits,
        expenseCategories,
        selectedLanguage,
        setSelectedLanguage,
        translations,
        isRtl,
        t,
        getWhatsAppChatUrl,
        isDemoContact
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
};

export const useCompany = () => {
  const context = useContext(CompanyContext);
  if (!context) {
    throw new Error('useCompany must be used within a CompanyProvider');
  }
  return context;
};
