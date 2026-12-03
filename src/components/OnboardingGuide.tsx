import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Compass,
  Eye,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export interface GuideStepItem {
  id: string;
  title: string;
  category: string;
  selector: string;
  routeHint?: string;
  summary: string;
  howToUse: string;
  roles: Array<'all' | 'Client' | 'Sales Agent' | 'Employee' | 'Tradesperson' | 'Admin'>;
}

const ALL_GUIDE_STEPS: GuideStepItem[] = [
  {
    id: 'brand-navigation',
    title: 'Brand Identity & Global Navigation',
    category: 'Navigation',
    selector: '[data-guide="guide-brand"]',
    routeHint: '/',
    summary: 'Return anytime to the flagship homepage or switch between Properties, Map, Advisors, Journal, and Contact.',
    howToUse: 'Use the top navigation links on desktop or the expandable drawer on mobile devices.',
    roles: ['all']
  },
  {
    id: 'currency-units',
    title: 'Live Multi-Currency & Measurement Units',
    category: 'Localization',
    selector: '[data-guide="guide-currency"]',
    routeHint: '/',
    summary: 'Convert every asking price, price alert threshold, history milestone, and commission statement across currencies and area units.',
    howToUse: 'Open the currency dropdown to switch USD/EUR/GBP/AED/PKR, or open the globe menu to toggle language and area units (m² / sq ft / acres).',
    roles: ['all']
  },
  {
    id: 'google-fonts-studio',
    title: 'Full Google Fonts Typography Studio',
    category: 'Personalization',
    selector: '[data-guide="guide-fonts"]',
    routeHint: '/',
    summary: 'Browse, search, live-preview, and apply any Google Font family across headings and body text site-wide.',
    howToUse: 'Click the "Aa" Typography button in the header (or visit Client Profile) to pick curated editorial pairings or search any Google Font.',
    roles: ['all']
  },
  {
    id: 'search-filters',
    title: 'Property Search, Recent Searches & Filter Sidebar',
    category: 'Property Discovery',
    selector: '[data-guide="guide-search"]',
    routeHint: '/properties',
    summary: 'Search across countries, cities, and categories while saving your last 5 searches automatically for instant one-click reuse.',
    howToUse: 'Use the Properties page sidebar sliders for Price Range, Square Footage, Year Built, and Amenities checkboxes.',
    roles: ['all']
  },
  {
    id: 'interactive-map',
    title: 'Interactive Global Map & Hover Dossiers',
    category: 'Map Explorer',
    selector: '[data-guide="guide-map-view"]',
    routeHint: '/map',
    summary: 'Explore properties geographically across Dark, Editorial, and Street tile styles with price pins and clustering.',
    howToUse: 'Hover over any property pin or card title on the map to reveal its thumbnail, converted price, and primary amenities.',
    roles: ['all']
  },
  {
    id: 'compare-properties',
    title: 'Side-by-Side Property Comparison',
    category: 'Decision Tools',
    selector: '[data-guide="guide-compare"]',
    routeHint: '/properties',
    summary: 'Compare up to 4 luxury residences simultaneously across price, dimensions, year built, and architectural features.',
    howToUse: 'Click "Compare" on any property card, then launch "Compare Side-by-Side" from the bottom comparison dock.',
    roles: ['all']
  },
  {
    id: 'property-dossier-tools',
    title: 'PDF Brochure, 360° Virtual Tour, AI Summary & Price Alerts',
    category: 'Listing Dossier',
    selector: '[data-guide="guide-brochure"]',
    routeHint: '/properties',
    summary: 'Download a branded PDF brochure, explore interactive 360° tours, generate an AI Quick Summary, share listings, or subscribe to price drop alerts.',
    howToUse: 'Open any property listing to access Download Brochure, Virtual Tour, Quick Summary, Favorites, Social Share, and Price Alert controls.',
    roles: ['all']
  },
  {
    id: 'property-history-timeline',
    title: 'Interactive Property Historical Timeline',
    category: 'Provenance',
    selector: '[data-guide="guide-history-timeline"]',
    routeHint: '/properties',
    summary: 'Inspect verified past sales, historical price adjustments with % deltas, appraisals, and major renovations.',
    howToUse: 'Scroll to Property Provenance on any listing page to filter by event category, toggle chronological order, and expand notes.',
    roles: ['all']
  },
  {
    id: 'white-glove-concierge',
    title: 'White-Glove Concierge Services',
    category: 'Client Services',
    selector: '[data-guide="guide-concierge"]',
    routeHint: '/properties',
    summary: 'Request staging consultations, chauffeur-assisted private viewings, or independent legal reviews directly on a listing.',
    howToUse: 'Sign in, select desired concierge options on a property page, submit your brief, and track fulfillment in your Client Dashboard.',
    roles: ['all', 'Client']
  },
  {
    id: 'list-with-us',
    title: 'Private Property Mandate Submission ("List With Us")',
    category: 'Seller Portal',
    selector: '[data-guide="guide-list-property"]',
    routeHint: '/submit-property',
    summary: 'Submit exclusive residences for brokerage representation with photos, asking price, and location coordinates.',
    howToUse: 'Click "List Property" in the navigation bar (when enabled by brokerage settings) to submit and track approval in your dashboard.',
    roles: ['all', 'Client', 'Sales Agent']
  },
  {
    id: 'client-portal-reviews',
    title: 'Client Portal, Saved Favorites, Alerts & Reviews',
    category: 'Account Workspace',
    selector: '[data-guide="guide-client-portal"]',
    routeHint: '/client',
    summary: 'Manage your bookmarked Favorites, Price Drop Alert subscriptions, Concierge requests, Font preferences, and Verified Client Reviews.',
    howToUse: 'Open your User Menu in the top-right corner to jump straight to Favorites, Price Alerts, or Client Dashboard tabs.',
    roles: ['Client']
  },
  {
    id: 'agent-crm-activity',
    title: 'Agent CRM Pipeline & Automated Activity Log',
    category: 'Agent Workspace',
    selector: '[data-guide="guide-agent-crm"]',
    routeHint: '/agent',
    summary: 'Every inquiry, status change, appointment, and task is logged automatically alongside manual calls, video tours, WhatsApp chats, and follow-up notes.',
    howToUse: 'Open Agent Workspace → Activity Log to filter interactions by channel or record new follow-ups with scheduled reminder dates.',
    roles: ['Sales Agent', 'Admin']
  },
  {
    id: 'admin-control-center',
    title: 'Admin Console: Customizer, SEO, QR Print & Controls',
    category: 'Administration',
    selector: '[data-guide="guide-admin-studio"]',
    routeHint: '/admin',
    summary: 'Configure global themes, preset JSON import, Google Fonts, SEO metadata & Google SERP previews, QR brochures, CRM/HRM/Finance, and List With Us availability.',
    howToUse: 'Navigate to Admin Control Center from the top-right user menu to access all brokerage management modules.',
    roles: ['Admin']
  }
];

interface OnboardingGuideContextValue {
  isOpen: boolean;
  openGuide: (mode?: 'tour' | 'directory') => void;
  closeGuide: () => void;
  tooltipsMode: boolean;
  setTooltipsMode: (enabled: boolean) => void;
  toggleTooltipsMode: () => void;
  resetOnboardingHistory: () => void;
}

const OnboardingGuideContext = createContext<OnboardingGuideContextValue>({
  isOpen: false,
  openGuide: () => {},
  closeGuide: () => {},
  tooltipsMode: false,
  setTooltipsMode: () => {},
  toggleTooltipsMode: () => {},
  resetOnboardingHistory: () => {}
});

export const useOnboardingGuide = () => useContext(OnboardingGuideContext);

export function isDashboardRoute(path: string): boolean {
  return ['/admin', '/agent', '/client', '/employee', '/tradesperson'].some(prefix =>
    path.startsWith(prefix)
  );
}

const INSTALL_SEEN_KEY = 'rea_onboarding_install_v1';
const USER_SEEN_PREFIX = 'rea_onboarding_user_v1_';
const TOOLTIPS_MODE_KEY = 'rea_function_tooltips_mode_v1';

interface TooltipPinPosition {
  step: GuideStepItem;
  top: number;
  left: number;
}

export const OnboardingGuideProvider: React.FC<{
  children: React.ReactNode;
  navigate: (path: string) => void;
  currentPath: string;
}> = ({ children, navigate, currentPath }) => {
  const { user, isLoading, isStaff, isAgent } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'tour' | 'directory'>('tour');
  const [stepIndex, setStepIndex] = useState(0);
  const [tooltipsMode, setTooltipsModeState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TOOLTIPS_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [spotlightRect, setSpotlightRect] = useState<DOMRect | null>(null);
  const [livePins, setLivePins] = useState<TooltipPinPosition[]>([]);
  const [activePinStep, setActivePinStep] = useState<GuideStepItem | null>(null);

  const userRoleCategory: 'Admin' | 'Sales Agent' | 'Client' | 'all' = useMemo(() => {
    if (!user) return 'all';
    if (user.role === 'Super Admin' || user.role === 'Admin' || isStaff) return 'Admin';
    if (user.role === 'Sales Agent' || isAgent) return 'Sales Agent';
    return 'Client';
  }, [user, isStaff, isAgent]);

  const roleSteps = useMemo(() => {
    return ALL_GUIDE_STEPS.filter(s => {
      if (s.roles.includes('all')) return true;
      if (userRoleCategory !== 'all' && s.roles.includes(userRoleCategory)) return true;
      if (user?.role === 'Employee' && s.roles.includes('Employee')) return true;
      if (user?.role === 'Tradesperson' && s.roles.includes('Tradesperson')) return true;
      return false;
    });
  }, [user?.role, userRoleCategory]);

  const activeStep = roleSteps[Math.min(stepIndex, Math.max(0, roleSteps.length - 1))] || ALL_GUIDE_STEPS[0];

  const setTooltipsMode = useCallback((enabled: boolean) => {
    setTooltipsModeState(enabled);
    if (!enabled) setActivePinStep(null);
    try {
      localStorage.setItem(TOOLTIPS_MODE_KEY, String(enabled));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleTooltipsMode = useCallback(() => {
    setTooltipsMode(!tooltipsMode);
  }, [tooltipsMode, setTooltipsMode]);

  const markCurrentTourSeen = useCallback(() => {
    try {
      localStorage.setItem(INSTALL_SEEN_KEY, 'seen');
      if (user?.id) {
        localStorage.setItem(`${USER_SEEN_PREFIX}${user.id}`, 'seen');
      }
    } catch {
      // ignore
    }
  }, [user?.id]);

  const openGuide = useCallback((mode: 'tour' | 'directory' = 'tour') => {
    setViewMode(mode);
    setStepIndex(0);
    setIsOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    markCurrentTourSeen();
    setIsOpen(false);
  }, [markCurrentTourSeen]);

  const resetOnboardingHistory = useCallback(() => {
    try {
      localStorage.removeItem(INSTALL_SEEN_KEY);
      if (user?.id) {
        localStorage.removeItem(`${USER_SEEN_PREFIX}${user.id}`);
      }
    } catch {
      // ignore
    }
    setStepIndex(0);
    setViewMode('tour');
    setIsOpen(true);
  }, [user?.id]);

  const onDashboard = isDashboardRoute(currentPath);

  // Close guide modal & active pin popovers when leaving dashboard pages
  useEffect(() => {
    if (!onDashboard) {
      setIsOpen(false);
      setActivePinStep(null);
    }
  }, [onDashboard]);

  // Auto-open on first dashboard entry / first sign-in per user (dashboards only)
  useEffect(() => {
    if (isLoading || !onDashboard) return;
    let installSeen = false;
    let userSeen = false;
    try {
      installSeen = Boolean(localStorage.getItem(INSTALL_SEEN_KEY));
      userSeen = user?.id ? Boolean(localStorage.getItem(`${USER_SEEN_PREFIX}${user.id}`)) : true;
    } catch {
      return;
    }

    if (!installSeen || (user?.id && !userSeen)) {
      const timer = window.setTimeout(() => {
        setStepIndex(0);
        setViewMode('tour');
        setIsOpen(true);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [isLoading, user?.id, onDashboard]);

  // Measure target element spotlight when tour modal is open
  useEffect(() => {
    if (!isOpen || !onDashboard || viewMode !== 'tour' || !activeStep?.selector) {
      setSpotlightRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(activeStep.selector) as HTMLElement | null;
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setSpotlightRect(null);
        return;
      }
      setSpotlightRect(rect);
    };

    const el = document.querySelector(activeStep.selector) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 80) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    measure();
    const timer = window.setTimeout(measure, 320);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [isOpen, viewMode, activeStep, currentPath]);

  // Live Function Tooltips Mode scanner across visible [data-guide="..."] controls (dashboards only)
  useEffect(() => {
    if (!tooltipsMode || !onDashboard) {
      setLivePins([]);
      return;
    }

    const scanPins = () => {
      const pins: TooltipPinPosition[] = [];
      for (const step of ALL_GUIDE_STEPS) {
        const el = document.querySelector(step.selector) as HTMLElement | null;
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.bottom < 0 || rect.top > window.innerHeight) continue;

        pins.push({
          step,
          top: Math.max(8, Math.min(window.innerHeight - 36, rect.top + 4)),
          left: Math.max(8, Math.min(window.innerWidth - 36, rect.right - 14))
        });
      }
      setLivePins(pins);
    };

    scanPins();
    const interval = window.setInterval(scanPins, 700);
    window.addEventListener('scroll', scanPins, { passive: true });
    window.addEventListener('resize', scanPins, { passive: true });
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('scroll', scanPins);
      window.removeEventListener('resize', scanPins);
    };
  }, [tooltipsMode, currentPath, onDashboard]);

  return (
    <OnboardingGuideContext.Provider
      value={{
        isOpen,
        openGuide,
        closeGuide,
        tooltipsMode,
        setTooltipsMode,
        toggleTooltipsMode,
        resetOnboardingHistory
      }}
    >
      {children}

      {/* Floating Function Tooltip Pins when Function Tooltips Mode is active on dashboards */}
      {tooltipsMode &&
        onDashboard &&
        createPortal(
          <>
            {livePins.map(({ step, top, left }) => (
              <button
                key={step.id}
                type="button"
                onClick={() => setActivePinStep(prev => (prev?.id === step.id ? null : step))}
                style={{ top: `${top}px`, left: `${left}px` }}
                title={`${step.title} — Click for guide`}
                aria-label={`Help tooltip: ${step.title}`}
                className="fixed z-[165] w-6 h-6 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 border border-amber-200 shadow-lg flex items-center justify-center font-bold text-xs cursor-pointer transition-transform duration-150 hover:scale-110"
              >
                ?
              </button>
            ))}

            {/* Floating Control Banner for Function Tooltips Mode */}
            <div className="fixed bottom-4 right-20 z-[165] flex items-center gap-2 bg-stone-950/95 text-stone-100 border border-amber-500/50 rounded-xl px-3.5 py-2 shadow-2xl text-xs backdrop-blur-md">
              <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium">
                Function Tooltips Active ({livePins.length} on screen)
              </span>
              <button
                type="button"
                onClick={() => openGuide('directory')}
                className="px-2 py-1 rounded-md bg-stone-800 hover:bg-stone-700 text-amber-300 font-semibold cursor-pointer"
              >
                Full Directory
              </button>
              <button
                type="button"
                onClick={() => setTooltipsMode(false)}
                className="px-2 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer"
              >
                Done
              </button>
            </div>

            {activePinStep && (
              <div className="fixed bottom-16 right-4 sm:right-20 z-[170] w-[92vw] max-w-sm bg-white dark:bg-stone-900 border border-amber-500/60 rounded-2xl shadow-2xl p-4 space-y-2.5 text-stone-900 dark:text-stone-100 animate-scale-in">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                      {activePinStep.category}
                    </span>
                    <h4 className="font-serif text-base font-bold">{activePinStep.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePinStep(null)}
                    className="p-1 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  {activePinStep.summary}
                </p>
                <div className="text-[11px] bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg p-2.5 text-stone-700 dark:text-stone-200">
                  <strong className="text-amber-700 dark:text-amber-400">How to use:</strong> {activePinStep.howToUse}
                </div>
              </div>
            )}
          </>,
          document.body
        )}

      {/* Main Interactive Onboarding Walkthrough & Feature Directory */}
      {isOpen &&
        createPortal(
          <div className="fixed inset-0 z-[180] pointer-events-auto">
            {/* Backdrop + Optional Spotlight Highlight */}
            <div className="fixed inset-0 bg-black/70 backdrop-blur-[2px]" onClick={closeGuide} />

            {viewMode === 'tour' && spotlightRect && (
              <div
                aria-hidden="true"
                style={{
                  top: `${Math.max(4, spotlightRect.top - 6)}px`,
                  left: `${Math.max(4, spotlightRect.left - 6)}px`,
                  width: `${spotlightRect.width + 12}px`,
                  height: `${spotlightRect.height + 12}px`
                }}
                className="fixed z-[182] rounded-xl pointer-events-none guide-spotlight-ring border-2 border-amber-400 transition-all duration-300"
              />
            )}

            <div className="fixed inset-0 z-[185] flex items-center justify-center p-4 pointer-events-none">
              <div
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full max-w-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100 animate-scale-in flex flex-col max-h-[88vh]"
              >
                {/* Header */}
                <div className="px-6 py-4 bg-stone-950 text-white border-b border-stone-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-600 text-stone-950 flex items-center justify-center shrink-0">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                        {user ? `${user.role} Walkthrough` : 'Welcome Tour'}
                      </p>
                      <h3 className="font-serif text-base sm:text-lg font-bold">
                        Platform Guide &amp; Feature Tooltips
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-stone-900 p-0.5 rounded-lg border border-stone-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode('tour')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                          viewMode === 'tour' ? 'bg-amber-600 text-stone-950' : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        Step Tour
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('directory')}
                        className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                          viewMode === 'directory' ? 'bg-amber-600 text-stone-950' : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>All ({ALL_GUIDE_STEPS.length})</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={closeGuide}
                      aria-label="Close onboarding guide"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Body */}
                {viewMode === 'tour' ? (
                  <div className="p-6 space-y-5 overflow-y-auto">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                        {activeStep.category}
                      </span>
                      <span className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                        Step {stepIndex + 1} of {roleSteps.length}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-1.5 bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-600 transition-all duration-300"
                        style={{ width: `${((stepIndex + 1) / Math.max(1, roleSteps.length)) * 100}%` }}
                      />
                    </div>

                    <div className="space-y-3">
                      <h4 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
                        {activeStep.title}
                      </h4>
                      <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                        {activeStep.summary}
                      </p>
                      <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>How to Use This Feature</span>
                        </p>
                        <p className="text-xs text-stone-700 dark:text-stone-200 leading-relaxed">
                          {activeStep.howToUse}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700 dark:text-stone-300 font-medium">
                        <input
                          type="checkbox"
                          checked={tooltipsMode}
                          onChange={(e) => setTooltipsMode(e.target.checked)}
                          className="rounded text-amber-600"
                        />
                        <span>Keep live &ldquo;?&rdquo; Function Tooltips visible across pages</span>
                      </label>

                      {activeStep.routeHint && currentPath !== activeStep.routeHint && (
                        <button
                          type="button"
                          onClick={() => {
                            navigate(activeStep.routeHint!);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold hover:bg-amber-500/20 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Go to {activeStep.routeHint === '/' ? 'Homepage' : activeStep.routeHint}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-6 space-y-3 overflow-y-auto">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100 dark:border-stone-800">
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Complete interactive guide covering all {ALL_GUIDE_STEPS.length} platform features.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTooltipsMode(!tooltipsMode)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          tooltipsMode
                            ? 'bg-amber-600 text-stone-950 border-amber-600'
                            : 'bg-stone-100 dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        {tooltipsMode ? 'Hide On-Screen "?" Tooltips' : 'Enable On-Screen "?" Tooltips'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {ALL_GUIDE_STEPS.map((item, idx) => (
                        <div
                          key={item.id}
                          className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/70 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-stone-400 tabular-nums">
                                #{String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                {item.category}
                              </span>
                            </div>
                            {item.routeHint && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigate(item.routeHint!);
                                  setTooltipsMode(true);
                                  closeGuide();
                                }}
                                className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                              >
                                Open &amp; Inspect
                              </button>
                            )}
                          </div>
                          <h5 className="font-serif font-bold text-sm text-stone-900 dark:text-white">{item.title}</h5>
                          <p className="text-xs text-stone-600 dark:text-stone-300">{item.summary}</p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            <strong className="text-stone-700 dark:text-stone-200">Action:</strong> {item.howToUse}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Footer Controls */}
                <div className="px-6 py-4 bg-stone-50 dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={closeGuide}
                    className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white font-semibold cursor-pointer"
                  >
                    Skip for now
                  </button>

                  {viewMode === 'tour' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={stepIndex === 0}
                        onClick={() => setStepIndex(i => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>

                      {stepIndex < roleSteps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setStepIndex(i => Math.min(roleSteps.length - 1, i + 1))}
                          className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={closeGuide}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Finish Tour</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setStepIndex(0);
                        setViewMode('tour');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 dark:bg-amber-600 text-amber-300 dark:text-stone-950 font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Start Guided Tour</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </OnboardingGuideContext.Provider>
  );
};
