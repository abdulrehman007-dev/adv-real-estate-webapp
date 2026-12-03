import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Building2,
  Users,
  Briefcase,
  DollarSign,
  Palette,
  FileText,
  Image,
  Wrench,
  Settings,
  Clock,
  AlertTriangle,
  Sparkles,
  PhoneCall,
  CheckCircle2,
  XCircle,
  BarChart3,
  Quote,
  Menu,
  X,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  Sun,
  Moon,
  RefreshCw,
  Lock,
  Target,
  Globe,
  HelpCircle
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { useOnboardingGuide } from '../components/OnboardingGuide.tsx';
import { FirstRunWizardModal } from '../components/FirstRunWizardModal.tsx';
import { NotificationBell } from '../components/NotificationBell.tsx';
import { CurrencySwitcher } from '../components/CurrencySwitcher.tsx';
import { AdminPropertiesManager } from '../components/admin/AdminPropertiesManager.tsx';
import { AdminCrmManager } from '../components/admin/AdminCrmManager.tsx';
import { AdminHrmManager } from '../components/admin/AdminHrmManager.tsx';
import { AdminGoalTracker } from '../components/admin/AdminGoalTracker.tsx';
import { AdminFinanceManager } from '../components/admin/AdminFinanceManager.tsx';
import { AdminRbacManager } from '../components/admin/AdminRbacManager.tsx';
import { AdminCustomizerManager } from '../components/admin/AdminCustomizerManager.tsx';
import { getReadableForeground } from '../components/admin/ColorPaletteEditor.tsx';
import { AdminSliderAnalyticsTab } from '../components/admin/AdminSliderAnalyticsTab.tsx';
import { AdminTestimonialsManager } from '../components/admin/AdminTestimonialsManager.tsx';
import { AdminPagesAndBlogManager } from '../components/admin/AdminPagesAndBlogManager.tsx';
import { AdminSeoManager } from '../components/admin/AdminSeoManager.tsx';
import { AdminMediaAndCommsManager } from '../components/admin/AdminMediaAndCommsManager.tsx';
import { AdminSettingsManager } from '../components/admin/AdminSettingsManager.tsx';
import type {
  Property,
  InquiryLead,
  User as UserType,
  RoleDefinition,
  HrmEmployee,
  HrmLeaveRecord,
  Tradesperson,
  ServiceJob,
  AuditLog,
  PayrollAuditLogEntry,
  CustomizerSettings,
  CustomizerRevision
} from '../types/index.ts';

interface AdminDashboardPageProps {
  navigate: (path: string) => void;
}

type AdminTab =
  | 'overview'
  | 'properties'
  | 'crm'
  | 'users'
  | 'hrm'
  | 'goals'
  | 'finance'
  | 'analytics'
  | 'testimonials'
  | 'customizer'
  | 'pages'
  | 'seo'
  | 'media'
  | 'services'
  | 'audit'
  | 'settings';

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ navigate }) => {
  const { user, hasPermission, isSuperAdmin } = useAuth();
  const { settings, updateSettings, refreshSettings, selectedCurrency, formatPrice, formatOriginalPrice } = useCompany();
  const { customizer, savedCustomizer, livePreviewEnabled, activePalette, effectiveMode, toggleThemeMode } = useCustomizer();
  const { openGuide } = useOnboardingGuide();

  const resolveAdminTab = (): AdminTab => {
    const param = new URLSearchParams(window.location.search).get('tab');
    const validTabs: AdminTab[] = [
      'overview', 'properties', 'crm', 'users', 'hrm', 'goals', 'finance',
      'analytics', 'testimonials', 'customizer', 'pages', 'seo', 'media',
      'services', 'audit', 'settings'
    ];
    if (param && validTabs.includes(param as AdminTab)) {
      return param as AdminTab;
    }
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<AdminTab>(resolveAdminTab);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [propInitialFilter, setPropInitialFilter] = useState('all');
  const [showWizardModal, setShowWizardModal] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Data states
  const [properties, setProperties] = useState<Property[]>([]);
  const [leads, setLeads] = useState<InquiryLead[]>([]);
  const [usersList, setUsersList] = useState<UserType[]>([]);
  const [rolesList, setRolesList] = useState<Array<RoleDefinition & { assignedUsersCount?: number }>>([]);
  const [employees, setEmployees] = useState<HrmEmployee[]>([]);
  const [leaveRecords, setLeaveRecords] = useState<HrmLeaveRecord[]>([]);
  const [financeData, setFinanceData] = useState<any>(null);
  const [tradespersons, setTradespersons] = useState<Tradesperson[]>([]);
  const [togglingTraders, setTogglingTraders] = useState(false);
  const [togglingTraderId, setTogglingTraderId] = useState<string | null>(null);
  const [serviceJobs, setServiceJobs] = useState<ServiceJob[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [payrollAuditLogs, setPayrollAuditLogs] = useState<PayrollAuditLogEntry[]>([]);
  const [integrations, setIntegrations] = useState<any>(null);
  const [customizerRevisions, setCustomizerRevisions] = useState<CustomizerRevision[]>([]);
  const [canSeePayroll, setCanSeePayroll] = useState(false);
  const [customizerDraft, setCustomizerDraft] = useState<CustomizerSettings>((customizer || {}) as CustomizerSettings);
  const [heroAnalytics, setHeroAnalytics] = useState<Awaited<ReturnType<typeof api.getHeroAnalytics>> | null>(null);

  // Audit Log Filters
  const [payrollPeriodFilter, setPayrollPeriodFilter] = useState('');
  const [payrollEmployeeFilter, setPayrollEmployeeFilter] = useState('');
  const [payrollActionFilter, setPayrollActionFilter] = useState('');
  const [refreshingAudit, setRefreshingAudit] = useState(false);

  const notify = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(prev => (prev?.message === message ? null : prev)), 4000);
  };

  const loadAllData = async () => {
    const safeFetch = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await fn();
      } catch {
        return fallback;
      }
    };

    const [
      propsRes,
      leadsRes,
      usersRes,
      hrmRes,
      leaveRes,
      finRes,
      tradesRes,
      jobsRes,
      custRes,
      integRes,
      audRes,
      payAudRes,
      heroRes
    ] = await Promise.all([
      safeFetch(() => api.getAdminProperties(), { properties: [], counts: {} }),
      safeFetch(() => api.getLeads(), { leads: [], pipelineCounts: {}, recentNotifications: [] }),
      safeFetch(() => api.getUsers(), { users: [], roles: [] }),
      safeFetch(() => api.getHrmEmployees(), { employees: [], userCanSeePayroll: false }),
      safeFetch(() => api.getHrmLeave(), { leaveRecords: [] }),
      safeFetch(() => api.getFinanceSummary(), null),
      safeFetch(() => api.getAdminTradespersons(), { tradespersons: [] }),
      safeFetch(() => api.getServiceJobs(), { jobs: [] }),
      safeFetch(() => api.getAdminCustomizer(), { settings: customizer as CustomizerSettings, revisions: [] }),
      safeFetch(() => api.getIntegrationsStatus(), null),
      safeFetch(() => api.getAuditLogs(), { logs: [] }),
      safeFetch(() => api.getPayrollAuditLogs(), { logs: [] }),
      safeFetch(() => api.getHeroAnalytics(), null)
    ]);

    setProperties(propsRes.properties || []);
    setLeads(leadsRes.leads || []);
    setUsersList(usersRes.users || []);
    setRolesList(usersRes.roles || []);
    setEmployees(hrmRes.employees || []);
    setCanSeePayroll(hrmRes.userCanSeePayroll);
    setLeaveRecords(leaveRes.leaveRecords || []);
    setFinanceData(finRes);
    setTradespersons(tradesRes.tradespersons || []);
    setServiceJobs(jobsRes.jobs || []);
    if (custRes.settings) setCustomizerDraft(custRes.settings);
    setCustomizerRevisions(custRes.revisions || []);
    setIntegrations(integRes);
    setAuditLogs(audRes.logs || []);
    setPayrollAuditLogs(payAudRes.logs || []);
    setHeroAnalytics(heroRes);
  };

  const refreshAuditTab = async () => {
    setRefreshingAudit(true);
    try {
      const [audRes, payAudRes] = await Promise.all([
        api.getAuditLogs().catch(() => ({ logs: [] })),
        canSeePayroll
          ? api.getPayrollAuditLogs({
              payPeriod: payrollPeriodFilter || undefined,
              employeeId: payrollEmployeeFilter || undefined,
              action: payrollActionFilter || undefined
            }).catch(() => ({ logs: [] }))
          : Promise.resolve({ logs: [] })
      ]);
      setAuditLogs(audRes.logs || []);
      setPayrollAuditLogs(payAudRes.logs || []);
    } finally {
      setRefreshingAudit(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    const source = customizer || savedCustomizer;
    if (source && (!customizerDraft?.themes || !livePreviewEnabled)) {
      setCustomizerDraft(source);
    }
  }, [customizer, savedCustomizer, livePreviewEnabled]);

  useEffect(() => {
    if (activeTab === 'audit') {
      refreshAuditTab();
    }
  }, [activeTab, payrollPeriodFilter, payrollEmployeeFilter, payrollActionFilter]);

  useEffect(() => {
    if (settings && !settings.setupWizardCompleted && isSuperAdmin) {
      setShowWizardModal(true);
    }
  }, [settings, isSuperAdmin]);

  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const pendingSubmissions = properties.filter(p => p.status === 'pending_review');
  const baseCurrency = financeData?.baseCurrency || settings?.defaultCurrency || 'USD';
  const displayCurrency = (selectedCurrency || baseCurrency).toUpperCase();

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: any;
    badge?: number;
    module?: string;
  }> = [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'properties', label: 'Listing Portfolio', icon: Building2, badge: pendingSubmissions.length, module: 'properties' },
    { id: 'crm', label: 'CRM & Appointments', icon: PhoneCall, module: 'crm' },
    { id: 'users', label: 'Users & RBAC Roles', icon: Users, module: 'users' },
    { id: 'hrm', label: 'HRM Staff & Payroll', icon: Briefcase, module: 'hrm' },
    { id: 'goals', label: 'Property Goal Tracker', icon: Target, module: 'hrm' },
    { id: 'finance', label: 'Finance & Accounting', icon: DollarSign, module: 'finance' },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, module: 'customizer' },
    { id: 'testimonials', label: 'Testimonials', icon: Quote, module: 'customizer' },
    { id: 'customizer', label: 'Website & Theme Builder', icon: Palette, module: 'customizer' },
    { id: 'pages', label: 'Pages & Blog CMS', icon: FileText, module: 'pages' },
    { id: 'seo', label: 'SEO & Open Graph', icon: Globe, module: 'pages' },
    { id: 'media', label: 'Media & Templates', icon: Image, module: 'media' },
    { id: 'services', label: 'Trades & Maintenance', icon: Wrench, module: 'services' },
    { id: 'audit', label: 'Audit Log', icon: ShieldCheck, badge: payrollAuditLogs.length > 0 ? undefined : undefined },
    { id: 'settings', label: 'Settings, FX & Backups', icon: Settings, module: 'settings' }
  ];

  const visibleNavItems = navItems.filter(item => {
    if (item.id === 'audit') {
      return canSeePayroll || hasPermission('hrm', 'manage') || hasPermission('settings', 'read');
    }
    return !item.module || hasPermission(item.module, 'read');
  });

  const activeNavMeta = visibleNavItems.find(item => item.id === activeTab);

  const uniquePayrollPeriods = useMemo(() => {
    const set = new Set<string>();
    payrollAuditLogs.forEach(l => {
      if (l.payPeriod) set.add(l.payPeriod);
    });
    return Array.from(set).sort().reverse();
  }, [payrollAuditLogs]);

  const cardSurface = 'theme-card border shadow-sm dark:shadow-none';
  const subSurface = 'bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800';
  const inputCls = 'bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500';

  return (
    <div
      style={{ backgroundColor: 'var(--theme-bg)', color: 'var(--theme-text)' }}
      className="min-h-screen flex flex-col font-sans transition-colors"
    >
      {/* Top Admin Header */}
      <header
        style={{ backgroundColor: 'var(--theme-surface)', borderColor: 'var(--theme-border)' }}
        className="border-b px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-40 transition-colors"
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open admin navigation drawer"
            aria-expanded={drawerOpen}
            className="lg:hidden p-2 -ml-1 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:text-amber-600 dark:hover:text-amber-400 hover:border-amber-500/50 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-guide="guide-admin-studio"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 group cursor-pointer min-w-0"
          >
            {settings?.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings?.companyName || 'Brokerage'}
                referrerPolicy="no-referrer"
                className="h-8 w-auto max-w-[110px] rounded object-contain object-left bg-stone-100 dark:bg-white/10 px-1 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-amber-600 text-stone-950 font-serif font-black text-xs leading-none flex items-center justify-center shrink-0 select-none">
                {(settings?.companyName || 'RE')
                  .split(/\s+/)
                  .slice(0, 2)
                  .map(w => w[0] || '')
                  .join('')
                  .toUpperCase() || 'RE'}
              </div>
            )}
            <span
              style={livePreviewEnabled ? { color: 'var(--theme-primary, var(--theme-heading))' } : undefined}
              className="font-serif text-base sm:text-lg font-bold text-stone-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 truncate"
            >
              {(livePreviewEnabled ? customizer?.brandName : settings?.companyName) || settings?.companyName || 'Global Real Estate'}
            </span>
            <span
              style={livePreviewEnabled ? { borderColor: 'var(--theme-accent)', color: 'var(--theme-accent)' } : undefined}
              className="hidden xl:inline text-[10px] font-mono bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800/40 shrink-0"
            >
              {isSuperAdmin ? 'Superadmin Control' : 'Operations Console'}
            </span>
          </button>

          {activeNavMeta && (
            <span className="hidden sm:inline-flex lg:hidden items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-2.5 py-1 rounded-lg shrink-0">
              {activeNavMeta.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowWizardModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/40 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Setup Wizard</span>
            </button>
          )}

          {/* App-wide Currency Switcher */}
          <CurrencySwitcher variant="adaptive" />

          {/* Light / Dark Mode Switch */}
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={`Switch to ${effectiveMode === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${effectiveMode === 'dark' ? 'light' : 'dark'} mode`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 cursor-pointer shrink-0"
          >
            {effectiveMode === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline text-[11px] font-semibold">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-stone-700" />
                <span className="hidden md:inline text-[11px] font-semibold">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => openGuide('tour')}
            title="Dashboard Walkthrough & Feature Guide"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-200 hover:border-amber-500/60 cursor-pointer shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="hidden xl:inline text-[11px] font-semibold">Guide</span>
          </button>

          <NotificationBell navigate={navigate} />

          <div className="hidden md:flex items-center gap-2 text-stone-700 dark:text-stone-300">
            <span className="font-medium truncate max-w-[140px]">{user?.name}</span>
            <span className="text-[10px] bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-2 py-0.5 rounded">
              {user?.role}
            </span>
          </div>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="hidden sm:inline">Public Site</span>
            <ExternalLink className="w-3.5 h-3.5 sm:hidden" />
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Slide-Out Navigation Drawer (< lg) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-stone-950 border-r border-stone-200 dark:border-stone-800 flex flex-col shadow-2xl">
            <div className="px-4 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {settings?.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={settings?.companyName || 'Brokerage'}
                    referrerPolicy="no-referrer"
                    className="h-8 w-auto max-w-[100px] rounded object-contain object-left bg-stone-100 dark:bg-white/10 px-1 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-amber-600 text-stone-950 font-serif font-black text-xs leading-none flex items-center justify-center shrink-0 select-none">
                    {(settings?.companyName || 'RE')
                      .split(/\s+/)
                      .slice(0, 2)
                      .map(w => w[0] || '')
                      .join('')
                      .toUpperCase() || 'RE'}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-serif text-sm font-bold text-stone-900 dark:text-white truncate">
                    {settings?.companyName || 'Global Real Estate'}
                  </p>
                  <p className="text-[10px] text-amber-700 dark:text-amber-400 font-mono truncate">
                    {user?.name} · {user?.role}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation drawer"
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1 text-xs font-semibold">
              {visibleNavItems.map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setDrawerOpen(false);
                    }}
                    style={
                      isActive && livePreviewEnabled
                        ? {
                            backgroundColor: 'var(--theme-accent)',
                            color: getReadableForeground(activePalette?.accentColor || '#d97706')
                          }
                        : undefined
                    }
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-amber-600 text-stone-950 font-bold shadow'
                        : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-900 hover:text-stone-950 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-stone-950 text-amber-400' : 'bg-amber-500 text-stone-950'
                      }`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-stone-200 dark:border-stone-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 px-1 pb-1">
                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">Display Currency</span>
                <CurrencySwitcher variant="adaptive" align="right" />
              </div>
              <button
                type="button"
                onClick={toggleThemeMode}
                className="w-full flex items-center justify-center gap-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-800 px-3 py-2 rounded-lg font-semibold cursor-pointer"
              >
                {effectiveMode === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Switch to Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-stone-700" />
                    <span>Switch to Dark Mode</span>
                  </>
                )}
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setShowWizardModal(true);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/40 px-3 py-2 rounded-lg font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Setup Wizard</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/');
                }}
                className="w-full flex items-center justify-center gap-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-200 dark:border-stone-800 px-3 py-2 rounded-lg font-semibold cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Public Website</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-700'
              : 'bg-red-50 text-red-900 border-red-300 dark:bg-red-950 dark:text-red-200 dark:border-red-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Main Layout */}
      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Desktop Permanent Sidebar (lg+) */}
        <aside
          style={{ backgroundColor: 'var(--theme-surface)', borderColor: 'var(--theme-border)' }}
          className="hidden lg:flex lg:flex-col lg:w-64 border-r p-4 flex-shrink-0 lg:max-h-[calc(100vh-57px)] lg:overflow-y-auto transition-colors"
        >
          <nav className="flex flex-col gap-1 text-xs font-semibold">
            {visibleNavItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  style={
                    isActive && livePreviewEnabled
                      ? {
                          backgroundColor: 'var(--theme-accent)',
                          color: getReadableForeground(activePalette?.accentColor || '#d97706')
                        }
                      : undefined
                  }
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-600 text-stone-950 font-bold shadow'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-900 hover:text-stone-950 dark:hover:text-stone-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isActive ? 'bg-stone-950 text-amber-400' : 'bg-amber-500 text-stone-950'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto lg:max-h-[calc(100vh-57px)] space-y-6">
          {/* EXECUTIVE OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Executive Control Dashboard</h1>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    Global real estate portfolio, multi-currency financial rollups ({displayCurrency}), CRM pipeline, and security telemetry.
                  </p>
                </div>
                {settings?.isDemoContact && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="inline-flex items-center gap-2 bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Configure verified corporate details in Settings</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                <div className={`${cardSurface} p-5 rounded-2xl space-y-1.5`}>
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Gross Volume ({displayCurrency})</span>
                  <p className="font-serif text-2xl font-bold text-amber-600 dark:text-amber-400">
                    {formatPrice(financeData?.metrics?.totalTransactionValue || 0, undefined, baseCurrency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    {financeData?.metrics?.totalDealsCount || 0} recorded deals
                    {displayCurrency !== baseCurrency.toUpperCase() ? ` · Base: ${formatOriginalPrice(financeData?.metrics?.totalTransactionValue || 0, baseCurrency)}` : ''}
                  </p>
                </div>

                <div className={`${cardSurface} p-5 rounded-2xl space-y-1.5`}>
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Company Revenue ({displayCurrency})</span>
                  <p className="font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                    {formatPrice(financeData?.metrics?.totalCompanyRevenue || 0, undefined, baseCurrency)}
                  </p>
                  <p className="text-[10px] text-stone-500">
                    Completed brokerage commissions
                    {displayCurrency !== baseCurrency.toUpperCase() ? ` · Base: ${formatOriginalPrice(financeData?.metrics?.totalCompanyRevenue || 0, baseCurrency)}` : ''}
                  </p>
                </div>

                <div className={`${cardSurface} p-5 rounded-2xl space-y-1.5`}>
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Published Listings</span>
                  <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
                    {properties.filter(p => p.status === 'published').length}
                  </p>
                  <p className="text-[10px] text-stone-500">{properties.length} total global holdings</p>
                </div>

                <div className={`${cardSurface} p-5 rounded-2xl space-y-1.5`}>
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Pending Approvals</span>
                  <p className="font-serif text-2xl font-bold text-amber-600 dark:text-amber-500">
                    {pendingSubmissions.length}
                  </p>
                  <p className="text-[10px] text-stone-500">Client listings awaiting review</p>
                </div>
              </div>

              {/* Quick Actions & Operational Snapshot */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className={`xl:col-span-2 ${cardSurface} p-5 rounded-2xl space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-sm font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">Executive Quick Launch</h3>
                    <span className="text-[11px] text-stone-500">Direct module shortcuts</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {hasPermission('properties', 'read') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('properties')}
                        className={`p-3 ${subSurface} hover:bg-stone-100 dark:hover:bg-stone-800/90 hover:border-amber-500/60 rounded-xl text-left space-y-1.5 transition-colors cursor-pointer group`}
                      >
                        <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <div className="font-bold text-stone-900 dark:text-white flex items-center justify-between">
                          <span>Listings & Units</span>
                          <ArrowRight className="w-3 h-3 text-stone-400 group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                        </div>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400">Assign & manage portfolio</p>
                      </button>
                    )}
                    {hasPermission('hrm', 'read') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('hrm')}
                        className={`p-3 ${subSurface} hover:bg-stone-100 dark:hover:bg-stone-800/90 hover:border-amber-500/60 rounded-xl text-left space-y-1.5 transition-colors cursor-pointer group`}
                      >
                        <Briefcase className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <div className="font-bold text-stone-900 dark:text-white flex items-center justify-between">
                          <span>{canSeePayroll ? 'Staff & Payroll' : 'Staff Directory'}</span>
                          <ArrowRight className="w-3 h-3 text-stone-400 group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                        </div>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400">{employees.length} team members</p>
                      </button>
                    )}
                    {hasPermission('finance', 'read') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('finance')}
                        className={`p-3 ${subSurface} hover:bg-stone-100 dark:hover:bg-stone-800/90 hover:border-amber-500/60 rounded-xl text-left space-y-1.5 transition-colors cursor-pointer group`}
                      >
                        <DollarSign className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <div className="font-bold text-stone-900 dark:text-white flex items-center justify-between">
                          <span>Finance Ledger</span>
                          <ArrowRight className="w-3 h-3 text-stone-400 group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                        </div>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400">Deals & expense PDFs</p>
                      </button>
                    )}
                    {hasPermission('customizer', 'read') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('customizer')}
                        className={`p-3 ${subSurface} hover:bg-stone-100 dark:hover:bg-stone-800/90 hover:border-amber-500/60 rounded-xl text-left space-y-1.5 transition-colors cursor-pointer group`}
                      >
                        <Palette className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <div className="font-bold text-stone-900 dark:text-white flex items-center justify-between">
                          <span>Site Builder</span>
                          <ArrowRight className="w-3 h-3 text-stone-400 group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                        </div>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400">Header, footer & themes</p>
                      </button>
                    )}
                  </div>
                </div>

                <div className={`${cardSurface} p-5 rounded-2xl space-y-3 tabular-nums`}>
                  <h3 className="font-serif text-sm font-bold text-stone-900 dark:text-white uppercase tracking-wider">Operational Health</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-stone-200 dark:border-stone-800/70">
                      <span className="text-stone-500 dark:text-stone-400">Active Workforce</span>
                      <span className="font-semibold text-stone-900 dark:text-white">{employees.filter(e => e.employmentStatus === 'active').length} / {employees.length}</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-stone-200 dark:border-stone-800/70">
                      <span className="text-stone-500 dark:text-stone-400">Pending Leave Requests</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">{leaveRecords.filter(l => l.status === 'pending').length}</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-stone-200 dark:border-stone-800/70">
                      <span className="text-stone-500 dark:text-stone-400">Net Operating Profit ({displayCurrency})</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatPrice(financeData?.metrics?.netProfit || 0, undefined, baseCurrency)}</span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-stone-500 dark:text-stone-400">Open Maintenance Jobs</span>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">{serviceJobs.filter(j => j.status !== 'completed').length}</span>
                    </div>
                  </div>
                </div>
              </div>

              {pendingSubmissions.length > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-600/50 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                    <div>
                      <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200">
                        {pendingSubmissions.length} Client Listing(s) Awaiting Review
                      </h4>
                      <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                        Client submissions remain unpublished until approved or rejected by an administrator.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPropInitialFilter('pending_review');
                      setActiveTab('properties');
                    }}
                    className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Review Submissions
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`${cardSurface} p-6 rounded-2xl space-y-4`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Recent Inbound Leads</h3>
                    <button type="button" onClick={() => setActiveTab('crm')} className="text-xs text-amber-700 dark:text-amber-400 hover:underline cursor-pointer">
                      Open CRM →
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {leads.slice(0, 5).map(l => (
                      <div key={l.id} className={`p-3 ${subSurface} rounded-xl text-xs flex justify-between items-center`}>
                        <div>
                          <p className="font-bold text-stone-900 dark:text-white">{l.name}</p>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">{l.propertyTitle || 'General Advisory'}</p>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-stone-200 dark:bg-stone-800 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded">
                          {l.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`${cardSurface} p-6 rounded-2xl space-y-4`}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Recent Audit Activity</h3>
                    <button type="button" onClick={() => setActiveTab('audit')} className="text-xs text-amber-700 dark:text-amber-400 hover:underline cursor-pointer">
                      Full Audit Log →
                    </button>
                  </div>
                  <div className="space-y-2.5 max-h-60 overflow-y-auto text-xs">
                    {auditLogs.slice(0, 6).map(log => (
                      <div key={log.id} className={`p-2.5 ${subSurface} rounded-lg text-[11px]`}>
                        <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                          <span className="font-bold text-amber-700 dark:text-amber-400">{log.action}</span>
                          <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-stone-700 dark:text-stone-300 mt-1">{log.details}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {heroAnalytics && (
                <div className={`${cardSurface} p-6 rounded-2xl space-y-4`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Hero Showcase Slider Engagement</h3>
                    </div>
                    {hasPermission('customizer', 'read') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        className="text-xs text-amber-700 dark:text-amber-400 hover:underline cursor-pointer self-start sm:self-auto"
                      >
                        Full Slide Analytics →
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div className={`p-3 ${subSurface} rounded-xl`}>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase tracking-wider block">Slide Impressions</span>
                      <span className="font-serif text-lg font-bold text-stone-900 dark:text-white">{heroAnalytics.totals.impressions.toLocaleString()}</span>
                    </div>
                    <div className={`p-3 ${subSurface} rounded-xl`}>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase tracking-wider block">CTA Clicks</span>
                      <span className="font-serif text-lg font-bold text-stone-900 dark:text-white">{heroAnalytics.totals.clicks.toLocaleString()}</span>
                    </div>
                    <div className={`p-3 ${subSurface} rounded-xl`}>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase tracking-wider block">Click-Through Rate</span>
                      <span className="font-serif text-lg font-bold text-emerald-700 dark:text-emerald-400">{heroAnalytics.totals.ctrPercent.toFixed(2)}%</span>
                    </div>
                    <div className={`p-3 ${subSurface} rounded-xl`}>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase tracking-wider block">Avg. Dwell Time</span>
                      <span className="font-serif text-lg font-bold text-amber-700 dark:text-amber-300">{heroAnalytics.totals.avgDwellSeconds.toFixed(1)}s</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'properties' && (
            <AdminPropertiesManager
              properties={properties}
              usersList={usersList}
              employees={employees}
              initialStatusFilter={propInitialFilter}
              onRefresh={loadAllData}
              onNavigate={navigate}
              onNotify={notify}
            />
          )}

          {activeTab === 'crm' && (
            <AdminCrmManager
              leads={leads}
              properties={properties}
              usersList={usersList}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'users' && (
            <AdminRbacManager
              usersList={usersList}
              rolesList={rolesList}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'hrm' && (
            <AdminHrmManager
              employees={employees}
              leaveRecords={leaveRecords}
              canSeePayroll={canSeePayroll}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'goals' && (
            <AdminGoalTracker
              employees={employees}
              onNotify={notify}
            />
          )}

          {activeTab === 'finance' && (
            <AdminFinanceManager
              financeData={financeData}
              properties={properties}
              usersList={usersList}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'analytics' && (
            <AdminSliderAnalyticsTab
              onNotify={notify}
              onOpenCustomizer={() => setActiveTab('customizer')}
            />
          )}

          {activeTab === 'testimonials' && (
            <AdminTestimonialsManager
              onNotify={notify}
              onRefresh={loadAllData}
            />
          )}

          {activeTab === 'customizer' && (
            <AdminCustomizerManager
              customizerDraft={customizerDraft}
              setCustomizerDraft={setCustomizerDraft}
              revisions={customizerRevisions}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'pages' && (
            <AdminPagesAndBlogManager
              onNavigate={navigate}
              onNotify={notify}
            />
          )}

          {activeTab === 'seo' && (
            <AdminSeoManager
              properties={properties}
              onRefresh={loadAllData}
              onNotify={notify}
            />
          )}

          {activeTab === 'media' && (
            <AdminMediaAndCommsManager onNotify={notify} />
          )}

          {activeTab === 'services' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Tradespersons & Service Jobs</h2>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Enable or disable traders, vet licensed contractors, and assign open estate maintenance jobs.
                </p>
              </div>

              {/* Site-Wide Traders & Property Services Enable/Disable Toggle */}
              {hasPermission('settings', 'update') && (
                <div className={`${cardSurface} p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs`}>
                  <div className="flex items-start gap-2.5">
                    <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-stone-900 dark:text-white">
                        Traders &amp; Property Services Directory
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {settings?.tradersEnabled !== false
                          ? 'Enabled — Visitors can browse verified contractors, register as tradespeople, and request trade quotes.'
                          : 'Disabled — Public traders directory, quote request submissions, and contractor signups are hidden across the website.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={togglingTraders}
                    role="switch"
                    aria-checked={settings?.tradersEnabled !== false}
                    onClick={async () => {
                      const nextVal = !(settings?.tradersEnabled !== false);
                      setTogglingTraders(true);
                      try {
                        await updateSettings({ tradersEnabled: nextVal });
                        await refreshSettings();
                        notify(
                          'success',
                          nextVal
                            ? 'Traders & Property Services module is now enabled.'
                            : 'Traders & Property Services module is now disabled.'
                        );
                      } catch (err: any) {
                        notify('error', err?.message || 'Failed to update traders setting.');
                      } finally {
                        setTogglingTraders(false);
                      }
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                      settings?.tradersEnabled !== false
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                        : 'bg-stone-100 dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        settings?.tradersEnabled !== false ? 'bg-emerald-500' : 'bg-stone-400'
                      }`}
                    />
                    <span>{settings?.tradersEnabled !== false ? 'Traders: Enabled' : 'Traders: Disabled'}</span>
                  </button>
                </div>
              )}

              <div className={`${cardSurface} rounded-2xl overflow-x-auto text-xs`}>
                <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Registered Contractors ({tradespersons.length})</h3>
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    {tradespersons.filter(t => t.status === 'approved').length} Active · {tradespersons.filter(t => t.status === 'suspended' || t.status === 'rejected').length} Disabled
                  </span>
                </div>
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                    <tr>
                      <th className="p-3.5">Contractor / Business</th>
                      <th className="p-3.5">Trade</th>
                      <th className="p-3.5">License</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Enable / Disable &amp; Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {tradespersons.map(tp => {
                      const isEnabled = tp.status === 'approved';
                      const isBusy = togglingTraderId === tp.id;
                      return (
                        <tr key={tp.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                          <td className="p-3.5">
                            <span className="font-bold text-stone-900 dark:text-white block">{tp.businessName}</span>
                            <span className="text-[10px] text-stone-500 dark:text-stone-400">{tp.contactName} ({tp.phone})</span>
                          </td>
                          <td className="p-3.5 capitalize text-stone-700 dark:text-stone-300">{tp.tradeCategory.replace('_', ' ')}</td>
                          <td className="p-3.5 font-mono text-stone-600 dark:text-stone-400">{tp.licenseNumber}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              tp.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
                                : tp.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : tp.status === 'suspended'
                                    ? 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                                    : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-400'
                            }`}>
                              {tp.status === 'approved' ? 'Enabled' : tp.status === 'suspended' ? 'Disabled' : tp.status}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {tp.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setTogglingTraderId(tp.id);
                                      try {
                                        await api.updateTradespersonStatus(tp.id, 'approved', 'License verified');
                                        notify('success', `Approved and enabled ${tp.businessName}.`);
                                        await loadAllData();
                                      } catch (err: any) {
                                        notify('error', err?.message || 'Approval failed.');
                                      } finally {
                                        setTogglingTraderId(null);
                                      }
                                    }}
                                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={async () => {
                                      setTogglingTraderId(tp.id);
                                      try {
                                        await api.updateTradespersonStatus(tp.id, 'rejected', 'Missing credentials');
                                        notify('success', `Rejected ${tp.businessName}.`);
                                        await loadAllData();
                                      } catch (err: any) {
                                        notify('error', err?.message || 'Rejection failed.');
                                      } finally {
                                        setTogglingTraderId(null);
                                      }
                                    }}
                                    className="bg-red-600 hover:bg-red-500 text-white px-2.5 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}

                              {tp.status !== 'pending' && (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isEnabled}
                                  disabled={isBusy}
                                  onClick={async () => {
                                    const nextStatus = isEnabled ? 'suspended' : 'approved';
                                    setTogglingTraderId(tp.id);
                                    try {
                                      await api.updateTradespersonStatus(
                                        tp.id,
                                        nextStatus,
                                        isEnabled ? 'Disabled by administrator' : 'Re-enabled by administrator'
                                      );
                                      notify(
                                        'success',
                                        isEnabled
                                          ? `Disabled trader ${tp.businessName}.`
                                          : `Enabled trader ${tp.businessName}.`
                                      );
                                      await loadAllData();
                                    } catch (err: any) {
                                      notify('error', err?.message || 'Failed to toggle trader status.');
                                    } finally {
                                      setTogglingTraderId(null);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                                    isEnabled
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                                      : 'bg-stone-100 dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800'
                                  }`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      isEnabled ? 'bg-emerald-500' : 'bg-stone-400'
                                    }`}
                                  />
                                  <span>{isEnabled ? 'Enabled' : 'Disabled'}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className={`${cardSurface} rounded-2xl overflow-x-auto text-xs`}>
                <div className="p-4 border-b border-stone-200 dark:border-stone-800">
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Service Requests ({serviceJobs.length})</h3>
                </div>
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] border-b border-stone-200 dark:border-stone-800">
                    <tr>
                      <th className="p-3.5">Job</th>
                      <th className="p-3.5">Client</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Assigned Contractor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {serviceJobs.map(job => (
                      <tr key={job.id}>
                        <td className="p-3.5">
                          <span className="font-bold text-stone-900 dark:text-white block">{job.title}</span>
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">{job.refNumber} • {job.propertyAddress}</span>
                        </td>
                        <td className="p-3.5 text-stone-700 dark:text-stone-300">{job.clientName}</td>
                        <td className="p-3.5 uppercase text-[10px] text-amber-700 dark:text-amber-400 font-bold">{job.status}</td>
                        <td className="p-3.5">
                          <select
                            value={job.assignedTradespersonId || ''}
                            onChange={async (e) => {
                              if (!e.target.value) return;
                              await api.assignServiceJob(job.id, e.target.value, 'assigned');
                              notify('success', `Assigned job ${job.refNumber}.`);
                              await loadAllData();
                            }}
                            className={`${inputCls} p-1.5`}
                          >
                            <option value="">-- Assign Approved Contractor --</option>
                            {tradespersons.filter(t => t.status === 'approved').map(t => (
                              <option key={t.id} value={t.id}>{t.businessName}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PAYROLL APPROVAL HISTORY & OPERATIONS AUDIT LOG */}
          {activeTab === 'audit' && (
            <div className="space-y-6 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                    <span>Ops Audit Log &amp; Payroll Approval History</span>
                  </h2>
                  <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
                    Immutable timestamped history tracking payroll generation, approvals, compensation modifications per employee pay period, and system actions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshAuditTab}
                  disabled={refreshingAudit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 hover:border-amber-500 rounded-lg font-semibold text-stone-700 dark:text-stone-200 cursor-pointer self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingAudit ? 'animate-spin' : ''}`} />
                  <span>Refresh Logs</span>
                </button>
              </div>

              {/* Payroll Audit History Section */}
              {!canSeePayroll ? (
                <div className={`${cardSurface} p-6 rounded-2xl flex items-center gap-3 text-stone-600 dark:text-stone-400`}>
                  <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Payroll approval &amp; compensation modification audit history requires Payroll Management permission.</span>
                </div>
              ) : (
                <div className={`${cardSurface} rounded-2xl overflow-hidden`}>
                  <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                        Payroll Approval &amp; Modification Timeline ({payrollAuditLogs.length})
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Tracks every status transition, base pay/tax adjustment, and sheet generation per employee pay period.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={payrollPeriodFilter}
                        onChange={(e) => setPayrollPeriodFilter(e.target.value)}
                        className={`${inputCls} px-2.5 py-1.5 cursor-pointer`}
                      >
                        <option value="">All Pay Periods</option>
                        {uniquePayrollPeriods.map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>

                      <select
                        value={payrollEmployeeFilter}
                        onChange={(e) => setPayrollEmployeeFilter(e.target.value)}
                        className={`${inputCls} px-2.5 py-1.5 cursor-pointer`}
                      >
                        <option value="">All Employees</option>
                        {employees.map(emp => (
                          <option key={emp.id} value={emp.id}>{emp.fullName}</option>
                        ))}
                      </select>

                      <select
                        value={payrollActionFilter}
                        onChange={(e) => setPayrollActionFilter(e.target.value)}
                        className={`${inputCls} px-2.5 py-1.5 cursor-pointer`}
                      >
                        <option value="">All Actions</option>
                        <option value="generated">Sheet Generated</option>
                        <option value="entry_updated">Entry Modified</option>
                        <option value="status_changed">Approval / Paid Status</option>
                        <option value="deleted">Sheet Deleted</option>
                      </select>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[820px] tabular-nums">
                      <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                        <tr>
                          <th className="p-3.5">Timestamp</th>
                          <th className="p-3.5">Pay Period</th>
                          <th className="p-3.5">Employee / Scope</th>
                          <th className="p-3.5">Event Action</th>
                          <th className="p-3.5">Actor</th>
                          <th className="p-3.5">Before → After Changes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                        {payrollAuditLogs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-stone-500">
                              No payroll audit events match the active filters. Generate, edit, or approve a payroll sheet in HRM to record history.
                            </td>
                          </tr>
                        ) : (
                          payrollAuditLogs.map(entry => (
                            <tr key={entry.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/50 align-top">
                              <td className="p-3.5 font-mono text-[11px] text-stone-600 dark:text-stone-400 whitespace-nowrap">
                                {new Date(entry.timestamp).toLocaleString()}
                              </td>
                              <td className="p-3.5">
                                <span className="font-bold text-stone-900 dark:text-white block">{entry.periodLabel || entry.payPeriod}</span>
                                <span className="text-[10px] font-mono text-stone-500">{entry.payPeriod}</span>
                              </td>
                              <td className="p-3.5">
                                <span className="font-semibold text-stone-900 dark:text-white">
                                  {entry.employeeName || 'Entire Pay Period Sheet'}
                                </span>
                                {entry.notes && (
                                  <span className="block text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">{entry.notes}</span>
                                )}
                              </td>
                              <td className="p-3.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  entry.action === 'status_changed'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
                                    : entry.action === 'entry_updated'
                                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                                      : entry.action === 'deleted'
                                        ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-400'
                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                }`}>
                                  {entry.action.replace('_', ' ')}
                                </span>
                              </td>
                              <td className="p-3.5 text-stone-700 dark:text-stone-300 font-medium">
                                {entry.actorName}
                              </td>
                              <td className="p-3.5">
                                <div className="space-y-1">
                                  {(entry.changes || []).map((chg, idx) => (
                                    <div key={idx} className="text-[11px] font-mono flex flex-wrap items-center gap-1.5">
                                      <span className="font-sans font-semibold text-stone-700 dark:text-stone-300">{chg.field}:</span>
                                      <span className="text-stone-500 line-through">{chg.before}</span>
                                      <span className="text-amber-600 dark:text-amber-400">→</span>
                                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">{chg.after}</span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* General Operations & Security Audit Log */}
              <div className={`${cardSurface} rounded-2xl overflow-hidden`}>
                <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800">
                  <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">
                    Operations &amp; Security Audit Trail ({auditLogs.length})
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Recent administrative, CMS, CRM, and portfolio actions recorded across the platform.
                  </p>
                </div>
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead className="bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
                      <tr>
                        <th className="p-3.5">Timestamp</th>
                        <th className="p-3.5">Actor</th>
                        <th className="p-3.5">Module / Action</th>
                        <th className="p-3.5">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                      {auditLogs.slice(0, 60).map(log => (
                        <tr key={log.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/50">
                          <td className="p-3.5 font-mono text-[11px] text-stone-500 dark:text-stone-400 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="p-3.5 font-semibold text-stone-900 dark:text-white">{log.userName}</td>
                          <td className="p-3.5">
                            <span className="font-bold text-amber-700 dark:text-amber-400 uppercase text-[10px] block">{log.module}</span>
                            <span className="text-[11px] text-stone-700 dark:text-stone-300">{log.action}</span>
                          </td>
                          <td className="p-3.5 text-stone-600 dark:text-stone-300">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <AdminSettingsManager
              integrations={integrations}
              auditLogs={auditLogs}
              onRefresh={loadAllData}
              onOpenWizard={() => setShowWizardModal(true)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <FirstRunWizardModal
        isOpen={showWizardModal}
        onClose={() => setShowWizardModal(false)}
        onCompleted={loadAllData}
      />
    </div>
  );
};
