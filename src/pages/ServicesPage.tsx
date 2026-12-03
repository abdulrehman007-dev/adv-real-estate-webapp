import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Wrench,
  Hammer,
  ShieldCheck,
  Star,
  CheckCircle2,
  ArrowRight,
  X,
  Copy,
  Check,
  Mail,
  BellRing,
  Clock,
  Search,
  MapPin,
  FileText,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import type { Tradesperson, DynamicPageCustomConfig, ServiceJob } from '../types/index.ts';

interface ServicesPageProps {
  navigate: (path: string) => void;
  openLoginModal: () => void;
  pageCustomConfig?: DynamicPageCustomConfig;
}

const LOCAL_QUOTES_STORAGE_KEY = 'rea_submitted_trade_quotes_v1';

interface StoredQuoteRef {
  refNumber: string;
  email: string;
}

interface QuoteReceipt {
  job: ServiceJob;
  message: string;
  emailNotification?: {
    status: 'sent' | 'failed' | 'not_configured';
    configured: boolean;
    errorMessage?: string;
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  general_building: 'Construction & Building',
  electrical: 'Electrical & Automation',
  plumbing: 'Plumbing & Heating',
  painting: 'Architectural Painting',
  landscaping: 'Estate Landscaping',
  carpentry: 'Bespoke Millwork',
  cleaning: 'Estate Care & Cleaning',
  roofing: 'Roofing & Weatherproofing',
  hvac: 'Climate & HVAC'
};

function readStoredQuoteRefs(): StoredQuoteRef[] {
  try {
    const raw = localStorage.getItem(LOCAL_QUOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x: any) => x && typeof x.refNumber === 'string' && typeof x.email === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveStoredQuoteRef(refNumber: string, email: string): StoredQuoteRef[] {
  const existing = readStoredQuoteRefs();
  const normalizedRef = refNumber.trim().toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();
  const filtered = existing.filter(
    x => !(x.refNumber.toUpperCase() === normalizedRef && x.email.toLowerCase() === normalizedEmail)
  );
  const next = [{ refNumber: normalizedRef, email: normalizedEmail }, ...filtered].slice(0, 15);
  try {
    localStorage.setItem(LOCAL_QUOTES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export const ServicesPage: React.FC<ServicesPageProps> = ({ navigate, openLoginModal, pageCustomConfig }) => {
  const { user } = useAuth();
  const { settings, t, selectedLanguage, formatPrice } = useCompany();
  const tx = (customVal: string | undefined, key: string, fallback: string) =>
    selectedLanguage !== 'en' ? t(key, customVal || fallback) : (customVal || t(key, fallback));

  const [tradespersons, setTradespersons] = useState<Tradesperson[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Tracked/My Quote Requests
  const [myJobs, setMyJobs] = useState<ServiceJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [lookupRef, setLookupRef] = useState('');
  const [lookupEmail, setLookupEmail] = useState(user?.email || '');
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const trackerSectionRef = useRef<HTMLDivElement>(null);

  // Quote Request Modal
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('general_building');
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [jobAddress, setJobAddress] = useState('');
  const [budgetEstimate, setBudgetEstimate] = useState('');
  const [urgency, setUrgency] = useState<'routine' | 'standard' | 'urgent'>('standard');
  const [clientName, setClientName] = useState(user?.name || '');
  const [clientEmail, setClientEmail] = useState(user?.email || '');
  const [clientPhone, setClientPhone] = useState(user?.phone || '');
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [quoteReceipt, setQuoteReceipt] = useState<QuoteReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [quoteErrorMsg, setQuoteErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'title' | 'category' | 'propertyAddress' | 'budgetEstimate' | 'description' | 'clientName' | 'clientEmail' | 'clientPhone', string>>>({});

  useEffect(() => {
    if (user) {
      setClientName(prev => prev || user.name || '');
      setClientEmail(prev => prev || user.email || '');
      setClientPhone(prev => prev || user.phone || '');
      setLookupEmail(prev => prev || user.email || '');
    }
  }, [user?.id, user?.name, user?.email, user?.phone]);

  useEffect(() => {
    if (!showQuoteModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showQuoteModal]);

  const loadTrackedJobs = async () => {
    const storedRefs = readStoredQuoteRefs();
    if (!user && storedRefs.length === 0) {
      setMyJobs([]);
      return;
    }

    setLoadingJobs(true);
    try {
      const [authRes, trackedRes] = await Promise.all([
        user ? api.getMyServiceJobs().catch(() => ({ jobs: [] as ServiceJob[] })) : Promise.resolve({ jobs: [] as ServiceJob[] }),
        storedRefs.length > 0
          ? api.trackServiceJobs(storedRefs).catch(() => ({ jobs: [] as ServiceJob[], job: null }))
          : Promise.resolve({ jobs: [] as ServiceJob[], job: null })
      ]);

      const mergedMap = new Map<string, ServiceJob>();
      for (const job of [...(authRes.jobs || []), ...(trackedRes.jobs || [])]) {
        mergedMap.set(job.id, job);
      }
      const sorted = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setMyJobs(sorted);
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const res = await api.getPublicServices();
        setTradespersons(res.tradespersons);
        setCategories(res.categories);
      } catch (err) {
        console.warn('Failed to load services:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchServices();
  }, []);

  useEffect(() => {
    loadTrackedJobs();
  }, [user?.id]);

  const openModalWithCategory = (categoryId?: string) => {
    if (categoryId) setSelectedCategory(categoryId);
    setQuoteErrorMsg('');
    setFieldErrors({});
    setQuoteReceipt(null);
    setCopiedRef(false);
    setShowQuoteModal(true);
  };

  const closeModal = () => {
    setShowQuoteModal(false);
    setQuoteErrorMsg('');
    setFieldErrors({});
    if (quoteReceipt) {
      setQuoteReceipt(null);
      setJobTitle('');
      setJobDescription('');
      setJobAddress('');
      setBudgetEstimate('');
    }
  };

  const clearFieldError = (field: keyof typeof fieldErrors) => {
    setFieldErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (quoteErrorMsg) setQuoteErrorMsg('');
  };

  const validateQuoteForm = () => {
    const errors: typeof fieldErrors = {};
    const trimmedTitle = jobTitle.trim();
    const trimmedAddress = jobAddress.trim();
    const trimmedDesc = jobDescription.trim();
    const trimmedName = clientName.trim();
    const trimmedEmail = clientEmail.trim();
    const trimmedPhone = clientPhone.trim();

    if (!trimmedTitle) {
      errors.title = 'Job title is required.';
    } else if (trimmedTitle.length < 3) {
      errors.title = 'Job title must be at least 3 characters.';
    }

    if (!selectedCategory) {
      errors.category = 'Please select a trade category.';
    }

    if (!trimmedAddress) {
      errors.propertyAddress = 'Property location or street address is required.';
    }

    if (budgetEstimate.trim() !== '') {
      const parsedBudget = Number(budgetEstimate);
      if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
        errors.budgetEstimate = 'Estimated budget must be a positive number.';
      }
    }

    if (!trimmedDesc) {
      errors.description = 'Job scope and requirements are required.';
    } else if (trimmedDesc.length < 10) {
      errors.description = 'Please provide at least 10 characters describing the required work.';
    }

    if (!trimmedName) {
      errors.clientName = 'Client full name is required.';
    }

    if (!trimmedEmail) {
      errors.clientEmail = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.clientEmail = 'Please enter a valid email address (e.g. name@example.com).';
    }

    if (trimmedPhone && !/^[+\d\s().-]{7,}$/.test(trimmedPhone)) {
      errors.clientPhone = 'Please enter a valid phone number (at least 7 digits).';
    }

    return errors;
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateQuoteForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setQuoteErrorMsg('Please complete all required fields highlighted below before submitting.');
      return;
    }

    setFieldErrors({});
    setSubmittingQuote(true);
    setQuoteErrorMsg('');
    try {
      const res = await api.requestServiceJob({
        title: jobTitle.trim(),
        category: selectedCategory,
        description: jobDescription.trim(),
        propertyAddress: jobAddress.trim(),
        budgetEstimate: budgetEstimate ? Number(budgetEstimate) : undefined,
        urgency,
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim(),
        clientPhone: clientPhone.trim()
      });

      saveStoredQuoteRef(res.job.refNumber, res.job.clientEmail);
      setQuoteReceipt({
        job: res.job,
        message: res.message,
        emailNotification: res.emailNotification
      });
      setMyJobs(prev => [res.job, ...prev.filter(j => j.id !== res.job.id)]);
      setJobTitle('');
      setJobDescription('');
      setJobAddress('');
      setBudgetEstimate('');
      setFieldErrors({});
      window.dispatchEvent(new Event('rea-notifications-updated'));
    } catch (err: any) {
      setQuoteErrorMsg(err.message || 'Quote request failed.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    if (!lookupRef.trim() || !lookupEmail.trim()) {
      setLookupError('Enter both your quote reference (e.g. JOB-2026-412) and email.');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await api.trackServiceJobs([{ refNumber: lookupRef.trim(), email: lookupEmail.trim() }]);
      if (!res.job) {
        setLookupError('No matching quote request was found for that reference and email.');
        return;
      }
      saveStoredQuoteRef(res.job.refNumber, res.job.clientEmail);
      setMyJobs(prev => [res.job!, ...prev.filter(j => j.id !== res.job!.id)]);
      setLookupRef('');
    } catch (err: any) {
      setLookupError(err.message || 'Unable to locate quote request.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCopyRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // fallback ignored
    }
  };

  const statusBadgeClass = (status: ServiceJob['status']) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
      case 'assigned':
      case 'in_progress':
        return 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
      case 'cancelled':
        return 'bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
      default:
        return 'bg-stone-100 text-stone-800 border-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-700';
    }
  };

  if (settings?.tradersEnabled === false) {
    return (
      <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-16 px-4 transition-colors">
        <div className="max-w-lg mx-auto bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center space-y-5 shadow-xl">
          <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-stone-800 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Wrench className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-700 dark:text-amber-400">
              Services &amp; Contractors Paused
            </p>
            <h1 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
              Traders Directory Currently Disabled
            </h1>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              Verified tradesperson referrals and public trade quote requests are currently disabled by site administration. Please contact our private advisory desk directly for assistance.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/properties')}
              className="bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
            >
              Browse Properties
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Contact Advisory
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 py-12 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 bg-amber-900/10 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border border-amber-800/20 dark:border-amber-700/40 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider">
            <Wrench className="w-3.5 h-3.5" />
            <span>
              {tx(
                pageCustomConfig?.bannerEyebrow,
                'nav.services',
                `${settings?.companyName || 'Advisory'} Property Services & Trades`
              )}
            </span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-stone-900 dark:text-white">
            {tx(
              pageCustomConfig?.bannerTitle,
              'page.servicesTitle',
              'Architectural Construction, Renovation & Turnkey Estate Care'
            )}
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            {tx(
              pageCustomConfig?.bannerSubtitle,
              'page.servicesSubtitle',
              'Connect with our verified network of master builders, smart automation electricians, hydraulic engineers, and landscape artisans.'
            )}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-4 animate-fade-in-up">
            <button
              type="button"
              onClick={() => openModalWithCategory('general_building')}
              className="btn-luxury bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold px-6 py-3 rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer shadow-lg"
            >
              Request a Trade Quote
            </button>
            <button
              type="button"
              onClick={() => {
                if (user) {
                  navigate('/tradesperson');
                } else {
                  openLoginModal();
                }
              }}
              className="btn-luxury border border-stone-300 dark:border-stone-700 hover:border-stone-900 dark:hover:border-white text-stone-800 dark:text-stone-200 px-6 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer bg-white dark:bg-stone-900"
            >
              Tradesperson Registration & Portal
            </button>
          </div>
        </div>

        {/* 1. Services Categories Grid */}
        <div className="space-y-6">
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white text-center sm:text-left animate-fade-in">
            Property Maintenance & Renovation Disciplines
          </h2>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-44 rounded-2xl bg-stone-200/70 dark:bg-stone-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="bg-white dark:bg-stone-900 rounded-2xl p-6 border border-stone-200 dark:border-stone-800 shadow-sm luxury-card space-y-3 animate-fade-in-up"
                  style={{ animationDelay: `${(idx % 6) * 80}ms` }}
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-100/70 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 flex items-center justify-center font-bold">
                    <Hammer className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">{cat.title}</h3>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed font-light">{cat.description}</p>
                  <button
                    type="button"
                    onClick={() => openModalWithCategory(cat.id)}
                    className="text-xs text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 font-semibold inline-flex items-center gap-1 cursor-pointer pt-2 group"
                  >
                    <span>Request Quote for this Trade</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 1b. Client Trade Quote Requests & Live Status Tracker */}
        <div
          ref={trackerSectionRef}
          className="bg-white dark:bg-stone-900 rounded-3xl p-6 sm:p-8 border border-stone-200 dark:border-stone-800 shadow-sm space-y-6"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-stone-100 dark:border-stone-800 pb-5">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Quote Status &amp; Coordination Desk
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900 dark:text-white mt-0.5">
                Your Trade Quote Requests ({myJobs.length})
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                Review coordinator status, assigned verified tradespeople, and incoming contractor quotes in real time.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadTrackedJobs}
                disabled={loadingJobs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingJobs ? 'animate-spin' : ''}`} />
                <span>Refresh Status</span>
              </button>
              <button
                type="button"
                onClick={() => openModalWithCategory('general_building')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                New Quote Request
              </button>
            </div>
          </div>

          {/* Lookup Form by Reference # & Email */}
          <form onSubmit={handleTrackLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-stone-50 dark:bg-stone-950/70 p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 text-xs">
            <div className="sm:col-span-4">
              <input
                type="text"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                placeholder="Reference # (e.g. JOB-2026-412)"
                className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="sm:col-span-5">
              <input
                type="email"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                placeholder="Email used when submitting quote"
                className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={lookupLoading}
                className="w-full h-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookupLoading ? 'Checking...' : 'Track Quote'}</span>
              </button>
            </div>
            {lookupError && (
              <p className="sm:col-span-12 text-rose-600 dark:text-rose-400 text-[11px] font-medium pt-0.5">
                {lookupError}
              </p>
            )}
          </form>

          {myJobs.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-stone-200 dark:border-stone-800 text-center space-y-2">
              <FileText className="w-8 h-8 text-stone-400 mx-auto" />
              <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                No trade quote requests tracked on this browser yet.
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                Submit a request using any discipline above or enter your reference number and email to view live status and contractor estimates.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myJobs.map((job) => (
                <div
                  key={job.id}
                  className="p-5 rounded-2xl bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-stone-900 dark:bg-stone-800 text-amber-300">
                          {job.refNumber}
                        </span>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${statusBadgeClass(job.status)}`}>
                          {job.status.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                          {job.urgency}
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white truncate">{job.title}</h3>
                    </div>
                  </div>

                  <p className="text-[11px] text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                    {job.description}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-200 dark:border-stone-800 text-[11px]">
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400 truncate">
                      <Wrench className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">{CATEGORY_LABELS[job.category] || job.category.replace('_', ' ')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400 truncate">
                      <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">{job.propertyAddress}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                      <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span>{new Date(job.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div className="text-right font-semibold text-stone-800 dark:text-stone-200">
                      {job.budgetEstimate ? `Est: ${formatPrice(job.budgetEstimate)}` : 'Open Estimate'}
                    </div>
                  </div>

                  {job.assignedTradespersonName && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-amber-900 dark:text-amber-200 font-medium">
                        Assigned Contractor: <strong>{job.assignedTradespersonName}</strong>
                      </span>
                    </div>
                  )}

                  {job.quotes && job.quotes.length > 0 ? (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Contractor Quotes Received ({job.quotes.length})
                      </p>
                      {job.quotes.map((q) => (
                        <div
                          key={q.id}
                          className="p-2.5 rounded-lg bg-white dark:bg-stone-900 border border-emerald-200 dark:border-emerald-900/50 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 dark:text-white text-[11px]">{q.tradespersonName}</p>
                            {q.notes && <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">{q.notes}</p>}
                          </div>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                            {formatPrice(q.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 italic">
                      Awaiting contractor review &amp; itemized quote submission.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. Verified Contractors Showcase */}
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-8 sm:p-12 border border-stone-200 dark:border-stone-800 shadow-sm space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Quality Assurance
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mt-1">
                Verified Licensed Trade Partners
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                Every trade contractor undergoes credential check, license verification, and public liability insurance vetting.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-full font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Full Compliance Vetted</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tradespersons.map((tp) => (
              <div
                key={tp.id}
                className="bg-stone-50 dark:bg-stone-950 rounded-2xl p-6 border border-stone-200 dark:border-stone-800 space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">{tp.businessName}</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">Contact: {tp.contactName}</p>
                  </div>
                  <div className="flex items-center gap-1 text-amber-600 dark:text-amber-300 text-xs font-bold bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                    <Star className="w-3.5 h-3.5 fill-amber-500" />
                    <span>{tp.rating > 0 ? tp.rating.toFixed(1) : 'New'}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-400">Trade Specialty:</span>
                    <span className="font-semibold capitalize text-stone-800 dark:text-stone-200">{tp.tradeCategory.replace('_', ' ')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-400">Completed Mandates:</span>
                    <span className="font-semibold text-stone-800 dark:text-stone-200">{tp.completedJobsCount} jobs</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openModalWithCategory(tp.tradeCategory)}
                  className="w-full bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                >
                  Direct Inquiry / Quote
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Tradesperson Onboarding Info Box */}
        <div className="bg-stone-100 dark:bg-stone-900 text-stone-900 dark:text-white rounded-3xl p-8 sm:p-12 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              For Licensed Trade Contractors
            </span>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold">
              Join Our Verified Property Services Network
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              Gain access to high-value renovation mandates, emergency maintenance assignments, and estate upgrade projects across premier residences.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (user) {
                navigate('/tradesperson');
              } else {
                openLoginModal();
              }
            }}
            className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-8 py-3.5 rounded-lg text-xs uppercase tracking-wider transition-colors cursor-pointer flex-shrink-0 shadow-lg"
          >
            Apply as Contractor
          </button>
        </div>
      </div>

      {/* Quote Request Modal: Fixed Full-Viewport Overlay (z-[9990]) + Absolutely Centered Dialog (z-[9995]) */}
      {showQuoteModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={closeModal}
            className="fixed inset-0 w-screen h-screen h-[100dvh] z-[9990] bg-black/80 backdrop-blur-sm"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="quote-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[9995] bg-white dark:bg-stone-900 rounded-2xl w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-2.5rem)] max-w-xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100"
            >
              {/* Fixed Modal Header */}
              <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 shrink-0 bg-stone-50/90 dark:bg-stone-950/70">
                <div className="min-w-0">
                  <h3 id="quote-modal-title" className="font-serif text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                    {quoteReceipt ? 'Thank You — Quote Request Received' : 'Request a Service Quote'}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {quoteReceipt
                      ? 'Your request has been logged. Save your reference number below to track contractor quotes.'
                      : 'Provide details of your required work or renovation'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close quote request modal"
                  className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5">
                {quoteReceipt ? (
                  <div className="space-y-4 text-xs" data-testid="trade-quote-success-state">
                    <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-2.5">
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
                      <h4 className="font-serif text-lg font-bold text-emerald-950 dark:text-emerald-200">
                        Thank You, {quoteReceipt.job.clientName}!
                      </h4>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                        Thank you for submitting your trade quote request. {quoteReceipt.message}
                      </p>

                      <div className="inline-flex items-center gap-2 bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 rounded-lg px-3.5 py-2 mt-1">
                        <span className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-stone-400 font-semibold">
                          Ref #:
                        </span>
                        <span className="font-mono text-sm font-bold text-stone-900 dark:text-amber-300">
                          {quoteReceipt.job.refNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyRef(quoteReceipt.job.refNumber)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer pl-1"
                        >
                          {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Submitted Request Details */}
                    <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Submission Summary
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div>
                          <span className="text-stone-500 dark:text-stone-400 block text-[11px]">Project Title</span>
                          <span className="font-semibold text-stone-900 dark:text-white">{quoteReceipt.job.title}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 dark:text-stone-400 block text-[11px]">Trade Discipline</span>
                          <span className="font-semibold text-stone-900 dark:text-white">
                            {CATEGORY_LABELS[quoteReceipt.job.category] || quoteReceipt.job.category}
                          </span>
                        </div>
                        <div>
                          <span className="text-stone-500 dark:text-stone-400 block text-[11px]">Property Location</span>
                          <span className="font-semibold text-stone-900 dark:text-white">{quoteReceipt.job.propertyAddress}</span>
                        </div>
                        <div>
                          <span className="text-stone-500 dark:text-stone-400 block text-[11px]">Priority &amp; Budget</span>
                          <span className="font-semibold text-stone-900 dark:text-white uppercase">
                            {quoteReceipt.job.urgency}
                            {quoteReceipt.job.budgetEstimate ? ` • ${formatPrice(quoteReceipt.job.budgetEstimate)}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Dispatch & Notification Status */}
                    <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2">
                      <div className="flex items-start gap-2.5">
                        <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed">
                          <strong>Coordinator &amp; Contractor Alert Sent:</strong> Our trade desk and matching verified specialists have received an in-app notification for review.
                        </p>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed">
                          {quoteReceipt.emailNotification?.status === 'sent' ? (
                            <>
                              <strong>Confirmation Email Dispatched:</strong> Sent to <span className="font-semibold">{quoteReceipt.job.clientEmail}</span>.
                            </>
                          ) : (
                            <>
                              <strong>Email Notice Queued:</strong> Request saved under <span className="font-semibold">{quoteReceipt.job.clientEmail}</span>. Automated SMTP confirmation requires an active mail server configuration in Admin Settings; you can track live updates directly on this page anytime.
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setQuoteReceipt(null);
                          setCopiedRef(false);
                        }}
                        className="px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-xs cursor-pointer"
                      >
                        Request Another Quote
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeModal();
                          setTimeout(() => {
                            trackerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                        className="sm:flex-1 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-3 px-5 rounded-lg uppercase tracking-wider text-xs transition-colors cursor-pointer shadow-md"
                      >
                        Close &amp; View Quote Tracker
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleQuoteSubmit} noValidate className="space-y-4 text-xs">
                    {quoteErrorMsg && (
                      <div role="alert" className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 rounded-lg text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                        <span>{quoteErrorMsg}</span>
                      </div>
                    )}
                    <div>
                      <label htmlFor="quote-job-title" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                        Job Title <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>
                      <input
                        id="quote-job-title"
                        type="text"
                        aria-invalid={Boolean(fieldErrors.title)}
                        value={jobTitle}
                        onChange={(e) => {
                          setJobTitle(e.target.value);
                          clearFieldError('title');
                        }}
                        placeholder="e.g. Master Balcony Waterproofing & Natural Stone Repair"
                        className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                          fieldErrors.title
                            ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                            : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                        }`}
                      />
                      {fieldErrors.title && (
                        <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {fieldErrors.title}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="quote-trade-category" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                          Trade Category <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <select
                          id="quote-trade-category"
                          aria-invalid={Boolean(fieldErrors.category)}
                          value={selectedCategory}
                          onChange={(e) => {
                            setSelectedCategory(e.target.value);
                            clearFieldError('category');
                          }}
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none cursor-pointer ${
                            fieldErrors.category
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        >
                          <option value="general_building">Construction & Building</option>
                          <option value="electrical">Electrical & Automation</option>
                          <option value="plumbing">Plumbing & Heating</option>
                          <option value="painting">Architectural Painting</option>
                          <option value="landscaping">Estate Landscaping</option>
                          <option value="carpentry">Bespoke Millwork</option>
                          <option value="cleaning">Estate Care & Cleaning</option>
                        </select>
                        {fieldErrors.category && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.category}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="quote-urgency" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Urgency</label>
                        <select
                          id="quote-urgency"
                          value={urgency}
                          onChange={(e) => setUrgency(e.target.value as any)}
                          className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-600 cursor-pointer"
                        >
                          <option value="routine">Routine Planning</option>
                          <option value="standard">Standard (Within 2 weeks)</option>
                          <option value="urgent">Urgent (Within 48 hours)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="quote-property-address" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                          Property Location / Address <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <input
                          id="quote-property-address"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.propertyAddress)}
                          value={jobAddress}
                          onChange={(e) => {
                            setJobAddress(e.target.value);
                            clearFieldError('propertyAddress');
                          }}
                          placeholder="e.g. 14 Marine Parade, Cottesloe WA"
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                            fieldErrors.propertyAddress
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        />
                        {fieldErrors.propertyAddress && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.propertyAddress}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="quote-budget-estimate" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Estimated Budget (USD)</label>
                        <input
                          id="quote-budget-estimate"
                          type="number"
                          min="1"
                          aria-invalid={Boolean(fieldErrors.budgetEstimate)}
                          value={budgetEstimate}
                          onChange={(e) => {
                            setBudgetEstimate(e.target.value);
                            clearFieldError('budgetEstimate');
                          }}
                          placeholder="Optional"
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                            fieldErrors.budgetEstimate
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        />
                        {fieldErrors.budgetEstimate && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.budgetEstimate}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quote-job-description" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                        Job Scope &amp; Requirements <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>
                      <textarea
                        id="quote-job-description"
                        rows={3}
                        aria-invalid={Boolean(fieldErrors.description)}
                        value={jobDescription}
                        onChange={(e) => {
                          setJobDescription(e.target.value);
                          clearFieldError('description');
                        }}
                        placeholder="Describe the required renovation, materials, or repair issue in detail..."
                        className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none resize-none ${
                          fieldErrors.description
                            ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                            : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                        }`}
                      />
                      {fieldErrors.description && (
                        <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {fieldErrors.description}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="quote-client-name" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                          Client Full Name <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <input
                          id="quote-client-name"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.clientName)}
                          value={clientName}
                          onChange={(e) => {
                            setClientName(e.target.value);
                            clearFieldError('clientName');
                          }}
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                            fieldErrors.clientName
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        />
                        {fieldErrors.clientName && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.clientName}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="quote-client-email" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                          Email Address <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <input
                          id="quote-client-email"
                          type="email"
                          aria-invalid={Boolean(fieldErrors.clientEmail)}
                          value={clientEmail}
                          onChange={(e) => {
                            setClientEmail(e.target.value);
                            clearFieldError('clientEmail');
                          }}
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                            fieldErrors.clientEmail
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        />
                        {fieldErrors.clientEmail && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.clientEmail}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="quote-client-phone" className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Phone</label>
                        <input
                          id="quote-client-phone"
                          type="tel"
                          aria-invalid={Boolean(fieldErrors.clientPhone)}
                          value={clientPhone}
                          onChange={(e) => {
                            setClientPhone(e.target.value);
                            clearFieldError('clientPhone');
                          }}
                          className={`w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border rounded-lg text-stone-900 dark:text-white focus:outline-none ${
                            fieldErrors.clientPhone
                              ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500/30'
                              : 'border-stone-200 dark:border-stone-700 focus:border-amber-600'
                          }`}
                        />
                        {fieldErrors.clientPhone && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.clientPhone}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={closeModal}
                        className="px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingQuote}
                        className="sm:flex-1 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 font-bold py-3 px-5 rounded-lg uppercase tracking-wider text-xs transition-colors cursor-pointer shadow-md disabled:opacity-60"
                      >
                        {submittingQuote ? t('common.loading', 'Transmitting Request...') : t('common.submit', 'Submit Quote Request')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
