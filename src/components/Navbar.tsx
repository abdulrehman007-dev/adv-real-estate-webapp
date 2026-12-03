import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  ChevronDown,
  Briefcase,
  PlusCircle,
  User as UserIcon,
  LogOut,
  ShieldAlert,
  SlidersHorizontal,
  Home,
  Globe,
  Ruler,
  Building2,
  Users,
  Sun,
  Moon,
  Heart,
  Bell
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useCompany } from '../context/CompanyContext.tsx';
import { useCustomizer } from '../context/CustomizerContext.tsx';
import { api } from '../lib/api.ts';
import { NotificationBell } from './NotificationBell.tsx';
import { CurrencySwitcher } from './CurrencySwitcher.tsx';
import type { DynamicPage, UnitSystem } from '../types/index.ts';

function deriveBrandMonogram(rawText: string | undefined, brandName: string): string {
  const cleanedRaw = (rawText || '').trim();
  if (cleanedRaw && cleanedRaw.length <= 4 && !cleanedRaw.includes(' ')) {
    return cleanedRaw.toUpperCase();
  }
  const source = cleanedRaw || brandName || 'RE';
  const words = source
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'RE').slice(0, 2).toUpperCase();
}

interface NavbarProps {
  currentPath: string;
  navigate: (path: string) => void;
  openLoginModal: () => void;
}

const FALLBACK_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', rtl: false, entries: {} },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', rtl: true, entries: {} },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, entries: {} },
  { code: 'fr', name: 'French', nativeName: 'Français', rtl: false, entries: {} },
  { code: 'es', name: 'Spanish', nativeName: 'Español', rtl: false, entries: {} }
];

export const Navbar: React.FC<NavbarProps> = ({ currentPath, navigate, openLoginModal }) => {
  const { user, logout, isStaff, isAgent, isEmployee, isClient, isTradesperson, roleDefinition } = useAuth();
  const {
    settings,
    isDemoContact,
    selectedUnit,
    setSelectedUnit,
    measurementUnits,
    selectedLanguage,
    setSelectedLanguage,
    translations,
    t
  } = useCompany();
  const { customizer, effectiveMode, toggleThemeMode } = useCustomizer();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedMobileMenuId, setExpandedMobileMenuId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [localeDropdownOpen, setLocaleDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [navPages, setNavPages] = useState<DynamicPage[]>([]);
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1480 : true
  );

  const showCurrencyBtn = customizer?.showCurrencySelector !== false;
  const showLanguageBtn = customizer?.showLanguageSelector !== false;
  const headerCfg = customizer?.headerConfig;

  const localeRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 30);
    const handleResize = () => setIsWideDesktop(window.innerWidth >= 1480);
    window.addEventListener('scroll', handleScroll);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    api.getPublicPages()
      .then(res => {
        const extra = (res.pages || [])
          .filter(p => p.showInNav && !p.isDefault)
          .sort((a, b) => a.navOrder - b.navOrder);
        setNavPages(extra);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setExpandedMobileMenuId(null);
    setOpenDropdownId(null);
    setLocaleDropdownOpen(false);
    setUserDropdownOpen(false);
  }, [currentPath]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (localeRef.current && !localeRef.current.contains(target)) setLocaleDropdownOpen(false);
      if (userRef.current && !userRef.current.contains(target)) setUserDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const brandName = customizer?.brandName || settings?.companyName || 'Real Estate Brokerage';
  const brandInitials = deriveBrandMonogram(customizer?.logoText || settings?.logoText, brandName);
  const logoUrl = customizer?.logoUrl || settings?.logoUrl;
  const announcement = customizer?.announcementBar;

  const translateMenuLabel = (link: string, rawLabel: string): string => {
    if (selectedLanguage === 'en') return rawLabel;
    const map: Record<string, string> = {
      '/': t('nav.home', rawLabel),
      '/properties': t('nav.properties', rawLabel),
      '/map': t('nav.map', rawLabel),
      '/agents': t('nav.agents', rawLabel),
      '/blog': t('nav.blog', rawLabel),
      '/services': t('nav.services', rawLabel),
      '/about': t('nav.about', rawLabel),
      '/contact': t('nav.contact', rawLabel),
      '/submit-property': t('nav.listProperty', rawLabel)
    };
    return map[link] || rawLabel;
  };

  const menuItems = (customizer?.navMenuItems && customizer.navMenuItems.length > 0
    ? customizer.navMenuItems.filter(m => m.visible !== false)
    : [
        { id: 'nav-home', label: 'Home', link: '/' },
        {
          id: 'nav-properties',
          label: 'Properties',
          link: '/properties',
          children: [
            { label: 'All Global Properties', link: '/properties?category=all', description: 'Complete worldwide property portfolio' },
            { label: 'Residential Estates', link: '/properties?category=residential', description: 'Private homes and family residences' },
            { label: 'Luxury Properties', link: '/properties?category=luxury', description: 'Ultra-prime architectural estates' },
            { label: 'Apartments & Flats', link: '/properties?category=apartment', description: 'City penthouses and residences' },
            { label: 'Houses & Villas', link: '/properties?category=house_villa', description: 'Coastal and country villas' },
            { label: 'Land & Plots', link: '/properties?category=land_plot', description: 'Vineyards, islands, and acreage' },
            { label: 'Commercial & Offices', link: '/properties?category=commercial', description: 'Commercial towers, offices & retail' },
            { label: 'Industrial & Logistics', link: '/properties?category=industrial', description: 'Warehouses and industrial parks' },
            { label: 'International Investment', link: '/properties?category=international_investment', description: 'Cross-border yield portfolios' }
          ]
        },
        { id: 'nav-map', label: 'Map', link: '/map' },
        { id: 'nav-agents', label: 'Agents', link: '/agents' },
        { id: 'nav-blog', label: 'Journal', link: '/blog' },
        { id: 'nav-contact', label: 'Contact', link: '/contact' }
      ]);

  const isAdminDashboardEligible =
    isStaff &&
    (!roleDefinition || ['admin', 'superadmin'].includes(roleDefinition.dashboardAccess || 'admin'));

  const listWithUsEnabled = settings?.listWithUsEnabled !== false;
  const tradersEnabled = settings?.tradersEnabled !== false;
  const combinedNavItems: Array<{
    id: string;
    label: string;
    link: string;
    children?: Array<{ label: string; link: string; description?: string }>;
  }> = [
    ...menuItems,
    ...navPages.map(pg => ({ id: `cms-${pg.id}`, label: pg.title, link: `/p/${pg.slug}` }))
  ].filter(item => (listWithUsEnabled || item.link !== '/submit-property') && (tradersEnabled || item.link !== '/services'));
  // Keep link count bounded when signed in so Menu never collides with Logo or Action controls
  const inlineLimit = isWideDesktop ? (user ? 5 : 6) : 4;
  const inlineNavItems = combinedNavItems.slice(0, inlineLimit);
  const overflowNavItems = combinedNavItems.slice(inlineLimit);
  const showLogoImg = headerCfg?.showLogoImage !== false;
  const showBrandText = headerCfg?.showBrandText !== false;
  const logoHeightPx = Math.max(24, Math.min(72, headerCfg?.logoHeightPx || 40));
  const listPropLink = headerCfg?.listPropertyLink || '/submit-property';
  const showListPropBtn =
    headerCfg?.showListPropertyButton !== false &&
    (listWithUsEnabled || listPropLink !== '/submit-property');
  const listPropLabel =
    selectedLanguage === 'en'
      ? headerCfg?.listPropertyLabel || 'List Property'
      : t('nav.listProperty', headerCfg?.listPropertyLabel || 'List Property');
  const showSignInBtn = headerCfg?.showSignInButton !== false;
  const signInLabel =
    selectedLanguage === 'en'
      ? headerCfg?.signInLabel || 'Sign In'
      : t('nav.signIn', headerCfg?.signInLabel || 'Sign In');

  const availableLangs = translations.length > 0 ? translations : FALLBACK_LANGUAGES;
  const isLightMode = effectiveMode === 'light';

  return (
    <header className="sticky top-0 z-50 w-full transition-all duration-300">
      {/* Announcement Bar */}
      {announcement?.enabled && !announcementDismissed && (
        <div className="bg-stone-950 text-amber-200/95 text-xs py-2 px-4 border-b border-stone-800">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 mx-auto truncate">
              <span className="font-medium tracking-wide truncate">{announcement.text}</span>
              {announcement.linkUrl && (
                <button
                  type="button"
                  onClick={() => navigate(announcement.linkUrl!)}
                  className="underline hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {headerCfg?.announcementLinkLabel || t('common.exploreCollection', 'Explore')}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              className="text-stone-400 hover:text-white p-1 transition-colors cursor-pointer shrink-0"
              aria-label="Dismiss announcement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Demo Notice Banner */}
      {isDemoContact && (
        <div className="bg-amber-950 text-amber-200 text-[11px] py-1 px-4 text-center border-b border-amber-800/60 flex items-center justify-center gap-2">
          <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
          <span>
            Configure your official brokerage details and contact channels in Admin Settings before launch.
          </span>
        </div>
      )}

      {/* Main Navigation Bar */}
      <nav
        style={{ backgroundColor: 'var(--theme-nav-bg, #0c0a09)', color: 'var(--theme-nav-text, #f5f5f4)' }}
        className={`w-full transition-all duration-300 border-b border-stone-800/80 ${
          isScrolled ? 'shadow-2xl backdrop-blur-md' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20 gap-3 xl:gap-4">
            {/* Zone 1: Brand Wordmark (Bounded + shrink-0 so Menu & Buttons never overlap) */}
            <div className="relative z-20 flex items-center min-w-0 max-w-[calc(100%-175px)] sm:max-w-[260px] xl:max-w-[235px] 2xl:max-w-[270px] shrink-0">
              <button
                type="button"
                data-guide="guide-brand"
                onClick={() => navigate('/')}
                className="group flex items-center gap-2.5 text-left cursor-pointer focus:outline-none py-1 min-w-0 max-w-full"
              >
                {showLogoImg && (
                  logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={brandName}
                      referrerPolicy="no-referrer"
                      style={{ height: `${logoHeightPx}px` }}
                      className="w-auto max-w-[115px] object-contain object-center rounded shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-amber-500 via-amber-600 to-amber-700 flex items-center justify-center text-stone-950 font-serif font-black text-sm sm:text-base leading-none tracking-tight shadow-md border border-amber-300/40 shrink-0 overflow-hidden select-none group-hover:scale-105 transition-transform duration-300">
                      {brandInitials}
                    </div>
                  )
                )}
                {(showBrandText || !showLogoImg) && (
                  <span style={{ color: 'var(--theme-nav-text, #ffffff)' }} className="font-serif text-base sm:text-lg font-bold leading-none tracking-tight group-hover:opacity-80 transition-opacity truncate">
                    {brandName}
                  </span>
                )}
              </button>
            </div>

            {/* Zone 2: Desktop Navigation Links (xl+ only; adaptive count + More dropdown prevents collision) */}
            <div className="relative z-10 hidden xl:flex items-center gap-0.5 flex-1 justify-center min-w-0 px-1 overflow-visible">
              {inlineNavItems.map((item) => {
                const isActive =
                  item.link === '/'
                    ? currentPath === '/'
                    : currentPath.startsWith(item.link);
                const hasDropdown = Array.isArray(item.children) && item.children.length > 0;
                const displayLabel = translateMenuLabel(item.link, item.label);

                return (
                  <div
                    key={item.id}
                    className="relative shrink-0"
                    onMouseEnter={() => hasDropdown && setOpenDropdownId(item.id)}
                    onMouseLeave={() => hasDropdown && setOpenDropdownId(null)}
                  >
                    <button
                      type="button"
                      onClick={() => navigate(item.link)}
                      style={{ color: isActive ? 'var(--theme-accent, #c18941)' : 'var(--theme-nav-text, #f5f5f4)' }}
                      className="nav-link-animated whitespace-nowrap shrink-0 flex items-center gap-1 px-2 py-2 text-[13px] font-medium hover:opacity-80 transition-opacity duration-200 cursor-pointer"
                    >
                      <span className={isActive ? 'font-semibold' : ''}>{displayLabel}</span>
                      {hasDropdown && (
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 opacity-75 ${
                            openDropdownId === item.id ? 'rotate-180' : ''
                          }`}
                        />
                      )}
                    </button>

                    {hasDropdown && openDropdownId === item.id && (
                      <div className="absolute top-full left-0 w-76 pt-2 z-50 animate-menu-dropdown">
                        <div className="bg-stone-950/98 backdrop-blur-xl border border-stone-800 rounded-xl shadow-2xl py-2.5 px-2 max-h-[75vh] overflow-y-auto">
                          {item.children!.map((child, cIdx) => (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() => {
                                setOpenDropdownId(null);
                                navigate(child.link);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg hover:bg-stone-900 transition-colors group cursor-pointer"
                            >
                              <div className="text-xs font-semibold text-stone-100 group-hover:text-amber-300 transition-colors">
                                {child.label}
                              </div>
                              {child.description && (
                                <div className="text-[11px] text-stone-400">{child.description}</div>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {overflowNavItems.length > 0 && (
                <div
                  className="relative shrink-0"
                  onMouseEnter={() => setOpenDropdownId('nav-more')}
                  onMouseLeave={() => setOpenDropdownId(null)}
                >
                  <button
                    type="button"
                    onClick={() => setOpenDropdownId(openDropdownId === 'nav-more' ? null : 'nav-more')}
                    style={{
                      color: overflowNavItems.some(o => currentPath.startsWith(o.link))
                        ? 'var(--theme-accent, #c18941)'
                        : 'var(--theme-nav-text, #f5f5f4)'
                    }}
                    className="nav-link-animated whitespace-nowrap shrink-0 flex items-center gap-1 px-2 py-2 text-[13px] font-medium hover:opacity-80 transition-opacity duration-200 cursor-pointer"
                  >
                    <span className={overflowNavItems.some(o => currentPath.startsWith(o.link)) ? 'font-semibold' : ''}>
                      {t('nav.more', 'More')}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 opacity-75 ${
                        openDropdownId === 'nav-more' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {openDropdownId === 'nav-more' && (
                    <div className="absolute top-full right-0 w-56 pt-2 z-50 animate-menu-dropdown">
                      <div className="bg-stone-950/98 backdrop-blur-xl border border-stone-800 rounded-xl shadow-2xl py-2 px-2">
                        {overflowNavItems.map(ov => (
                          <button
                            key={ov.id}
                            type="button"
                            onClick={() => {
                              setOpenDropdownId(null);
                              navigate(ov.link);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg hover:bg-stone-900 transition-colors text-xs font-medium cursor-pointer ${
                              currentPath.startsWith(ov.link) ? 'text-amber-400 font-semibold' : 'text-stone-200 hover:text-amber-300'
                            }`}
                          >
                            {translateMenuLabel(ov.link, ov.label)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Zone 3: Global Currency Switcher, Locale/Unit, Theme Mode, Notifications, Primary Action & User */}
            <div className="relative z-20 hidden xl:flex items-center gap-1.5 shrink-0">
              {/* Light / Dark Mode Switch */}
              <button
                type="button"
                onClick={toggleThemeMode}
                title={isLightMode ? t('common.darkMode', 'Switch to Dark Mode') : t('common.lightMode', 'Switch to Light Mode')}
                aria-label={isLightMode ? t('common.darkMode', 'Switch to Dark Mode') : t('common.lightMode', 'Switch to Light Mode')}
                className="h-9 w-9 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-300 border border-stone-800 hover:border-amber-500/40 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isLightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              {/* Global Currency Switcher Dropdown */}
              {showCurrencyBtn && (
                <div data-guide="guide-currency" className="shrink-0">
                  <CurrencySwitcher variant="dark" />
                </div>
              )}

              {/* Language & Measurement Unit Switcher */}
              {showLanguageBtn && (
              <div className="relative" ref={localeRef}>
                <button
                  type="button"
                  onClick={() => {
                    setLocaleDropdownOpen(!localeDropdownOpen);
                    setUserDropdownOpen(false);
                  }}
                  className="h-9 px-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-300 border border-stone-800 hover:border-amber-500/40 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title={t('common.language', 'Language & Area Units')}
                >
                  <Globe className="w-3.5 h-3.5 text-amber-400" />
                  <span className="uppercase">{selectedLanguage}</span>
                </button>

                {localeDropdownOpen && (
                  <div className="absolute right-0 top-full mt-2 w-60 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl shadow-2xl p-3 z-50 animate-menu-dropdown text-stone-900 dark:text-stone-100 space-y-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5">
                        {t('common.language', 'Language / Direction')}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {availableLangs.map(tr => (
                          <button
                            key={tr.code}
                            type="button"
                            onClick={() => {
                              setSelectedLanguage(tr.code);
                              setLocaleDropdownOpen(false);
                            }}
                            className={`px-2 py-1.5 rounded-md text-xs text-left border cursor-pointer transition-colors ${
                              selectedLanguage === tr.code
                                ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 font-semibold'
                                : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-700'
                            }`}
                          >
                            {tr.nativeName}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1.5 flex items-center gap-1">
                        <Ruler className="w-3 h-3" />
                        <span>{t('common.area', 'Measurement Unit')}</span>
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {measurementUnits.map(u => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setSelectedUnit(u.id)}
                            className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer transition-colors ${
                              selectedUnit === u.id
                                ? 'bg-stone-900 text-amber-300 border-stone-900 dark:bg-amber-600 dark:text-stone-950 font-semibold'
                                : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700'
                            }`}
                          >
                            {u.short || u.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* In-App Notifications */}
              <NotificationBell navigate={navigate} variant="dark" />

              {/* List Property Action */}
              {showListPropBtn && (
                <button
                  type="button"
                  data-guide="guide-list-property"
                  onClick={() => navigate(listPropLink)}
                  className="btn-luxury h-9 whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-amber-500/50 hover:border-amber-400 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 px-2.5 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{listPropLabel}</span>
                </button>
              )}

              {/* User Authentication Menu */}
              {user ? (
                <div className="relative shrink-0" ref={userRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(!userDropdownOpen);
                      setLocaleDropdownOpen(false);
                    }}
                    className="h-9 whitespace-nowrap flex items-center gap-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 px-2.5 rounded-lg border border-stone-700 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="max-w-[78px] truncate">{user.name}</span>
                    <ChevronDown className="w-3 h-3 text-stone-400 shrink-0" />
                  </button>

                  {userDropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-64 bg-stone-900 border border-stone-800 rounded-xl shadow-2xl py-2 z-50 animate-modal-spring">
                      <div className="px-4 py-2.5 border-b border-stone-800">
                        <p className="text-[11px] text-stone-400">Signed in as</p>
                        <p className="text-sm font-semibold text-white truncate">{user.email}</p>
                        <p className="text-[11px] text-amber-400 mt-0.5 font-medium">{user.role}</p>
                      </div>

                      {isAdminDashboardEligible && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigate('/admin');
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <SlidersHorizontal className="w-4 h-4 text-amber-400" />
                          <span>Admin Control Center</span>
                        </button>
                      )}

                      {(isAgent || isStaff) && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigate('/agent');
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Building2 className="w-4 h-4 text-amber-400" />
                          <span>Agent Workspace</span>
                        </button>
                      )}

                      {(isEmployee || isStaff) && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigate('/employee');
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-amber-400" />
                          <span>Employee Portal</span>
                        </button>
                      )}

                      {isClient && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigate('/client');
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Home className="w-4 h-4 text-amber-400" />
                          <span>{t('nav.dashboard', 'Client Dashboard')}</span>
                        </button>
                      )}

                      {isTradesperson && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            navigate('/tradesperson');
                          }}
                          className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Briefcase className="w-4 h-4 text-amber-400" />
                          <span>Tradesperson Job Board</span>
                        </button>
                      )}

                      <div className="border-t border-stone-800 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          navigate('/client?tab=profile');
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Heart className="w-4 h-4 text-amber-400" />
                        <span>My Favorites &amp; Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          navigate('/client?tab=subscriptions');
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs font-medium text-stone-200 hover:bg-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Bell className="w-4 h-4 text-amber-400" />
                        <span>Price Drop Alerts</span>
                      </button>

                      <div className="border-t border-stone-800 my-1"></div>
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          logout();
                          navigate('/');
                        }}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-red-400 hover:bg-stone-800/80 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{t('nav.signOut', 'Sign Out')}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : showSignInBtn ? (
                <button
                  type="button"
                  onClick={openLoginModal}
                  style={{
                    backgroundColor: 'var(--theme-btn-bg, #d97706)',
                    color: 'var(--theme-btn-text, #0c0a09)',
                    borderRadius: 'var(--theme-radius, 8px)'
                  }}
                  className="btn-luxury h-9 font-semibold px-3.5 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-md"
                >
                  {signInLabel}
                </button>
              ) : null}
            </div>

            {/* Mobile & Tablet Controls (< xl) */}
            <div className="relative z-20 xl:hidden flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleThemeMode}
                title={isLightMode ? t('common.darkMode', 'Switch to Dark Mode') : t('common.lightMode', 'Switch to Light Mode')}
                aria-label={isLightMode ? t('common.darkMode', 'Switch to Dark Mode') : t('common.lightMode', 'Switch to Light Mode')}
                className="h-9 w-9 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-300 border border-stone-700 flex items-center justify-center cursor-pointer"
              >
                {isLightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              {showCurrencyBtn && <CurrencySwitcher variant="dark" compact />}
              <NotificationBell navigate={navigate} variant="dark" />
              {showListPropBtn && (
                <button
                  type="button"
                  onClick={() => navigate(listPropLink)}
                  className="hidden md:inline-flex items-center gap-1.5 h-9 border border-amber-500/50 bg-amber-500/10 text-amber-300 px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{listPropLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="text-stone-300 hover:text-white p-2 focus:outline-none cursor-pointer rounded-lg hover:bg-stone-900 transition-colors"
                aria-label="Toggle Navigation Menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Responsive Navigation Drawer (< xl) */}
        {mobileMenuOpen && (
          <div className="xl:hidden bg-stone-950 border-b border-stone-800 px-4 pt-3 pb-6 space-y-4 animate-slide-up max-h-[82vh] overflow-y-auto shadow-2xl">
            <div className="space-y-1">
              {menuItems.map(item => {
                const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                const isExpanded = expandedMobileMenuId === item.id;
                const isActive = item.link === '/' ? currentPath === '/' : currentPath.startsWith(item.link);

                return (
                  <div key={item.id} className="rounded-lg overflow-hidden">
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => navigate(item.link)}
                        className={`flex-1 text-left px-3 py-2.5 hover:bg-stone-900 rounded-lg font-medium cursor-pointer transition-colors text-sm ${
                          isActive ? 'text-amber-400 font-semibold' : 'text-stone-200'
                        }`}
                      >
                        {translateMenuLabel(item.link, item.label)}
                      </button>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => setExpandedMobileMenuId(isExpanded ? null : item.id)}
                          aria-label={`Toggle ${item.label} submenu`}
                          className="p-2.5 text-stone-400 hover:text-amber-300 cursor-pointer rounded-lg hover:bg-stone-900 transition-colors"
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-amber-400' : ''}`} />
                        </button>
                      )}
                    </div>
                    {hasChildren && isExpanded && (
                      <div className="ml-3 pl-3 border-l border-stone-800 space-y-1 py-1">
                        {item.children!.map((child, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => navigate(child.link)}
                            className="w-full text-left px-3 py-2 text-xs text-stone-300 hover:text-amber-300 hover:bg-stone-900/80 rounded-lg transition-colors cursor-pointer"
                          >
                            <div className="font-medium">{child.label}</div>
                            {child.description && (
                              <div className="text-[10px] text-stone-500">{child.description}</div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {navPages.map(pg => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => navigate(`/p/${pg.slug}`)}
                  className={`w-full text-left px-3 py-2.5 hover:bg-stone-900 rounded-lg font-medium cursor-pointer transition-colors text-sm ${
                    currentPath === `/p/${pg.slug}` ? 'text-amber-400 font-semibold' : 'text-stone-200'
                  }`}
                >
                  {pg.title}
                </button>
              ))}

              {showListPropBtn && (
                <button
                  type="button"
                  onClick={() => navigate(listPropLink)}
                  className="w-full text-left px-3 py-2.5 text-amber-300 font-semibold hover:bg-stone-900 rounded-lg cursor-pointer transition-colors text-sm flex items-center gap-2"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{listPropLabel}</span>
                </button>
              )}
            </div>

            <div className={`grid gap-2 pt-3 border-t border-stone-800 text-xs ${showLanguageBtn ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {showLanguageBtn && (
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  aria-label="Language"
                  className="bg-stone-900 border border-stone-700 text-stone-200 rounded-lg px-2.5 py-2"
                >
                  {availableLangs.map(tr => (
                    <option key={tr.code} value={tr.code}>{tr.nativeName}</option>
                  ))}
                </select>
              )}
              <select
                value={selectedUnit}
                onChange={(e) => setSelectedUnit(e.target.value as UnitSystem)}
                aria-label="Measurement Unit"
                className="bg-stone-900 border border-stone-700 text-stone-200 rounded-lg px-2.5 py-2"
              >
                {measurementUnits.map(u => (
                  <option key={u.id} value={u.id}>Area: {u.short || u.label}</option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-stone-800">
              {user ? (
                <div className="space-y-2">
                  <div className="px-3 py-1 text-xs text-stone-400">
                    Signed in as <span className="text-white font-medium">{user.name}</span> ({user.role})
                  </div>
                  {isAdminDashboardEligible && (
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="w-full bg-stone-800 text-amber-300 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                    >
                      Admin Dashboard
                    </button>
                  )}
                  {(isAgent || isStaff) && (
                    <button
                      type="button"
                      onClick={() => navigate('/agent')}
                      className="w-full bg-stone-800 text-amber-300 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                    >
                      Agent Workspace
                    </button>
                  )}
                  {(isEmployee || isStaff) && (
                    <button
                      type="button"
                      onClick={() => navigate('/employee')}
                      className="w-full bg-stone-800 text-amber-300 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                    >
                      Employee Portal
                    </button>
                  )}
                  {isClient && (
                    <button
                      type="button"
                      onClick={() => navigate('/client')}
                      className="w-full bg-stone-800 text-amber-300 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                    >
                      {t('nav.dashboard', 'Client Dashboard')}
                    </button>
                  )}
                  {isTradesperson && (
                    <button
                      type="button"
                      onClick={() => navigate('/tradesperson')}
                      className="w-full bg-stone-800 text-amber-300 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                    >
                      Tradesperson Job Board
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/client?tab=profile');
                    }}
                    className="w-full bg-stone-800 text-stone-100 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                  >
                    My Favorites &amp; Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/client?tab=subscriptions');
                    }}
                    className="w-full bg-stone-800 text-stone-100 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer"
                  >
                    Price Drop Alerts
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/');
                    }}
                    className="w-full text-red-400 px-3 py-2 text-sm text-left hover:bg-stone-900 rounded-lg cursor-pointer"
                  >
                    {t('nav.signOut', 'Sign Out')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openLoginModal();
                  }}
                  className="w-full btn-luxury bg-amber-600 text-stone-950 py-3 rounded-xl font-semibold text-center text-xs cursor-pointer shadow-lg"
                >
                  {signInLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
};
