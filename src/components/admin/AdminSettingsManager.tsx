import React, { useState, useEffect } from 'react';
import {
  Building2,
  Coins,
  Plug,
  Languages,
  Shield,
  Database,
  RefreshCw,
  Upload,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { AuditLog, ErrorLogEntry, CurrencyDefinition, TranslationDictionary } from '../../types/index.ts';

interface AdminSettingsManagerProps {
  integrations: any;
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
  onOpenWizard: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const AdminSettingsManager: React.FC<AdminSettingsManagerProps> = ({
  integrations,
  auditLogs,
  onRefresh,
  onOpenWizard,
  onNotify
}) => {
  const { settings, refreshSettings, exchangeInfo, refreshExchangeRates, selectedCurrency, setSelectedCurrency } = useCompany();
  const { isSuperAdmin } = useAuth();

  const [subTab, setSubTab] = useState<'company' | 'currency' | 'integrations' | 'languages' | 'security'>('company');
  const [saving, setSaving] = useState(false);

  // Company form
  const [companyForm, setCompanyForm] = useState({
    companyName: settings?.companyName || '',
    brandTagline: settings?.brandTagline || '',
    logoUrl: settings?.logoUrl || '',
    logoText: settings?.logoText || '',
    phone: settings?.phone || '',
    whatsappNumber: settings?.whatsappNumber || '',
    email: settings?.email || '',
    websiteUrl: settings?.websiteUrl || '',
    officeAddress: settings?.officeAddress || '',
    countriesServedText: (settings?.countriesServed || []).join(', '),
    companyDescription: settings?.companyDescription || '',
    registrationNumber: settings?.registrationNumber || '',
    taxNumber: settings?.taxNumber || '',
    licenseNumber: settings?.licenseNumber || '',
    measurementUnit: settings?.measurementUnit || 'sqm',
    timezone: settings?.timezone || 'UTC',
    facebook: settings?.socialLinks?.facebook || '',
    instagram: settings?.socialLinks?.instagram || '',
    linkedin: settings?.socialLinks?.linkedin || '',
    twitter: settings?.socialLinks?.twitter || '',
    youtube: settings?.socialLinks?.youtube || '',
    isDemoContact: settings?.isDemoContact ?? false,
    listWithUsEnabled: settings?.listWithUsEnabled !== false,
    tradersEnabled: settings?.tradersEnabled !== false
  });

  // Currency config
  const [allCurrencies, setAllCurrencies] = useState<CurrencyDefinition[]>([]);
  const [baseCurrency, setBaseCurrency] = useState(settings?.defaultCurrency || 'USD');
  const [fxProvider, setFxProvider] = useState<'open-er-api' | 'manual'>(settings?.exchangeRateProvider || 'open-er-api');
  const [manualRates, setManualRates] = useState<Record<string, number>>(exchangeInfo.rates || {});
  const [newCur, setNewCur] = useState({ code: '', name: '', symbol: '', locale: 'en-US' });

  // Integrations form
  const [mapsKey, setMapsKey] = useState('');
  const [smtpForm, setSmtpForm] = useState({
    host: settings?.smtpSettings?.host || '',
    port: String(settings?.smtpSettings?.port || 465),
    secure: settings?.smtpSettings?.secure ?? true,
    user: settings?.smtpSettings?.user || '',
    password: '',
    fromName: settings?.smtpSettings?.fromName || '',
    fromEmail: settings?.smtpSettings?.fromEmail || ''
  });
  const [waForm, setWaForm] = useState({
    phoneNumberId: settings?.whatsappSettings?.phoneNumberId || '',
    businessAccountId: settings?.whatsappSettings?.businessAccountId || '',
    accessToken: ''
  });

  // Translations
  const [translations, setTranslations] = useState<TranslationDictionary[]>([]);
  const [activeLang, setActiveLang] = useState('en');
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');

  // Backups & Error Logs
  const [backups, setBackups] = useState<Array<{ filename: string; createdAt: string; size: number }>>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLogEntry[]>([]);

  useEffect(() => {
    const loadExtras = async () => {
      try {
        const [rateRes, transRes, errRes] = await Promise.all([
          api.getCurrencyRates(false),
          api.getPublicTranslations(),
          api.getErrorLogs().catch(() => ({ errors: [] }))
        ]);
        setAllCurrencies(rateRes.allCurrencies || rateRes.currencies || []);
        setManualRates(rateRes.rates || {});
        setTranslations(transRes.translations || []);
        setErrorLogs(errRes.errors || []);
        if (isSuperAdmin) {
          const bRes = await api.getBackups().catch(() => ({ backups: [] }));
          setBackups(bRes.backups || []);
        }
      } catch {
        // non-blocking
      }
    };
    loadExtras();
  }, [isSuperAdmin]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.uploadMediaLibrary([file], 'branding');
      if (res.items[0]?.url) {
        setCompanyForm(prev => ({ ...prev, logoUrl: res.items[0].url }));
        onNotify('success', 'Company logo uploaded.');
      }
    } catch (err: any) {
      onNotify('error', err.message || 'Logo upload failed');
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateCompany({
        companyName: companyForm.companyName,
        brandTagline: companyForm.brandTagline,
        logoUrl: companyForm.logoUrl,
        logoText: companyForm.logoText,
        phone: companyForm.phone,
        whatsappNumber: companyForm.whatsappNumber,
        email: companyForm.email,
        websiteUrl: companyForm.websiteUrl,
        officeAddress: companyForm.officeAddress,
        countriesServed: companyForm.countriesServedText.split(',').map(s => s.trim()).filter(Boolean),
        companyDescription: companyForm.companyDescription,
        registrationNumber: companyForm.registrationNumber,
        taxNumber: companyForm.taxNumber,
        licenseNumber: companyForm.licenseNumber,
        measurementUnit: companyForm.measurementUnit as any,
        timezone: companyForm.timezone,
        isDemoContact: companyForm.isDemoContact,
        listWithUsEnabled: companyForm.listWithUsEnabled,
        tradersEnabled: companyForm.tradersEnabled,
        socialLinks: {
          facebook: companyForm.facebook,
          instagram: companyForm.instagram,
          linkedin: companyForm.linkedin,
          twitter: companyForm.twitter,
          youtube: companyForm.youtube
        }
      });
      await refreshSettings();
      onNotify('success', 'Company branding & contact configuration saved.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCurrencyConfig = async () => {
    setSaving(true);
    try {
      const def = allCurrencies.find(c => c.code === baseCurrency);
      await api.updateCurrencyConfig({
        defaultCurrency: baseCurrency,
        currencySymbol: def?.symbol?.trim() || baseCurrency,
        supportedCurrencies: allCurrencies,
        exchangeRateProvider: fxProvider,
        manualRates
      });
      await refreshSettings();
      await refreshExchangeRates();
      if (baseCurrency && baseCurrency !== settings?.defaultCurrency) {
        await setSelectedCurrency(baseCurrency);
      }
      onNotify('success', 'Global currency & exchange rate configuration saved.');
    } catch (err: any) {
      onNotify('error', err.message || 'Currency update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        smtpSettings: {
          host: smtpForm.host,
          port: Number(smtpForm.port),
          secure: smtpForm.secure,
          user: smtpForm.user,
          fromName: smtpForm.fromName,
          fromEmail: smtpForm.fromEmail,
          ...(smtpForm.password ? { password: smtpForm.password } : {})
        },
        whatsappSettings: {
          phoneNumberId: waForm.phoneNumberId,
          businessAccountId: waForm.businessAccountId,
          ...(waForm.accessToken ? { accessToken: waForm.accessToken } : {})
        }
      };
      if (mapsKey.trim()) {
        payload.googleMapsApiKey = mapsKey.trim();
      }
      await api.updateCompany(payload);
      await refreshSettings();
      await onRefresh();
      onNotify('success', 'Integration credentials updated.');
    } catch (err: any) {
      onNotify('error', err.message || 'Integration update failed');
    } finally {
      setSaving(false);
    }
  };

  const activeDict = translations.find(t => t.code === activeLang);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Enterprise Settings, FX, Languages & Security</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Configure branding, live exchange-rate feeds, integrations, multi-language RTL dictionaries, audit logs, and backups.
          </p>
        </div>
        <button
          onClick={onOpenWizard}
          className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Setup Wizard</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white dark:bg-stone-950 p-2 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
        {[
          { id: 'company', label: 'Company & Branding', icon: Building2 },
          { id: 'currency', label: 'Currency & Live FX', icon: Coins },
          { id: 'integrations', label: 'Integrations (Maps/SMTP/WA)', icon: Plug },
          { id: 'languages', label: 'Languages & RTL', icon: Languages },
          { id: 'security', label: 'Logs & Backups', icon: Shield }
        ].map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer ${
                subTab === t.id ? 'bg-amber-600 text-stone-950' : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. COMPANY & BRANDING */}
      {subTab === 'company' && (
        <form onSubmit={handleSaveCompany} className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Company Name</label>
              <input value={companyForm.companyName} onChange={(e) => setCompanyForm({ ...companyForm, companyName: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Tagline</label>
              <input value={companyForm.brandTagline} onChange={(e) => setCompanyForm({ ...companyForm, brandTagline: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Company Logo URL or Upload</label>
              <div className="flex gap-2">
                <input value={companyForm.logoUrl} onChange={(e) => setCompanyForm({ ...companyForm, logoUrl: e.target.value })} placeholder="https://..." className="flex-1 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <label className="px-3 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 rounded-lg cursor-pointer inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Official Email</label>
              <input type="email" value={companyForm.email} onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Phone</label>
              <input value={companyForm.phone} onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">WhatsApp Number</label>
              <input value={companyForm.whatsappNumber} onChange={(e) => setCompanyForm({ ...companyForm, whatsappNumber: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Website URL</label>
              <input value={companyForm.websiteUrl} onChange={(e) => setCompanyForm({ ...companyForm, websiteUrl: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Countries Served (comma-separated)</label>
              <input value={companyForm.countriesServedText} onChange={(e) => setCompanyForm({ ...companyForm, countriesServedText: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
            </div>
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">Office Street Address</label>
            <input value={companyForm.officeAddress} onChange={(e) => setCompanyForm({ ...companyForm, officeAddress: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-stone-200 dark:border-stone-800 pt-4">
            <input placeholder="Facebook URL" value={companyForm.facebook} onChange={(e) => setCompanyForm({ ...companyForm, facebook: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
            <input placeholder="Instagram URL" value={companyForm.instagram} onChange={(e) => setCompanyForm({ ...companyForm, instagram: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
            <input placeholder="LinkedIn URL" value={companyForm.linkedin} onChange={(e) => setCompanyForm({ ...companyForm, linkedin: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
          </div>

          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-bold text-stone-900 dark:text-white text-xs">
                Public &ldquo;List With Us&rdquo; Property Submissions
              </p>
              <p className="text-[11px] text-stone-600 dark:text-stone-400">
                Disable if you exclusively list properties yourself via Admin Console and want to hide &amp; block client/third-party submissions across the website.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={companyForm.listWithUsEnabled}
                onChange={(e) => setCompanyForm({ ...companyForm, listWithUsEnabled: e.target.checked })}
                className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
              />
              <span className={`font-bold text-xs ${companyForm.listWithUsEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500'}`}>
                {companyForm.listWithUsEnabled ? 'Enabled (Public Allowed)' : 'Disabled (Owner Only)'}
              </span>
            </label>
          </div>

          <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="font-bold text-stone-900 dark:text-white text-xs">
                Traders &amp; Property Services Directory
              </p>
              <p className="text-[11px] text-stone-600 dark:text-stone-400">
                Enable or disable public access to verified traders, contractor registration, and trade quote requests across the website.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={companyForm.tradersEnabled}
                onChange={(e) => setCompanyForm({ ...companyForm, tradersEnabled: e.target.checked })}
                className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
              />
              <span className={`font-bold text-xs ${companyForm.tradersEnabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-500'}`}>
                {companyForm.tradersEnabled ? 'Enabled (Public Active)' : 'Disabled (Hidden)'}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300">
              <input type="checkbox" checked={!companyForm.isDemoContact} onChange={(e) => setCompanyForm({ ...companyForm, isDemoContact: !e.target.checked })} />
              <span>Mark corporate contact information as verified (clears demo contact banner)</span>
            </label>
            <button type="submit" disabled={saving} className="px-6 py-2.5 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
              {saving ? 'Saving...' : 'Save Company Profile'}
            </button>
          </div>
        </form>
      )}

      {/* 2. CURRENCY & LIVE FX */}
      {subTab === 'currency' && (
        <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Platform Base Currency</label>
              <select value={baseCurrency} onChange={(e) => setBaseCurrency(e.target.value)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                {allCurrencies.map(c => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-400 mb-1">Exchange Rate Provider</label>
              <select value={fxProvider} onChange={(e) => setFxProvider(e.target.value as any)} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                <option value="open-er-api">Live Open Exchange Rates API (open.er-api.com)</option>
                <option value="manual">Manual Administrator Rates</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await refreshExchangeRates();
                  onNotify('success', 'Live exchange rates synchronized.');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 border border-stone-300 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 px-3 py-2.5 rounded-lg cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Live FX</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCurrencyConfig}
                disabled={saving}
                className="px-5 py-2.5 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
              >
                Save FX
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {allCurrencies.map(cur => {
              const isDisplayActive = selectedCurrency === cur.code;
              return (
              <div key={cur.code} className={`p-3 rounded-xl border space-y-2 ${isDisplayActive ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700' : 'bg-stone-50 dark:bg-stone-900 border-stone-200 dark:border-stone-800'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-600 dark:text-amber-400 font-mono">{cur.code} ({cur.symbol.trim()})</span>
                  <div className="flex items-center gap-2">
                    {cur.enabled && (
                      <button
                        type="button"
                        onClick={() => setSelectedCurrency(cur.code)}
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded cursor-pointer ${
                          isDisplayActive
                            ? 'bg-amber-600 text-stone-950'
                            : 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-amber-500/20'
                        }`}
                      >
                        {isDisplayActive ? 'Active' : 'Use Now'}
                      </button>
                    )}
                    <input
                      type="checkbox"
                      checked={cur.enabled}
                      onChange={(e) =>
                        setAllCurrencies(prev => prev.map(c => (c.code === cur.code ? { ...c, enabled: e.target.checked } : c)))
                      }
                    />
                  </div>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">{cur.name}</p>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-stone-500">Rate:</span>
                  <input
                    type="number"
                    step="0.0001"
                    value={manualRates[cur.code] ?? 1}
                    onChange={(e) => setManualRates({ ...manualRates, [cur.code]: Number(e.target.value) })}
                    className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-1 text-stone-900 dark:text-white font-mono"
                  />
                </div>
              </div>
              );
            })}
          </div>

          <div className="border-t border-stone-200 dark:border-stone-800 pt-4 flex flex-wrap gap-2 items-center">
            <input placeholder="Code (e.g. JPY)" value={newCur.code} onChange={(e) => setNewCur({ ...newCur, code: e.target.value.toUpperCase() })} className="w-28 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white" />
            <input placeholder="Currency Name" value={newCur.name} onChange={(e) => setNewCur({ ...newCur, name: e.target.value })} className="w-40 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white" />
            <input placeholder="Symbol (¥)" value={newCur.symbol} onChange={(e) => setNewCur({ ...newCur, symbol: e.target.value })} className="w-24 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white" />
            <button
              type="button"
              onClick={() => {
                if (!newCur.code || !newCur.name) return;
                setAllCurrencies(prev => [...prev, { ...newCur, symbol: newCur.symbol || `${newCur.code} `, enabled: true, decimals: 0 }]);
                setNewCur({ code: '', name: '', symbol: '', locale: 'en-US' });
              }}
              className="px-4 py-2 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded font-semibold cursor-pointer"
            >
              + Add Currency
            </button>
          </div>
        </div>
      )}

      {/* 3. INTEGRATIONS */}
      {subTab === 'integrations' && (
        <form onSubmit={handleSaveIntegrations} className="space-y-6 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { title: 'Google Maps', status: integrations?.googleMaps?.statusLabel || 'Not Configured', ok: integrations?.googleMaps?.isConfigured },
              { title: 'SMTP Email', status: integrations?.emailSmtp?.statusLabel || 'Configuration Required', ok: integrations?.emailSmtp?.isConfigured },
              { title: 'WhatsApp Cloud', status: integrations?.whatsapp?.statusLabel || 'Not Configured', ok: integrations?.whatsapp?.isConfigured },
              { title: 'Live FX Feed', status: integrations?.exchangeRates?.statusLabel || 'Connected', ok: integrations?.exchangeRates?.statusLabel === 'Connected' }
            ].map(card => (
              <div key={card.title} className="bg-white dark:bg-stone-950 p-4 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <span className="font-bold text-stone-900 dark:text-white">{card.title}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${card.ok ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'}`}>
                  {card.status}
                </span>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-5">
            <div>
              <label className="block text-amber-600 dark:text-amber-400 font-bold mb-1">Google Maps JavaScript API Key</label>
              <input value={mapsKey} onChange={(e) => setMapsKey(e.target.value)} placeholder="Enter new AIza... key (leave blank to preserve current)" className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white font-mono" />
            </div>

            <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-3">
              <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">Email SMTP Gateway</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input placeholder="SMTP Host (e.g. smtp.hostinger.com)" value={smtpForm.host} onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="Port (465 or 587)" value={smtpForm.port} onChange={(e) => setSmtpForm({ ...smtpForm, port: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="SMTP Username" value={smtpForm.user} onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input type="password" placeholder="SMTP Password (leave blank to keep)" value={smtpForm.password} onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="From Name" value={smtpForm.fromName} onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="From Email" value={smtpForm.fromEmail} onChange={(e) => setSmtpForm({ ...smtpForm, fromEmail: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
            </div>

            <div className="border-t border-stone-200 dark:border-stone-800 pt-4 space-y-3">
              <h4 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300">WhatsApp Cloud API</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input placeholder="Phone Number ID" value={waForm.phoneNumberId} onChange={(e) => setWaForm({ ...waForm, phoneNumberId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input placeholder="Business Account ID" value={waForm.businessAccountId} onChange={(e) => setWaForm({ ...waForm, businessAccountId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                <input type="password" placeholder="Access Token (leave blank to keep)" value={waForm.accessToken} onChange={(e) => setWaForm({ ...waForm, accessToken: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="px-6 py-2.5 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                {saving ? 'Saving...' : 'Save Integration Settings'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4. LANGUAGES & RTL */}
      {subTab === 'languages' && activeDict && (
        <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {translations.map(tr => (
                <button
                  key={tr.code}
                  onClick={() => setActiveLang(tr.code)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    activeLang === tr.code ? 'bg-amber-600 text-stone-950' : 'bg-stone-50 dark:bg-stone-900 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  {tr.nativeName} ({tr.code.toUpperCase()})
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={activeDict.rtl}
                onChange={(e) =>
                  setTranslations(prev => prev.map(t => (t.code === activeLang ? { ...t, rtl: e.target.checked } : t)))
                }
              />
              <span>Right-to-Left (RTL) Layout</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto">
            {Object.entries(activeDict.entries).map(([k, v]) => (
              <div key={k} className="p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1">
                <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">{k}</span>
                <input
                  value={v}
                  onChange={(e) =>
                    setTranslations(prev =>
                      prev.map(t =>
                        t.code === activeLang ? { ...t, entries: { ...t.entries, [k]: e.target.value } } : t
                      )
                    )
                  }
                  className="w-full bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded p-1.5 text-stone-900 dark:text-white"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 items-center border-t border-stone-200 dark:border-stone-800 pt-3">
            <input placeholder="New key (e.g. cta.inquire)" value={newKey} onChange={(e) => setNewKey(e.target.value)} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white font-mono" />
            <input placeholder="Translated label" value={newVal} onChange={(e) => setNewVal(e.target.value)} className="flex-1 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded p-2 text-stone-900 dark:text-white" />
            <button
              type="button"
              onClick={() => {
                if (!newKey.trim()) return;
                setTranslations(prev =>
                  prev.map(t =>
                    t.code === activeLang ? { ...t, entries: { ...t.entries, [newKey.trim()]: newVal } } : t
                  )
                );
                setNewKey('');
                setNewVal('');
              }}
              className="px-3 py-2 bg-stone-200 dark:bg-stone-800 rounded text-amber-700 dark:text-amber-300 font-semibold cursor-pointer"
            >
              Add Key
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.updateTranslationDictionary(activeDict.code, activeDict);
                await refreshSettings();
                onNotify('success', `Saved ${activeDict.name} translation dictionary.`);
              }}
              className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
            >
              Save Dictionary
            </button>
          </div>
        </div>
      )}

      {/* 5. LOGS & BACKUPS */}
      {subTab === 'security' && (
        <div className="space-y-6 text-xs">
          {isSuperAdmin && (
            <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Database Backup & Recovery</span>
                  </h3>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400">Create full JSON snapshots of /data/database.json before major migrations.</p>
                </div>
                <button
                  onClick={async () => {
                    const res = await api.createBackup('admin-manual');
                    setBackups(res.backups || []);
                    onNotify('success', res.message);
                  }}
                  className="px-4 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer"
                >
                  + Create Backup Snapshot
                </button>
              </div>
              <div className="space-y-2">
                {backups.map(b => (
                  <div key={b.filename} className="p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-stone-900 dark:text-white block">{b.filename}</span>
                      <span className="text-[10px] text-stone-600 dark:text-stone-400">{new Date(b.createdAt).toLocaleString()} • {(b.size / 1024).toFixed(1)} KB</span>
                    </div>
                    <button
                      onClick={async () => {
                        await api.restoreBackup(b.filename);
                        onNotify('success', `Restored database from ${b.filename}.`);
                        await onRefresh();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
              <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Security & Action Audit Trail ({auditLogs.length})</h3>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {auditLogs.slice(0, 25).map(log => (
                  <div key={log.id} className="p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800">
                    <div className="flex justify-between text-[10px] text-stone-600 dark:text-stone-400">
                      <span className="font-bold text-amber-600 dark:text-amber-400">{log.action} ({log.userName})</span>
                      <span>{new Date(log.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-stone-700 dark:text-stone-300 mt-0.5">{log.details}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-3">
              <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">System Error Logs ({errorLogs.length})</h3>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {errorLogs.length === 0 ? (
                  <p className="text-stone-500">No system errors logged.</p>
                ) : (
                  errorLogs.slice(0, 20).map(err => (
                    <div key={err.id} className="p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-red-900/40">
                      <div className="flex justify-between text-[10px] text-red-600 dark:text-red-400">
                        <span className="font-bold">{err.source}</span>
                        <span>{new Date(err.timestamp).toLocaleString()}</span>
                      </div>
                      <p className="text-stone-700 dark:text-stone-300 mt-0.5">{err.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
