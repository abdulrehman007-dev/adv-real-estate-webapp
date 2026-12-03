import type {
  CompanySettings,
  User,
  RoleDefinition,
  Property,
  InquiryLead,
  ViewingAppointment,
  HrmEmployee,
  HrmAttendanceRecord,
  HrmLeaveRecord,
  HrmPerformanceReview,
  HrmPayrollSheet,
  EmployeePropertyGoal,
  EmployeePropertyGoalProgress,
  StaffActivityMapEvent,
  StaffActivityMapSummary,
  FinanceDeal,
  FinanceExpense,
  DynamicPropertyCategory,
  DynamicMeasurementUnit,
  ExpenseCategoryDef,
  CustomizerSettings,
  CustomizerRevision,
  DynamicPage,
  BlogPost,
  MediaLibraryItem,
  InAppNotification,
  NotificationTemplate,
  TranslationDictionary,
  CurrencyDefinition,
  Tradesperson,
  ServiceJob,
  AuditLog,
  ErrorLogEntry,
  SliderAnalyticsReport,
  TestimonialItem,
  PropertyPriceAlert,
  ConciergeRequest,
  ConciergeRequestStatus,
  ConciergeServiceId
} from '../types/index.ts';

const TOKEN_KEY = 'rea_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage access errors in restricted iframe environments
  }
}

export function removeStoredToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted iframe environments
  }
}

export async function downloadAuthenticatedFile(url: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(endpoint, {
    ...options,
    headers
  });

  if (!response.ok) {
    let errorMsg = `Request failed (${response.status})`;
    try {
      const errorData = await response.json();
      errorMsg = errorData.error || errorData.message || errorMsg;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }

  return response.json();
}

export const api = {
  // Setup & First-Run
  getSetupStatus: () => request<{ setupWizardCompleted: boolean; hasSuperAdmin: boolean; companyName: string; isDemoContact: boolean }>('/api/setup/status'),
  completeSetup: (data: any) => request<{ success: boolean; token: string; companySettings: CompanySettings }>('/api/setup/complete', {
    method: 'POST',
    body: JSON.stringify(data)
  }),

  // Auth & Profile & Saved Properties
  login: (credentials: { email: string; password: string }) =>
    request<{ success: boolean; token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials)
    }),
  register: (data: any) =>
    request<{ success: boolean; token: string; user: User; message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getCurrentUser: () => request<{ user: User; roleDefinition: RoleDefinition | null }>('/api/auth/me'),
  updateProfile: (data: any) =>
    request<{ success: boolean; user: User; message: string }>('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  getSavedProperties: () => request<{ savedIds: string[]; properties: Property[] }>('/api/auth/saved-properties'),
  toggleSavedProperty: (propertyId: string) =>
    request<{ success: boolean; saved: boolean; savedIds: string[] }>(`/api/auth/saved-properties/${propertyId}`, {
      method: 'POST'
    }),

  // Public Agents Directory
  getAgents: () => request<{ agents: any[] }>('/api/auth/agents'),
  getAgentProfile: (id: string) => request<{ agent: any; properties: Property[] }>(`/api/auth/agents/${id}`),

  // Company Settings & Currency Rates
  getPublicCompany: () => request<CompanySettings>('/api/company/public'),
  getAdminCompany: () => request<CompanySettings>('/api/company'),
  updateCompany: (settings: Partial<CompanySettings> & { smtpSettings?: any; whatsappSettings?: any }) =>
    request<{ success: boolean; companySettings: CompanySettings }>('/api/company', {
      method: 'PUT',
      body: JSON.stringify(settings)
    }),
  getCurrencyRates: (refresh = false) =>
    request<{
      baseCurrency: string;
      rates: Record<string, number>;
      lastUpdated: string;
      provider: string;
      status: 'live' | 'cached_fallback' | 'manual';
      errorMessage?: string;
      currencies: CurrencyDefinition[];
      allCurrencies: CurrencyDefinition[];
    }>(`/api/currency/rates${refresh ? '?refresh=true' : ''}`),
  updateCurrencyConfig: (data: any) =>
    request<{ success: boolean; exchangeRates: any; companySettings: CompanySettings }>('/api/currency/config', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  // Properties (Public & Client)
  getProperties: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{ properties: Property[]; total: number; page: number; totalPages: number; hasMore: boolean }>(`/api/properties?${query}`);
  },
  getProperty: (idOrSlug: string) =>
    request<{ property: Property; agent: any; related: Property[] }>(`/api/properties/${idOrSlug}`),
  generatePropertyQuickSummary: (idOrSlug: string) =>
    request<{ success: boolean; summary: string; model: string; generatedAt: string }>(
      `/api/properties/${encodeURIComponent(idOrSlug)}/quick-summary`,
      { method: 'POST' }
    ),
  clientSubmitProperty: (data: any) =>
    request<{ success: boolean; property: Property; message: string }>('/api/properties/client-submit', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getClientMyListings: () => request<{ properties: Property[] }>('/api/properties/client/my-listings'),
  updateClientListing: (id: string, data: any) =>
    request<{ success: boolean; property: Property }>('/api/properties/client/my-listings/' + id, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  // Properties (Admin & Agent)
  getAdminProperties: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{ properties: Property[]; counts: Record<string, number> }>(`/api/properties/admin/all?${query}`);
  },
  createProperty: (data: any) =>
    request<{ success: boolean; property: Property }>('/api/properties/admin/create', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateProperty: (id: string, data: any) =>
    request<{ success: boolean; property: Property }>(`/api/properties/admin/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  changePropertyStatus: (id: string, status: string, rejectionReason?: string) =>
    request<{ success: boolean; property: Property }>(`/api/properties/admin/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, rejectionReason })
    }),
  duplicateProperty: (id: string) =>
    request<{ success: boolean; property: Property }>(`/api/properties/admin/${id}/duplicate`, {
      method: 'POST'
    }),
  deleteProperty: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/properties/admin/${id}`, {
      method: 'DELETE'
    }),
  getPropertyMeta: () =>
    request<{ categories: DynamicPropertyCategory[]; units: DynamicMeasurementUnit[] }>('/api/properties/meta/config'),
  updatePropertyCategories: (categories: DynamicPropertyCategory[]) =>
    request<{ success: boolean; categories: DynamicPropertyCategory[]; message: string }>('/api/properties/meta/categories', {
      method: 'PUT',
      body: JSON.stringify({ categories })
    }),
  updatePropertyUnits: (units: DynamicMeasurementUnit[]) =>
    request<{ success: boolean; units: DynamicMeasurementUnit[]; message: string }>('/api/properties/meta/units', {
      method: 'PUT',
      body: JSON.stringify({ units })
    }),

  // Media Uploads & Centralized Media Library
  uploadPropertyMedia: async (files: File[]) => {
    const formData = new FormData();
    files.forEach(f => formData.append('media', f));
    return request<{ success: boolean; files: Array<{ id: string; url: string; originalName: string; isVideo: boolean; caption: string; altText: string; order: number }> }>('/api/upload/property-media', {
      method: 'POST',
      body: formData
    });
  },
  uploadPrivateDocument: async (file: File) => {
    const formData = new FormData();
    formData.append('document', file);
    return request<{ success: boolean; file: { id: string; secureUrl: string; originalName: string; size: number } }>('/api/upload/private-document', {
      method: 'POST',
      body: formData
    });
  },
  getMediaLibrary: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{ items: MediaLibraryItem[]; folders: string[] }>(`/api/media?${query}`);
  },
  uploadMediaLibrary: async (files: File[], folder = 'general') => {
    const formData = new FormData();
    formData.append('folder', folder);
    files.forEach(f => formData.append('files', f));
    return request<{ success: boolean; items: MediaLibraryItem[] }>('/api/media/upload', {
      method: 'POST',
      body: formData
    });
  },
  registerMediaUrl: (data: any) =>
    request<{ success: boolean; item: MediaLibraryItem }>('/api/media/register-url', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateMediaItem: (id: string, data: any) =>
    request<{ success: boolean; item: MediaLibraryItem }>(`/api/media/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteMediaItem: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/media/${id}`, {
      method: 'DELETE'
    }),
  getImageBase64: (url: string) =>
    request<{ dataUrl: string; mime: string }>(`/api/media/image-base64?url=${encodeURIComponent(url)}`),

  // CRM & Viewing Appointments
  submitInquiry: (data: any) =>
    request<{ success: boolean; leadId: string; message: string; notificationStatus: any }>('/api/crm/inquire', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getMyInquiries: () => request<{ inquiries: InquiryLead[] }>('/api/crm/my-inquiries'),
  getLeads: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{
      leads: InquiryLead[];
      pipelineCounts: Record<string, number>;
      analytics?: {
        total: number;
        activeCount: number;
        wonCount: number;
        lostCount: number;
        conversionRate: number;
        overdueFollowUps: number;
        vipHighCount: number;
        unassignedCount: number;
        avgLeadScore: number;
        upcomingAppointmentsCount: number;
        sourceBreakdown: Array<{ name: string; count: number }>;
      };
      recentNotifications: any[];
    }>(`/api/crm?${query}`);
  },
  getCrmActivityLog: (params?: { leadId?: string; type?: string; search?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.leadId) qs.set('leadId', params.leadId);
    if (params?.type) qs.set('type', params.type);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return request<{
      activities: Array<{
        id: string;
        type: string;
        summary: string;
        conductedByUserId: string;
        conductedByName: string;
        timestamp: string;
        outcome?: string;
        automated?: boolean;
        metadata?: Record<string, string | number | boolean>;
        leadId: string;
        leadName: string;
        leadEmail: string;
        leadStatus: string;
        leadPriority?: string;
        propertyId?: string;
        propertyTitle?: string;
        assignedToName?: string;
      }>;
      total: number;
      counts: Record<string, number>;
    }>(q ? `/api/crm/activity-log?${q}` : '/api/crm/activity-log');
  },
  createLead: (data: any) =>
    request<{ success: boolean; lead: InquiryLead }>('/api/crm/create', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateLeadStatus: (id: string, data: any) =>
    request<{ success: boolean; lead: InquiryLead }>(`/api/crm/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  bulkUpdateLeads: (payload: { ids: string[]; status?: string; priority?: string; assignedToUserId?: string }) =>
    request<{ success: boolean; updatedCount: number }>('/api/crm/bulk-update', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  deleteLead: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/crm/${id}`, {
      method: 'DELETE'
    }),
  recordLeadInteraction: (id: string, data: any) =>
    request<{ success: boolean; lead: InquiryLead }>(`/api/crm/${id}/interactions`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  createLeadTask: (leadId: string, data: { title: string; dueDate?: string; assignedToName?: string }) =>
    request<{ success: boolean; lead: InquiryLead }>(`/api/crm/${leadId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateLeadTask: (leadId: string, taskId: string, data: { completed?: boolean; title?: string; dueDate?: string }) =>
    request<{ success: boolean; lead: InquiryLead }>(`/api/crm/${leadId}/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteLeadTask: (leadId: string, taskId: string) =>
    request<{ success: boolean; lead: InquiryLead }>(`/api/crm/${leadId}/tasks/${taskId}`, {
      method: 'DELETE'
    }),
  convertLeadToDeal: (leadId: string, data?: { transactionValue?: number; commissionPercentage?: number; notes?: string }) =>
    request<{ success: boolean; message: string; lead: InquiryLead; deal: FinanceDeal }>(`/api/crm/${leadId}/convert-deal`, {
      method: 'POST',
      body: JSON.stringify(data || {})
    }),
  getAppointments: (params?: Record<string, string>) => {
    const query = params ? new URLSearchParams(params).toString() : '';
    return request<{ appointments: ViewingAppointment[]; conflicts?: Record<string, string[]> }>(
      query ? `/api/crm/appointments/list?${query}` : '/api/crm/appointments/list'
    );
  },
  createAppointment: (data: any) =>
    request<{ success: boolean; appointment: ViewingAppointment; message: string; conflictWarning?: string }>('/api/crm/appointments', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateAppointment: (id: string, data: any) =>
    request<{ success: boolean; appointment: ViewingAppointment }>(`/api/crm/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  updateAppointmentStatus: (id: string, status: string) =>
    request<{ success: boolean; appointment: ViewingAppointment }>(`/api/crm/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  sendAppointmentReminder: (id: string) =>
    request<{ success: boolean; appointment: ViewingAppointment; message: string }>(`/api/crm/appointments/${id}/remind`, {
      method: 'POST'
    }),

  // Users & Dynamic Roles
  getUsers: () => request<{ users: User[]; roles: Array<RoleDefinition & { assignedUsersCount?: number }> }>('/api/users'),
  createUser: (data: any) =>
    request<{ success: boolean; user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateUser: (id: string, data: any) =>
    request<{ success: boolean; user: User }>(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteUser: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/users/${id}`, {
      method: 'DELETE'
    }),
  getRoles: () => request<{ roles: Array<RoleDefinition & { assignedUsersCount?: number }> }>('/api/users/roles/list'),
  createRole: (data: any) =>
    request<{ success: boolean; role: RoleDefinition }>('/api/users/roles/custom', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  cloneRole: (id: string) =>
    request<{ success: boolean; role: RoleDefinition }>(`/api/users/roles/${id}/clone`, {
      method: 'POST'
    }),
  updateRole: (id: string, data: any) =>
    request<{ success: boolean; role: RoleDefinition }>(`/api/users/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  toggleRoleStatus: (id: string, isActive: boolean) =>
    request<{ success: boolean; role: RoleDefinition }>(`/api/users/roles/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive })
    }),
  deleteRole: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/users/roles/${id}`, {
      method: 'DELETE'
    }),

  // HRM
  getHrmEmployees: () => request<{ employees: HrmEmployee[]; userCanSeePayroll: boolean }>('/api/hrm/employees'),
  createHrmEmployee: (data: any) =>
    request<{ success: boolean; employee: HrmEmployee }>('/api/hrm/employees', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateHrmEmployee: (id: string, data: any) =>
    request<{ success: boolean; employee: HrmEmployee }>(`/api/hrm/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteHrmEmployee: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/hrm/employees/${id}`, {
      method: 'DELETE'
    }),
  bulkUpdateHrmEmployees: (ids: string[], updates: any) =>
    request<{ success: boolean; updatedCount: number; message: string }>('/api/hrm/employees/bulk-update', {
      method: 'PUT',
      body: JSON.stringify({ ids, updates })
    }),
  bulkDeleteHrmEmployees: (ids: string[]) =>
    request<{ success: boolean; deletedCount: number; message: string }>('/api/hrm/employees/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids })
    }),
  importHrmEmployeesCsv: (rows: Array<Record<string, any>>, duplicateMode: 'skip' | 'update' = 'skip') =>
    request<{
      success: boolean;
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
      errors: Array<{ row: number; message: string }>;
      message: string;
    }>('/api/hrm/employees/import-csv', {
      method: 'POST',
      body: JSON.stringify({ rows, duplicateMode })
    }),
  attachHrmDocument: (id: string, data: any) =>
    request<{ success: boolean; employee: HrmEmployee }>(`/api/hrm/employees/${id}/documents`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getHrmAttendance: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{ attendance: HrmAttendanceRecord[] }>(`/api/hrm/attendance?${query}`);
  },
  recordHrmAttendance: (data: any) =>
    request<{ success: boolean; record: HrmAttendanceRecord }>('/api/hrm/attendance', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getHrmLeave: () => request<{ leaveRecords: HrmLeaveRecord[] }>('/api/hrm/leave'),
  applyHrmLeave: (data: any) =>
    request<{ success: boolean; leaveRecord: HrmLeaveRecord }>('/api/hrm/leave', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  reviewHrmLeave: (id: string, status: string) =>
    request<{ success: boolean; leaveRecord: HrmLeaveRecord }>(`/api/hrm/leave/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  getHrmPerformance: () => request<{ reviews: HrmPerformanceReview[] }>('/api/hrm/performance'),
  recordHrmPerformance: (data: any) =>
    request<{ success: boolean; review: HrmPerformanceReview }>('/api/hrm/performance', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getPayrollSheets: () => request<{ sheets: HrmPayrollSheet[] }>('/api/hrm/payroll'),
  generatePayrollSheet: (data: { payPeriod: string; defaultTaxRatePercent?: number; defaultAllowances?: number; includeInactive?: boolean }) =>
    request<{ success: boolean; sheet: HrmPayrollSheet; message: string }>('/api/hrm/payroll/generate', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updatePayrollEntry: (sheetId: string, entryId: string, data: any) =>
    request<{ success: boolean; sheet: HrmPayrollSheet }>(`/api/hrm/payroll/${sheetId}/entries/${entryId}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  updatePayrollSheetStatus: (sheetId: string, status: 'draft' | 'approved' | 'paid') =>
    request<{ success: boolean; sheet: HrmPayrollSheet }>(`/api/hrm/payroll/${sheetId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  deletePayrollSheet: (sheetId: string) =>
    request<{ success: boolean; message: string }>(`/api/hrm/payroll/${sheetId}`, {
      method: 'DELETE'
    }),
  getPayrollAuditLogs: (params?: { payPeriod?: string; employeeId?: string; action?: string }) => {
    const qs = new URLSearchParams();
    if (params?.payPeriod) qs.set('payPeriod', params.payPeriod);
    if (params?.employeeId) qs.set('employeeId', params.employeeId);
    if (params?.action) qs.set('action', params.action);
    const q = qs.toString();
    return request<{ logs: any[] }>(q ? `/api/hrm/payroll/audit-logs?${q}` : '/api/hrm/payroll/audit-logs');
  },

  // Finance
  getFinanceSummary: (params?: Record<string, string>) => {
    const query = new URLSearchParams(params).toString();
    return request<{
      baseCurrency: string;
      metrics: {
        totalTransactionValue: number;
        totalCompanyRevenue: number;
        totalAgentCommissions: number;
        totalCollectedPayments: number;
        totalOutstandingAmount: number;
        projectedRevenueInProgress: number;
        totalExpenses: number;
        netProfit: number;
        completedDealsCount: number;
        inProgressDealsCount: number;
        totalDealsCount: number;
      };
      totalsByOriginalCurrency: any[];
      dealsByType: any;
      deals: FinanceDeal[];
      expenses: FinanceExpense[];
      expenseCategories: ExpenseCategoryDef[];
      timeline: any[];
    }>(`/api/finance/summary?${query}`);
  },
  recordFinanceDeal: (data: any) =>
    request<{ success: boolean; deal: FinanceDeal }>('/api/finance/deals', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  recordDealPayment: (dealId: string, data: any) =>
    request<{ success: boolean; deal: FinanceDeal }>(`/api/finance/deals/${dealId}/payments`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  recordFinanceExpense: (data: any) =>
    request<{ success: boolean; expense: FinanceExpense }>('/api/finance/expenses', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateFinanceExpense: (id: string, data: any) =>
    request<{ success: boolean; expense: FinanceExpense; message: string }>(`/api/finance/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteFinanceExpense: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/finance/expenses/${id}`, {
      method: 'DELETE'
    }),
  createExpenseCategory: (data: { label: string; color?: string; id?: string }) =>
    request<{ success: boolean; categories: ExpenseCategoryDef[]; message: string }>('/api/finance/expense-categories', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateExpenseCategory: (id: string, data: { label?: string; color?: string }) =>
    request<{ success: boolean; categories: ExpenseCategoryDef[]; message: string }>(`/api/finance/expense-categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteExpenseCategory: (id: string) =>
    request<{ success: boolean; categories: ExpenseCategoryDef[]; message: string }>(`/api/finance/expense-categories/${id}`, {
      method: 'DELETE'
    }),

  // Customizer & Theme Builder
  getPublicCustomizer: () => request<CustomizerSettings>('/api/customizer/public'),
  getAdminCustomizer: () => request<{ settings: CustomizerSettings; revisions: CustomizerRevision[] }>('/api/customizer'),
  publishCustomizer: (settings: Partial<CustomizerSettings>, revisionNote?: string) =>
    request<{ success: boolean; settings: CustomizerSettings; revisions: CustomizerRevision[] }>('/api/customizer/publish', {
      method: 'PUT',
      body: JSON.stringify({ ...settings, revisionNote })
    }),
  rollbackCustomizer: (revisionId: string) =>
    request<{ success: boolean; settings: CustomizerSettings }>(`/api/customizer/rollback/${revisionId}`, {
      method: 'POST'
    }),
  getCustomizerDefaults: () => request<CustomizerSettings>('/api/customizer/defaults'),
  resetCustomizerDefaults: () =>
    request<{ success: boolean; settings: CustomizerSettings; revisions: CustomizerRevision[] }>('/api/customizer/reset', {
      method: 'POST'
    }),
  trackSliderEvent: (payload: {
    slideId: string;
    eventType: 'impression' | 'click' | 'dwell';
    ctaType?: 'primary' | 'secondary';
    dwellMs?: number;
  }): void => {
    try {
      fetch('/api/analytics/slider/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch {
      // Ignore background telemetry transport issues
    }
  },
  getSliderAnalytics: (params?: {
    range?: '7d' | '14d' | '30d' | 'all' | 'custom';
    startDate?: string;
    endDate?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const query = qs.toString();
    return request<SliderAnalyticsReport>(query ? `/api/analytics/slider?${query}` : '/api/analytics/slider');
  },
  resetSliderAnalytics: () =>
    request<{ success: boolean; message: string }>('/api/analytics/slider', {
      method: 'DELETE'
    }),
  trackHeroSlideEvent: (payload: {
    slideId: string;
    eventType: 'impression' | 'click' | 'dwell';
    ctaType?: 'primary' | 'secondary';
    dwellMs?: number;
  }): void => {
    try {
      fetch('/api/analytics/slider/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch {
      // Ignore background telemetry transport issues
    }
  },
  getHeroAnalytics: () => request<SliderAnalyticsReport>('/api/analytics/slider'),
  resetHeroAnalytics: () =>
    request<{ success: boolean; message: string }>('/api/analytics/slider', {
      method: 'DELETE'
    }),

  // Testimonials & Client Reviews (Database-Backed + Moderation)
  getPublicTestimonials: () =>
    request<{ testimonials: TestimonialItem[]; stats?: { totalApproved: number; averageRating: number } }>('/api/testimonials/public'),
  getTestimonials: () => request<{ testimonials: TestimonialItem[] }>('/api/testimonials'),
  getMyTestimonials: () => request<{ testimonials: TestimonialItem[] }>('/api/testimonials/my'),
  submitClientTestimonial: (payload: {
    quote: string;
    rating: number;
    role?: string;
    location?: string;
    propertyId?: string;
    propertyTitle?: string;
    transactionType?: string;
    author?: string;
  }) =>
    request<{ success: boolean; message: string; testimonial: TestimonialItem }>('/api/testimonials/submit', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  deleteMyTestimonial: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/testimonials/my/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),
  moderateTestimonial: (id: string, decision: 'approved' | 'rejected', rejectionReason?: string) =>
    request<{ success: boolean; testimonial: TestimonialItem; testimonials: TestimonialItem[] }>(
      `/api/testimonials/${encodeURIComponent(id)}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify({ decision, rejectionReason })
      }
    ),
  createTestimonial: (payload: Omit<TestimonialItem, 'id' | 'order'>) =>
    request<{ success: boolean; testimonial: TestimonialItem; testimonials: TestimonialItem[] }>('/api/testimonials', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  updateTestimonial: (id: string, payload: Partial<TestimonialItem>) =>
    request<{ success: boolean; testimonial: TestimonialItem; testimonials: TestimonialItem[] }>(`/api/testimonials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),
  reorderTestimonials: (orderedIds: string[]) =>
    request<{ success: boolean; testimonials: TestimonialItem[] }>('/api/testimonials/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds })
    }),
  deleteTestimonial: (id: string) =>
    request<{ success: boolean; testimonials: TestimonialItem[] }>(`/api/testimonials/${id}`, {
      method: 'DELETE'
    }),
  bulkUpdateTestimonialsStatus: (ids: string[], active?: boolean) =>
    request<{ success: boolean; updatedCount: number; testimonials: TestimonialItem[] }>('/api/testimonials/bulk-status', {
      method: 'PUT',
      body: JSON.stringify(active !== undefined ? { ids, active } : { ids })
    }),
  bulkDeleteTestimonials: (ids: string[]) =>
    request<{ success: boolean; deletedCount: number; testimonials: TestimonialItem[] }>('/api/testimonials/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids })
    }),

  // Dynamic Pages & Blog CMS
  getPublicPages: () => request<{ pages: DynamicPage[] }>('/api/pages/public'),
  getPublicPageBySlug: (slug: string) => request<{ page: DynamicPage }>(`/api/pages/public/slug/${slug}`),
  getAdminPages: () => request<{ pages: DynamicPage[] }>('/api/pages/admin'),
  createPage: (data: any) =>
    request<{ success: boolean; page: DynamicPage }>('/api/pages/admin', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updatePage: (id: string, data: any) =>
    request<{ success: boolean; page: DynamicPage }>(`/api/pages/admin/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  duplicatePage: (id: string) =>
    request<{ success: boolean; page: DynamicPage }>(`/api/pages/admin/${id}/duplicate`, {
      method: 'POST'
    }),
  reorderPages: (orderedIds: string[]) =>
    request<{ success: boolean; pages: DynamicPage[] }>('/api/pages/admin/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds })
    }),
  deletePage: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/pages/admin/${id}`, {
      method: 'DELETE'
    }),

  getPublicBlogPosts: () => request<{ posts: BlogPost[] }>('/api/pages/blog/public'),
  getPublicBlogPost: (slug: string) => request<{ post: BlogPost }>(`/api/pages/blog/public/${slug}`),
  getAdminBlogPosts: () => request<{ posts: BlogPost[] }>('/api/pages/blog/admin'),
  createBlogPost: (data: any) =>
    request<{ success: boolean; post: BlogPost }>('/api/pages/blog/admin', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateBlogPost: (id: string, data: any) =>
    request<{ success: boolean; post: BlogPost }>(`/api/pages/blog/admin/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  deleteBlogPost: (id: string) =>
    request<{ success: boolean }>(`/api/pages/blog/admin/${id}`, {
      method: 'DELETE'
    }),

  // Notifications & Translations
  getNotifications: () => request<{ notifications: InAppNotification[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (id: string) =>
    request<{ success: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request<{ success: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  getNotificationTemplates: () =>
    request<{ templates: NotificationTemplate[]; logs: any[] }>('/api/notifications/admin/templates'),
  updateNotificationTemplate: (id: string, data: any) =>
    request<{ success: boolean; template: NotificationTemplate }>(`/api/notifications/admin/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  getPublicTranslations: () => request<{ translations: TranslationDictionary[] }>('/api/notifications/translations/public'),
  updateTranslationDictionary: (code: string, data: any) =>
    request<{ success: boolean; translations: TranslationDictionary[] }>(`/api/notifications/translations/${code}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  // Property Price Alert Subscriptions (Registered Users)
  getPriceAlerts: () =>
    request<{ alerts: PropertyPriceAlert[]; smtpConfigured: boolean }>('/api/price-alerts'),
  getPropertyPriceAlertStatus: (propertyId: string) =>
    request<{ subscribed: boolean; alert: PropertyPriceAlert | null; smtpConfigured: boolean }>(
      `/api/price-alerts/property/${encodeURIComponent(propertyId)}`
    ),
  subscribePriceAlert: (propertyId: string) =>
    request<{ success: boolean; message: string; alert: PropertyPriceAlert; smtpConfigured: boolean }>('/api/price-alerts', {
      method: 'POST',
      body: JSON.stringify({ propertyId })
    }),
  updatePriceAlert: (id: string, data: { active?: boolean }) =>
    request<{ success: boolean; message: string; alert: PropertyPriceAlert }>(`/api/price-alerts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deletePriceAlert: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/price-alerts/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  // Services & Tradespersons
  getPublicServices: () => request<{ tradespersons: Tradesperson[]; categories: any[] }>('/api/services/public'),
  requestServiceJob: (data: any) =>
    request<{
      success: boolean;
      job: ServiceJob;
      message: string;
      emailNotification?: {
        status: 'sent' | 'failed' | 'not_configured';
        configured: boolean;
        errorMessage?: string;
      };
    }>('/api/services/jobs/request', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getMyServiceJobs: () => request<{ jobs: ServiceJob[] }>('/api/services/jobs/my'),
  trackServiceJobs: (lookups: Array<{ refNumber: string; email: string }>) =>
    request<{ jobs: ServiceJob[]; job: ServiceJob | null }>('/api/services/jobs/track', {
      method: 'POST',
      body: JSON.stringify({ lookups })
    }),
  getServiceJobs: () => request<{ jobs: ServiceJob[] }>('/api/services/jobs'),
  submitJobQuote: (jobId: string, data: any) =>
    request<{ success: boolean; job: ServiceJob }>('/api/services/jobs/' + jobId + '/quote', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  postJobMessage: (jobId: string, message: string) =>
    request<{ success: boolean; job: ServiceJob }>('/api/services/jobs/' + jobId + '/messages', {
      method: 'POST',
      body: JSON.stringify({ message })
    }),
  getAdminTradespersons: () => request<{ tradespersons: Tradesperson[] }>('/api/services/admin/tradespersons'),
  updateTradespersonStatus: (id: string, status: string, approvalNotes?: string) =>
    request<{ success: boolean; tradesperson: Tradesperson }>(`/api/services/admin/tradespersons/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, approvalNotes })
    }),
  assignServiceJob: (jobId: string, tradespersonId: string, status?: string) =>
    request<{ success: boolean; job: ServiceJob }>(`/api/services/admin/jobs/${jobId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ tradespersonId, status })
    }),

  // Integrations, Maps Config, Audits, Errors & Backups
  getIntegrationsStatus: () => request<any>('/api/status'),
  getMapsConfig: () => request<{ configured: boolean; apiKey: string }>('/api/maps-config'),
  getAuditLogs: () => request<{ logs: AuditLog[] }>('/api/audit-logs'),
  getErrorLogs: () => request<{ errors: ErrorLogEntry[] }>('/api/error-logs'),
  getBackups: () => request<{ backups: Array<{ filename: string; createdAt: string; size: number }> }>('/api/backups'),
  createBackup: (label?: string) =>
    request<{ success: boolean; message: string; backups: any[] }>('/api/backups', {
      method: 'POST',
      body: JSON.stringify({ label })
    }),
  restoreBackup: (filename: string) =>
    request<{ success: boolean; message: string }>(`/api/backups/${filename}/restore`, {
      method: 'POST'
    }),

  // Property Goal Tracker & Staff Activity Map
  getEmployeeGoals: (month?: string, employeeId?: string) => {
    const params = new URLSearchParams();
    if (month) params.set('month', month);
    if (employeeId) params.set('employeeId', employeeId);
    const qs = params.toString();
    return request<{
      goals: EmployeePropertyGoalProgress[];
      summary: {
        totalGoals: number;
        achievedCount: number;
        atRiskCount: number;
        averageProgress: number;
        totalTargetSales: number;
        totalActualSales: number;
        totalTargetListings: number;
        totalActualListings: number;
      };
      baseCurrency: string;
    }>(qs ? `/api/hrm/goals?${qs}` : '/api/hrm/goals');
  },
  saveEmployeeGoal: (data: Partial<EmployeePropertyGoal>) =>
    request<{ success: boolean; goal: EmployeePropertyGoal }>('/api/hrm/goals', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  deleteEmployeeGoal: (id: string) =>
    request<{ success: boolean; message: string }>(`/api/hrm/goals/${id}`, {
      method: 'DELETE'
    }),
  getEmployeeActivityMap: () =>
    request<{ events: StaffActivityMapEvent[]; summaries: StaffActivityMapSummary[] }>('/api/hrm/activity-map'),

  // White-Glove Concierge Service Requests
  getMyConciergeRequests: () =>
    request<{ requests: ConciergeRequest[] }>('/api/concierge/my'),
  getPropertyConciergeRequest: (propertyId: string) =>
    request<{ request: ConciergeRequest | null }>(`/api/concierge/property/${encodeURIComponent(propertyId)}`),
  submitConciergeRequest: (payload: {
    propertyId: string;
    services: ConciergeServiceId[];
    preferredDate?: string;
    notes?: string;
  }) =>
    request<{ success: boolean; message: string; request: ConciergeRequest }>('/api/concierge', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  cancelConciergeRequest: (id: string) =>
    request<{ success: boolean; message: string; request: ConciergeRequest }>(`/api/concierge/${encodeURIComponent(id)}/cancel`, {
      method: 'PATCH'
    }),
  getAdminConciergeRequests: () =>
    request<{ requests: ConciergeRequest[] }>('/api/concierge/admin'),
  updateAdminConciergeRequest: (
    id: string,
    payload: { status?: ConciergeRequestStatus; staffNotes?: string; assignedAgentName?: string }
  ) =>
    request<{ success: boolean; message: string; request: ConciergeRequest }>(`/api/concierge/admin/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    })
};
