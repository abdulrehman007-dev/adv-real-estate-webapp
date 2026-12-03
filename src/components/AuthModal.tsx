import React, { useState } from 'react';
import { X, Lock, Mail, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import type { User } from '../types/index.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (user?: User) => void;
  defaultTab?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  defaultTab = 'login'
}) => {
  const { login, register } = useAuth();
  const { settings, t } = useCompany();
  const tradersEnabled = settings?.tradersEnabled !== false;
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);

  // Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'Client / Property Owner' | 'Tradesperson'>('Client / Property Owner');
  const [businessName, setBusinessName] = useState('');
  const [tradeCategory, setTradeCategory] = useState('general_building');
  const [licenseNumber, setLicenseNumber] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const loggedInUser = await login({ email, password });
      if (onSuccess) onSuccess(loggedInUser);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await register({
        name,
        email,
        password,
        phone,
        role,
        businessName,
        tradeCategory,
        licenseNumber
      });
      setSuccessMsg(res.message);
      if (onSuccess) onSuccess(res.user);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  // Demo autofill helper for easy evaluation
  const setDemoCredentials = (type: 'super-admin' | 'agent' | 'client') => {
    setTab('login');
    setError('');
    if (type === 'super-admin') {
      setEmail('admin@example.com');
      setPassword('RealEstateAdmin2026!');
    } else if (type === 'agent') {
      setEmail('victoria@example.com');
      setPassword('AgentAccess2026!');
    } else {
      setEmail('julian.vance@example.com');
      setPassword('ClientAccess2026!');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="bg-stone-50 dark:bg-stone-950 p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">
              {tab === 'login' ? t('auth.signInTitle', 'Private Client & Staff Portal') : t('auth.registerTitle', 'Create an Account')}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Secure Account Access
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 border-b border-stone-200 dark:border-stone-800 text-xs font-semibold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`py-3 text-center transition-colors cursor-pointer ${
              tab === 'login'
                ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-400 border-b-2 border-amber-500'
                : 'bg-stone-50 dark:bg-stone-950/60 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {t('nav.signIn', 'Sign In')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError('');
            }}
            className={`py-3 text-center transition-colors cursor-pointer ${
              tab === 'register'
                ? 'bg-white dark:bg-stone-900 text-amber-700 dark:text-amber-400 border-b-2 border-amber-500'
                : 'bg-stone-50 dark:bg-stone-950/60 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {t('auth.createAccountBtn', 'Register')}
          </button>
        </div>

        {/* Modal Form Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-200 text-xs">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">{t('auth.email', 'Email Address')}</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">{t('auth.password', 'Password')}</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold py-3 rounded-lg uppercase tracking-wider text-xs transition-colors cursor-pointer shadow-lg mt-2"
              >
                {loading ? t('common.loading', 'Authenticating...') : t('auth.signInBtn', 'Sign In Securely')}
              </button>

              {/* Demo Quick Logins for Testing */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block mb-2 font-medium">
                  Evaluation Quick Access:
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDemoCredentials('super-admin')}
                    className="bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-amber-800 dark:text-amber-300 py-1.5 px-2 rounded text-[10px] font-semibold border border-stone-300 dark:border-stone-700 transition-colors cursor-pointer truncate"
                  >
                    Super Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoCredentials('agent')}
                    className="bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 py-1.5 px-2 rounded text-[10px] font-semibold border border-stone-300 dark:border-stone-700 transition-colors cursor-pointer truncate"
                  >
                    Sales Agent
                  </button>
                  <button
                    type="button"
                    onClick={() => setDemoCredentials('client')}
                    className="bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 py-1.5 px-2 rounded text-[10px] font-semibold border border-stone-300 dark:border-stone-700 transition-colors cursor-pointer truncate"
                  >
                    Client
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
              {tradersEnabled && (
                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">Account Purpose</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole('Client / Property Owner')}
                      className={`py-2 px-3 rounded-lg border text-center transition-colors cursor-pointer ${
                        role === 'Client / Property Owner'
                          ? 'bg-amber-50 dark:bg-amber-950 border-amber-600 text-amber-800 dark:text-amber-300 font-semibold'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Property Owner
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('Tradesperson')}
                      className={`py-2 px-3 rounded-lg border text-center transition-colors cursor-pointer ${
                        role === 'Tradesperson'
                          ? 'bg-amber-50 dark:bg-amber-950 border-amber-600 text-amber-800 dark:text-amber-300 font-semibold'
                          : 'bg-stone-50 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      Tradesperson
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">{t('auth.fullName', 'Full Legal Name')} *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Julian Vance"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">{t('auth.email', 'Email Address')} *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">Phone Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+61 400 000 000"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">{t('auth.password', 'Password')} *</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {tradersEnabled && role === 'Tradesperson' && (
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800 animate-in fade-in">
                  <div>
                    <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">Trade Business Name</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Vanguard Renovations Pty Ltd"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">Trade Specialty</label>
                      <select
                        value={tradeCategory}
                        onChange={(e) => setTradeCategory(e.target.value)}
                        className="w-full px-2 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                      >
                        <option value="general_building">Master Building</option>
                        <option value="electrical">Electrical & Smart Home</option>
                        <option value="plumbing">Plumbing</option>
                        <option value="painting">Architectural Painting</option>
                        <option value="landscaping">Landscaping</option>
                        <option value="carpentry">Fine Millwork</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-stone-700 dark:text-stone-300 mb-1 font-semibold">License Number</label>
                      <input
                        type="text"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="LIC-12345"
                        className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-amber-700 dark:text-amber-300/80">
                    * Tradesperson accounts undergo verification by our property management team before job access is granted.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold py-3 rounded-lg uppercase tracking-wider text-xs transition-colors cursor-pointer shadow-lg mt-2"
              >
                {loading ? t('common.loading', 'Creating Account...') : t('auth.createAccountBtn', 'Register Account')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
