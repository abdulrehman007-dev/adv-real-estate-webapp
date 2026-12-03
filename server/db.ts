import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type {
  CompanySettings,
  User,
  RoleDefinition,
  Property,
  InquiryLead,
  ViewingAppointment,
  NotificationLog,
  InAppNotification,
  NotificationTemplate,
  HrmEmployee,
  HrmAttendanceRecord,
  HrmLeaveRecord,
  HrmPerformanceReview,
  HrmPayrollSheet,
  PayrollAuditLogEntry,
  EmployeePropertyGoal,
  FinanceDeal,
  FinanceExpense,
  DynamicPropertyCategory,
  DynamicMeasurementUnit,
  ExpenseCategoryDef,
  CustomizerSettings,
  CustomizerHeaderConfig,
  CustomizerFooterConfig,
  CustomizerRevision,
  HeroSlideAnalytics,
  HeroSlideDailyBucket,
  ThemeConfigurations,
  ThemePaletteConfig,
  DynamicPage,
  BlogPost,
  MediaLibraryItem,
  TranslationDictionary,
  ExchangeRatesCache,
  CurrencyDefinition,
  Tradesperson,
  ServiceJob,
  AuditLog,
  ErrorLogEntry,
  RbacModule,
  RbacAction,
  PropertyPriceAlert,
  ConciergeRequest
} from '../src/types/index.ts';
import { DEFAULT_TRANSLATIONS } from '../src/lib/i18n.ts';

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'database.json');
const BACKUPS_DIR = path.join(DB_DIR, 'backups');

export const ALL_MODULES: RbacModule[] = [
  'properties', 'agents', 'clients', 'leads', 'crm', 'hrm', 'finance', 'reports',
  'customizer', 'pages', 'media', 'blog', 'settings', 'integrations', 'users',
  'marketing', 'notifications', 'services'
];

export const ALL_ACTIONS: RbacAction[] = [
  'create', 'read', 'update', 'delete', 'export', 'approve', 'publish', 'assign', 'manage'
];

export const DEFAULT_CURRENCIES: CurrencyDefinition[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US', enabled: true, decimals: 0 },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB', enabled: true, decimals: 0 },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'de-DE', enabled: true, decimals: 0 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', locale: 'en-AE', enabled: true, decimals: 0 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR ', locale: 'en-SA', enabled: true, decimals: 0 },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'PKR ', locale: 'en-PK', enabled: true, decimals: 0 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', locale: 'en-CA', enabled: true, decimals: 0 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU', enabled: true, decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', locale: 'de-CH', enabled: true, decimals: 0 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', locale: 'en-SG', enabled: true, decimals: 0 }
];

export const DEFAULT_EXCHANGE_RATES: ExchangeRatesCache = {
  baseCurrency: 'USD',
  rates: {
    USD: 1,
    GBP: 0.79,
    EUR: 0.92,
    AED: 3.6725,
    SAR: 3.75,
    PKR: 278.5,
    CAD: 1.38,
    AUD: 1.53,
    CHF: 0.88,
    SGD: 1.34
  },
  lastUpdated: new Date().toISOString(),
  provider: 'open-er-api',
  status: 'cached_fallback'
};

export const DEFAULT_LIGHT_PALETTE: ThemePaletteConfig = {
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

export const DEFAULT_DARK_PALETTE: ThemePaletteConfig = {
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

export const DEFAULT_THEMES: ThemeConfigurations = {
  public: { ...DEFAULT_LIGHT_PALETTE },
  client: { ...DEFAULT_LIGHT_PALETTE },
  agent: { ...DEFAULT_LIGHT_PALETTE },
  employee: { ...DEFAULT_LIGHT_PALETTE },
  admin: { ...DEFAULT_DARK_PALETTE },
  superadmin: { ...DEFAULT_DARK_PALETTE }
};

export const DEFAULT_PROPERTY_CATEGORIES: DynamicPropertyCategory[] = [
  { id: 'residential', label: 'Residential Properties', shortLabel: 'Residential', description: 'Primary residences and family estates' },
  { id: 'commercial', label: 'Commercial Properties', shortLabel: 'Commercial', description: 'Institutional buildings and mixed-use towers' },
  { id: 'apartment', label: 'Apartments & Flats', shortLabel: 'Apartments', description: 'Urban penthouses, lofts, and city residences' },
  { id: 'house_villa', label: 'Houses & Villas', shortLabel: 'Houses & Villas', description: 'Detached architectural villas and coastal manors' },
  { id: 'land_plot', label: 'Land & Plots', shortLabel: 'Land & Plots', description: 'Vineyards, islands, and development parcels' },
  { id: 'rental', label: 'Rental Properties', shortLabel: 'Rentals', description: 'Executive residences and seasonal leases' },
  { id: 'luxury', label: 'Luxury Properties', shortLabel: 'Luxury', description: 'Ultra-prime trophy estates and penthouses' },
  { id: 'office_retail', label: 'Offices & Retail', shortLabel: 'Offices & Retail', description: 'Grade-A corporate suites and flagship retail' },
  { id: 'industrial', label: 'Industrial Properties', shortLabel: 'Industrial', description: 'Logistics hubs, warehouses, and tech parks' },
  { id: 'international_investment', label: 'International Investment', shortLabel: 'Intl Investment', description: 'Cross-border yield and residency portfolios' }
];

export const DEFAULT_MEASUREMENT_UNITS: DynamicMeasurementUnit[] = [
  { id: 'sqm', label: 'Square Metres (m²)', short: 'm²', toSqmFactor: 1 },
  { id: 'sqft', label: 'Square Feet (sq ft)', short: 'sq ft', toSqmFactor: 0.092903 },
  { id: 'acres', label: 'Acres', short: 'acres', toSqmFactor: 4046.86 },
  { id: 'hectares', label: 'Hectares (ha)', short: 'ha', toSqmFactor: 10000 }
];

export const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategoryDef[] = [
  { id: 'marketing', label: 'Marketing & Promotion', color: '#d97706' },
  { id: 'office', label: 'Office & Operations', color: '#2563eb' },
  { id: 'payroll', label: 'Payroll & Commissions', color: '#059669' },
  { id: 'maintenance', label: 'Property Maintenance', color: '#7c3aed' },
  { id: 'legal', label: 'Legal & Compliance', color: '#dc2626' },
  { id: 'other', label: 'Miscellaneous', color: '#57534e' }
];

export const DEFAULT_HEADER_CONFIG: CustomizerHeaderConfig = {
  showLogoImage: true,
  showBrandText: true,
  logoHeightPx: 40,
  showListPropertyButton: true,
  listPropertyLabel: 'List Property',
  listPropertyLink: '/submit-property',
  showSignInButton: true,
  signInLabel: 'Sign In',
  announcementLinkLabel: 'Explore Collection'
};

export const DEFAULT_FOOTER_CONFIG: CustomizerFooterConfig = {
  visible: true,
  sectorsHeading: 'Global Sectors',
  companyHeading: 'Company & Legal',
  contactHeading: 'Corporate Contact',
  showLicenseInfo: true,
  showSocialLinks: true,
  showWhatsappButton: true,
  whatsappButtonLabel: 'WhatsApp Advisory',
  sectorsLinks: [
    { id: 'fsec-1', label: 'Residential Villas & Houses', link: '/properties?category=house_villa', visible: true },
    { id: 'fsec-2', label: 'Penthouses & Apartments', link: '/properties?category=apartment', visible: true },
    { id: 'fsec-3', label: 'Commercial & Offices', link: '/properties?category=commercial', visible: true },
    { id: 'fsec-4', label: 'Land & Development Plots', link: '/properties?category=land_plot', visible: true },
    { id: 'fsec-5', label: 'Interactive Map Search', link: '/map', visible: true }
  ],
  companyLinks: [
    { id: 'fcomp-1', label: 'About Our Brokerage', link: '/about', visible: true },
    { id: 'fcomp-2', label: 'Our Global Advisors', link: '/agents', visible: true },
    { id: 'fcomp-3', label: 'Property Services & Trades', link: '/services', visible: true },
    { id: 'fcomp-4', label: 'Market Journal & Insights', link: '/blog', visible: true },
    { id: 'fcomp-5', label: 'Careers & Partnerships', link: '/careers', visible: true },
    { id: 'fcomp-6', label: 'List Your Property', link: '/submit-property', visible: true }
  ],
  legalLinks: [
    { id: 'fleg-1', label: 'Privacy Policy', link: '/privacy-policy', visible: true },
    { id: 'fleg-2', label: 'Terms & Conditions', link: '/terms-and-conditions', visible: true },
    { id: 'fleg-3', label: 'Contact Us', link: '/contact', visible: true }
  ]
};

export interface DatabaseSchema {
  companySettings: CompanySettings;
  exchangeRates: ExchangeRatesCache;
  users: Array<User & { passwordHash: string }>;
  roles: RoleDefinition[];
  properties: Property[];
  inquiries: InquiryLead[];
  appointments: ViewingAppointment[];
  notificationLogs: NotificationLog[];
  notifications: InAppNotification[];
  notificationTemplates: NotificationTemplate[];
  hrmEmployees: HrmEmployee[];
  hrmAttendance: HrmAttendanceRecord[];
  hrmLeaveRecords: HrmLeaveRecord[];
  hrmPerformanceReviews: HrmPerformanceReview[];
  hrmPayrollSheets?: HrmPayrollSheet[];
  payrollAuditLogs?: PayrollAuditLogEntry[];
  employeeGoals?: EmployeePropertyGoal[];
  financeDeals: FinanceDeal[];
  financeExpenses: FinanceExpense[];
  customizerSettings: CustomizerSettings;
  customizerRevisions: CustomizerRevision[];
  heroSlideAnalytics?: Record<string, HeroSlideAnalytics>;
  heroSlideTrends?: Record<string, HeroSlideDailyBucket>;
  dynamicPages: DynamicPage[];
  blogPosts: BlogPost[];
  mediaLibrary: MediaLibraryItem[];
  translations: TranslationDictionary[];
  tradespersons: Tradesperson[];
  serviceJobs: ServiceJob[];
  priceAlerts?: PropertyPriceAlert[];
  conciergeRequests?: ConciergeRequest[];
  auditLogs: AuditLog[];
  errorLogs: ErrorLogEntry[];
}

export const DEFAULT_ROLES: RoleDefinition[] = [
  {
    id: 'role-super-admin',
    name: 'Super Admin',
    description: 'Unrestricted full platform control, configuration, user management, and security administration.',
    isSystem: true,
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'superadmin',
    assignedPages: ['*'],
    permissions: ALL_MODULES.map(m => ({ module: m, actions: [...ALL_ACTIONS] }))
  },
  {
    id: 'role-admin',
    name: 'Admin',
    description: 'Day-to-day operations manager with access to listings, CRM, services, and HR administration.',
    isSystem: true,
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'admin',
    assignedPages: ['*'],
    permissions: [
      { module: 'properties', actions: ['create', 'read', 'update', 'delete', 'approve', 'publish', 'assign', 'export'] },
      { module: 'agents', actions: ['create', 'read', 'update', 'assign'] },
      { module: 'clients', actions: ['create', 'read', 'update', 'export'] },
      { module: 'leads', actions: ['create', 'read', 'update', 'delete', 'assign', 'export'] },
      { module: 'crm', actions: ['create', 'read', 'update', 'delete', 'assign', 'export'] },
      { module: 'hrm', actions: ['create', 'read', 'update', 'delete', 'approve', 'export'] },
      { module: 'finance', actions: ['create', 'read', 'update', 'export'] },
      { module: 'reports', actions: ['read', 'export'] },
      { module: 'customizer', actions: ['read', 'update', 'publish'] },
      { module: 'pages', actions: ['create', 'read', 'update', 'publish'] },
      { module: 'media', actions: ['create', 'read', 'update', 'delete'] },
      { module: 'blog', actions: ['create', 'read', 'update', 'publish', 'delete'] },
      { module: 'users', actions: ['read', 'update'] },
      { module: 'services', actions: ['create', 'read', 'update', 'assign', 'manage'] },
      { module: 'notifications', actions: ['read', 'update'] },
      { module: 'settings', actions: ['read', 'update'] },
      { module: 'integrations', actions: ['read'] }
    ]
  },
  {
    id: 'role-sales-agent',
    name: 'Sales Agent',
    description: 'Manages assigned properties, inquiries, viewing appointments, client communications, and deals.',
    isSystem: true,
    isActive: true,
    dataScope: 'assigned',
    dashboardAccess: 'agent',
    assignedPages: ['/agent', '/properties', '/map'],
    permissions: [
      { module: 'properties', actions: ['create', 'read', 'update'] },
      { module: 'leads', actions: ['create', 'read', 'update'] },
      { module: 'crm', actions: ['create', 'read', 'update'] },
      { module: 'clients', actions: ['read', 'update'] },
      { module: 'finance', actions: ['create', 'read'] },
      { module: 'reports', actions: ['read'] },
      { module: 'media', actions: ['create', 'read'] },
      { module: 'notifications', actions: ['read'] },
      { module: 'services', actions: ['read'] }
    ]
  },
  {
    id: 'role-manager',
    name: 'Manager',
    description: 'Oversees agent performance, listing quality, CRM pipelines, and operations reports.',
    isSystem: true,
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'admin',
    assignedPages: ['*'],
    permissions: [
      { module: 'properties', actions: ['create', 'read', 'update', 'approve', 'publish', 'assign', 'export'] },
      { module: 'agents', actions: ['read', 'update', 'assign'] },
      { module: 'clients', actions: ['read', 'update'] },
      { module: 'leads', actions: ['create', 'read', 'update', 'assign', 'export'] },
      { module: 'crm', actions: ['create', 'read', 'update', 'assign', 'export'] },
      { module: 'hrm', actions: ['read', 'update', 'approve'] },
      { module: 'finance', actions: ['read', 'export'] },
      { module: 'reports', actions: ['read', 'export'] },
      { module: 'media', actions: ['create', 'read'] },
      { module: 'notifications', actions: ['read'] },
      { module: 'services', actions: ['create', 'read', 'update', 'assign'] }
    ]
  },
  {
    id: 'role-employee',
    name: 'Employee',
    description: 'Internal staff member with access to assigned operations, HR attendance, and internal directory.',
    isSystem: true,
    isActive: true,
    dataScope: 'department',
    dashboardAccess: 'employee',
    assignedPages: ['/employee', '/properties'],
    permissions: [
      { module: 'properties', actions: ['read'] },
      { module: 'hrm', actions: ['read'] },
      { module: 'media', actions: ['read'] },
      { module: 'notifications', actions: ['read'] }
    ]
  },
  {
    id: 'role-web-developer',
    name: 'Web Developer',
    description: 'Manages website customizer, dynamic pages, theme, integrations, and technical settings.',
    isSystem: true,
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'admin',
    assignedPages: ['/admin'],
    permissions: [
      { module: 'customizer', actions: ['create', 'read', 'update', 'publish', 'manage'] },
      { module: 'pages', actions: ['create', 'read', 'update', 'delete', 'publish', 'manage'] },
      { module: 'media', actions: ['create', 'read', 'update', 'delete'] },
      { module: 'blog', actions: ['create', 'read', 'update', 'publish'] },
      { module: 'settings', actions: ['read', 'update', 'manage'] },
      { module: 'integrations', actions: ['read', 'update', 'manage'] },
      { module: 'properties', actions: ['read'] }
    ]
  },
  {
    id: 'role-marketer',
    name: 'Marketer',
    description: 'Manages featured listings, visual customizer, blog, banner campaigns, and lead acquisition.',
    isSystem: true,
    isActive: true,
    dataScope: 'all',
    dashboardAccess: 'admin',
    assignedPages: ['/admin'],
    permissions: [
      { module: 'properties', actions: ['read', 'update'] },
      { module: 'leads', actions: ['read', 'export'] },
      { module: 'crm', actions: ['read', 'export'] },
      { module: 'marketing', actions: ['create', 'read', 'update', 'publish'] },
      { module: 'blog', actions: ['create', 'read', 'update', 'publish'] },
      { module: 'pages', actions: ['read', 'update'] },
      { module: 'media', actions: ['create', 'read', 'update'] },
      { module: 'customizer', actions: ['read', 'update'] },
      { module: 'reports', actions: ['read'] }
    ]
  },
  {
    id: 'role-client',
    name: 'Client / Property Owner',
    description: 'Submits private property listings for review, saves properties, books viewings, and tracks inquiries.',
    isSystem: true,
    isActive: true,
    dataScope: 'own',
    dashboardAccess: 'client',
    assignedPages: ['/client', '/submit-property'],
    permissions: [
      { module: 'properties', actions: ['create', 'read', 'update'] },
      { module: 'notifications', actions: ['read'] }
    ]
  },
  {
    id: 'role-tradesperson',
    name: 'Tradesperson',
    description: 'Licensed service contractor viewing available jobs, submitting quotes, and updating status.',
    isSystem: true,
    isActive: true,
    dataScope: 'assigned',
    dashboardAccess: 'public',
    assignedPages: ['/tradesperson'],
    permissions: [
      { module: 'services', actions: ['read', 'update'] },
      { module: 'notifications', actions: ['read'] }
    ]
  }
];

export const INITIAL_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'Real Estate Web App',
  brandTagline: 'Exceptional Living & Global Property Investments',
  logoText: 'Real Estate Web App',
  logoUrl: '',
  phone: '+61 400 000 000',
  whatsappNumber: '+61400000000',
  email: 'info@example.com',
  websiteUrl: 'https://example.com',
  officeAddress: '100 Example Street, Perth WA 6000',
  isDemoContact: true,
  countriesServed: ['Australia', 'United Kingdom', 'United States', 'United Arab Emirates', 'Saudi Arabia', 'Pakistan', 'Canada', 'Switzerland'],
  regionsServed: ['Western Australia', 'New South Wales', 'Greater London', 'Dubai Marina', 'Manhattan', 'Zurich Canton'],
  defaultCurrency: 'USD',
  currencySymbol: '$',
  supportedCurrencies: DEFAULT_CURRENCIES,
  exchangeRateProvider: 'open-er-api',
  enabledTransactionTypes: ['sale', 'rent', 'lease', 'investment'],
  measurementUnit: 'sqm',
  propertyCategories: DEFAULT_PROPERTY_CATEGORIES,
  measurementUnits: DEFAULT_MEASUREMENT_UNITS,
  expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
  timezone: 'Australia/Perth',
  dateFormat: 'DD MMM YYYY',
  language: 'en',
  supportedLanguages: ['en', 'ur', 'ar', 'fr', 'es'],
  socialLinks: {
    facebook: 'https://facebook.com/example',
    instagram: 'https://instagram.com/example',
    linkedin: 'https://linkedin.com/company/example',
    twitter: 'https://twitter.com/example'
  },
  companyDescription: 'Premier international luxury real estate advisory and development brokerage, offering discerning clients prime residential estates, penthouses, commercial assets, and master-planned land portfolios.',
  registrationNumber: 'REG-982410-DEMO',
  taxNumber: 'TAX-AU-49120-DEMO',
  licenseNumber: 'RE-LIC-2026-0041',
  primaryColor: '#171717',
  secondaryColor: '#fbf8f0',
  accentGold: '#c18941',
  fontHeading: 'Playfair Display',
  fontBody: 'Plus Jakarta Sans',
  themeStyle: 'luxury-classic',
  googleMapsApiKey: '',
  googleMapsConfigured: false,
  cartoApiKey: '',
  emailSmtpConfigured: false,
  smtpSettings: {
    host: '',
    port: 587,
    secure: false,
    user: '',
    fromEmail: '',
    fromName: '',
    hasPassword: false
  },
  whatsappApiConfigured: false,
  whatsappSettings: {
    phoneNumberId: '',
    businessAccountId: '',
    hasToken: false
  },
  storageProvider: 'local',
  listWithUsEnabled: true,
  tradersEnabled: true,
  securitySettings: {
    rateLimitEnabled: true,
    maxLoginAttempts: 25,
    sessionTimeoutHours: 168,
    enforceStrongPasswords: true
  },
  setupWizardCompleted: false
};

export const INITIAL_CUSTOMIZER_SETTINGS: CustomizerSettings = {
  brandName: 'Real Estate Web App',
  logoText: 'Real Estate Web App',
  logoUrl: '',
  tagline: 'The Definitive Global Property Portfolio',
  primaryColor: '#171717',
  secondaryColor: '#fbf8f0',
  accentGold: '#c18941',
  fontHeading: 'Playfair Display',
  fontBody: 'Plus Jakarta Sans',
  announcementBar: {
    enabled: true,
    text: 'Private Treaty Portfolio 2026: Exclusive Global Residences Now Available for Confidential Viewings',
    linkUrl: '/properties?category=sale'
  },
  heroSlider: [
    {
      id: 'slide-1',
      imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=2000&q=85',
      title: 'Architectural Grandeur by the Ocean',
      subtitle: 'Award-winning coastal residence with bespoke infinity terrace and uninterrupted ocean horizon views.',
      buttonText: 'Explore Residence',
      buttonLink: '/properties/prop-1',
      secondaryButtonText: 'View All Properties',
      secondaryButtonLink: '/properties',
      order: 1,
      active: true
    },
    {
      id: 'slide-2',
      imageUrl: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2000&q=85',
      title: 'Sky Penthouse with Panoramic City Skyline',
      subtitle: 'Triple-aspect duplex featuring marble gallery halls, private elevator lobby, and 360-degree vistas.',
      buttonText: 'View Penthouse',
      buttonLink: '/properties/prop-2',
      secondaryButtonText: 'Rentals Collection',
      secondaryButtonLink: '/properties?category=rent',
      order: 2,
      active: true
    },
    {
      id: 'slide-3',
      imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=2000&q=85',
      title: 'Historic Country Estate & Vineyards',
      subtitle: 'Secluded 45-hectare private sanctuary with restored heritage manor house and equestrian facilities.',
      buttonText: 'Discover Estate',
      buttonLink: '/properties/prop-3',
      secondaryButtonText: 'Land Opportunities',
      secondaryButtonLink: '/properties?category=land',
      order: 3,
      active: true
    }
  ],
  sliderSpeed: 6,
  sliderAutoPlay: true,
  sliderTransition: 'fade',
  showCurrencySelector: true,
  showLanguageSelector: true,
  testimonials: [
    {
      id: 'test-1',
      quote:
        'Seamless cross-border acquisition from initial private viewing to escrow settlement, with multi-currency clarity throughout.',
      author: 'Henrik Lindqvist',
      role: 'Managing Principal, Private Family Office',
      location: 'Zurich & London',
      rating: 5,
      active: true,
      order: 1
    },
    {
      id: 'test-2',
      quote:
        'Their discreet private-treaty representation secured qualified institutional buyers within three weeks without public exposure.',
      author: 'Nadia Al-Mansoor',
      role: 'Director, Commercial Portfolio Holdings',
      location: 'Dubai & Singapore',
      rating: 5,
      active: true,
      order: 2
    },
    {
      id: 'test-3',
      quote:
        'From structural due diligence to turnkey interior renovation, every contractor and advisor operated with complete precision.',
      author: 'Claire & Marcus Vance',
      role: 'Waterfront Residence Owners',
      location: 'Perth & Sydney',
      rating: 5,
      active: true,
      order: 3
    }
  ],
  floatingWhatsApp: {
    added: false,
    enabled: true,
    phoneNumber: '',
    buttonLabel: 'WhatsApp Advisor',
    prefilledMessage: 'Hello, I would like private advisory regarding your property portfolio.',
    position: 'bottom-right',
    style: 'pill',
    accentColor: '#16a34a'
  },
  navMenuItems: [
    { id: 'nav-home', label: 'Home', link: '/', visible: true },
    {
      id: 'nav-properties',
      label: 'Properties',
      link: '/properties',
      visible: true,
      children: [
        { label: 'All Global Properties', link: '/properties?category=all', description: 'Complete worldwide property portfolio' },
        { label: 'Residential & Villas', link: '/properties?category=house_villa', description: 'Architectural houses and waterfront villas' },
        { label: 'Apartments & Penthouses', link: '/properties?category=apartment', description: 'Urban residences and sky penthouses' },
        { label: 'Commercial & Offices', link: '/properties?category=commercial', description: 'Grade-A towers, offices, and retail' },
        { label: 'Land & Plots', link: '/properties?category=land_plot', description: 'Prime development plots and estates' },
        { label: 'International Investment', link: '/properties?category=international_investment', description: 'High-yield cross-border holdings' }
      ]
    },
    { id: 'nav-agents', label: 'Agents', link: '/agents', visible: true },
    { id: 'nav-map', label: 'Map', link: '/map', visible: true },
    { id: 'nav-services', label: 'Services', link: '/services', visible: true },
    { id: 'nav-blog', label: 'Journal', link: '/blog', visible: true },
    { id: 'nav-about', label: 'About', link: '/about', visible: true },
    { id: 'nav-contact', label: 'Contact', link: '/contact', visible: true }
  ],
  sectionsOrder: [
    { id: 'sec-hero', label: 'Hero Showcase Slider', visible: true, order: 1 },
    { id: 'sec-search', label: 'Global Property Search Bar', visible: true, order: 2 },
    { id: 'sec-curated', label: 'Curated Premier Portfolio', visible: true, order: 3, heading: 'Curated Premier Portfolio', subheading: 'Selected architectural estates and investment mandates across key global hubs.' },
    { id: 'sec-categories', label: 'Browse by Property Category', visible: true, order: 4, heading: 'Global Portfolio Categories', subheading: 'Explore residential, commercial, luxury, industrial, and international assets.' },
    { id: 'sec-services', label: 'Tradesperson & Construction Services', visible: true, order: 5, heading: 'Architectural & Estate Services', subheading: 'Accredited builders, smart-home engineers, and private estate care.' },
    { id: 'sec-valuation', label: 'Property Valuation & Submission CTA', visible: true, order: 6, heading: 'Entrust Your Property to Global Advisors', subheading: 'Request a confidential appraisal or submit your asset directly to our private portfolio.', buttonText: 'Submit Property', buttonLink: '/submit-property' },
    { id: 'sec-testimonials', label: 'Client Reviews', visible: true, order: 7, heading: 'Client Reviews', subheading: 'Verified experiences from private buyers, sellers, and international family offices.' }
  ],
  themes: DEFAULT_THEMES,
  propertyCategories: [
    { id: 'residential', label: 'Residential', description: 'Refined family homes and urban residences', visible: true },
    { id: 'commercial', label: 'Commercial', description: 'Institutional towers and investment hubs', visible: true },
    { id: 'apartment', label: 'Apartments & Flats', description: 'Sky penthouses and boutique residences', visible: true },
    { id: 'house_villa', label: 'Houses & Villas', description: 'Oceanfront villas and architectural manors', visible: true },
    { id: 'land_plot', label: 'Land & Plots', description: 'Development acreage and private islands', visible: true },
    { id: 'rental', label: 'Rental Properties', description: 'Executive residences and corporate leases', visible: true },
    { id: 'luxury', label: 'Luxury Collection', description: 'Trophy estates and private treaty listings', visible: true },
    { id: 'office_retail', label: 'Offices & Retail', description: 'Flagship retail and Grade-A workspaces', visible: true },
    { id: 'industrial', label: 'Industrial', description: 'Logistics hubs and industrial facilities', visible: true },
    { id: 'international_investment', label: 'International Investment', description: 'Cross-border yield and golden-visa assets', visible: true }
  ],
  footerText: 'An international real estate brokerage delivering bespoke advisory, acquisitions, leasing, and asset services across premier worldwide markets.',
  copyrightText: '© 2026 Real Estate Web App. All rights reserved.',
  headerConfig: DEFAULT_HEADER_CONFIG,
  footerConfig: DEFAULT_FOOTER_CONFIG,
  seoTitle: 'Real Estate Web App | Luxury Estates & Global Property Portal',
  seoDescription: 'Discover premier worldwide luxury real estate, executive rentals, commercial assets, and development land.',
  seoKeywords: 'real estate, luxury villas, penthouse for sale, international properties, commercial assets',
  updatedAt: new Date().toISOString()
};

export function createDefaultDynamicPages(): DynamicPage[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'page-home', title: 'Home', slug: 'home', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 1, showHeader: true, showFooter: true, layout: 'full_width',
      isDefault: true, systemRoute: '/', seoTitle: 'Home | Global Real Estate Platform',
      seoDescription: 'International residential, luxury, commercial, and land property marketplace.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-about', title: 'About Us', slug: 'about', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 2, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/about', seoTitle: 'About Us | International Property Brokerage',
      seoDescription: 'Learn about our global brokerage leadership, advisory standards, and worldwide reach.',
      featuredImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
      sections: [
        {
          id: 'abt-hero', type: 'hero', order: 1,
          title: 'Global Real Estate Advisory Built on Discretion & Precision',
          subtitle: 'Connecting discerning buyers, family offices, and developers with architectural residences and institutional assets worldwide.',
          imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
          buttonText: 'Explore Portfolio', buttonLink: '/properties'
        },
        {
          id: 'abt-stats', type: 'stats_band', order: 2,
          title: 'International Footprint',
          items: [
            { id: 's1', title: 'Global Markets', value: '18+', description: 'Active advisory desks across EMEA, APAC & Americas' },
            { id: 's2', title: 'Asset Categories', value: '10', description: 'Residential, commercial, industrial & land divisions' },
            { id: 's3', title: 'Multi-Currency', value: '10+', description: 'Live FX conversion across global buyer currencies' },
            { id: 's4', title: 'Client Confidentiality', value: '100%', description: 'Private treaty & address-shielded mandate support' }
          ]
        },
        {
          id: 'abt-story', type: 'rich_text', order: 3,
          title: 'Our Philosophy & Governance',
          subtitle: 'Bespoke Representation Across Borders',
          content: 'Every mandate entrusted to our brokerage undergoes rigorous architectural, financial, and legal due diligence. From waterfront villas and heritage country estates to Grade-A commercial towers and logistics facilities, our specialists provide transparent valuation analytics, cross-border transaction coordination, and verified contractor support.'
        }
      ],
      createdAt: now, updatedAt: now
    },
    {
      id: 'page-contact', title: 'Contact Us', slug: 'contact', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 8, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/contact', seoTitle: 'Contact Us | Private Advisory Desk',
      seoDescription: 'Connect with our global real estate advisors and schedule private consultations.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-properties', title: 'Properties', slug: 'properties', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 3, showHeader: true, showFooter: true, layout: 'full_width',
      isDefault: true, systemRoute: '/properties', seoTitle: 'Global Properties | Browse All Listings',
      seoDescription: 'Browse international residential, commercial, land, rental, and luxury investment properties.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-property-details', title: 'Property Details', slug: 'property-details', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 4, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/properties/:slug', seoTitle: 'Property Dossier',
      seoDescription: 'Comprehensive property dossier, specifications, interactive map, and downloadable PDF brochure.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-services', title: 'Services', slug: 'services', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 5, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/services', seoTitle: 'Property Services & Verified Trades',
      seoDescription: 'Request architectural renovations, smart-home engineering, and estate maintenance.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-agents', title: 'Agents', slug: 'agents', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 6, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/agents', seoTitle: 'Our Global Advisors & Agents',
      seoDescription: 'Meet our accredited residential, commercial, and international investment advisors.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-agent-details', title: 'Agents Details', slug: 'agent-details', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 7, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/agents/:id', seoTitle: 'Advisor Profile',
      seoDescription: 'Advisor credentials, active listings, languages, and direct contact.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-blog', title: 'Blog', slug: 'blog', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 9, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/blog', seoTitle: 'Market Journal & Insights',
      seoDescription: 'Global real estate intelligence, architectural spotlights, and cross-border investment reports.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-blog-details', title: 'Blog Details', slug: 'blog-details', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 10, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/blog/:slug', seoTitle: 'Journal Article',
      seoDescription: 'Read full market commentary and architectural analyses.',
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-careers', title: 'Careers', slug: 'careers', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 11, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/careers', seoTitle: 'Careers & Advisory Partnerships',
      seoDescription: 'Join our global team of real estate partners, analysts, and property managers.',
      sections: [
        {
          id: 'car-hero', type: 'hero', order: 1,
          title: 'Build Your Career in International Real Estate',
          subtitle: 'We partner with top-decile sales advisors, commercial analysts, and client directors across major global cities.',
          imageUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80',
          buttonText: 'Contact Talent Desk', buttonLink: '/contact'
        },
        {
          id: 'car-roles', type: 'feature_cards', order: 2,
          title: 'Current Open Mandates',
          items: [
            { id: 'cr1', title: 'Senior Luxury Sales Partner', description: 'Lead private treaty residential mandates across waterfront and prime urban districts.' },
            { id: 'cr2', title: 'Commercial Capital Markets Analyst', description: 'Underwrite Grade-A office, retail, and industrial cross-border investment opportunities.' },
            { id: 'cr3', title: 'Private Client Concierge Coordinator', description: 'Coordinate confidential viewings, travel logistics, and multilingual owner reporting.' }
          ]
        }
      ],
      createdAt: now, updatedAt: now
    },
    {
      id: 'page-privacy', title: 'Privacy Policy', slug: 'privacy-policy', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 12, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/privacy-policy', seoTitle: 'Privacy Policy & Data Protection',
      seoDescription: 'How we protect client identity, inquiry records, and confidential property documentation.',
      sections: [
        {
          id: 'priv-text', type: 'rich_text', order: 1,
          title: 'Privacy Policy & Confidentiality Standards',
          subtitle: 'Effective 2026',
          content: 'We safeguard all personal identification details, financial records, property documentation, and inquiry correspondence in accordance with international data protection principles. Private property documents uploaded by clients or employees are stored outside public static access and require role-based authorization to retrieve. You may request export or deletion of your personal profile via our data protection desk.'
        }
      ],
      createdAt: now, updatedAt: now
    },
    {
      id: 'page-terms', title: 'Terms and Conditions', slug: 'terms-and-conditions', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 13, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/terms-and-conditions', seoTitle: 'Terms and Conditions',
      seoDescription: 'Platform terms of service, currency conversion disclaimer, and brokerage disclosures.',
      sections: [
        {
          id: 'terms-text', type: 'rich_text', order: 1,
          title: 'Terms of Service & Brokerage Disclosures',
          subtitle: 'Platform Governance',
          content: 'All property prices displayed in visitor-selected currencies are indicative conversions calculated from cached live exchange rates against the property listing original transaction currency. Final contracts, commissions, and escrow settlements are executed strictly in the original property transaction currency specified in formal agreements. Floor areas, land measurements, and specifications are provided for advisory guidance and subject to independent survey verification.'
        }
      ],
      createdAt: now, updatedAt: now
    },
    {
      id: 'page-map', title: 'Interactive Map', slug: 'map', status: 'published', visibility: 'public',
      showInNav: true, navOrder: 4, showHeader: true, showFooter: true, layout: 'full_width',
      isDefault: true, systemRoute: '/map', seoTitle: 'Interactive Property Map Search',
      seoDescription: 'Explore active residential, commercial, and land properties geographically on our interactive world map.',
      customConfig: {
        bannerEyebrow: 'Geospatial Discovery',
        bannerTitle: 'Interactive Property Map',
        bannerSubtitle: 'Filter and explore verified international holdings across prime cities and coastal districts.'
      },
      sections: [], createdAt: now, updatedAt: now
    },
    {
      id: 'page-submit-property', title: 'List Property', slug: 'submit-property', status: 'published', visibility: 'public',
      showInNav: false, navOrder: 14, showHeader: true, showFooter: true, layout: 'standard',
      isDefault: true, systemRoute: '/submit-property', seoTitle: 'List Your Property | Submit Mandate',
      seoDescription: 'Submit your residence, commercial asset, or land holding for bespoke international representation.',
      customConfig: {
        bannerEyebrow: 'Owner Mandate Intake',
        bannerTitle: 'List Your Property With Us',
        bannerSubtitle: 'Share architectural details and preferred pricing for confidential review and advisory onboarding.'
      },
      sections: [], createdAt: now, updatedAt: now
    }
  ];
}

export function createDefaultBlogPosts(): BlogPost[] {
  return [
    {
      id: 'blog-1',
      title: 'Cross-Border Luxury Acquisitions: Navigating Currency & Yield in 2026',
      slug: 'cross-border-luxury-acquisitions-2026',
      excerpt: 'How international family offices hedge multi-currency exposure while acquiring waterfront residences and Grade-A commercial hubs.',
      content: 'International capital flows into prime residential and institutional commercial real estate have accelerated across London, Dubai, Sydney, and New York. Sophisticated investors evaluate both underlying asset yield in the transaction currency and purchasing-power shifts across USD, GBP, EUR, and AED.\n\nOur advisory desks structure side-by-side diligence comparing net cap rates, property tax treaties, and long-term capital preservation across jurisdictions.',
      coverImage: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1600&q=80',
      category: 'Market Intelligence',
      tags: ['Investment', 'Currency', 'Global Markets'],
      authorId: 'usr-super-admin',
      authorName: 'Managing Director',
      status: 'published',
      publishedAt: '2026-03-10T09:00:00.000Z',
      updatedAt: '2026-03-10T09:00:00.000Z'
    },
    {
      id: 'blog-2',
      title: 'Architectural Sustainability in Coastal Trophy Estates',
      slug: 'architectural-sustainability-coastal-estates',
      excerpt: 'Solar microgrids, acoustic glazing, and travertine passive thermal engineering are redefining modern luxury construction.',
      content: 'Today’s coastal residences demand resilience alongside sculptural minimalism. Integrating Tesla Powerwall storage, triple-glazed low-emissivity facades, and rainwater filtration creates self-sufficient private sanctuaries without compromising architectural purity.',
      coverImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
      category: 'Architecture & Design',
      tags: ['Architecture', 'Sustainability', 'Coastal'],
      authorId: 'usr-agent-1',
      authorName: 'Victoria Montgomery',
      status: 'published',
      publishedAt: '2026-03-18T11:30:00.000Z',
      updatedAt: '2026-03-18T11:30:00.000Z'
    },
    {
      id: 'blog-3',
      title: 'Institutional Industrial & Logistics Hubs: The Quiet Yield Leader',
      slug: 'institutional-industrial-logistics-hubs-yield',
      excerpt: 'Why automated fulfillment campuses and urban last-mile facilities outperform traditional asset classes.',
      content: 'E-commerce automation and resilient regional supply chains have elevated Grade-A logistics and industrial estates into core portfolio allocations. Long WALE covenants and low vacancy continue to drive steady income growth.',
      coverImage: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80',
      category: 'Commercial Strategy',
      tags: ['Commercial', 'Industrial', 'Yield'],
      authorId: 'usr-agent-1',
      authorName: 'Victoria Montgomery',
      status: 'published',
      publishedAt: '2026-03-22T14:00:00.000Z',
      updatedAt: '2026-03-22T14:00:00.000Z'
    }
  ];
}

export function createDefaultNotificationTemplates(): NotificationTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl-lead', key: 'lead_inquiry', name: 'New Property Inquiry Confirmation',
      category: 'lead', subject: 'Confirmation: Your Inquiry Regarding {{propertyTitle}}',
      emailBody: 'Dear {{clientName}}, thank you for contacting {{companyName}}. An advisor has received your inquiry regarding {{propertyTitle}} and will reach out shortly.',
      whatsappBody: 'Hello {{clientName}}, thank you for inquiring about {{propertyTitle}} with {{companyName}}. Your advisor will connect with you shortly.',
      enabled: true, updatedAt: now
    },
    {
      id: 'tpl-approval', key: 'property_approved', name: 'Property Submission Approved',
      category: 'property_approval', subject: 'Listing Published: {{propertyTitle}} ({{refNumber}})',
      emailBody: 'Congratulations {{ownerName}}, your property {{propertyTitle}} has passed review and is now live on {{companyName}}.',
      whatsappBody: 'Good news {{ownerName}}! Your listing {{propertyTitle}} ({{refNumber}}) is now published.',
      enabled: true, updatedAt: now
    },
    {
      id: 'tpl-viewing', key: 'viewing_scheduled', name: 'Private Viewing Appointment Confirmation',
      category: 'viewing', subject: 'Viewing Confirmed: {{propertyTitle}} on {{date}}',
      emailBody: 'Dear {{clientName}}, your private viewing for {{propertyTitle}} is scheduled for {{date}} at {{time}} with {{agentName}}.',
      whatsappBody: 'Viewing Confirmed: {{propertyTitle}} on {{date}} at {{time}} with {{agentName}}.',
      enabled: true, updatedAt: now
    },
    {
      id: 'tpl-followup', key: 'lead_followup', name: 'Advisor Follow-Up Reminder',
      category: 'follow_up', subject: 'Follow-Up Reminder: {{leadName}} ({{propertyTitle}})',
      emailBody: 'Reminder: Scheduled follow-up for {{leadName}} regarding {{propertyTitle}}.',
      whatsappBody: 'Reminder: Follow up with {{leadName}} on {{propertyTitle}}.',
      enabled: true, updatedAt: now
    },
    {
      id: 'tpl-account', key: 'account_welcome', name: 'Account Registration Welcome',
      category: 'account', subject: 'Welcome to {{companyName}}',
      emailBody: 'Welcome {{userName}}, your {{role}} account on {{companyName}} is ready.',
      whatsappBody: 'Welcome to {{companyName}}, {{userName}}! Your account is active.',
      enabled: true, updatedAt: now
    }
  ];
}

export function createDefaultTranslations(): TranslationDictionary[] {
  return DEFAULT_TRANSLATIONS.map(dict => ({
    ...dict,
    entries: { ...dict.entries }
  }));
}

class DatabaseManager {
  private data: DatabaseSchema;
  private isLoaded = false;

  constructor() {
    this.data = this.loadOrInit();
  }

  private hydrateDatabase(parsed: any): DatabaseSchema {
    const seeded = this.generateInitialSeed();

    // Non-destructive hydration: preserve all existing records while backfilling newly introduced tables/fields
    const hydratedCompany: CompanySettings = {
      ...INITIAL_COMPANY_SETTINGS,
      ...(parsed.companySettings || {}),
      supportedCurrencies: parsed.companySettings?.supportedCurrencies?.length
        ? parsed.companySettings.supportedCurrencies
        : DEFAULT_CURRENCIES,
      enabledTransactionTypes: parsed.companySettings?.enabledTransactionTypes?.length
        ? parsed.companySettings.enabledTransactionTypes
        : INITIAL_COMPANY_SETTINGS.enabledTransactionTypes,
      propertyCategories: parsed.companySettings?.propertyCategories?.length
        ? parsed.companySettings.propertyCategories
        : DEFAULT_PROPERTY_CATEGORIES,
      measurementUnits: parsed.companySettings?.measurementUnits?.length
        ? parsed.companySettings.measurementUnits
        : DEFAULT_MEASUREMENT_UNITS,
      expenseCategories: parsed.companySettings?.expenseCategories?.length
        ? parsed.companySettings.expenseCategories
        : DEFAULT_EXPENSE_CATEGORIES,
      supportedLanguages: (() => {
        const defaultLangs = INITIAL_COMPANY_SETTINGS.supportedLanguages || ['en', 'ur', 'ar', 'fr', 'es'];
        const existingLangs: string[] = Array.isArray(parsed.companySettings?.supportedLanguages) && parsed.companySettings.supportedLanguages.length
          ? [...parsed.companySettings.supportedLanguages]
          : [...defaultLangs];
        if (!existingLangs.includes('ur')) {
          const enIdx = existingLangs.indexOf('en');
          existingLangs.splice(enIdx >= 0 ? enIdx + 1 : 0, 0, 'ur');
        }
        return existingLangs;
      })(),
      smtpSettings: {
        ...INITIAL_COMPANY_SETTINGS.smtpSettings,
        ...(parsed.companySettings?.smtpSettings || {})
      },
      whatsappSettings: {
        ...INITIAL_COMPANY_SETTINGS.whatsappSettings,
        ...(parsed.companySettings?.whatsappSettings || {})
      },
      listWithUsEnabled: parsed.companySettings?.listWithUsEnabled !== false,
      tradersEnabled: parsed.companySettings?.tradersEnabled !== false,
      securitySettings: {
        ...INITIAL_COMPANY_SETTINGS.securitySettings!,
        ...(parsed.companySettings?.securitySettings || {})
      }
    };

    const hydratedCustomizer: CustomizerSettings = {
      ...INITIAL_CUSTOMIZER_SETTINGS,
      ...(parsed.customizerSettings || {}),
      showCurrencySelector: parsed.customizerSettings?.showCurrencySelector ?? true,
      showLanguageSelector: parsed.customizerSettings?.showLanguageSelector ?? true,
      testimonials: Array.isArray(parsed.customizerSettings?.testimonials)
        ? parsed.customizerSettings.testimonials.map((t: any, idx: number) => ({
            ...t,
            rating: typeof t.rating === 'number' && t.rating >= 1 && t.rating <= 5 ? Math.round(t.rating) : 5,
            active: t.active !== false,
            order: typeof t.order === 'number' ? t.order : idx + 1
          }))
        : INITIAL_CUSTOMIZER_SETTINGS.testimonials,
      floatingWhatsApp: {
        ...INITIAL_CUSTOMIZER_SETTINGS.floatingWhatsApp!,
        ...(parsed.customizerSettings?.floatingWhatsApp || {})
      },
      headerConfig: {
        ...DEFAULT_HEADER_CONFIG,
        ...(parsed.customizerSettings?.headerConfig || {})
      },
      footerConfig: {
        ...DEFAULT_FOOTER_CONFIG,
        ...(parsed.customizerSettings?.footerConfig || {}),
        sectorsLinks: parsed.customizerSettings?.footerConfig?.sectorsLinks?.length
          ? parsed.customizerSettings.footerConfig.sectorsLinks
          : DEFAULT_FOOTER_CONFIG.sectorsLinks,
        companyLinks: parsed.customizerSettings?.footerConfig?.companyLinks?.length
          ? parsed.customizerSettings.footerConfig.companyLinks
          : DEFAULT_FOOTER_CONFIG.companyLinks,
        legalLinks: parsed.customizerSettings?.footerConfig?.legalLinks?.length
          ? parsed.customizerSettings.footerConfig.legalLinks
          : DEFAULT_FOOTER_CONFIG.legalLinks
      },
      themes: {
        ...DEFAULT_THEMES,
        ...(parsed.customizerSettings?.themes || {})
      },
      propertyCategories: parsed.customizerSettings?.propertyCategories?.length
        ? parsed.customizerSettings.propertyCategories
        : INITIAL_CUSTOMIZER_SETTINGS.propertyCategories
    };

    // Merge any new default system roles without wiping custom or edited roles
    const existingRoles: RoleDefinition[] = Array.isArray(parsed.roles) ? parsed.roles : [...DEFAULT_ROLES];
    for (const defRole of DEFAULT_ROLES) {
      const found = existingRoles.find(r => r.id === defRole.id);
      if (!found) {
        existingRoles.push(defRole);
      } else {
        if (found.isActive === undefined) found.isActive = true;
        if (!found.dataScope) found.dataScope = defRole.dataScope;
        if (!found.dashboardAccess) found.dashboardAccess = defRole.dashboardAccess;
        if (!found.assignedPages) found.assignedPages = defRole.assignedPages;
        // Backfill newly added modules to Super Admin so Super Admin stays unrestricted
        if (found.id === 'role-super-admin') {
          found.permissions = ALL_MODULES.map(m => ({ module: m, actions: [...ALL_ACTIONS] }));
        } else if (found.isSystem) {
          // Backfill newly introduced platform modules (e.g. media, pages, blog, notifications) onto existing system roles
          for (const defPerm of defRole.permissions) {
            const existingPerm = found.permissions.find(p => p.module === defPerm.module);
            if (!existingPerm) {
              found.permissions.push({ ...defPerm, actions: [...defPerm.actions] });
            } else if (found.id === 'role-admin' && defPerm.module === 'hrm' && !existingPerm.actions.includes('delete')) {
              existingPerm.actions.push('delete');
            }
          }
        }
      }
    }

    // Hydrate properties with originalPrice/originalCurrency & category/transactionType if missing
    const existingProperties: Property[] = Array.isArray(parsed.properties) ? parsed.properties.map((p: Property) => {
      const seedMatch = seeded.properties.find(sp => sp.id === p.id);
      return {
        ...p,
        originalPrice: p.originalPrice ?? p.price,
        originalCurrency: p.originalCurrency || p.currency || 'USD',
        yearBuilt: p.yearBuilt ?? seedMatch?.yearBuilt,
        transactionType: p.transactionType || (p.listingType === 'rent' ? 'rent' : 'sale'),
        category: p.category || (
          p.listingType === 'rent' ? 'rental'
            : p.listingType === 'land' ? 'land_plot'
            : p.listingType === 'commercial' ? 'commercial'
            : 'house_villa'
        ),
        availabilityStatus: p.availabilityStatus || 'available',
        floorPlans: p.floorPlans || [],
        documents: p.documents || [],
        history: Array.isArray(p.history) && p.history.length > 0 ? p.history : (seedMatch?.history || [])
      };
    }) : seeded.properties;

    // Hydrate financeDeals with currency, payment totals, agentCommissionAmount
    const existingDeals: FinanceDeal[] = Array.isArray(parsed.financeDeals) ? parsed.financeDeals.map((d: FinanceDeal) => {
      const agentRate = d.agentCommissionRate ?? 40;
      const agentComm = d.agentCommissionAmount ?? Math.round((d.companyRevenue * agentRate) / 100);
      const paid = d.paidAmount ?? (d.status === 'completed' ? d.companyRevenue : 0);
      const outstanding = d.outstandingAmount ?? Math.max(0, d.companyRevenue - paid);
      return {
        ...d,
        currency: d.currency || 'USD',
        agentCommissionRate: agentRate,
        agentCommissionAmount: agentComm,
        paidAmount: paid,
        outstandingAmount: outstanding,
        paymentStatus: d.paymentStatus || (outstanding <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'),
        payments: d.payments || []
      };
    }) : seeded.financeDeals;

    return {
      companySettings: hydratedCompany,
      exchangeRates: parsed.exchangeRates || DEFAULT_EXCHANGE_RATES,
      users: Array.isArray(parsed.users) ? parsed.users : seeded.users,
      roles: existingRoles,
      properties: existingProperties,
      inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : seeded.inquiries,
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : seeded.appointments,
      notificationLogs: Array.isArray(parsed.notificationLogs) ? parsed.notificationLogs : seeded.notificationLogs,
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : seeded.notifications,
      notificationTemplates: Array.isArray(parsed.notificationTemplates) && parsed.notificationTemplates.length > 0
        ? parsed.notificationTemplates
        : createDefaultNotificationTemplates(),
      hrmEmployees: Array.isArray(parsed.hrmEmployees) ? parsed.hrmEmployees : seeded.hrmEmployees,
      hrmAttendance: Array.isArray(parsed.hrmAttendance) ? parsed.hrmAttendance : seeded.hrmAttendance,
      hrmLeaveRecords: Array.isArray(parsed.hrmLeaveRecords) ? parsed.hrmLeaveRecords : seeded.hrmLeaveRecords,
      hrmPerformanceReviews: Array.isArray(parsed.hrmPerformanceReviews) ? parsed.hrmPerformanceReviews : seeded.hrmPerformanceReviews,
      hrmPayrollSheets: Array.isArray(parsed.hrmPayrollSheets) ? parsed.hrmPayrollSheets : [],
      payrollAuditLogs: Array.isArray(parsed.payrollAuditLogs) ? parsed.payrollAuditLogs : [],
      employeeGoals: Array.isArray(parsed.employeeGoals) ? parsed.employeeGoals : seeded.employeeGoals,
      financeDeals: existingDeals,
      financeExpenses: Array.isArray(parsed.financeExpenses) ? parsed.financeExpenses : seeded.financeExpenses,
      customizerSettings: hydratedCustomizer,
      customizerRevisions: Array.isArray(parsed.customizerRevisions) ? parsed.customizerRevisions : seeded.customizerRevisions,
      heroSlideAnalytics:
        parsed.heroSlideAnalytics && typeof parsed.heroSlideAnalytics === 'object' && !Array.isArray(parsed.heroSlideAnalytics)
          ? parsed.heroSlideAnalytics
          : {},
      heroSlideTrends:
        parsed.heroSlideTrends && typeof parsed.heroSlideTrends === 'object' && !Array.isArray(parsed.heroSlideTrends)
          ? parsed.heroSlideTrends
          : {},
      dynamicPages: (() => {
        const defaults = createDefaultDynamicPages();
        if (!Array.isArray(parsed.dynamicPages) || parsed.dynamicPages.length === 0) {
          return defaults;
        }
        const merged = [...parsed.dynamicPages];
        for (const defPage of defaults) {
          if (!merged.some((p: DynamicPage) => p.slug === defPage.slug || p.id === defPage.id)) {
            merged.push(defPage);
          }
        }
        return merged;
      })(),
      blogPosts: Array.isArray(parsed.blogPosts) && parsed.blogPosts.length > 0
        ? parsed.blogPosts
        : createDefaultBlogPosts(),
      mediaLibrary: Array.isArray(parsed.mediaLibrary) ? parsed.mediaLibrary : seeded.mediaLibrary,
      translations: (() => {
        const defaults = createDefaultTranslations();
        if (!Array.isArray(parsed.translations) || parsed.translations.length === 0) {
          return defaults;
        }
        const merged: TranslationDictionary[] = parsed.translations.map((dict: TranslationDictionary) => {
          const def = defaults.find(d => d.code === dict.code);
          return {
            ...dict,
            rtl: dict.code === 'ur' || dict.code === 'ar' ? true : !!dict.rtl,
            entries: def ? { ...def.entries, ...(dict.entries || {}) } : (dict.entries || {})
          };
        });
        for (const def of defaults) {
          if (!merged.some(m => m.code === def.code)) {
            merged.push(def);
          }
        }
        return merged;
      })(),
      tradespersons: Array.isArray(parsed.tradespersons) ? parsed.tradespersons : seeded.tradespersons,
      serviceJobs: Array.isArray(parsed.serviceJobs) ? parsed.serviceJobs : seeded.serviceJobs,
      priceAlerts: Array.isArray(parsed.priceAlerts) ? parsed.priceAlerts : [],
      conciergeRequests: Array.isArray(parsed.conciergeRequests) ? parsed.conciergeRequests : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : seeded.auditLogs,
      errorLogs: Array.isArray(parsed.errorLogs) ? parsed.errorLogs : []
    };
  }

  private loadOrInit(): DatabaseSchema {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        const hydrated = this.hydrateDatabase(parsed);
        this.saveData(hydrated);
        this.isLoaded = true;
        return hydrated;
      } catch (err) {
        console.error('Error loading database.json, initializing fresh seed:', err);
      }
    }

    const seeded = this.generateInitialSeed();
    this.saveData(seeded);
    this.isLoaded = true;
    return seeded;
  }

  private generateInitialSeed(): DatabaseSchema {
    const salt = bcrypt.genSaltSync(10);
    const adminPasswordHash = bcrypt.hashSync('RealEstateAdmin2026!', salt);
    const agentPasswordHash = bcrypt.hashSync('AgentAccess2026!', salt);
    const clientPasswordHash = bcrypt.hashSync('ClientAccess2026!', salt);

    const users: Array<User & { passwordHash: string }> = [
      {
        id: 'usr-super-admin',
        name: 'Managing Director (Super Admin)',
        email: 'admin@example.com',
        phone: '+61 400 000 001',
        whatsappNumber: '+61400000001',
        role: 'Super Admin',
        isActive: true,
        department: 'Executive',
        designation: 'Managing Director & Principal Broker',
        preferredCurrency: 'USD',
        preferredLanguage: 'en',
        preferredUnit: 'sqm',
        savedPropertyIds: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        passwordHash: adminPasswordHash
      },
      {
        id: 'usr-agent-1',
        name: 'Victoria Montgomery',
        email: 'victoria@example.com',
        phone: '+61 400 000 002',
        whatsappNumber: '+61400000002',
        role: 'Sales Agent',
        isActive: true,
        department: 'Sales',
        designation: 'Senior Luxury Real Estate Partner',
        avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80',
        bio: 'Over 15 years advising private family offices and ultra-prime coastal acquisitions across Asia-Pacific, London, and Dubai.',
        specialties: ['Waterfront Villas', 'Private Treaty Estates', 'Cross-Border Acquisitions'],
        languagesSpoken: ['English', 'French'],
        preferredCurrency: 'USD',
        preferredLanguage: 'en',
        preferredUnit: 'sqm',
        savedPropertyIds: [],
        createdAt: '2026-01-10T00:00:00.000Z',
        passwordHash: agentPasswordHash
      },
      {
        id: 'usr-client-1',
        name: 'Julian Vance',
        email: 'julian.vance@example.com',
        phone: '+61 400 000 003',
        whatsappNumber: '+61400000003',
        role: 'Client / Property Owner',
        isActive: true,
        department: 'Private Client',
        preferredCurrency: 'USD',
        preferredLanguage: 'en',
        preferredUnit: 'sqm',
        savedPropertyIds: ['prop-1', 'prop-5'],
        createdAt: '2026-02-01T00:00:00.000Z',
        passwordHash: clientPasswordHash
      }
    ];

    const properties: Property[] = [
      {
        id: 'prop-1',
        refNumber: 'REA-2026-01',
        title: 'The Azure Horizon Coastal Villa',
        slug: 'the-azure-horizon-coastal-villa',
        listingType: 'sale',
        category: 'house_villa',
        transactionType: 'sale',
        price: 8950000,
        originalPrice: 8950000,
        originalCurrency: 'USD',
        currency: 'USD',
        country: 'Australia',
        region: 'Western Australia',
        city: 'Perth',
        address: '14 Marine Parade, Cottesloe',
        hideExactAddress: false,
        approximateLocation: 'Cottesloe Coastal Enclave, Perth',
        coordinates: { lat: -31.9934, lng: 115.7534 },
        propertySize: 780,
        landSize: 1250,
        sizeUnit: 'sqm',
        bedrooms: 5,
        bathrooms: 6,
        parkingSpaces: 4,
        yearBuilt: 2025,
        condition: 'new',
        availabilityStatus: 'available',
        publicationDate: '2026-02-15',
        features: [
          'Oceanfront Infinity Pool',
          'Private Wine Cellar & Tasting Room',
          'Automated Smart Home Creston OS',
          'Wellness Spa & Sauna',
          'Sub-Zero & Wolf Kitchen',
          'Solar Microgrid & Tesla Powerwall'
        ],
        specifications: {
          'Architectural Style': 'Contemporary Coastal Pavilion',
          'Energy Rating': '6.5 Star Green Smart Home',
          'Zoning': 'R20 Coastal Residential'
        },
        status: 'published',
        description: 'An architectural triumph perched high above the Indian Ocean shoreline. Designed by world-renowned coastal architects, this private sanctuary celebrates light, travertine stone, and floor-to-ceiling acoustic glass framing infinite ocean views. Includes a private elevator, master suite with dual dressing galleries, and heated limestone alfresco pavilion.',
        contactAgentId: 'usr-agent-1',
        inspectionSchedule: [
          { id: 'insp-1', date: '2026-10-03', startTime: '11:00', endTime: '12:30', notes: 'Private inspection by appointment only' },
          { id: 'insp-2', date: '2026-10-10', startTime: '14:00', endTime: '15:30', notes: 'Twilight champagne viewing' }
        ],
        images: [
          { id: 'img-1', url: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80', caption: 'Oceanfront Exterior Elevation', altText: 'Modern luxury coastal villa overlooking ocean', isMain: true, order: 1 },
          { id: 'img-2', url: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1600&q=80', caption: 'Double-Height Living Gallery', altText: 'Living room with floor to ceiling windows', isMain: false, order: 2 },
          { id: 'img-3', url: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1600&q=80', caption: 'Chef Kitchen with Calacatta Marble', altText: 'Bespoke marble kitchen', isMain: false, order: 3 },
          { id: 'img-4', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80', caption: 'Primary Master Retreat', altText: 'Luxury bedroom with ocean horizon terrace', isMain: false, order: 4 }
        ],
        videos: [{ id: 'vid-1', url: 'https://www.w3schools.com/html/mov_bbb.mp4', title: 'Cinematic Architectural Tour', type: 'upload' }],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p1-1',
            date: '2023-04-12',
            category: 'sale',
            title: 'Coastal Land Parcel Acquired',
            description: 'Original beachfront lot purchased prior to bespoke architectural pavilion commission.',
            price: 3850000,
            currency: 'USD',
            source: 'Western Australia Landgate Registry'
          },
          {
            id: 'hist-p1-2',
            date: '2024-11-18',
            category: 'renovation',
            title: 'Bespoke Architectural Pavilion Completed',
            description: 'Completed 780 sqm travertine pavilion, triple-glazed acoustic facade, Creston automation, and oceanfront infinity pool.',
            price: 8400000,
            currency: 'USD',
            source: 'Architectural Completion Certificate'
          },
          {
            id: 'hist-p1-3',
            date: '2025-12-05',
            category: 'valuation',
            title: 'Independent Trophy Estate Appraisal',
            description: 'Certified coastal replacement & trophy residence valuation prior to international release.',
            price: 9250000,
            previousPrice: 8400000,
            currency: 'USD',
            source: 'Private Wealth Advisory Desk'
          },
          {
            id: 'hist-p1-4',
            date: '2026-02-15',
            category: 'listing',
            title: 'Private Portfolio Release',
            description: 'Launched publicly for international private treaty acquisition in Cottesloe.',
            price: 8950000,
            previousPrice: 9250000,
            currency: 'USD',
            source: 'Exclusive Brokerage Mandate'
          }
        ],
        featured: true,
        viewsCount: 1420,
        createdAt: '2026-02-15T08:00:00.000Z',
        updatedAt: '2026-03-01T10:00:00.000Z'
      },
      {
        id: 'prop-2',
        refNumber: 'REA-2026-02',
        title: 'The Sovereign Sky Penthouse',
        slug: 'the-sovereign-sky-penthouse',
        listingType: 'rent',
        category: 'apartment',
        transactionType: 'rent',
        price: 24000,
        originalPrice: 24000,
        originalCurrency: 'USD',
        rentPeriod: 'monthly',
        currency: 'USD',
        country: 'United Kingdom',
        region: 'Greater London',
        city: 'London',
        address: 'Kensington High Street',
        hideExactAddress: true,
        approximateLocation: 'Kensington & Chelsea, London W8',
        coordinates: { lat: 51.5014, lng: -0.1919 },
        propertySize: 450,
        sizeUnit: 'sqm',
        bedrooms: 4,
        bathrooms: 4,
        parkingSpaces: 2,
        yearBuilt: 2023,
        condition: 'excellent',
        availabilityStatus: 'available',
        publicationDate: '2026-03-01',
        features: [
          '24/7 Concierge & Valet',
          'Private Heated Plunge Pool on Rooftop',
          'Direct Keyed High-Speed Elevator',
          'Banqueting Dining Room for 16',
          'Gymnasium & Cinema Room access',
          'Secure Underground Parking with EV Superchargers'
        ],
        status: 'published',
        description: 'An executive penthouse residence atop one of Kensington’s most distinguished addresses. Offering bespoke Italian millwork, automated climate control, and wrapped in 120 square metres of landscaped sky terraces overlooking Hyde Park.',
        contactAgentId: 'usr-agent-1',
        inspectionSchedule: [
          { id: 'insp-3', date: '2026-10-05', startTime: '10:00', endTime: '11:00', notes: 'VIP client confidential walkthrough' }
        ],
        images: [
          { id: 'img-5', url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1600&q=80', caption: 'Sky Terrace & Kensington Skyline', altText: 'Penthouse rooftop terrace overlooking city', isMain: true, order: 1 },
          { id: 'img-6', url: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1600&q=80', caption: 'Interior Saloon & Fireplace', altText: 'Luxury penthouse living salon', isMain: false, order: 2 }
        ],
        videos: [],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p2-1',
            date: '2023-06-20',
            category: 'sale',
            title: 'Developer Penthouse Settlement',
            description: 'Acquired off-plan by an international family holding trust upon building completion.',
            price: 21500,
            currency: 'USD',
            source: 'UK HM Land Registry'
          },
          {
            id: 'hist-p2-2',
            date: '2025-05-14',
            category: 'renovation',
            title: 'Sky Terrace & Italian Millwork Upgrade',
            description: 'Custom heated rooftop plunge pool and bespoke oak cabinetry installed.',
            source: 'Interior Architecture Studio'
          },
          {
            id: 'hist-p2-3',
            date: '2026-03-01',
            category: 'listing',
            title: 'Executive Lease Mandate Opened',
            description: 'Offered at USD 24,000/month inclusive of 24/7 valet and private elevator lobby.',
            price: 24000,
            currency: 'USD',
            source: 'London Advisory Desk'
          }
        ],
        featured: true,
        viewsCount: 980,
        createdAt: '2026-03-01T09:00:00.000Z',
        updatedAt: '2026-03-12T11:00:00.000Z'
      },
      {
        id: 'prop-3',
        refNumber: 'REA-2026-03',
        title: 'Montrose Valley Vineyard & Country Estate',
        slug: 'montrose-valley-vineyard-and-country-estate',
        listingType: 'land',
        category: 'land_plot',
        transactionType: 'sale',
        price: 14500000,
        originalPrice: 14500000,
        originalCurrency: 'USD',
        currency: 'USD',
        country: 'Australia',
        region: 'Western Australia',
        city: 'Margaret River',
        address: 'Caves Road, Wilyabrup',
        hideExactAddress: false,
        approximateLocation: 'Wilyabrup Wine Appellation, Margaret River',
        coordinates: { lat: -33.8219, lng: 115.0345 },
        propertySize: 1100,
        landSize: 450000,
        sizeUnit: 'sqm',
        bedrooms: 6,
        bathrooms: 7,
        parkingSpaces: 8,
        yearBuilt: 2016,
        condition: 'renovated',
        availabilityStatus: 'available',
        publicationDate: '2026-03-05',
        features: [
          'Productive Certified Organic Vineyard',
          'Architect-Designed Master Homestead',
          'Licensed Private Cellar Door',
          'Two Spring-Fed Lakes and Riparian Rights',
          'Guest Cottages & Helicopter Landing Pad',
          'Equestrian Stables and Riding Arena'
        ],
        status: 'published',
        description: 'Spanning 45 premium hectares in the golden triangle of Margaret River, Montrose Valley represents one of the Southern Hemisphere’s most prestigious lifestyle and viticultural holdings. The grand homestead features local limestone, handcrafted timber beams, and a temperature-controlled subterranean barrel room.',
        contactAgentId: 'usr-agent-1',
        inspectionSchedule: [],
        images: [
          { id: 'img-7', url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1600&q=80', caption: 'Estate Vineyards at Golden Hour', altText: 'Rolling vineyard hills and estate grounds', isMain: true, order: 1 },
          { id: 'img-8', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80', caption: 'Homestead Courtyard', altText: 'Country manor estate courtyard', isMain: false, order: 2 }
        ],
        videos: [],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p3-1',
            date: '2016-09-10',
            category: 'sale',
            title: 'Prior Estate Transfer',
            description: '45-hectare rural viticultural holding transferred with original limestone cellar house.',
            price: 9400000,
            currency: 'USD',
            source: 'Title Transfer Archive'
          },
          {
            id: 'hist-p3-2',
            date: '2021-07-04',
            category: 'renovation',
            title: 'Organic Certification & Cellar Expansion',
            description: 'Subterranean barrel room, helipad, and equestrian stables completed; organic certification awarded.',
            source: 'Viticultural Audit'
          },
          {
            id: 'hist-p3-3',
            date: '2025-11-12',
            category: 'price_adjustment',
            title: 'Portfolio Price Alignment (-4.6%)',
            description: 'Adjusted guide price from USD 15,200,000 to USD 14,500,000 ahead of harvest season.',
            price: 14500000,
            previousPrice: 15200000,
            currency: 'USD',
            source: 'Advisory Committee'
          },
          {
            id: 'hist-p3-4',
            date: '2026-03-05',
            category: 'listing',
            title: 'Global Estate Offering Published',
            description: 'Opened for cross-border agricultural & lifestyle acquisition inquiries.',
            price: 14500000,
            currency: 'USD',
            source: 'Exclusive Brokerage Mandate'
          }
        ],
        featured: true,
        viewsCount: 750,
        createdAt: '2026-03-05T12:00:00.000Z',
        updatedAt: '2026-03-20T14:30:00.000Z'
      },
      {
        id: 'prop-4',
        refNumber: 'REA-2026-04',
        title: 'One Capital Plaza Commercial Tower',
        slug: 'one-capital-plaza-commercial-tower',
        listingType: 'commercial',
        category: 'office_retail',
        transactionType: 'sale',
        price: 32000000,
        originalPrice: 32000000,
        originalCurrency: 'USD',
        currency: 'USD',
        country: 'United Arab Emirates',
        region: 'Dubai',
        city: 'Dubai',
        address: 'DIFC Financial District',
        hideExactAddress: false,
        approximateLocation: 'Dubai International Financial Centre (DIFC)',
        coordinates: { lat: 25.2048, lng: 55.2708 },
        propertySize: 5200,
        sizeUnit: 'sqm',
        bedrooms: 0,
        bathrooms: 16,
        parkingSpaces: 50,
        yearBuilt: 2025,
        condition: 'new',
        availabilityStatus: 'available',
        publicationDate: '2026-02-28',
        features: [
          'Grade-A Prime Office Certification',
          'LEED Platinum Green Building Standard',
          'High-Speed Regenerative Elevators',
          'Executive Boardrooms & Auditorium',
          'Triple-Layer Low-E Solar Acoustic Facade',
          'Full Building Automation & Access Control'
        ],
        status: 'published',
        description: 'A benchmark institutional commercial asset in the heart of DIFC. 100% leased to multinational blue-chip financial tenants with long-term weighted average lease expiries (WALE). An extraordinary opportunity for institutional funds and private family offices seeking premier commercial yields.',
        contactAgentId: 'usr-agent-1',
        inspectionSchedule: [],
        images: [{ id: 'img-9', url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80', caption: 'Architectural Commercial Tower', altText: 'Glass commercial office tower facade', isMain: true, order: 1 }],
        videos: [],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p4-1',
            date: '2025-01-22',
            category: 'milestone',
            title: 'LEED Platinum Certification Awarded',
            description: 'Achieved 100% occupancy across multinational blue-chip financial leases.',
            source: 'DIFC Authority'
          },
          {
            id: 'hist-p4-2',
            date: '2026-02-28',
            category: 'listing',
            title: 'Institutional Offering Released',
            description: 'Listed at USD 32,000,000 with verified 7.4% net annual institutional yield.',
            price: 32000000,
            currency: 'USD',
            source: 'Capital Markets Desk'
          }
        ],
        featured: false,
        viewsCount: 1100,
        createdAt: '2026-02-28T09:00:00.000Z',
        updatedAt: '2026-03-15T16:00:00.000Z'
      },
      {
        id: 'prop-5',
        refNumber: 'REA-2026-05',
        title: 'Manhattan Tribeca Cast Iron Loft',
        slug: 'manhattan-tribeca-cast-iron-loft',
        listingType: 'sale',
        category: 'luxury',
        transactionType: 'sale',
        price: 6850000,
        originalPrice: 6850000,
        originalCurrency: 'USD',
        currency: 'USD',
        country: 'United States',
        region: 'New York',
        city: 'New York',
        address: 'Franklin Street, Tribeca',
        hideExactAddress: true,
        approximateLocation: 'Tribeca Historic District, Manhattan',
        coordinates: { lat: 40.7188, lng: -74.0089 },
        propertySize: 340,
        sizeUnit: 'sqm',
        bedrooms: 3,
        bathrooms: 3.5,
        parkingSpaces: 1,
        yearBuilt: 1988,
        condition: 'renovated',
        availabilityStatus: 'available',
        publicationDate: '2026-03-10',
        features: [
          '14-Foot Timber Beam Ceilings',
          'Original Restored Corinthian Cast-Iron Columns',
          'Direct Key-Locked Elevator Entry',
          'Custom Henrybuilt Walnut Kitchen',
          'Radiant Heated Belgian Stone Floors'
        ],
        status: 'published',
        description: 'Impeccable authentic Tribeca architectural loft combining soaring 14-foot volume with museum-grade craftsmanship. Flooded with southern light through oversized wooden sash windows.',
        contactAgentId: 'usr-agent-1',
        inspectionSchedule: [],
        images: [{ id: 'img-10', url: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1600&q=80', caption: 'Loft Interior Architecture', altText: 'Modern luxury loft living space with high ceilings', isMain: true, order: 1 }],
        videos: [],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p5-1',
            date: '2018-08-19',
            category: 'sale',
            title: 'Recorded Public Deed Transfer',
            description: 'Full-floor cast-iron loft sold prior to architectural restoration.',
            price: 5150000,
            currency: 'USD',
            source: 'NYC ACRIS Public Records'
          },
          {
            id: 'hist-p5-2',
            date: '2023-03-11',
            category: 'renovation',
            title: 'Museum-Grade Cast-Iron Restoration',
            description: 'Restored original Corinthian columns, installed Henrybuilt walnut kitchen and radiant Belgian stone.',
            source: 'Manhattan Landmarks Preservation'
          },
          {
            id: 'hist-p5-3',
            date: '2026-03-10',
            category: 'listing',
            title: 'Discreet Portfolio Listing',
            description: 'Offered confidentially at USD 6,850,000.',
            price: 6850000,
            previousPrice: 5150000,
            currency: 'USD',
            source: 'New York Private Client Desk'
          }
        ],
        featured: true,
        viewsCount: 890,
        createdAt: '2026-03-10T10:00:00.000Z',
        updatedAt: '2026-03-22T11:00:00.000Z'
      },
      {
        id: 'prop-6',
        refNumber: 'REA-2026-06',
        title: 'Bellevue Hill Private Botanic Manor',
        slug: 'bellevue-hill-private-botanic-manor',
        listingType: 'sale',
        category: 'residential',
        transactionType: 'sale',
        price: 17800000,
        originalPrice: 17800000,
        originalCurrency: 'USD',
        currency: 'USD',
        country: 'Australia',
        region: 'New South Wales',
        city: 'Sydney',
        address: 'Victoria Road, Bellevue Hill',
        hideExactAddress: true,
        approximateLocation: 'Bellevue Hill, Sydney Eastern Suburbs',
        coordinates: { lat: -33.8824, lng: 151.2539 },
        propertySize: 920,
        landSize: 1800,
        sizeUnit: 'sqm',
        bedrooms: 6,
        bathrooms: 7,
        parkingSpaces: 5,
        yearBuilt: 2021,
        condition: 'excellent',
        availabilityStatus: 'available',
        features: [
          'Championship Tennis Court',
          'Heated Mosaic Swimming Pool',
          'Separate Self-Contained Guest Villa',
          'Sydney Harbour Bridge Glimpses',
          'Subterranean 8-Car Collector Showroom'
        ],
        status: 'pending_review',
        ownerClientId: 'usr-client-1',
        ownerName: 'Julian Vance',
        ownerEmail: 'julian.vance@example.com',
        description: 'An iconic Eastern Suburbs holding surrounded by Paul Bangay designed European gardens. Grand scale reception rooms flow seamlessly into private outdoor entertaining loggias.',
        inspectionSchedule: [],
        images: [{ id: 'img-11', url: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1600&q=80', caption: 'Grand Estate Facade', altText: 'Luxury mansion facade with manicured gardens', isMain: true, order: 1 }],
        videos: [],
        floorPlans: [],
        documents: [],
        history: [
          {
            id: 'hist-p6-1',
            date: '2021-10-08',
            category: 'milestone',
            title: 'Botanic Gardens & Underground Gallery Completed',
            description: 'Paul Bangay landscape gardens and 8-car collector showroom certified.',
            price: 15200000,
            currency: 'USD',
            source: 'Sydney Eastern Suburbs Survey'
          },
          {
            id: 'hist-p6-2',
            date: '2026-03-24',
            category: 'listing',
            title: 'Owner Mandate Submitted for Review',
            description: 'Submitted via client portal for confidential brokerage representation.',
            price: 17800000,
            previousPrice: 15200000,
            currency: 'USD',
            source: 'Client Portal Intake'
          }
        ],
        featured: false,
        viewsCount: 140,
        createdAt: '2026-03-24T14:00:00.000Z',
        updatedAt: '2026-03-24T14:00:00.000Z'
      }
    ];

    const inquiries: InquiryLead[] = [
      {
        id: 'lead-1',
        name: 'Lord Arthur Pendelton',
        email: 'arthur.pendelton@example.co.uk',
        phone: '+44 7700 900123',
        preferredContact: 'phone',
        propertyId: 'prop-1',
        propertyTitle: 'The Azure Horizon Coastal Villa',
        type: 'viewing_request',
        status: 'viewing_scheduled',
        priority: 'vip',
        source: 'Website Listing Form',
        assignedToUserId: 'usr-agent-1',
        assignedToName: 'Victoria Montgomery',
        notes: 'Client is flying in from London on private charter next Tuesday. Requested champagne viewing at Cottesloe villa.',
        interactions: [
          {
            id: 'int-1',
            type: 'phone',
            summary: 'Initial consultation call with family office representative.',
            conductedByUserId: 'usr-agent-1',
            conductedByName: 'Victoria Montgomery',
            timestamp: '2026-03-22T14:00:00.000Z',
            outcome: 'Confirmed date and NDA parameters'
          },
          {
            id: 'int-2',
            type: 'meeting',
            summary: 'Confidential viewing scheduled for Saturday 11am.',
            conductedByUserId: 'usr-agent-1',
            conductedByName: 'Victoria Montgomery',
            timestamp: '2026-03-24T16:00:00.000Z',
            outcome: 'Viewing confirmed in calendar'
          }
        ],
        nextFollowUpDate: '2026-10-02',
        consentGiven: true,
        message: 'Interested in acquiring as secondary residence. Please arrange inspection schedule.',
        createdAt: '2026-03-20T10:15:00.000Z',
        updatedAt: '2026-03-24T16:00:00.000Z'
      },
      {
        id: 'lead-2',
        name: 'Sophia Al-Maktoum',
        email: 'sophia@example.ae',
        phone: '+971 50 123 4567',
        preferredContact: 'whatsapp',
        propertyId: 'prop-2',
        propertyTitle: 'The Sovereign Sky Penthouse',
        type: 'property_inquiry',
        status: 'negotiation',
        priority: 'high',
        source: 'Luxury Portal Direct',
        assignedToUserId: 'usr-agent-1',
        assignedToName: 'Victoria Montgomery',
        notes: 'Negotiating a 2-year lease starting November 2026. Requesting inclusion of dedicated chauffeur parking stall.',
        interactions: [
          {
            id: 'int-3',
            type: 'whatsapp',
            summary: 'Sent lease agreement draft and terms sheet.',
            conductedByUserId: 'usr-agent-1',
            conductedByName: 'Victoria Montgomery',
            timestamp: '2026-03-25T11:00:00.000Z',
            outcome: 'Reviewing with legal counsel'
          }
        ],
        nextFollowUpDate: '2026-09-30',
        consentGiven: true,
        message: 'Would like to arrange long-term lease terms for the penthouse.',
        createdAt: '2026-03-18T09:30:00.000Z',
        updatedAt: '2026-03-25T11:00:00.000Z'
      },
      {
        id: 'lead-3',
        name: 'Harrison Sterling',
        email: 'hsterling@example.com',
        phone: '+1 212 555 0199',
        preferredContact: 'email',
        propertyId: 'prop-3',
        propertyTitle: 'Montrose Valley Vineyard & Country Estate',
        type: 'valuation',
        status: 'new',
        priority: 'medium',
        source: 'Referral',
        assignedToUserId: 'usr-agent-1',
        assignedToName: 'Victoria Montgomery',
        notes: 'Inquired regarding vineyard production yield and water licenses.',
        interactions: [],
        nextFollowUpDate: '2026-09-28',
        consentGiven: true,
        message: 'Requesting confidential information memorandum (CIM) and water yield data.',
        createdAt: '2026-03-26T15:20:00.000Z',
        updatedAt: '2026-03-26T15:20:00.000Z'
      }
    ];

    const appointments: ViewingAppointment[] = [
      {
        id: 'appt-1',
        propertyId: 'prop-1',
        propertyTitle: 'The Azure Horizon Coastal Villa',
        clientUserId: 'usr-client-1',
        clientName: 'Julian Vance',
        clientEmail: 'julian.vance@example.com',
        clientPhone: '+61 400 000 003',
        agentUserId: 'usr-agent-1',
        agentName: 'Victoria Montgomery',
        scheduledDate: '2026-10-03',
        scheduledTime: '11:00',
        meetingType: 'in_person',
        status: 'confirmed',
        notes: 'Private coastal architecture walkthrough.',
        createdAt: '2026-03-24T12:00:00.000Z',
        updatedAt: '2026-03-24T12:00:00.000Z'
      }
    ];

    const notificationLogs: NotificationLog[] = [
      {
        id: 'notif-1',
        recipient: 'arthur.pendelton@example.co.uk',
        channel: 'email',
        purpose: 'Viewing Confirmation & NDA Dossier',
        status: 'not_configured',
        message: 'Your VIP viewing for The Azure Horizon Villa has been scheduled for 2026-10-03 at 11:00 AM.',
        timestamp: '2026-03-24T16:05:00.000Z',
        errorMessage: 'Email SMTP integration not configured in company settings.'
      }
    ];

    const notifications: InAppNotification[] = [
      {
        id: 'inapp-1',
        title: 'New Client Property Submission Pending Review',
        message: 'Julian Vance submitted Bellevue Hill Private Botanic Manor (REA-2026-06) for editorial review.',
        category: 'property',
        link: '/admin',
        isRead: false,
        createdAt: '2026-03-24T14:05:00.000Z'
      },
      {
        id: 'inapp-2',
        userId: 'usr-client-1',
        title: 'Viewing Appointment Confirmed',
        message: 'Your viewing for The Azure Horizon Coastal Villa on 2026-10-03 at 11:00 is confirmed.',
        category: 'appointment',
        link: '/client',
        isRead: false,
        createdAt: '2026-03-24T12:05:00.000Z'
      }
    ];

    const hrmEmployees: HrmEmployee[] = [
      {
        id: 'emp-1',
        userId: 'usr-super-admin',
        roleName: 'Super Admin',
        fullName: 'Alexander Sterling',
        email: 'alexander@example.com',
        phone: '+61 400 000 001',
        department: 'Executive',
        designation: 'Managing Director & Principal Broker',
        employmentType: 'full_time',
        employmentStatus: 'active',
        joinDate: '2022-01-15',
        salary: { baseAmount: 220000, currency: 'USD', payFrequency: 'annual', commissionRate: 15 },
        onboardingTasks: [
          { id: 't-1', title: 'Corporate regulatory compliance review', completed: true },
          { id: 't-2', title: 'Executive trust account signatory lodgment', completed: true }
        ],
        leaveBalance: { annualTotal: 25, annualUsed: 5, sickTotal: 10, sickUsed: 0 },
        documents: []
      },
      {
        id: 'emp-2',
        userId: 'usr-agent-1',
        roleName: 'Sales Agent',
        fullName: 'Victoria Montgomery',
        email: 'victoria@example.com',
        phone: '+61 400 000 002',
        department: 'Sales',
        designation: 'Senior Luxury Real Estate Partner',
        employmentType: 'full_time',
        employmentStatus: 'active',
        joinDate: '2023-04-01',
        salary: { baseAmount: 110000, currency: 'USD', payFrequency: 'annual', commissionRate: 40 },
        onboardingTasks: [
          { id: 't-3', title: 'Real Estate Board license registration', completed: true },
          { id: 't-4', title: 'Luxury portal CRM training', completed: true }
        ],
        leaveBalance: { annualTotal: 20, annualUsed: 8, sickTotal: 10, sickUsed: 2 },
        documents: []
      },
      {
        id: 'emp-3',
        roleName: 'Marketer',
        fullName: 'Liam Chen',
        email: 'liam.chen@example.com',
        phone: '+61 400 000 008',
        department: 'Marketing',
        designation: 'Creative Media & Architectural Photographer',
        employmentType: 'full_time',
        employmentStatus: 'active',
        joinDate: '2024-02-15',
        salary: { baseAmount: 85000, currency: 'USD', payFrequency: 'annual' },
        onboardingTasks: [
          { id: 't-5', title: 'Drone flight license verification', completed: true },
          { id: 't-6', title: 'Media asset cloud backup setup', completed: true }
        ],
        leaveBalance: { annualTotal: 20, annualUsed: 3, sickTotal: 10, sickUsed: 1 },
        documents: []
      }
    ];

    const hrmAttendance: HrmAttendanceRecord[] = [
      {
        id: 'att-1',
        employeeId: 'emp-2',
        employeeName: 'Victoria Montgomery',
        date: '2026-03-26',
        checkIn: '08:45',
        checkOut: '17:30',
        status: 'present',
        hoursWorked: 8.75,
        notes: 'Morning client inspection at Cottesloe'
      }
    ];

    const hrmLeaveRecords: HrmLeaveRecord[] = [
      {
        id: 'leave-1',
        employeeId: 'emp-2',
        employeeName: 'Victoria Montgomery',
        leaveType: 'annual',
        startDate: '2026-11-10',
        endDate: '2026-11-17',
        days: 5,
        reason: 'Annual family break',
        status: 'approved',
        reviewedBy: 'Alexander Sterling',
        createdAt: '2026-03-10T09:00:00.000Z'
      }
    ];

    const hrmPerformanceReviews: HrmPerformanceReview[] = [
      {
        id: 'rev-1',
        employeeId: 'emp-2',
        employeeName: 'Victoria Montgomery',
        reviewPeriod: 'Q4 2025 - Q1 2026',
        reviewerId: 'emp-1',
        reviewerName: 'Alexander Sterling',
        rating: 5,
        strengths: 'Outstanding client retention, secured $24M in exclusive listings across Cottesloe and London.',
        areasForGrowth: 'Expand mentorship of incoming junior buyer agents.',
        goals: 'Target 3 additional prime commercial mandates in Q2.',
        reviewDate: '2026-03-15'
      }
    ];

    const financeDeals: FinanceDeal[] = [
      {
        id: 'deal-1',
        propertyId: 'prop-past-1',
        propertyTitle: 'The Crescent Waterfront Manor, Sydney',
        dealType: 'sale',
        clientName: 'Wellington Family Trust',
        agentUserId: 'usr-agent-1',
        agentName: 'Victoria Montgomery',
        currency: 'USD',
        transactionValue: 12500000,
        commissionPercentage: 2.5,
        companyRevenue: 312500,
        agentCommissionRate: 40,
        agentCommissionAmount: 125000,
        paidAmount: 312500,
        outstandingAmount: 0,
        paymentStatus: 'paid',
        payments: [{ id: 'pay-1', amount: 312500, currency: 'USD', paidAt: '2026-01-18', method: 'escrow', reference: 'ESC-2026-01' }],
        recordedDate: '2026-01-18',
        month: '2026-01',
        status: 'completed',
        notes: 'Settlement completed. Unconditional funds cleared into operating account.'
      },
      {
        id: 'deal-2',
        propertyId: 'prop-past-2',
        propertyTitle: 'Belgrave Square Triplex, London',
        dealType: 'rental',
        clientName: 'Global Capital Holdings',
        agentUserId: 'usr-agent-1',
        agentName: 'Victoria Montgomery',
        currency: 'GBP',
        transactionValue: 288000,
        commissionPercentage: 10.0,
        companyRevenue: 28800,
        agentCommissionRate: 35,
        agentCommissionAmount: 10080,
        paidAmount: 28800,
        outstandingAmount: 0,
        paymentStatus: 'paid',
        payments: [{ id: 'pay-2', amount: 28800, currency: 'GBP', paidAt: '2026-02-05', method: 'wire_transfer', reference: 'UK-BACS-09' }],
        recordedDate: '2026-02-05',
        month: '2026-02',
        status: 'completed',
        notes: 'Annual upfront lease settlement.'
      },
      {
        id: 'deal-3',
        propertyId: 'prop-past-3',
        propertyTitle: 'Jumeirah Bay Island Plot, Dubai',
        dealType: 'land',
        clientName: 'Emirates Prime Developments',
        agentUserId: 'usr-agent-1',
        agentName: 'Victoria Montgomery',
        currency: 'AED',
        transactionValue: 19000000,
        commissionPercentage: 2.0,
        companyRevenue: 380000,
        agentCommissionRate: 40,
        agentCommissionAmount: 152000,
        paidAmount: 380000,
        outstandingAmount: 0,
        paymentStatus: 'paid',
        payments: [],
        recordedDate: '2026-03-12',
        month: '2026-03',
        status: 'completed',
        notes: 'Commercial land transaction settled through Dubai Land Department.'
      },
      {
        id: 'deal-4',
        propertyId: 'prop-1',
        propertyTitle: 'The Azure Horizon Coastal Villa',
        dealType: 'sale',
        clientName: 'Lord Arthur Pendelton',
        agentUserId: 'usr-agent-1',
        agentName: 'Victoria Montgomery',
        currency: 'USD',
        transactionValue: 8950000,
        commissionPercentage: 2.5,
        companyRevenue: 223750,
        agentCommissionRate: 40,
        agentCommissionAmount: 89500,
        paidAmount: 50000,
        outstandingAmount: 173750,
        paymentStatus: 'partial',
        payments: [{ id: 'pay-4', amount: 50000, currency: 'USD', paidAt: '2026-03-25', method: 'escrow', reference: 'DEP-04' }],
        recordedDate: '2026-03-25',
        month: '2026-03',
        status: 'in_progress',
        notes: 'Offer submitted and contracts under legal exchange.'
      }
    ];

    const financeExpenses: FinanceExpense[] = [
      {
        id: 'exp-1',
        title: 'Architectural 3D Virtual Tours & Aerial Drone Production',
        category: 'marketing',
        amount: 8400,
        currency: 'USD',
        date: '2026-01-22',
        month: '2026-01',
        recordedByName: 'Alexander Sterling',
        notes: 'Quarterly photography contract for luxury portfolio'
      },
      {
        id: 'exp-2',
        title: 'Financial Times & Wall Street Journal International Placement',
        category: 'marketing',
        amount: 14500,
        currency: 'USD',
        date: '2026-02-14',
        month: '2026-02',
        recordedByName: 'Alexander Sterling',
        notes: 'Global syndication advertising campaign'
      },
      {
        id: 'exp-3',
        title: 'Corporate Legal & Cross-Border Conveyancing Retainer',
        category: 'legal',
        amount: 6200,
        currency: 'USD',
        date: '2026-03-01',
        month: '2026-03',
        recordedByName: 'Alexander Sterling',
        notes: 'Conveyancing review for land holdings'
      }
    ];

    const tradespersons: Tradesperson[] = [
      {
        id: 'tp-1',
        businessName: 'Vanguard Architectural Renovations Ltd',
        contactName: 'Marcus Holloway',
        email: 'marcus@vanguardrenovations.example.com',
        phone: '+61 400 000 055',
        tradeCategory: 'general_building',
        licenseNumber: 'BLD-WA-89104',
        insuranceDocUrl: '',
        status: 'approved',
        approvalNotes: 'Master builder accreditation and $20M public liability verified.',
        rating: 4.9,
        completedJobsCount: 14,
        joinedAt: '2025-06-15'
      },
      {
        id: 'tp-2',
        businessName: 'Apex Precision Electrical & Automation',
        contactName: 'Elena Rostova',
        email: 'elena@apexautomation.example.com',
        phone: '+61 400 000 056',
        tradeCategory: 'electrical',
        licenseNumber: 'ELEC-LIC-44102',
        insuranceDocUrl: '',
        status: 'approved',
        approvalNotes: 'C-Bus and Crestron certified smart-home master electrician.',
        rating: 5.0,
        completedJobsCount: 22,
        joinedAt: '2025-08-20'
      },
      {
        id: 'tp-3',
        businessName: 'Verdant Botanical Landscapes',
        contactName: 'Callum O’Connor',
        email: 'callum@verdantbotanical.example.com',
        phone: '+61 400 000 057',
        tradeCategory: 'landscaping',
        licenseNumber: 'LAND-9021',
        insuranceDocUrl: '',
        status: 'pending',
        approvalNotes: 'Awaiting updated certificate of currency for 2026 insurance.',
        rating: 0,
        completedJobsCount: 0,
        joinedAt: '2026-03-20'
      }
    ];

    const serviceJobs: ServiceJob[] = [
      {
        id: 'job-1',
        refNumber: 'JOB-2026-081',
        title: 'Master Suite Terraced Balcony Waterproofing & Natural Stone Relaying',
        category: 'Renovation & Maintenance',
        description: 'Complete moisture barrier inspection, replacement of travertine terrace tiles, and installation of concealed perimeter drainage for Cottesloe residence.',
        propertyAddress: '14 Marine Parade, Cottesloe WA',
        budgetEstimate: 18500,
        urgency: 'standard',
        status: 'assigned',
        clientName: 'Julian Vance',
        clientEmail: 'julian.vance@example.com',
        clientPhone: '+61 400 000 003',
        assignedTradespersonId: 'tp-1',
        assignedTradespersonName: 'Vanguard Architectural Renovations Ltd',
        quotes: [
          {
            id: 'q-1',
            tradespersonId: 'tp-1',
            tradespersonName: 'Marcus Holloway (Vanguard)',
            amount: 17800,
            notes: 'Includes Italian travertine supply, membrane warranty for 10 years, and clean-up.',
            submittedAt: '2026-03-18T10:00:00.000Z'
          }
        ],
        documents: [],
        messages: [
          {
            id: 'msg-1',
            senderId: 'usr-client-1',
            senderName: 'Julian Vance',
            role: 'Client',
            message: 'Hello Marcus, could your team ensure the terrace is completed before our arrival in early November?',
            timestamp: '2026-03-19T09:00:00.000Z'
          },
          {
            id: 'msg-2',
            senderId: 'tp-1',
            senderName: 'Marcus Holloway',
            role: 'Tradesperson',
            message: 'Certainly Mr. Vance. Materials are sourced and scheduled for on-site delivery next Monday.',
            timestamp: '2026-03-19T11:30:00.000Z'
          }
        ],
        createdAt: '2026-03-15T08:00:00.000Z',
        updatedAt: '2026-03-19T11:30:00.000Z'
      }
    ];

    const mediaLibrary: MediaLibraryItem[] = [
      {
        id: 'med-seed-1',
        filename: 'azure-villa-hero.jpg',
        originalName: 'Azure Horizon Villa Elevation',
        url: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
        mediaType: 'image',
        folder: 'properties',
        size: 420000,
        mimetype: 'image/jpeg',
        altText: 'Oceanfront Villa Elevation',
        uploadedByName: 'System',
        createdAt: '2026-02-15T08:00:00.000Z'
      },
      {
        id: 'med-seed-2',
        filename: 'sky-penthouse.jpg',
        originalName: 'Sovereign Sky Penthouse Terrace',
        url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1600&q=80',
        mediaType: 'image',
        folder: 'properties',
        size: 380000,
        mimetype: 'image/jpeg',
        altText: 'Skyline Penthouse',
        uploadedByName: 'System',
        createdAt: '2026-03-01T09:00:00.000Z'
      }
    ];

    const auditLogs: AuditLog[] = [
      {
        id: 'log-1',
        userId: 'usr-super-admin',
        userName: 'Alexander Sterling',
        action: 'INITIAL_SYSTEM_INITIALIZATION',
        module: 'settings',
        details: 'Real Estate Web App initialized with luxury properties, roles, and compliance schemas.',
        timestamp: '2026-01-01T00:00:00.000Z'
      }
    ];

    return {
      companySettings: INITIAL_COMPANY_SETTINGS,
      exchangeRates: DEFAULT_EXCHANGE_RATES,
      users,
      roles: DEFAULT_ROLES,
      properties,
      inquiries,
      appointments,
      notificationLogs,
      notifications,
      notificationTemplates: createDefaultNotificationTemplates(),
      hrmEmployees,
      hrmAttendance,
      hrmLeaveRecords,
      hrmPerformanceReviews,
      hrmPayrollSheets: [],
      payrollAuditLogs: [],
      employeeGoals: [
        {
          id: 'goal-emp2-2026-03',
          employeeId: 'emp-2',
          employeeName: 'Victoria Montgomery',
          department: 'Sales',
          designation: 'Senior Managing Broker',
          month: '2026-03',
          targetSalesVolume: 12000000,
          targetListingsCount: 4,
          targetClosedDeals: 2,
          currency: 'USD',
          notes: 'Q1 Flagship Global Portfolio Benchmark',
          createdByName: 'Alexander Sterling',
          createdAt: '2026-03-01T08:00:00.000Z',
          updatedAt: '2026-03-01T08:00:00.000Z'
        },
        {
          id: 'goal-emp2-2026-11',
          employeeId: 'emp-2',
          employeeName: 'Victoria Montgomery',
          department: 'Sales',
          designation: 'Senior Managing Broker',
          month: '2026-11',
          targetSalesVolume: 15000000,
          targetListingsCount: 5,
          targetClosedDeals: 2,
          currency: 'USD',
          notes: 'Ultra-prime Q4 international closing target',
          createdByName: 'Alexander Sterling',
          createdAt: '2026-11-01T08:00:00.000Z',
          updatedAt: '2026-11-01T08:00:00.000Z'
        },
        {
          id: 'goal-emp1-2026-11',
          employeeId: 'emp-1',
          employeeName: 'Alexander Sterling',
          department: 'Executive',
          designation: 'Managing Director',
          month: '2026-11',
          targetSalesVolume: 20000000,
          targetListingsCount: 3,
          targetClosedDeals: 2,
          currency: 'USD',
          notes: 'Private client institutional mandates',
          createdByName: 'Alexander Sterling',
          createdAt: '2026-11-01T08:00:00.000Z',
          updatedAt: '2026-11-01T08:00:00.000Z'
        }
      ],
      financeDeals,
      financeExpenses,
      customizerSettings: INITIAL_CUSTOMIZER_SETTINGS,
      customizerRevisions: [
        {
          id: 'rev-init',
          publishedAt: '2026-01-01T00:00:00.000Z',
          publishedByName: 'Super Admin',
          snapshot: INITIAL_CUSTOMIZER_SETTINGS,
          note: 'Initial default published state'
        }
      ],
      heroSlideAnalytics: {},
      dynamicPages: createDefaultDynamicPages(),
      blogPosts: createDefaultBlogPosts(),
      mediaLibrary,
      translations: createDefaultTranslations(),
      tradespersons,
      serviceJobs,
      priceAlerts: [],
      conciergeRequests: [],
      auditLogs,
      errorLogs: []
    };
  }

  private saveData(data: DatabaseSchema): void {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    const tempFile = path.join(DB_DIR, `database.${Date.now()}.tmp`);
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  }

  public get(): DatabaseSchema {
    if (!this.isLoaded) {
      this.data = this.loadOrInit();
    }
    return this.data;
  }

  public update(updater: (data: DatabaseSchema) => void): DatabaseSchema {
    updater(this.data);
    this.saveData(this.data);
    return this.data;
  }

  public logAudit(userName: string, action: string, module: string, details: string, userId?: string, ipAddress?: string): void {
    const log: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      userId,
      userName,
      action,
      module,
      details,
      ipAddress,
      timestamp: new Date().toISOString()
    };
    this.data.auditLogs.unshift(log);
    if (this.data.auditLogs.length > 1000) {
      this.data.auditLogs.pop();
    }
    this.saveData(this.data);
  }

  public logError(source: string, message: string, stack?: string, userId?: string): void {
    const entry: ErrorLogEntry = {
      id: `err-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      level: 'error',
      source,
      message,
      stack,
      userId,
      timestamp: new Date().toISOString()
    };
    if (!this.data.errorLogs) this.data.errorLogs = [];
    this.data.errorLogs.unshift(entry);
    if (this.data.errorLogs.length > 500) {
      this.data.errorLogs.pop();
    }
    this.saveData(this.data);
  }

  public createBackup(label = 'manual'): { filename: string; createdAt: string; size: number } {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const safeLabel = label.replace(/[^a-zA-Z0-9-_]/g, '').slice(0, 24) || 'backup';
    const filename = `backup-${safeLabel}-${Date.now()}.json`;
    const filePath = path.join(BACKUPS_DIR, filename);
    const payload = JSON.stringify(this.data, null, 2);
    fs.writeFileSync(filePath, payload, 'utf-8');
    return {
      filename,
      createdAt: new Date().toISOString(),
      size: Buffer.byteLength(payload, 'utf-8')
    };
  }

  public listBackups(): Array<{ filename: string; createdAt: string; size: number }> {
    if (!fs.existsSync(BACKUPS_DIR)) return [];
    return fs.readdirSync(BACKUPS_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const stat = fs.statSync(path.join(BACKUPS_DIR, f));
        return { filename: f, createdAt: stat.mtime.toISOString(), size: stat.size };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public restoreBackup(filename: string): DatabaseSchema {
    const safeName = path.basename(filename);
    const filePath = path.join(BACKUPS_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      throw new Error('Backup file not found.');
    }
    // Create pre-restore safety snapshot first
    this.createBackup('pre-restore');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    const hydrated = this.hydrateDatabase(parsed);
    this.data = hydrated;
    this.saveData(hydrated);
    return hydrated;
  }
}

export const db = new DatabaseManager();
