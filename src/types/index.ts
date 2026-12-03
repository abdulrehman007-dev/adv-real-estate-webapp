export type LegacyListingType = 'sale' | 'rent' | 'land' | 'commercial' | 'other';
export type TransactionType = 'sale' | 'rent' | 'lease' | 'auction' | 'investment' | string;
export type PropertyCategory =
  | 'residential'
  | 'commercial'
  | 'apartment'
  | 'house_villa'
  | 'land_plot'
  | 'rental'
  | 'luxury'
  | 'office_retail'
  | 'industrial'
  | 'international_investment'
  | (string & {});

export type ListingType = LegacyListingType | PropertyCategory;

export type PropertyStatus = 'draft' | 'pending_review' | 'published' | 'paused' | 'archived' | 'rejected';
export type AvailabilityStatus = 'available' | 'under_offer' | 'sold' | 'leased' | 'reserved';
export type PropertyCondition = 'new' | 'excellent' | 'good' | 'renovated' | 'under_construction';
export type UnitSystem = 'sqm' | 'sqft' | 'acres' | 'hectares' | string;

export interface DynamicPropertyCategory {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
}

export interface DynamicMeasurementUnit {
  id: string;
  label: string;
  short: string;
  toSqmFactor: number;
}

export interface ExpenseCategoryDef {
  id: string;
  label: string;
  color?: string;
}

export interface PropertyImage {
  id: string;
  url: string;
  caption?: string;
  altText?: string;
  isMain?: boolean;
  order: number;
}

export interface PropertyVideo {
  id: string;
  url: string;
  title?: string;
  type?: 'upload' | 'youtube' | 'vimeo';
}

export interface PropertyDocument {
  id: string;
  title: string;
  url: string;
  type?: 'floor_plan' | 'brochure' | 'title_deed' | 'inspection_report' | 'other';
  uploadedAt?: string;
}

export interface InspectionSlot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  notes?: string;
}

export type PropertyHistoryCategory =
  | 'sale'
  | 'price_adjustment'
  | 'renovation'
  | 'valuation'
  | 'listing'
  | 'milestone';

export interface PropertyHistoryEvent {
  id: string;
  date: string;
  category: PropertyHistoryCategory;
  title: string;
  description?: string;
  price?: number;
  currency?: string;
  previousPrice?: number;
  source?: string;
}

export interface Property {
  id: string;
  refNumber: string;
  title: string;
  slug: string;
  listingType: LegacyListingType | string;
  category?: PropertyCategory;
  transactionType?: TransactionType;
  price: number;
  originalPrice?: number;
  originalCurrency?: string;
  rentPeriod?: 'weekly' | 'monthly' | 'yearly';
  currency: string;
  country: string;
  region: string;
  city: string;
  address: string;
  hideExactAddress: boolean;
  confidentialPinMode?: 'approximate_pin' | 'locality_only';
  approximateLocation?: string;
  publicLocality?: string;
  publicPinAvailable?: boolean;
  locationPrecision?: 'exact' | 'approximate_pin' | 'locality_only';
  exactLocationDisclosed?: boolean;
  locationPrivacyRadiusMeters?: number;
  approximateCoordinates?: {
    lat: number;
    lng: number;
  } | null;
  coordinates?: {
    lat: number;
    lng: number;
  } | null;
  propertySize: number;
  landSize?: number;
  sizeUnit: UnitSystem;
  bedrooms: number;
  bathrooms: number;
  parkingSpaces: number;
  yearBuilt?: number;
  condition: PropertyCondition;
  availabilityStatus?: AvailabilityStatus;
  publicationDate?: string;
  features: string[];
  specifications?: Record<string, string>;
  status: PropertyStatus;
  rejectionReason?: string;
  description: string;
  contactAgentId?: string;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  ownerClientId?: string;
  ownerName?: string;
  ownerEmail?: string;
  inspectionSchedule: InspectionSlot[];
  images: PropertyImage[];
  videos: PropertyVideo[];
  virtualTourUrl?: string;
  floorPlans?: PropertyDocument[];
  documents?: PropertyDocument[];
  featured?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  canonicalUrl?: string;
  history?: PropertyHistoryEvent[];
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export type UserRole =
  | 'Super Admin'
  | 'Admin'
  | 'Sales Agent'
  | 'Manager'
  | 'Employee'
  | 'Web Developer'
  | 'Marketer'
  | 'Client / Property Owner'
  | 'Tradesperson'
  | string;

export type RbacModule =
  | 'properties'
  | 'agents'
  | 'clients'
  | 'leads'
  | 'crm'
  | 'hrm'
  | 'finance'
  | 'reports'
  | 'customizer'
  | 'pages'
  | 'media'
  | 'blog'
  | 'settings'
  | 'integrations'
  | 'users'
  | 'marketing'
  | 'notifications'
  | 'services';

export type RbacAction =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'export'
  | 'approve'
  | 'publish'
  | 'assign'
  | 'manage';

export type DataScope = 'all' | 'own' | 'assigned' | 'department';
export type DashboardAccessType = 'public' | 'client' | 'agent' | 'employee' | 'admin' | 'superadmin';

export interface RolePermission {
  module: RbacModule;
  actions: RbacAction[];
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystem?: boolean;
  isActive?: boolean;
  dataScope?: DataScope;
  dashboardAccess?: DashboardAccessType;
  assignedPages?: string[];
  permissions: RolePermission[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  whatsappNumber?: string;
  role: UserRole;
  customRoleId?: string;
  isActive: boolean;
  department?: string;
  designation?: string;
  avatarUrl?: string;
  bio?: string;
  specialties?: string[];
  languagesSpoken?: string[];
  preferredCurrency?: string;
  preferredLanguage?: string;
  preferredUnit?: UnitSystem;
  preferredFontHeading?: string;
  preferredFontBody?: string;
  savedPropertyIds?: string[];
  lastLogin?: string;
  createdAt: string;
}

export interface CurrencyDefinition {
  code: string;
  name: string;
  symbol: string;
  locale: string;
  enabled: boolean;
  decimals?: number;
}

export interface ExchangeRatesCache {
  baseCurrency: string;
  rates: Record<string, number>;
  lastUpdated: string;
  provider: string;
  status: 'live' | 'cached_fallback' | 'manual';
  errorMessage?: string;
}

export interface CompanySettings {
  companyName: string;
  brandTagline: string;
  logoUrl?: string;
  logoText: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  websiteUrl?: string;
  officeAddress: string;
  isDemoContact: boolean;
  countriesServed: string[];
  regionsServed: string[];
  defaultCurrency: string;
  currencySymbol: string;
  supportedCurrencies?: CurrencyDefinition[];
  exchangeRateProvider?: 'open-er-api' | 'manual';
  enabledTransactionTypes?: string[];
  measurementUnit: UnitSystem;
  propertyCategories?: DynamicPropertyCategory[];
  measurementUnits?: DynamicMeasurementUnit[];
  expenseCategories?: ExpenseCategoryDef[];
  timezone: string;
  dateFormat?: string;
  language: string;
  supportedLanguages?: string[];
  socialLinks: {
    facebook?: string;
    instagram?: string;
    linkedin?: string;
    twitter?: string;
    youtube?: string;
  };
  companyDescription: string;
  registrationNumber?: string;
  taxNumber?: string;
  licenseNumber?: string;
  primaryColor: string;
  secondaryColor: string;
  accentGold: string;
  fontHeading: string;
  fontBody: string;
  themeStyle: 'luxury-classic' | 'modern-minimal' | 'architectural';
  googleMapsApiKey?: string;
  googleMapsConfigured: boolean;
  cartoApiKey?: string;
  emailSmtpConfigured: boolean;
  smtpSettings?: {
    host?: string;
    port?: number;
    secure?: boolean;
    user?: string;
    password?: string;
    fromEmail?: string;
    fromName?: string;
    hasPassword?: boolean;
  };
  whatsappApiConfigured: boolean;
  whatsappSettings?: {
    phoneNumberId?: string;
    businessAccountId?: string;
    hasToken?: boolean;
  };
  storageProvider?: 'local' | 's3';
  listWithUsEnabled?: boolean;
  tradersEnabled?: boolean;
  securitySettings?: {
    rateLimitEnabled: boolean;
    maxLoginAttempts: number;
    sessionTimeoutHours: number;
    enforceStrongPasswords: boolean;
  };
  setupWizardCompleted: boolean;
}

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'follow_up_required'
  | 'viewing_scheduled'
  | 'negotiation'
  | 'won'
  | 'lost';

export type LeadPriority = 'low' | 'medium' | 'high' | 'vip';

export type LeadInteractionType =
  | 'call'
  | 'phone'
  | 'meeting'
  | 'email'
  | 'whatsapp'
  | 'video_call'
  | 'note'
  | 'inquiry'
  | 'status_change'
  | 'assignment'
  | 'task'
  | 'viewing';

export interface LeadInteraction {
  id: string;
  type: LeadInteractionType;
  summary: string;
  conductedByUserId: string;
  conductedByName: string;
  timestamp: string;
  outcome?: string;
  automated?: boolean;
  metadata?: Record<string, string | number | boolean>;
}

export interface LeadTask {
  id: string;
  title: string;
  dueDate?: string;
  completed: boolean;
  assignedToName?: string;
  createdAt: string;
}

export interface InquiryLead {
  id: string;
  name: string;
  email: string;
  phone: string;
  preferredContact: 'phone' | 'email' | 'whatsapp';
  propertyId?: string;
  propertyTitle?: string;
  clientUserId?: string;
  type: 'property_inquiry' | 'viewing_request' | 'general_contact' | 'valuation' | 'client_submission';
  status: LeadStatus;
  priority?: LeadPriority;
  leadScore?: number;
  estimatedBudget?: number;
  estimatedCurrency?: string;
  tags?: string[];
  lostReason?: string;
  lastContactedAt?: string;
  convertedDealId?: string;
  source: string;
  assignedToUserId?: string;
  assignedToName?: string;
  notes: string;
  interactions: LeadInteraction[];
  tasks?: LeadTask[];
  nextFollowUpDate?: string;
  consentGiven: boolean;
  message?: string;
  createdAt: string;
  updatedAt: string;
}

export type AppointmentStatus =
  | 'requested'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface ViewingAppointment {
  id: string;
  propertyId: string;
  propertyTitle: string;
  clientUserId?: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  agentUserId?: string;
  agentName?: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes?: number;
  meetingType: 'in_person' | 'video_tour' | 'private_charter';
  meetingLink?: string;
  status: AppointmentStatus;
  notes?: string;
  staffNotes?: string;
  clientFeedback?: string;
  clientRating?: number;
  rescheduledFrom?: string;
  reminderSentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLog {
  id: string;
  recipient: string;
  channel: 'email' | 'whatsapp' | 'in_app';
  purpose: string;
  status: 'sent' | 'failed' | 'pending' | 'not_configured';
  message: string;
  timestamp: string;
  errorMessage?: string;
}

export interface InAppNotification {
  id: string;
  userId?: string; // if omitted, broadcast to staff
  targetRole?: string;
  title: string;
  message: string;
  category: 'lead' | 'property' | 'appointment' | 'account' | 'system' | 'finance';
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationTemplate {
  id: string;
  key: string;
  name: string;
  category: 'lead' | 'property_approval' | 'viewing' | 'follow_up' | 'account' | 'system';
  subject: string;
  emailBody: string;
  whatsappBody: string;
  enabled: boolean;
  updatedAt: string;
}

export type PayType =
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'annual'
  | 'project';

export interface HrmEmployee {
  id: string;
  userId?: string;
  roleName?: string;
  fullName: string;
  email: string;
  phone: string;
  department: 'Executive' | 'Sales' | 'Marketing' | 'Property Management' | 'Operations' | 'Finance' | 'IT' | 'Legal' | string;
  designation: string;
  employmentType: 'full_time' | 'part_time' | 'contract' | 'remote';
  employmentStatus: 'active' | 'probation' | 'on_leave' | 'terminated';
  joinDate: string;
  salary?: {
    baseAmount: number;
    currency: string;
    payFrequency: PayType;
    commissionRate?: number;
  };
  onboardingTasks: Array<{
    id: string;
    title: string;
    completed: boolean;
    dueDate?: string;
  }>;
  leaveBalance: {
    annualTotal: number;
    annualUsed: number;
    sickTotal: number;
    sickUsed: number;
  };
  notes?: string;
  documents: Array<{
    id: string;
    title: string;
    fileUrl: string;
    uploadedAt: string;
    isConfidential: boolean;
  }>;
}

export interface HrmAttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: 'present' | 'remote' | 'half_day' | 'absent' | 'on_leave';
  hoursWorked?: number;
  notes?: string;
}

export interface HrmLeaveRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: 'annual' | 'sick' | 'unpaid' | 'maternity_paternity';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
}

export interface HrmPerformanceReview {
  id: string;
  employeeId: string;
  employeeName: string;
  reviewPeriod: string;
  reviewerId: string;
  reviewerName: string;
  rating: number; // 1-5
  strengths: string;
  areasForGrowth: string;
  goals: string;
  reviewDate: string;
}

export interface HrmPayrollEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  payPeriod: string;
  currency: string;
  payFrequency: PayType;
  originalBaseAmount?: number;
  baseSalary: number;
  allowances: number;
  bonus: number;
  commissionEarnings: number;
  grossPay: number;
  taxRatePercent: number;
  taxDeduction: number;
  otherDeductions: number;
  netPay: number;
  status: 'draft' | 'approved' | 'paid';
  paidAt?: string;
  notes?: string;
}

export interface HrmPayrollSheet {
  id: string;
  payPeriod: string;
  periodLabel: string;
  generatedAt: string;
  generatedBy: string;
  status: 'draft' | 'approved' | 'paid';
  entries: HrmPayrollEntry[];
  totalsByCurrency: Record<string, { gross: number; tax: number; net: number; count: number }>;
}

export interface PayrollAuditLogEntry {
  id: string;
  sheetId: string;
  payPeriod: string;
  periodLabel: string;
  employeeId?: string;
  employeeName?: string;
  action: 'generated' | 'entry_updated' | 'status_changed' | 'deleted';
  actorId?: string;
  actorName: string;
  timestamp: string;
  changes: Array<{ field: string; before: string; after: string }>;
  notes?: string;
}

export interface FinancePaymentRecord {
  id: string;
  amount: number;
  currency: string;
  paidAt: string;
  method: 'wire_transfer' | 'escrow' | 'card' | 'cheque' | 'other';
  reference?: string;
  notes?: string;
}

export interface FinanceDeal {
  id: string;
  propertyId: string;
  propertyTitle: string;
  dealType: 'sale' | 'rental' | 'lease' | 'land' | 'commercial' | string;
  clientName: string;
  agentUserId: string;
  agentName: string;
  currency: string;
  transactionValue: number;
  commissionPercentage: number;
  companyRevenue: number;
  agentCommissionRate?: number;
  agentCommissionAmount?: number;
  paidAmount?: number;
  outstandingAmount?: number;
  paymentStatus?: 'unpaid' | 'partial' | 'paid';
  payments?: FinancePaymentRecord[];
  recordedDate: string;
  month: string; // YYYY-MM
  status: 'completed' | 'in_progress' | 'cancelled';
  notes?: string;
}

export interface FinanceExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  month: string; // YYYY-MM
  recordedByName: string;
  notes?: string;
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonLink: string;
  secondaryButtonText?: string;
  secondaryButtonLink?: string;
  order: number;
  active: boolean;
}

export interface HeroSlideAnalytics {
  slideId: string;
  impressions: number;
  clicks: number;
  primaryClicks: number;
  secondaryClicks: number;
  totalDwellMs: number;
  dwellSamples: number;
  lastInteractedAt?: string;
}

export interface SliderSlideMetric {
  slideId: string;
  title: string;
  imageUrl?: string;
  active: boolean;
  impressionCount: number;
  impressions: number;
  clicks: number;
  primaryClicks: number;
  secondaryClicks: number;
  clickThroughRate: number;
  ctrPercent: number;
  dwellTime: number;
  totalDwellSeconds: number;
  avgDwellSeconds: number;
  dwellSamples: number;
  lastInteractedAt?: string;
}

export interface HeroSlideDailyStat {
  impressions: number;
  clicks: number;
  primaryClicks: number;
  secondaryClicks: number;
  totalDwellMs: number;
  dwellSamples: number;
  lastInteractedAt?: string;
}

export interface HeroSlideDailyBucket {
  date: string;
  impressions: number;
  clicks: number;
  totalDwellMs: number;
  dwellSamples: number;
  bySlide?: Record<string, HeroSlideDailyStat>;
}

export type SliderDateRangePreset = '7d' | '14d' | '30d' | 'all' | 'custom';

export interface SliderTrendPoint {
  date: string;
  impressionCount: number;
  clicks: number;
  clickThroughRate: number;
  dwellTime: number;
  totalDwellSeconds: number;
}

export interface SliderAnalyticsReport {
  slides: SliderSlideMetric[];
  trends: SliderTrendPoint[];
  range?: {
    preset: SliderDateRangePreset;
    startDate: string | null;
    endDate: string | null;
  };
  totals: {
    impressionCount: number;
    impressions: number;
    clicks: number;
    clickThroughRate: number;
    ctrPercent: number;
    dwellTime: number;
    totalDwellSeconds: number;
    avgDwellSeconds: number;
  };
}

export interface TestimonialItem {
  id: string;
  quote: string;
  author: string;
  role?: string;
  location: string;
  rating?: number;
  active: boolean;
  order: number;
  status?: 'pending' | 'approved' | 'rejected';
  clientUserId?: string;
  clientEmail?: string;
  propertyId?: string;
  propertyTitle?: string;
  transactionType?: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface FloatingWhatsAppConfig {
  added: boolean;
  enabled: boolean;
  phoneNumber: string;
  buttonLabel: string;
  prefilledMessage: string;
  position: 'bottom-right' | 'bottom-left';
  style: 'pill' | 'icon';
  accentColor: string;
}

export interface ThemePaletteConfig {
  mode: 'light' | 'dark';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  cardBackground: string;
  textColor: string;
  headingColor: string;
  buttonBg: string;
  buttonText: string;
  hoverColor: string;
  borderColor: string;
  navBg: string;
  navText: string;
  footerBg: string;
  footerText: string;
  fontHeading: string;
  fontBody: string;
  borderRadius: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  spacingScale: 'compact' | 'comfortable' | 'spacious';
  shadowLevel: 'none' | 'subtle' | 'elevated';
}

export interface ThemeConfigurations {
  public: ThemePaletteConfig;
  client: ThemePaletteConfig;
  agent: ThemePaletteConfig;
  employee: ThemePaletteConfig;
  admin: ThemePaletteConfig;
  superadmin: ThemePaletteConfig;
}

export interface CustomizerSectionItem {
  id: string;
  label: string;
  visible: boolean;
  order: number;
  heading?: string;
  subheading?: string;
  bodyText?: string;
  buttonText?: string;
  buttonLink?: string;
  secondaryButtonText?: string;
  secondaryButtonLink?: string;
  eyebrowText?: string;
  backgroundColor?: string;
  textColor?: string;
  paddingClass?: string;
  imageUrl?: string;
  videoUrl?: string;
}

export interface CustomizerHeaderConfig {
  showLogoImage?: boolean;
  showBrandText?: boolean;
  logoHeightPx?: number;
  showListPropertyButton?: boolean;
  listPropertyLabel?: string;
  listPropertyLink?: string;
  showSignInButton?: boolean;
  signInLabel?: string;
  announcementLinkLabel?: string;
}

export interface CustomizerFooterLink {
  id?: string;
  label: string;
  link: string;
  visible?: boolean;
}

export interface CustomizerFooterConfig {
  visible?: boolean;
  sectorsHeading?: string;
  sectorsLinks?: CustomizerFooterLink[];
  companyHeading?: string;
  companyLinks?: CustomizerFooterLink[];
  contactHeading?: string;
  showLicenseInfo?: boolean;
  showSocialLinks?: boolean;
  showWhatsappButton?: boolean;
  whatsappButtonLabel?: string;
  legalLinks?: CustomizerFooterLink[];
}

export interface CustomizerSettings {
  brandName: string;
  logoText: string;
  logoUrl?: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentGold: string;
  fontHeading: string;
  fontBody: string;
  announcementBar: {
    enabled: boolean;
    text: string;
    linkUrl?: string;
  };
  heroSlider: HeroSlide[];
  sliderSpeed: number; // in seconds
  sliderAutoPlay: boolean;
  sliderTransition: 'fade' | 'slide';
  showCurrencySelector?: boolean;
  showLanguageSelector?: boolean;
  testimonials?: TestimonialItem[];
  floatingWhatsApp?: FloatingWhatsAppConfig;
  navMenuItems: Array<{
    id: string;
    label: string;
    link: string;
    visible?: boolean;
    children?: Array<{ label: string; link: string; description?: string }>;
  }>;
  sectionsOrder: CustomizerSectionItem[];
  themes?: ThemeConfigurations;
  propertyCategories?: Array<{
    id: string;
    label: string;
    description: string;
    icon?: string;
    imageUrl?: string;
    visible: boolean;
  }>;
  headerConfig?: CustomizerHeaderConfig;
  footerConfig?: CustomizerFooterConfig;
  footerText: string;
  copyrightText: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  ogImage?: string;
  updatedAt: string;
}

export interface CustomizerRevision {
  id: string;
  publishedAt: string;
  publishedByName: string;
  snapshot: CustomizerSettings;
  note?: string;
}

export type PageSectionType =
  | 'hero'
  | 'rich_text'
  | 'property_grid'
  | 'feature_cards'
  | 'stats_band'
  | 'media_gallery'
  | 'video_showcase'
  | 'cta_banner'
  | 'faq_accordion'
  | 'contact_block'
  | 'testimonials';

export interface PageSectionBlock {
  id: string;
  type: PageSectionType;
  title: string;
  subtitle?: string;
  content?: string;
  buttonText?: string;
  buttonLink?: string;
  imageUrl?: string;
  videoUrl?: string;
  galleryImages?: string[];
  items?: Array<{
    id: string;
    title: string;
    description: string;
    icon?: string;
    imageUrl?: string;
    value?: string;
  }>;
  settings?: {
    backgroundColor?: string;
    textColor?: string;
    alignment?: 'left' | 'center' | 'right';
    padding?: 'sm' | 'md' | 'lg';
    visible?: boolean;
    propertyCategoryFilter?: string;
  };
  order: number;
}

export interface DynamicPageCustomConfig {
  bannerEyebrow?: string;
  bannerTitle?: string;
  bannerSubtitle?: string;
  accentNote?: string;
  showHero?: boolean;
  showDefaultContent?: boolean;
}

export interface DynamicPage {
  id: string;
  title: string;
  slug: string;
  status: 'published' | 'draft' | 'unpublished';
  visibility: 'public' | 'authenticated' | 'hidden';
  showInNav: boolean;
  navOrder: number;
  showHeader: boolean;
  showFooter: boolean;
  layout: 'standard' | 'full_width' | 'sidebar' | 'landing';
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  canonicalUrl?: string;
  featuredImage?: string;
  isDefault?: boolean;
  isSystemPage?: boolean;
  systemRoute?: string;
  customConfig?: DynamicPageCustomConfig;
  sections: PageSectionBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage?: string;
  category: string;
  tags: string[];
  authorId?: string;
  authorName: string;
  status: 'published' | 'draft';
  publishedAt: string;
  updatedAt: string;
}

export interface MediaLibraryItem {
  id: string;
  filename: string;
  originalName: string;
  url: string;
  mediaType: 'image' | 'video' | 'document';
  folder: string;
  size: number;
  mimetype: string;
  altText?: string;
  uploadedById?: string;
  uploadedByName?: string;
  createdAt: string;
}

export interface TranslationDictionary {
  code: string;
  name: string;
  nativeName: string;
  rtl: boolean;
  entries: Record<string, string>;
}

export interface ErrorLogEntry {
  id: string;
  level: 'error' | 'warn';
  source: string;
  message: string;
  stack?: string;
  userId?: string;
  timestamp: string;
}

export interface Tradesperson {
  id: string;
  userId?: string;
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  tradeCategory: 'electrical' | 'plumbing' | 'general_building' | 'painting' | 'landscaping' | 'carpentry' | 'cleaning' | 'roofing' | 'hvac';
  licenseNumber: string;
  insuranceDocUrl?: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  approvalNotes?: string;
  rating: number;
  completedJobsCount: number;
  joinedAt: string;
}

export interface ServiceJob {
  id: string;
  refNumber: string;
  title: string;
  category: string;
  description: string;
  propertyAddress: string;
  budgetEstimate?: number;
  urgency: 'routine' | 'standard' | 'urgent' | 'emergency';
  status: 'open' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  assignedTradespersonId?: string;
  assignedTradespersonName?: string;
  quotes: Array<{
    id: string;
    tradespersonId: string;
    tradespersonName: string;
    amount: number;
    notes: string;
    submittedAt: string;
  }>;
  documents: Array<{
    id: string;
    title: string;
    fileUrl: string;
    uploadedAt: string;
  }>;
  messages: Array<{
    id: string;
    senderId: string;
    senderName: string;
    role: string;
    message: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  userId?: string;
  userName: string;
  action: string;
  module: string;
  details: string;
  ipAddress?: string;
  timestamp: string;
}

export interface EmployeePropertyGoal {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  month: string; // YYYY-MM
  targetSalesVolume: number; // Base currency (e.g. USD)
  targetListingsCount: number;
  targetClosedDeals?: number;
  currency: string;
  notes?: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeePropertyGoalProgress extends EmployeePropertyGoal {
  actualSalesVolume: number;
  actualListingsCount: number;
  actualClosedDeals: number;
  totalAssignedListings: number;
  salesProgressPercent: number;
  listingsProgressPercent: number;
  overallProgressPercent: number;
  status: 'achieved' | 'on_track' | 'at_risk';
}

export type StaffActivityType = 'property_assignment' | 'client_visit';

export interface StaffActivityMapEvent {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  avatarUrl?: string;
  activityType: StaffActivityType;
  title: string;
  subtitle: string;
  propertyId?: string;
  propertyTitle?: string;
  propertyRef?: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  status: string;
  date: string;
  clientName?: string;
  price?: number;
  currency?: string;
}

export interface StaffActivityMapSummary {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  assignmentCount: number;
  visitCount: number;
  totalActivities: number;
  latestDate: string;
  primaryCity?: string;
}

export interface PropertyPriceAlert {
  id: string;
  userId: string;
  userName: string;
  email: string;
  propertyId: string;
  propertyTitle: string;
  propertySlug?: string;
  propertyRef?: string;
  city?: string;
  country?: string;
  imageUrl?: string;
  baselinePrice: number;
  currentPrice?: number;
  currency: string;
  active: boolean;
  lastNotifiedPrice?: number;
  lastNotifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ConciergeServiceId =
  | 'property_staging'
  | 'private_viewing'
  | 'legal_review'
  | 'architectural_appraisal'
  | 'relocation_concierge';

export type ConciergeRequestStatus =
  | 'requested'
  | 'in_review'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface ConciergeRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  propertyId: string;
  propertyTitle: string;
  propertySlug?: string;
  propertyRef?: string;
  city?: string;
  country?: string;
  imageUrl?: string;
  services: ConciergeServiceId[];
  preferredDate?: string;
  notes?: string;
  staffNotes?: string;
  status: ConciergeRequestStatus;
  assignedAgentName?: string;
  createdAt: string;
  updatedAt: string;
}

