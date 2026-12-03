import React, { useState } from 'react';
import {
  Building2,
  Globe,
  Palette,
  UserCheck,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useCompany } from '../context/CompanyContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface FirstRunWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompleted?: () => void;
}

export const FirstRunWizardModal: React.FC<FirstRunWizardModalProps> = ({
  isOpen,
  onClose,
  onCompleted
}) => {
  const { settings, refreshSettings } = useCompany();
  const { refreshUser } = useAuth();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    companyName: settings?.companyName || 'Real Estate Web App',
    brandTagline: settings?.brandTagline || 'Exceptional Living & Global Property Investments',
    phone: settings?.phone || '+61 400 000 000',
    whatsappNumber: settings?.whatsappNumber || '+61400000000',
    email: settings?.email || 'info@example.com',
    officeAddress: settings?.officeAddress || '100 Example Street, Perth WA 6000',
    countriesServed: settings?.countriesServed?.join(', ') || 'Australia, United Kingdom, United States, United Arab Emirates, Switzerland',
    defaultCurrency: settings?.defaultCurrency || 'USD',
    currencySymbol: settings?.currencySymbol || '$',
    measurementUnit: settings?.measurementUnit || 'sqm',
    timezone: settings?.timezone || 'Australia/Perth',
    language: settings?.language || 'en',
    primaryColor: settings?.primaryColor || '#171717',
    secondaryColor: settings?.secondaryColor || '#fbf8f0',
    accentGold: settings?.accentGold || '#c18941',
    googleMapsApiKey: settings?.googleMapsApiKey || '',
    clearDemoBadges: false,
    // Admin credentials
    adminName: 'Principal Managing Broker',
    adminEmail: 'admin@example.com',
    adminPassword: '',
    confirmPassword: ''
  });

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      if (!formData.companyName.trim() || !formData.email.trim()) {
        setError('Company display name and contact email are required.');
        return;
      }
    } else if (step === 4) {
      if (!formData.adminEmail.trim()) {
        setError('Administrator email is required.');
        return;
      }
      if (formData.adminPassword && formData.adminPassword.length < 8) {
        setError('Administrator password must be at least 8 characters long.');
        return;
      }
      if (formData.adminPassword && formData.adminPassword !== formData.confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }
    setStep(prev => prev + 1);
  };

  const handleBack = () => {
    setError('');
    setStep(prev => Math.max(1, prev - 1));
  };

  const handleFinish = async () => {
    setLoading(true);
    setError('');

    try {
      const payload = {
        ...formData,
        countriesServed: formData.countriesServed.split(',').map(c => c.trim()).filter(Boolean)
      };

      await api.completeSetup(payload);
      await refreshSettings();
      await refreshUser();
      if (onCompleted) onCompleted();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Setup completion failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-stone-900 border border-stone-800 text-stone-100 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Wizard Header */}
        <div className="bg-stone-950 p-6 border-b border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-white">First-Run Company Setup Wizard</h2>
              <p className="text-xs text-stone-400">Configure global parameters, company identity, and Super Admin</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Step Progress Tracker */}
        <div className="bg-stone-950/60 px-6 py-3 border-b border-stone-800 flex items-center justify-between text-xs">
          {[
            { num: 1, label: 'Identity' },
            { num: 2, label: 'Global' },
            { num: 3, label: 'Theme' },
            { num: 4, label: 'Super Admin' },
            { num: 5, label: 'Review' }
          ].map(s => (
            <div key={s.num} className="flex items-center gap-2">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === s.num
                    ? 'bg-amber-500 text-stone-950'
                    : step > s.num
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-800 text-stone-400'
                }`}
              >
                {step > s.num ? '✓' : s.num}
              </span>
              <span className={`hidden sm:inline font-medium ${step === s.num ? 'text-amber-400' : 'text-stone-400'}`}>
                {s.label}
              </span>
            </div>
          ))}
        </div>

        {/* Wizard Content Body */}
        <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-950/80 border border-red-800 rounded-lg text-red-200 text-xs">
              {error}
            </div>
          )}

          {/* STEP 1: Company Profile & Contact */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="font-serif text-base font-bold text-amber-300">Company Identity & Office Details</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Company Display Name *</label>
                  <input
                    type="text"
                    name="companyName"
                    value={formData.companyName}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                    placeholder="Real Estate Web App"
                  />
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Brand Tagline / Mandate</label>
                  <input
                    type="text"
                    name="brandTagline"
                    value={formData.brandTagline}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Contact Telephone</label>
                    <input
                      type="text"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Official WhatsApp Number</label>
                    <input
                      type="text"
                      name="whatsappNumber"
                      value={formData.whatsappNumber}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Official Inquiries Email *</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Head Office Street Address</label>
                  <textarea
                    rows={2}
                    name="officeAddress"
                    value={formData.officeAddress}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Internationalization */}
          {step === 2 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="font-serif text-base font-bold text-amber-300">International Preferences</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Countries & Markets Served (comma-separated)</label>
                  <input
                    type="text"
                    name="countriesServed"
                    value={formData.countriesServed}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Default Currency</label>
                    <select
                      name="defaultCurrency"
                      value={formData.defaultCurrency}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="AUD">AUD (A$)</option>
                      <option value="AED">AED (AED)</option>
                      <option value="CHF">CHF (CHF)</option>
                      <option value="SGD">SGD (S$)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Measurement Units</label>
                    <select
                      name="measurementUnit"
                      value={formData.measurementUnit}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="sqm">Square Metres (m²)</option>
                      <option value="sqft">Square Feet (sq ft)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Default Timezone</label>
                    <select
                      name="timezone"
                      value={formData.timezone}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="Australia/Perth">Australia/Perth (UTC+8)</option>
                      <option value="Australia/Sydney">Australia/Sydney (UTC+10)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="America/New_York">America/New_York (EST)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Language</label>
                    <select
                      name="language"
                      value={formData.language}
                      onChange={handleChange}
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                    >
                      <option value="en">English (International)</option>
                      <option value="fr">French</option>
                      <option value="de">German</option>
                      <option value="ar">Arabic</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Brand Styling */}
          {step === 3 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="font-serif text-base font-bold text-amber-300">Brand Palette & Styling</h3>
              <p className="text-xs text-stone-400">Restrained luxury editorial aesthetic: charcoal, ivory, champagne gold</p>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Charcoal Dark</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      name="primaryColor"
                      value={formData.primaryColor}
                      onChange={handleChange}
                      className="w-9 h-9 rounded bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-stone-300">{formData.primaryColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Ivory Light</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      name="secondaryColor"
                      value={formData.secondaryColor}
                      onChange={handleChange}
                      className="w-9 h-9 rounded bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-stone-300">{formData.secondaryColor}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Champagne Gold</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      name="accentGold"
                      value={formData.accentGold}
                      onChange={handleChange}
                      className="w-9 h-9 rounded bg-transparent cursor-pointer"
                    />
                    <span className="font-mono text-stone-300">{formData.accentGold}</span>
                  </div>
                </div>
              </div>
              <div className="pt-2">
                <label className="block text-stone-300 mb-1 font-semibold text-xs">Google Maps API Key (Optional)</label>
                <input
                  type="text"
                  name="googleMapsApiKey"
                  value={formData.googleMapsApiKey}
                  onChange={handleChange}
                  placeholder="AIzaSy..."
                  className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white text-xs focus:outline-none focus:border-amber-500 font-mono"
                />
                <span className="text-[11px] text-stone-400 mt-1 block">
                  Leave empty to use built-in vector interactive coordinates engine.
                </span>
              </div>
            </div>
          )}

          {/* STEP 4: Super Admin Configuration */}
          {step === 4 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="font-serif text-base font-bold text-amber-300">Super Admin Security Credentials</h3>
              <p className="text-xs text-stone-400">
                Configure your confidential primary Super Admin credentials for platform control.
              </p>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Managing Director / Admin Name</label>
                  <input
                    type="text"
                    name="adminName"
                    value={formData.adminName}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-stone-300 mb-1 font-semibold">Super Admin Email Address *</label>
                  <input
                    type="email"
                    name="adminEmail"
                    value={formData.adminEmail}
                    onChange={handleChange}
                    className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">New Secure Password</label>
                    <input
                      type="password"
                      name="adminPassword"
                      value={formData.adminPassword}
                      onChange={handleChange}
                      placeholder="Leave blank to retain default"
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-stone-300 mb-1 font-semibold">Confirm Password</label>
                    <input
                      type="password"
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="Repeat new password"
                      className="w-full bg-stone-800 border border-stone-700 rounded-lg p-2.5 text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <div className="pt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name="clearDemoBadges"
                      checked={formData.clearDemoBadges}
                      onChange={handleChange}
                      className="w-4 h-4 rounded text-amber-600 bg-stone-800 border-stone-700"
                    />
                    <span className="text-stone-300 text-xs">
                      Clear "Demo — replace before launch" badges (check once real verified company info is entered)
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: Review & Confirm */}
          {step === 5 && (
            <div className="space-y-4 animate-in fade-in duration-200 text-xs">
              <h3 className="font-serif text-base font-bold text-amber-300">Review & Complete Setup</h3>
              <div className="bg-stone-950 p-4 rounded-xl border border-stone-800 space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-stone-400">Company Name:</span>
                  <span className="font-semibold text-white">{formData.companyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Head Office:</span>
                  <span className="text-stone-200">{formData.officeAddress}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Contact Telephone:</span>
                  <span className="text-stone-200">{formData.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">WhatsApp:</span>
                  <span className="text-stone-200">{formData.whatsappNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Currency & Units:</span>
                  <span className="text-stone-200">{formData.defaultCurrency} ({formData.currencySymbol}) • {formData.measurementUnit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Super Admin Account:</span>
                  <span className="font-semibold text-amber-400">{formData.adminEmail}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Demo Label Status:</span>
                  <span className={formData.clearDemoBadges ? 'text-emerald-400' : 'text-amber-400'}>
                    {formData.clearDemoBadges ? 'Verified Company Info Active' : 'Marked as Demo (Editable)'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Controls Footer */}
        <div className="bg-stone-950 p-4 border-t border-stone-800 flex items-center justify-between">
          {step > 1 ? (
            <button
              onClick={handleBack}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-700 hover:bg-stone-800 text-stone-300 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div></div>
          )}

          {step < 5 ? (
            <button
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 text-xs font-bold uppercase tracking-wider cursor-pointer shadow-lg"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={handleFinish}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'Finalizing Setup...' : 'Complete & Launch Platform'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
